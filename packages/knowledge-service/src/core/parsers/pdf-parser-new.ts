/**
 * PDF 文档解析器
 * 使用 pdfjs-dist/legacy 库解析 PDF 文件
 * 如果失败，降级使用 pdf-parse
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
            // 首先尝试使用 pdfjs-dist
            return await this.parseWithPdfjs(content, filename);
        } catch (pdfjsError: any) {
            logger.warn('pdfjs-dist 解析失败，尝试使用 pdf-parse', {
                error: pdfjsError.message,
            });

            // 降级使用 pdf-parse
            try {
                return await this.parseWithPdfParse(content, filename);
            } catch (pdfParseError: any) {
                logger.endTimer('pdf_parse');
                logger.error('所有 PDF 解析方法都失败', {
                    pdfjsError: pdfjsError.message,
                    pdfParseError: pdfParseError.message,
                });
                throw new Error(`PDF 解析失败: ${pdfParseError.message}`);
            }
        }
    }

    /**
     * 使用 pdf-parse 解析 PDF（降级方案）
     */
    private async parseWithPdfParse(content: string | Buffer, filename?: string): Promise<ParsedDocument> {
        const logger = getKnowledgeLogger();
        logger.info('使用 pdf-parse 解析 PDF', { filename });

        // 动态导入 pdf-parse
        const pdfParse = (await import('pdf-parse')).default;

        // 确保 content 是 Buffer
        let buffer: Buffer;
        let actualFilename = filename;

        if (Buffer.isBuffer(content)) {
            buffer = content;
            if (!actualFilename) {
                actualFilename = 'document.pdf';
            }
        } else if (typeof content === 'string') {
            if (fs.existsSync(content)) {
                buffer = fs.readFileSync(content);
                if (!actualFilename) {
                    actualFilename = path.basename(content);
                }
            } else {
                buffer = Buffer.from(content, 'utf-8');
                if (!actualFilename) {
                    actualFilename = 'document.pdf';
                }
            }
        } else {
            throw new Error('Invalid content type for PDF parser');
        }

        // 解析 PDF
        const data = await pdfParse(buffer);

        // 清理文本
        const cleanText = this.sanitizeText(data.text);

        // 按页分割（pdf-parse 不提供页面信息，我们简单估算）
        const sections: DocumentSection[] = [];
        const estimatedPageLength = Math.ceil(cleanText.length / data.numpages);

        for (let i = 0; i < data.numpages; i++) {
            const startOffset = i * estimatedPageLength;
            const endOffset = Math.min((i + 1) * estimatedPageLength, cleanText.length);
            const pageContent = cleanText.substring(startOffset, endOffset);

            if (pageContent.trim()) {
                sections.push({
                    level: 1,
                    title: `第 ${i + 1} 页`,
                    content: pageContent,
                    startOffset,
                    endOffset,
                    subsections: [],
                });
            }
        }

        const wordCount = cleanText.split(/\s+/).filter(w => w.length > 0).length;

        logger.info('pdf-parse 解析完成', {
            filename: actualFilename,
            pages: data.numpages,
            textLength: cleanText.length,
            wordCount,
        });

        return {
            content: cleanText.trim(),
            metadata: {
                title: data.info?.Title || path.basename(actualFilename || 'document.pdf', '.pdf'),
                author: data.info?.Author,
                subject: data.info?.Subject,
                creator: data.info?.Creator,
                producer: data.info?.Producer,
                creationDate: data.info?.CreationDate,
                modificationDate: data.info?.ModDate,
                pageCount: data.numpages,
                wordCount,
                language: 'zh',
                extractedAt: new Date().toISOString(),
            },
            structure: {
                type: 'document',
                title: data.info?.Title || path.basename(actualFilename || 'document.pdf', '.pdf'),
                sections,
            },
            chunks: [],
        };
    }

    /**
     * 使用 pdfjs-dist 解析 PDF
     */
    private async parseWithPdfjs(content: string | Buffer, filename?: string): Promise<ParsedDocument> {
        const logger = getKnowledgeLogger();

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
                stopAtErrors: false,
                verbosity: 0,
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

                    pageText = this.sanitizeText(pageText);
                } catch (pageError: any) {
                    logger.warn(`页面 ${i + 1} 解析失败，跳过`, {
                        error: pageError.message,
                        page: i + 1,
                    });
                }

                logger.endTimer(`pdf_page_${i + 1}`);

                if (pageText.trim()) {
                    sections.push({
                        level: 1,
                        title: `第 ${i + 1} 页`,
                        content: pageText,
                        startOffset: currentOffset,
                        endOffset: currentOffset + pageText.length,
                        subsections: [],
                    });
                }

                fullText += pageText + '\n';
                currentOffset += pageText.length + 1;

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

            // 检查是否提取到足够的文本
            if (fullText.trim().length < 100) {
                throw new Error('提取的文本内容过少，可能是 PDF 损坏或加密');
            }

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
                chunks: [],
            };
        } catch (error: any) {
            logger.error('pdfjs-dist 解析失败', {
                filename: filename || 'unknown',
                error: error.message,
            });
            throw error;
        }
    }

    /**
     * 清理文本中不支持的 Unicode 字符
     */
    private sanitizeText(text: string): string {
        return text
            .replace(/\u0000/g, '')
            .replace(/[\u0001-\u0008\u000B-\u000C\u000E-\u001F\u007F-\u009F]/g, '')
            .replace(/[\uE000-\uF8FF]/g, '')
            .replace(/[\uD800-\uDFFF]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }
}
