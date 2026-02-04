/**
 * PDF 文档解析器
 * 使用 pdfjs-dist/legacy 库解析 PDF 文件
 * 针对 Node.js/Bun 环境优化
 */

import * as fs from 'fs';
import * as path from 'path';
import type { DocumentParser, DocumentSection, ParsedDocument } from '../types';
import { getKnowledgeLogger } from '../utils/knowledge-logger';

export class PDFParser implements DocumentParser {
    readonly supportedTypes = ['pdf'];

    supportedExtensions(): string[] {
        return ['pdf'];
    }


    async parse(content: string | Buffer, filename?: string): Promise<ParsedDocument> {
        const logger = getKnowledgeLogger();
        logger.setContext({ operation: 'parse_pdf' });

        // 记录解析开始
        logger.logParsing('pdf', filename, 0, {
            size: Buffer.isBuffer(content) ? content.length : 0
        });
        logger.startTimer('pdf_parse');

        try {
            // 动态导入 pdfjs-dist/legacy - Node.js 兼容版本
            logger.debug('加载 PDF 库', { filename });
            const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');

            // 确保 content 是 Uint8Array
            let uint8Array: Uint8Array;
            let actualFilename = filename;

            if (Buffer.isBuffer(content)) {
                uint8Array = new Uint8Array(content);
                if (!actualFilename) {
                    actualFilename = 'document.pdf';
                }
            } else if (typeof content === 'string') {
                if (fs.existsSync(content)) {
                    const buffer = fs.readFileSync(content);
                    uint8Array = new Uint8Array(buffer);
                    // 如果 content 是文件路径，从路径中提取文件名
                    if (!actualFilename) {
                        actualFilename = path.basename(content);
                    }
                } else {
                    const buffer = Buffer.from(content, 'utf-8');
                    uint8Array = new Uint8Array(buffer);
                    if (!actualFilename) {
                        actualFilename = 'document.pdf';
                    }
                }
            } else {
                throw new Error('Invalid content type for PDF parser');
            }

            // 加载 PDF 文档
            logger.startTimer('pdf_load');
            logger.debug('加载 PDF 文档', { filename: actualFilename, size: uint8Array.length });
            const loadingTask = pdfjsLib.getDocument({
                data: uint8Array,
                useWorkerFetch: false,
                isEvalSupported: false,
                useSystemFonts: true,
                // 添加错误容忍选项
                stopAtErrors: false,  // 遇到错误继续处理
                verbosity: 0,  // 减少警告输出
            });

            const pdfDocument = await loadingTask.promise;
            const numPages = pdfDocument.numPages;
            const loadMetrics = logger.endTimer('pdf_load');

            logger.info('PDF 加载成功', {
                filename: actualFilename,
                pages: numPages,
                size: uint8Array.length,
                ...loadMetrics,
            });

            // 提取所有页面的文本
            const sections: DocumentSection[] = [];
            let fullText = '';
            let currentOffset = 0;

            // 逐页提取文本
            logger.debug('开始逐页解析', { totalPages: numPages });
            for (let i = 0; i < numPages; i++) {
                // 记录进度（每5页记录一次）
                if (i % 5 === 0 || i === numPages - 1) {
                    const progress = Math.floor(((i + 1) / numPages) * 100);
                    logger.logParsing('pdf', actualFilename, progress);
                }

                logger.startTimer(`pdf_page_${i + 1}`);
                let pageText = '';

                try {
                    const page = await pdfDocument.getPage(i + 1);
                    const textContent = await page.getTextContent();
                    pageText = textContent.items
                        .map((item: any) => item.str)
                        .join(' ');

                    // 清理不支持的 Unicode 字符
                    pageText = this.sanitizeText(pageText);
                } catch (pageError: any) {
                    logger.warn(`页面 ${i + 1} 解析失败，跳过`, {
                        error: pageError.message,
                        page: i + 1,
                    });
                    // 继续处理下一页
                }

                const pageMetrics = logger.endTimer(`pdf_page_${i + 1}`);

                if (pageText.trim()) {
                    sections.push({
                        level: 1,
                        title: `第 ${i + 1} 页`,
                        content: pageText,  // 添加 content 字段
                        startOffset: currentOffset,
                        endOffset: currentOffset + pageText.length,
                        subsections: [],
                    });
                }

                fullText += pageText + '\n';
                currentOffset += pageText.length + 1;

                // 每10页记录一次详细日志
                if ((i + 1) % 10 === 0) {
                    logger.debug(`PDF 解析进度`, {
                        currentPage: i + 1,
                        totalPages: numPages,
                        sectionsCount: sections.length,
                        textLength: fullText.length,
                    });
                }
            }

            // 获取元数据
            logger.startTimer('pdf_metadata');
            logger.debug('提取 PDF 元数据');
            const metadata = await pdfDocument.getMetadata();
            const info = metadata.info || {};
            const pdfInfo = info as any;
            logger.endTimer('pdf_metadata');

            // 清理资源
            await pdfDocument.destroy();

            // 记录解析完成
            const totalMetrics = logger.endTimer('pdf_parse');
            const wordCount = fullText.split(/\s+/).filter(w => w.length > 0).length;

            logger.logParsing('pdf', filename, 100, {
                pages: numPages,
                sections: sections.length,
                textLength: fullText.length,
                wordCount,
                ...totalMetrics,
            });

            logger.info('PDF 解析完成', {
                filename,
                pages: numPages,
                sections: sections.length,
                wordCount,
                textLength: fullText.length,
                ...totalMetrics,
            });

            return {
                content: fullText.trim(),
                metadata: {
                    title: pdfInfo.Title || path.basename(actualFilename || 'document.pdf', '.pdf'),
                    author: pdfInfo.Author,
                    subject: pdfInfo.Subject,
                    creator: pdfInfo.Creator,
                    producer: pdfInfo.Producer,
                    creationDate: pdfInfo.CreationDate,
                    modificationDate: pdfInfo.ModDate,
                    pageCount: numPages,
                    wordCount,
                    language: 'zh',
                    extractedAt: new Date().toISOString(),
                },
                structure: {
                    type: 'document',
                    title: pdfInfo.Title || path.basename(actualFilename || 'document.pdf', '.pdf'),
                    sections,
                },
                chunks: [],  // 将在后续处理中生成
            };
        } catch (error: any) {
            logger.endTimer('pdf_parse');
            logger.error('PDF 解析失败', {
                filename: filename || 'unknown',
                error: error.message,
                stack: error.stack,
            });
            logger.logParsing('pdf', filename, -1, {
                error: error.message
            });
            throw new Error(`PDF parsing failed: ${error.message}`);
        }
    }

    /**
     * 清理文本中不支持的 Unicode 字符
     * PostgreSQL 不支持某些 Unicode 转义序列，需要过滤
     */
    private sanitizeText(text: string): string {
        return text
            // 移除空字符 (NULL)
            .replace(/\u0000/g, '')
            // 移除其他控制字符（保留换行、制表符等常用字符）
            .replace(/[\u0001-\u0008\u000B-\u000C\u000E-\u001F\u007F-\u009F]/g, '')
            // 移除 Unicode 私有使用区字符
            .replace(/[\uE000-\uF8FF]/g, '')
            // 移除无效的 UTF-16 代理对
            .replace(/[\uD800-\uDFFF]/g, '')
            // 规范化空白字符
            .replace(/\s+/g, ' ')
            .trim();
    }

    /**
     * 分析 PDF 结构
     */
    private analyzeStructure(text: string): DocumentSection[] {
        const sections: DocumentSection[] = [];
        const lines = text.split('\n');

        let currentSection: DocumentSection | null = null;
        let currentContent: string[] = [];

        for (const line of lines) {
            if (this.isHeading(line)) {
                if (currentSection) {
                    currentSection.content = currentContent.join('\n');
                    sections.push(currentSection);
                }

                currentSection = {
                    title: line.trim(),
                    level: this.getHeadingLevel(line),
                    content: '',
                    startOffset: 0, // Placeholder, actual offset calculation would be more complex
                    endOffset: 0,   // Placeholder
                    subsections: [],
                };
                currentContent = [];
            } else if (currentSection) {
                currentContent.push(line);
            }
        }

        if (currentSection) {
            currentSection.content = currentContent.join('\n');
            sections.push(currentSection);
        }

        return sections;
    }

    private isHeading(line: string): boolean {
        const trimmed = line.trim();
        if (!trimmed) return false;

        if (trimmed === trimmed.toUpperCase() && trimmed.length > 3 && trimmed.length < 100) {
            return true;
        }

        if (/^\d+[\.\)]\s+/.test(trimmed)) {
            return true;
        }

        return false;
    }

    private getHeadingLevel(line: string): number {
        const match = line.match(/^(\d+)[\.\)]/);
        if (match) {
            const num = match[1];
            return num.split('.').length;
        }
        return 1;
    }
}
