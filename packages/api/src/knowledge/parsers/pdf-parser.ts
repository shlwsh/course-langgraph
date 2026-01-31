/**
 * PDF 文档解析器
 * 使用 pdfjs-dist/legacy 库解析 PDF 文件
 * 针对 Node.js/Bun 环境优化
 */

import type { DocumentParser, ParsedDocument, DocumentSection } from '../types';
import * as fs from 'fs';

export class PDFParser implements DocumentParser {
    readonly supportedTypes = ['pdf'];

    async parse(content: string | Buffer, filename: string): Promise<ParsedDocument> {
        try {
            // 动态导入 pdfjs-dist/legacy - Node.js 兼容版本
            const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');

            // 确保 content 是 Uint8Array
            let uint8Array: Uint8Array;
            if (Buffer.isBuffer(content)) {
                uint8Array = new Uint8Array(content);
            } else if (typeof content === 'string') {
                if (fs.existsSync(content)) {
                    const buffer = fs.readFileSync(content);
                    uint8Array = new Uint8Array(buffer);
                } else {
                    const buffer = Buffer.from(content, 'utf-8');
                    uint8Array = new Uint8Array(buffer);
                }
            } else {
                throw new Error('Invalid content type for PDF parser');
            }

            // 加载 PDF 文档
            const loadingTask = pdfjsLib.getDocument({
                data: uint8Array,
                useWorkerFetch: false,
                isEvalSupported: false,
                useSystemFonts: true
            });

            const pdfDocument = await loadingTask.promise;
            const numPages = pdfDocument.numPages;

            // 提取所有页面的文本
            const textParts: string[] = [];
            for (let pageNum = 1; pageNum <= numPages; pageNum++) {
                const page = await pdfDocument.getPage(pageNum);
                const textContent = await page.getTextContent();

                const pageText = textContent.items
                    .map((item: any) => item.str || '')
                    .join(' ');

                textParts.push(pageText);
                textParts.push('\f'); // 页面分隔符
            }

            const fullText = textParts.join('\n').trim();

            // 获取元数据
            const metadata = await pdfDocument.getMetadata();
            const info = metadata.info || {};

            // 分析结构
            const sections = this.analyzeStructure(fullText);

            // 清理资源
            await pdfDocument.destroy();

            return {
                content: fullText,
                metadata: {
                    title: info.Title || filename.replace('.pdf', ''),
                    author: info.Author,
                    subject: info.Subject,
                    creator: info.Creator,
                    producer: info.Producer,
                    creationDate: info.CreationDate,
                    modificationDate: info.ModDate,
                    pageCount: numPages,
                    wordCount: fullText.split(/\s+/).filter(w => w.length > 0).length,
                    language: 'zh',
                    extractedAt: new Date().toISOString(),
                },
                sections,
            };
        } catch (error: any) {
            console.error('PDF parsing error:', error);
            throw new Error(`PDF parsing failed: ${error.message}`);
        }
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
                    startLine: sections.length,
                    endLine: sections.length,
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
