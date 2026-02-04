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
        // 从环境变量读取 OCR 配置
        this.ocrEnabled = process.env.ENABLE_OCR !== 'false'; // 默认启用
        this.ocrLanguage = process.env.OCR_LANGUAGE || 'eng+chi_sim';
        this.ocrDpi = parseInt(process.env.OCR_DPI || '300', 10);

        this.logger.info('文档提取服务初始化', {
            ocrEnabled: this.ocrEnabled,
            ocrLanguage: this.ocrLanguage,
            ocrDpi: this.ocrDpi,
            tessdataPrefix: process.env.TESSDATA_PREFIX,
        });
    }

    /**
     * 获取提取配置
     */
    private getExtractionConfig(): ExtractionConfig {
        const config: ExtractionConfig = {
            pdf: {
                extractPages: true,
            },
        };

        // 如果启用 OCR，添加 OCR 配置
        if (this.ocrEnabled) {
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
     * 从文件路径提取文本
     */
    async extractFromFile(filePath: string): Promise<ExtractResult> {
        this.logger.info('开始文档提取', {
            filePath,
            ocrEnabled: this.ocrEnabled,
        });
        this.logger.startTimer('extract');

        try {
            const config = this.getExtractionConfig();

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
                ocrUsed: this.ocrEnabled && extractResult.text.length > 0,
                ...metrics,
            });

            return extractResult;
        } catch (error: any) {
            this.logger.endTimer('extract');
            this.logger.error('文档提取失败', {
                filePath,
                error: error.message,
                stack: error.stack,
            });
            throw new Error(`文档提取失败: ${error.message}`);
        }
    }

    /**
     * 从 Buffer 提取文本
     */
    async extractFromBuffer(buffer: Buffer, mimeType: string): Promise<ExtractResult> {
        this.logger.info('开始从 Buffer 提取文档', {
            bufferSize: buffer.length,
            mimeType,
            ocrEnabled: this.ocrEnabled,
        });
        this.logger.startTimer('extract_buffer');

        try {
            const config = this.getExtractionConfig();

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
                ocrUsed: this.ocrEnabled && extractResult.text.length > 0,
                ...metrics,
            });

            return extractResult;
        } catch (error: any) {
            this.logger.endTimer('extract_buffer');
            this.logger.error('Buffer 文档提取失败', {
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
