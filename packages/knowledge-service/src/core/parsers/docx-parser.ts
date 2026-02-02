/**
 * DOCX 文档解析器
 * 使用 mammoth 库解析 DOCX 文件
 */

import type { DocumentParser, ParsedDocument, DocumentSection } from '../types';
import * as fs from 'fs';

export class DOCXParser implements DocumentParser {
    readonly supportedTypes = ['docx'];

    async parse(content: string | Buffer, filename: string): Promise<ParsedDocument> {
        try {
            // 动态导入 mammoth
            const mammoth = require('mammoth');

            // 确保 content 是 Buffer
            let buffer: Buffer;
            if (Buffer.isBuffer(content)) {
                buffer = content;
            } else if (typeof content === 'string') {
                if (fs.existsSync(content)) {
                    buffer = fs.readFileSync(content);
                } else {
                    buffer = Buffer.from(content, 'utf-8');
                }
            } else {
                throw new Error('Invalid content type for DOCX parser');
            }

            // 获取纯文本
            const rawResult = await mammoth.extractRawText({ buffer });
            const textContent = rawResult.value;

            // 获取 HTML 以提取结构
            const htmlResult = await mammoth.convertToHtml({ buffer });
            const htmlContent = htmlResult.value;
            const sections = this.extractStructureFromHtml(htmlContent);

            return {
                content: textContent,
                metadata: {
                    title: filename.replace('.docx', ''),
                    wordCount: textContent.split(/\s+/).length,
                    language: 'zh',
                    extractedAt: new Date().toISOString(),
                    // mammoth 不直接提供详细元数据，通常需要 unzip docx 读取 core.xml，这里简化处理
                },
                sections: sections,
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
