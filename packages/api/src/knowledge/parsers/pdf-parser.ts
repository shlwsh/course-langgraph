/**
 * PDF 文档解析器
 * 使用 pdf-parse 库解析 PDF 文件
 */

import type { DocumentParser, ParsedDocument, DocumentSection } from '../types';
import * as fs from 'fs';

export class PDFParser implements DocumentParser {
    readonly supportedTypes = ['pdf'];

    async parse(content: string | Buffer, filename: string): Promise<ParsedDocument> {
        try {
            // 动态导入 pdf-parse
            const pdfParse = require('pdf-parse');

            // 确保 content 是 Buffer
            let buffer: Buffer;
            if (Buffer.isBuffer(content)) {
                buffer = content;
            } else if (typeof content === 'string') {
                // 如果是路径，读取文件
                if (fs.existsSync(content)) {
                    buffer = fs.readFileSync(content);
                } else {
                    buffer = Buffer.from(content, 'utf-8'); // 假设是 base64 或 raw string? 不太可能，通常是文件路径或Buffer
                }
            } else {
                throw new Error('Invalid content type for PDF parser');
            }

            const data = await pdfParse(buffer);
            const textContent = data.text;

            // 提取结构
            const sections = this.analyzeStructure(textContent);

            return {
                content: textContent,
                metadata: {
                    title: data.info?.Title || filename.replace('.pdf', ''),
                    author: data.info?.Author,
                    subject: data.info?.Subject,
                    creator: data.info?.Creator,
                    producer: data.info?.Producer,
                    creationDate: data.info?.CreationDate,
                    modificationDate: data.info?.ModDate,
                    pageCount: data.numpages,
                    wordCount: textContent.split(/\s+/).length,
                    language: 'zh', // 简单预设
                    extractedAt: new Date().toISOString(),
                },
                sections: sections,
            };
        } catch (error: any) {
            throw new Error(`PDF parsing failed: ${error.message}`);
        }
    }

    /**
     * 提取 PDF 元数据
     */
    private extractMetadata(pdfData: any): Record<string, any> {
        return {
            title: pdfData.info?.Title || '',
            author: pdfData.info?.Author || '',
            subject: pdfData.info?.Subject || '',
            keywords: pdfData.info?.Keywords || '',
            creator: pdfData.info?.Creator || '',
            producer: pdfData.info?.Producer || '',
            creationDate: pdfData.info?.CreationDate || '',
            modificationDate: pdfData.info?.ModDate || '',
            pageCount: pdfData.numpages || 0,
        };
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
            // 检测标题 (简单规则: 全大写或以数字开头)
            if (this.isHeading(line)) {
                // 保存前一个章节
                if (currentSection) {
                    currentSection.content = currentContent.join('\n');
                    sections.push(currentSection);
                }

                // 开始新章节
                currentSection = {
                    title: line.trim(),
                    level: this.getHeadingLevel(line),
                    content: '',
                    startLine: sections.length,
                    endLine: sections.length,
                };
                currentContent = [];
            } else if (currentSection) {
                currentContent.push(line);
            }
        }

        // 保存最后一个章节
        if (currentSection) {
            currentSection.content = currentContent.join('\n');
            sections.push(currentSection);
        }

        return sections;
    }

    private isHeading(line: string): boolean {
        const trimmed = line.trim();
        if (!trimmed) return false;

        // 规则 1: 全大写
        if (trimmed === trimmed.toUpperCase() && trimmed.length > 3) {
            return true;
        }

        // 规则 2: 以数字开头 (如 "1. 引言")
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
