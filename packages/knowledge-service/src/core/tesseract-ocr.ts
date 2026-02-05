/**
 * Tesseract OCR 直接调用
 * 当 Kreuzberg OCR 失败时，直接使用 Tesseract 命令行工具
 * 对于 PDF 文件，先使用 pdftoppm 转换为图片，再进行 OCR
 */

import { execSync } from 'child_process';
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { getKnowledgeLogger } from './utils/knowledge-logger';

export interface TesseractOCROptions {
    language?: string;
    dpi?: number;
    psm?: number; // Page Segmentation Mode
}

export interface TesseractOCRResult {
    text: string;
    success: boolean;
    error?: string;
}

/**
 * 直接使用 Tesseract 进行 OCR
 */
export class TesseractOCR {
    private logger = getKnowledgeLogger();
    private language: string;
    private dpi: number;
    private psm: number;

    constructor(options: TesseractOCROptions = {}) {
        this.language = options.language || 'eng+chi_sim';
        this.dpi = options.dpi || 300;
        this.psm = options.psm || 3; // 3 = Fully automatic page segmentation
    }

    /**
     * 检查 Tesseract 是否可用
     */
    isTesseractAvailable(): boolean {
        try {
            const command = process.platform === 'win32' ? 'where tesseract' : 'which tesseract';
            execSync(command, { stdio: 'pipe' });
            return true;
        } catch {
            return false;
        }
    }

    /**
     * 检查 pdftoppm 是否可用（用于 PDF 转图片）
     */
    isPdfToPpmAvailable(): boolean {
        try {
            const command = process.platform === 'win32' ? 'where pdftoppm' : 'which pdftoppm';
            execSync(command, { stdio: 'pipe' });
            return true;
        } catch {
            return false;
        }
    }

    /**
     * 对 PDF 文件进行 OCR
     * 策略：先将 PDF 转换为图片，然后对每页图片进行 OCR
     */
    async ocrPDF(pdfPath: string): Promise<TesseractOCRResult> {
        this.logger.info('开始 Tesseract PDF OCR 处理', {
            pdfPath,
            language: this.language,
            dpi: this.dpi,
        });

        if (!this.isTesseractAvailable()) {
            return {
                text: '',
                success: false,
                error: 'Tesseract 未安装或不在 PATH 中',
            };
        }

        if (!this.isPdfToPpmAvailable()) {
            return {
                text: '',
                success: false,
                error: 'pdftoppm 未安装或不在 PATH 中（需要安装 poppler-utils）',
            };
        }

        if (!existsSync(pdfPath)) {
            return {
                text: '',
                success: false,
                error: `文件不存在: ${pdfPath}`,
            };
        }

        const startTime = Date.now();
        const tempDir = join(tmpdir(), `pdf_ocr_${Date.now()}`);

        try {
            // 创建临时目录
            mkdirSync(tempDir, { recursive: true });

            // 步骤 1: 将 PDF 转换为图片
            this.logger.info('步骤 1: 将 PDF 转换为图片', { pdfPath, tempDir });

            const imagePrefix = join(tempDir, 'page');
            const convertCommand = `pdftoppm -png -r ${this.dpi} "${pdfPath}" "${imagePrefix}"`;

            this.logger.info('执行 PDF 转图片命令', { convertCommand });

            try {
                const output = execSync(convertCommand, {
                    stdio: 'pipe',
                    timeout: 120000, // 2 分钟超时
                    encoding: 'utf-8',
                });
                
                // 检查是否有错误输出
                if (output && output.includes('Bad FCHECK')) {
                    this.logger.warn('PDF 文件可能损坏或格式异常', {
                        error: 'Bad FCHECK in flate stream',
                        suggestion: 'PDF 压缩流可能损坏，OCR 结果可能不准确'
                    });
                }
            } catch (execError: any) {
                // 即使有错误，也继续处理（pdftoppm 可能仍然生成了图片）
                const stderr = execError.stderr?.toString() || '';
                if (stderr.includes('Bad FCHECK')) {
                    this.logger.warn('PDF 文件存在格式问题但继续处理', {
                        error: 'Bad FCHECK in flate stream'
                    });
                } else {
                    throw execError;
                }
            }

            // 步骤 2: 获取所有生成的图片文件
            const imageFiles = readdirSync(tempDir)
                .filter(file => file.endsWith('.png'))
                .sort()
                .map(file => join(tempDir, file));

            if (imageFiles.length === 0) {
                throw new Error('PDF 转图片失败：未生成任何图片文件');
            }

            this.logger.info(`PDF 转换完成，共 ${imageFiles.length} 页`, {
                imageCount: imageFiles.length,
            });

            // 步骤 3: 对每页图片进行 OCR
            this.logger.info('步骤 2: 开始对图片进行 OCR', {
                pageCount: imageFiles.length,
            });

            const pageTexts: string[] = [];

            for (let i = 0; i < imageFiles.length; i++) {
                const imagePath = imageFiles[i];
                const pageNum = i + 1;

                this.logger.info(`处理第 ${pageNum}/${imageFiles.length} 页`, {
                    imagePath,
                });

                try {
                    const result = await this.ocrImage(imagePath);

                    if (result.success && result.text.trim().length > 0) {
                        pageTexts.push(`\n--- 第 ${pageNum} 页 ---\n${result.text}`);
                        this.logger.info(`第 ${pageNum} 页 OCR 成功`, {
                            textLength: result.text.length,
                        });
                    } else {
                        this.logger.warn(`第 ${pageNum} 页 OCR 失败或无内容`, {
                            error: result.error,
                        });
                        pageTexts.push(`\n--- 第 ${pageNum} 页 ---\n[OCR 失败或无内容]`);
                    }
                } catch (pageError: any) {
                    this.logger.error(`第 ${pageNum} 页 OCR 异常`, {
                        error: pageError.message,
                    });
                    pageTexts.push(`\n--- 第 ${pageNum} 页 ---\n[OCR 异常: ${pageError.message}]`);
                }
            }

            // 合并所有页面的文本
            const fullText = pageTexts.join('\n');

            // 清理临时文件
            this.cleanupTempDir(tempDir);

            const duration = Date.now() - startTime;
            this.logger.info('Tesseract PDF OCR 完成', {
                pdfPath,
                pageCount: imageFiles.length,
                textLength: fullText.length,
                duration,
            });

            return {
                text: fullText.trim(),
                success: true,
            };
        } catch (error: any) {
            // 清理临时文件
            this.cleanupTempDir(tempDir);

            this.logger.error('Tesseract PDF OCR 失败', {
                pdfPath,
                error: error.message,
                stderr: error.stderr?.toString(),
            });

            return {
                text: '',
                success: false,
                error: error.message,
            };
        }
    }

    /**
     * 清理临时目录
     */
    private cleanupTempDir(tempDir: string): void {
        try {
            if (existsSync(tempDir)) {
                const files = readdirSync(tempDir);
                for (const file of files) {
                    try {
                        unlinkSync(join(tempDir, file));
                    } catch (e) {
                        // 忽略单个文件删除错误
                    }
                }
                // 删除目录
                require('fs').rmdirSync(tempDir);
            }
        } catch (e) {
            // 忽略清理错误
            this.logger.warn('清理临时目录失败', {
                tempDir,
                error: (e as Error).message,
            });
        }
    }

    /**
     * 对图片文件进行 OCR
     */
    async ocrImage(imagePath: string): Promise<TesseractOCRResult> {
        this.logger.info('开始 Tesseract 图片 OCR', {
            imagePath,
            language: this.language,
        });

        if (!this.isTesseractAvailable()) {
            return {
                text: '',
                success: false,
                error: 'Tesseract 未安装或不在 PATH 中',
            };
        }

        const startTime = Date.now();
        const outputBase = join(tmpdir(), `tesseract_${Date.now()}`);
        const outputFile = `${outputBase}.txt`;

        try {
            const command = `tesseract "${imagePath}" "${outputBase}" -l ${this.language} --psm ${this.psm}`;

            execSync(command, {
                stdio: 'pipe',
                timeout: 60000, // 1 分钟超时
            });

            const text = require('fs').readFileSync(outputFile, 'utf-8');

            // 清理临时文件
            try {
                unlinkSync(outputFile);
            } catch (e) {
                // 忽略清理错误
            }

            const duration = Date.now() - startTime;
            this.logger.info('Tesseract 图片 OCR 完成', {
                imagePath,
                textLength: text.length,
                duration,
            });

            return {
                text: text.trim(),
                success: true,
            };
        } catch (error: any) {
            // 清理临时文件
            try {
                if (existsSync(outputFile)) {
                    unlinkSync(outputFile);
                }
            } catch (e) {
                // 忽略清理错误
            }

            this.logger.error('Tesseract 图片 OCR 失败', {
                imagePath,
                error: error.message,
            });

            return {
                text: '',
                success: false,
                error: error.message,
            };
        }
    }
}

/**
 * 获取 Tesseract OCR 实例
 */
export function getTesseractOCR(options?: TesseractOCROptions): TesseractOCR {
    return new TesseractOCR(options);
}
