/**
 * DOCX 文档解析器
 * 使用 mammoth 库解析 DOCX 文件
 */

import type { DocumentParser, ParsedDocument, DocumentSection } from '../types';

export class DOCXParser implements DocumentParser {
    readonly supportedTypes = ['docx'];

    async parse(content: string | Buffer, filename: string): Promise<ParsedDocument> {
        try {
            // TODO: 安装 mammoth 库后实现
            // const mammoth = require('mammoth');
            // const result = await mammoth.extractRawText({ buffer: content });
            // const htmlResult = await mammoth.convertToHtml({ buffer: content });

            // 临时实现: 返回基本结构
            const textContent = typeof content === 'string' ? content : content.toString('utf-8');

            return {
                content: textContent,
                metadata: {
                    title: filename.replace('.docx', ''),
                    wordCount: textContent.split(/\s+/).length,
                    language: 'zh',
                    extractedAt: new Date().toISOString(),
                },
                sections: [],
            };
        } catch (error: any) {
            throw new Error(`DOCX parsing failed: ${error.message}`);
        }
    }

    /**
     * 从 HTML 提取结构
     */
    private extractStructureFromHtml(html: string): DocumentSection[] {
        const sections: DocumentSection[] = [];

        // 使用正则提取标题
        const headingRegex = /<h(\d)>(.*?)<\/h\1>/gi;
        let match;

        while ((match = headingRegex.exec(html)) !== null) {
            const level = parseInt(match[1]);
            const title = match[2].replace(/<[^>]+>/g, '').trim();

            sections.push({
                title,
                level,
                content: '',
                startLine: sections.length,
                endLine: sections.length,
            });
        }

        return sections;
    }

    /**
     * 提取 DOCX 元数据
     */
    private extractMetadata(docxData: any): Record<string, any> {
        return {
            title: docxData.title || '',
            author: docxData.author || '',
            subject: docxData.subject || '',
            keywords: docxData.keywords || '',
            description: docxData.description || '',
            lastModifiedBy: docxData.lastModifiedBy || '',
            created: docxData.created || '',
            modified: docxData.modified || '',
        };
    }
}
