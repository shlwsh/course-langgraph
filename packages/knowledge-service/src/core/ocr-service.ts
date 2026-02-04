/**
 * 文档提取服务
 * 使用 Kreuzberg 进行文档智能提取，支持 Tesseract OCR
 */

import { extractBytesSync, extractFileSync, type ExtractionConfig, type ExtractionResult } from '@kreuzberg/node';
import { getKnowledgeLogger } from './utils/knowledge-logger';

export interface ExtractResult {
    text: string;
    pages: Array<{
        pageNumber: number;
        text: string;
        tables?: any[];
    }>;
    metadata: {
        pageCount: number;
    };
}

/**
 * 文档提取服务类
 */
export class DocumentExtractService {
    private logger = getKnowledgeLogger();
    private ocrEnabled: boolean;
    private ocrLanguage: string;
    private ocrDpi: number;

    constructor() {
        // 智能 OCR 配置：
        // 1. 首次尝试不启用 OCR（快速）
        // 2. 如果提取失败或内容过少，自动启用 OCR 重试（慢但准确）
        // 3. 用户可以通过 ENABLE_OCR=always 强制始终启用 OCR
        // 4. 用户可以通过 ENABLE_OCR=never 强制禁用 OCR
        
        const ocrConfig = process.env.ENABLE_OCR || 'auto';
        
        if (ocrConfig === 'always' || ocrConfig === 'true') {
            this.ocrEnabled = true;
        } else if (ocrConfig === 'never' || ocrConfig === 'false') {
            this.ocrEnabled = false;
        } else {
            // 默认 auto 模式：首次不启用，失败后自动重试
            this.ocrEnabled = false;
        }
        
        this.ocrLanguage = process.env.OCR_LANGUAGE || 'eng+chi_sim';
        this.ocrDpi = parseInt(process.env.OCR_DPI || '300', 10);

        this.logger.info('文档提取服务初始化', {
            ocrMode: ocrConfig,
            ocrEnabled: this.ocrEnabled,
            ocrLanguage: this.ocrLanguage,
            ocrDpi: this.ocrDpi,
            tessdataPrefix: process.env.TESSDATA_PREFIX,
            note: ocrConfig === 'auto' 
                ? 'OCR 智能模式：首次快速提取，失败时自动启用 OCR 重试'
                : `OCR ${this.ocrEnabled ? '始终启用' : '已禁用'}`,
        });
    }

    /**
     * 获取提取配置
     */
    private getExtractionConfig(enableOcr?: boolean): ExtractionConfig {
        const config: ExtractionConfig = {
            pdf: {
                extractPages: true,
            },
        };

        // 使用传入的参数或实例配置
        const ocrEnabled = enableOcr !== undefined ? enableOcr : this.ocrEnabled;

        // 如果启用 OCR，添加 OCR 配置
        if (ocrEnabled) {
            config.ocr = {
                enabled: true,
                backend: 'tesseract', // 使用 Tesseract 作为 OCR 后端
                language: this.ocrLanguage,
                dpi: this.ocrDpi,
            };
        }

        return config;
    }

    /**
     * 从文件路径提取文本（智能模式）
     * 首次尝试不启用 OCR，如果失败或内容过少则自动启用 OCR 重试
     */
    async extractFromFile(filePath: string): Promise<ExtractResult> {
        const ocrConfig = process.env.ENABLE_OCR || 'auto';
        
        // 如果是 always 或 never 模式，直接提取
        if (ocrConfig === 'always' || ocrConfig === 'true' || ocrConfig === 'never' || ocrConfig === 'false') {
            return this.extractFromFileInternal(filePath, this.ocrEnabled);
        }
        
        // auto 模式：智能检测
        this.logger.info('开始智能文档提取（首次尝试不启用 OCR）', { filePath });
        
        try {
            // 首次尝试：不启用 OCR（快速）
            const result = await this.extractFromFileInternal(filePath, false);
            
            // 检查提取结果
            if (result.text.trim().length < 50) {
                this.logger.warn('首次提取内容过少，自动启用 OCR 重试', {
                    filePath,
                    textLength: result.text.trim().length,
                    pageCount: result.metadata.pageCount,
                });
                
                // 第二次尝试：启用 Kreuzberg OCR
                const ocrResult = await this.extractFromFileInternal(filePath, true);
                
                // 如果 Kreuzberg OCR 仍然失败，尝试直接使用 Tesseract
                if (ocrResult.text.trim().length < 50 && filePath.toLowerCase().endsWith('.pdf')) {
                    this.logger.warn('Kreuzberg OCR 提取失败，尝试直接使用 Tesseract', {
                        filePath,
                        textLength: ocrResult.text.trim().length,
                    });
                    
                    return await this.extractWithTesseract(filePath);
                }
                
                return ocrResult;
            }
            
            this.logger.info('快速提取成功，无需 OCR', {
                filePath,
                textLength: result.text.length,
            });
            
            return result;
        } catch (error: any) {
            this.logger.warn('快速提取失败，尝试启用 OCR', {
                filePath,
                error: error.message,
            });
            
            // 失败时尝试启用 OCR
            const ocrResult = await this.extractFromFileInternal(filePath, true);
            
            // 如果仍然失败且是 PDF，尝试 Tesseract
            if (ocrResult.text.trim().length < 50 && filePath.toLowerCase().endsWith('.pdf')) {
                this.logger.warn('Kreuzberg OCR 提取失败，尝试直接使用 Tesseract', {
                    filePath,
                });
                
                return await this.extractWithTesseract(filePath);
            }
            
            return ocrResult;
        }
    }

    /**
     * 使用 Tesseract 直接提取 PDF 文本
     */
    private async extractWithTesseract(filePath: string): Promise<ExtractResult> {
        this.logger.info('开始 Tesseract 直接提取', { filePath });
        
        try {
            const { getTesseractOCR } = await import('./tesseract-ocr');
            const tesseract = getTesseractOCR({
                language: this.ocrLanguage,
                dpi: this.ocrDpi,
            });
            
            const result = await tesseract.ocrPDF(filePath);
            
            if (!result.success) {
                this.logger.error('Tesseract 提取失败', {
                    filePath,
                    error: result.error,
                });
                
                // 返回空结果而不是抛出错误
                return {
                    text: '',
                    pages: [],
                    metadata: {
                        pageCount: 0,
                    },
                };
            }
            
            this.logger.info('Tesseract 提取成功', {
                filePath,
                textLength: result.text.length,
            });
            
            // 构建结果
            return {
                text: result.text,
                pages: [{
                    pageNumber: 1,
                    text: result.text,
                    tables: [],
                }],
                metadata: {
                    pageCount: 1,
                },
            };
        } catch (error: any) {
            this.logger.error('Tesseract 提取异常', {
                filePath,
                error: error.message,
            });
            
            // 返回空结果
            return {
                text: '',
                pages: [],
                metadata: {
                    pageCount: 0,
                },
            };
        }
    }

    /**
     * 从文件路径提取文本（内部方法）
     */
    private async extractFromFileInternal(filePath: string, enableOcr: boolean): Promise<ExtractResult> {
        this.logger.info('开始文档提取', {
            filePath,
            ocrEnabled: enableOcr,
        });
        this.logger.startTimer('extract');

        try {
            const config = this.getExtractionConfig(enableOcr);

            const result: ExtractionResult = extractFileSync(filePath, config);
            const metrics = this.logger.endTimer('extract');

            const extractResult: ExtractResult = {
                text: result.text || '',
                pages: (result.pages || []).map((page: any) => ({
                    pageNumber: page.pageNumber,
                    text: page.text || '',
                    tables: page.tables || [],
                })),
                metadata: {
                    pageCount: result.metadata?.pageCount || (result.pages?.length || 0),
                },
            };

            this.logger.info('文档提取完成', {
                filePath,
                textLength: extractResult.text.length,
                pageCount: extractResult.metadata.pageCount,
                ocrUsed: enableOcr && extractResult.text.length > 0,
                ...metrics,
            });

            return extractResult;
        } catch (error: any) {
            this.logger.endTimer('extract');
            this.logger.error('文档提取失败', {
                filePath,
                ocrEnabled: enableOcr,
                error: error.message,
                stack: error.stack,
            });
            throw new Error(`文档提取失败: ${error.message}`);
        }
    }

    /**
     * 从 Buffer 提取文本（智能模式）
     */
    async extractFromBuffer(buffer: Buffer, mimeType: string): Promise<ExtractResult> {
        const ocrConfig = process.env.ENABLE_OCR || 'auto';
        
        // 如果是 always 或 never 模式，直接提取
        if (ocrConfig === 'always' || ocrConfig === 'true' || ocrConfig === 'never' || ocrConfig === 'false') {
            return this.extractFromBufferInternal(buffer, mimeType, this.ocrEnabled);
        }
        
        // auto 模式：智能检测
        this.logger.info('开始智能文档提取（首次尝试不启用 OCR）', {
            bufferSize: buffer.length,
            mimeType,
        });
        
        try {
            // 首次尝试：不启用 OCR（快速）
            const result = await this.extractFromBufferInternal(buffer, mimeType, false);
            
            // 检查提取结果
            if (result.text.trim().length < 50) {
                this.logger.warn('首次提取内容过少，自动启用 OCR 重试', {
                    textLength: result.text.trim().length,
                    pageCount: result.metadata.pageCount,
                });
                
                // 第二次尝试：启用 OCR
                return await this.extractFromBufferInternal(buffer, mimeType, true);
            }
            
            this.logger.info('快速提取成功，无需 OCR', {
                textLength: result.text.length,
            });
            
            return result;
        } catch (error: any) {
            this.logger.warn('快速提取失败，尝试启用 OCR', {
                error: error.message,
            });
            
            // 失败时尝试启用 OCR
            return await this.extractFromBufferInternal(buffer, mimeType, true);
        }
    }

    /**
     * 从 Buffer 提取文本（内部方法）
     */
    private async extractFromBufferInternal(buffer: Buffer, mimeType: string, enableOcr: boolean): Promise<ExtractResult> {
        this.logger.info('开始从 Buffer 提取文档', {
            bufferSize: buffer.length,
            mimeType,
            ocrEnabled: enableOcr,
        });
        this.logger.startTimer('extract_buffer');

        try {
            const config = this.getExtractionConfig(enableOcr);

            const result: ExtractionResult = extractBytesSync(
                new Uint8Array(buffer),
                mimeType,
                config
            );

            const metrics = this.logger.endTimer('extract_buffer');

            const extractResult: ExtractResult = {
                text: result.text || '',
                pages: (result.pages || []).map((page: any) => ({
                    pageNumber: page.pageNumber,
                    text: page.text || '',
                    tables: page.tables || [],
                })),
                metadata: {
                    pageCount: result.metadata?.pageCount || (result.pages?.length || 0),
                },
            };

            this.logger.info('Buffer 文档提取完成', {
                textLength: extractResult.text.length,
                pageCount: extractResult.metadata.pageCount,
                ocrUsed: enableOcr && extractResult.text.length > 0,
                ...metrics,
            });

            return extractResult;
        } catch (error: any) {
            this.logger.endTimer('extract_buffer');
            this.logger.error('Buffer 文档提取失败', {
                ocrEnabled: enableOcr,
                error: error.message,
                stack: error.stack,
            });
            throw new Error(`Buffer 文档提取失败: ${error.message}`);
        }
    }
}

// 单例实例
let serviceInstance: DocumentExtractService | null = null;

/**
 * 获取文档提取服务实例
 */
export function getDocumentExtractService(): DocumentExtractService {
    if (!serviceInstance) {
        serviceInstance = new DocumentExtractService();
    }
    return serviceInstance;
}
