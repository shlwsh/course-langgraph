/**
 * PDF 文档解析器（使用 Kreuzberg）
 * 比 pdfjs-dist 更强大，支持表格提取和更好的文本识别
 */

import * as fs from 'fs';
import * as path from 'path';
import { getDocumentExtractService } from '../ocr-service';
import type { DocumentParser, DocumentSection, ParsedDocument } from '../types';
import { getKnowledgeLogger } from '../utils/knowledge-logger';

export class PDFParserKreuzberg implements DocumentParser {
    readonly supportedTypes = ['pdf'];

    supportedExtensions(): string[] {
        return ['pdf'];
    }

    async parse(content: string | Buffer, filename?: string): Promise<ParsedDocument> {
        const logger = getKnowledgeLogger();
        logger.setContext({ operation: 'parse_pdf_kreuzberg' });

        logger.logParsing('pdf', filename, 0, {
            size: Buffer.isBuffer(content) ? content.length : 0
        });
        logger.startTimer('pdf_parse');

        try {
            return await this.parseWithKreuzberg(content, filename);
        } catch (error: any) {
            logger.endTimer('pdf_parse');
            logger.error('PDF 解析失败', {
                filename,
                error: error.message,
            });
            throw error;
        }
    }

    /**
     * 使用 Kreuzberg 解析 PDF
     */
    private async parseWithKreuzberg(content: string | Buffer, filename?: string): Promise<ParsedDocument> {
        const logger = getKnowledgeLogger();
        logger.info('使用 Kreuzberg 解析 PDF', { filename });

        const extractService = getDocumentExtractService();

        // 准备内容
        let filePath: string | null = null;
        let buffer: Buffer | null = null;
        let actualFilename = filename;

        if (typeof content === 'string' && fs.existsSync(content)) {
            filePath = content;
            if (!actualFilename) {
                actualFilename = path.basename(content);
            }
        } else if (Buffer.isBuffer(content)) {
            buffer = content;
            if (!actualFilename) {
                actualFilename = 'document.pdf';
            }
        } else if (typeof content === 'string') {
            buffer = Buffer.from(content, 'utf-8');
            if (!actualFilename) {
                actualFilename = 'document.pdf';
            }
        } else {
            throw new Error('Invalid content type for PDF parser');
        }

        // 提取文本
        let extractResult;
        if (filePath) {
            extractResult = await extractService.extractFromFile(filePath);
        } else if (buffer) {
            extractResult = await extractService.extractFromBuffer(buffer, 'application/pdf');
        } else {
            throw new Error('No valid content to parse');
        }

        // 检查文本内容
        if (extractResult.text.trim().length < 10) {
            // 记录警告但不抛出错误，让调用者决定如何处理
            logger.warn('提取的文本内容过少', {
                textLength: extractResult.text.trim().length,
                pageCount: extractResult.metadata.pageCount,
                ocrEnabled: process.env.ENABLE_OCR !== 'false',
                suggestion: '这可能是一个扫描版 PDF（无文本层）。如果已配置 Tesseract OCR 但仍无法提取，请检查 OCR 配置或 Kreuzberg 版本。'
            });
        }

        // 构建章节
        const sections: DocumentSection[] = extractResult.pages.map((page) => ({
            level: 1,
            title: `第 ${page.pageNumber} 页`,
            content: page.text,
            startOffset: 0,
            endOffset: page.text.length,
            subsections: [],
        }));

        const wordCount = extractResult.text.split(/\s+/).filter(w => w.length > 0).length;

        logger.info('Kreuzberg 解析完成', {
            filename: actualFilename,
            pages: extractResult.metadata.pageCount,
            textLength: extractResult.text.length,
            wordCount,
        });

        logger.endTimer('pdf_parse');

        return {
            content: extractResult.text.trim(),
            metadata: {
                title: path.basename(actualFilename || 'document.pdf', '.pdf'),
                pageCount: extractResult.metadata.pageCount,
                wordCount,
                language: 'zh',
                extractedAt: new Date().toISOString(),
            },
            structure: {
                type: 'document',
                title: path.basename(actualFilename || 'document.pdf', '.pdf'),
                sections,
            },
            chunks: [],
        };
    }
}
