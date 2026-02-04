/**
 * DOCX 文档解析器
 * 使用 mammoth 库解析 DOCX 文件
 */

import type { DocumentParser, ParsedDocument, DocumentSection } from '../types';
import * as fs from 'fs';
import * as path from 'path';

export class DOCXParser implements DocumentParser {
    readonly supportedTypes = ['docx'];

    supportedExtensions(): string[] {
        return ['docx'];
    }

    async parse(content: string | Buffer, filename?: string): Promise<ParsedDocument> {
        try {
            // 动态导入 mammoth
            const mammoth = require('mammoth');

            // 确保 content 是 Buffer
            let buffer: Buffer;
            let actualFilename = filename;
            
            if (Buffer.isBuffer(content)) {
                buffer = content;
                if (!actualFilename) {
                    actualFilename = 'document.docx';
                }
            } else if (typeof content === 'string') {
                if (fs.existsSync(content)) {
                    buffer = fs.readFileSync(content);
                    // 如果 content 是文件路径，从路径中提取文件名
                    if (!actualFilename) {
                        actualFilename = path.basename(content);
                    }
                } else {
                    buffer = Buffer.from(content, 'utf-8');
                    if (!actualFilename) {
                        actualFilename = 'document.docx';
                    }
                }
            } else {
                throw new Error('Invalid content type for DOCX parser');
            }

            // 验证文件是否为有效的 ZIP 格式（DOCX 本质上是 ZIP 文件）
            if (!this.isValidDocx(buffer)) {
                throw new Error('文件不是有效的 DOCX 格式（ZIP 签名验证失败）');
            }

            let textContent = '';
            let sections: DocumentSection[] = [];

            try {
                // 获取纯文本
                const rawResult = await mammoth.extractRawText({ buffer });
                textContent = rawResult.value;
                
                // 清理不支持的 Unicode 字符
                textContent = this.sanitizeText(textContent);

                // 获取 HTML 以提取结构
                try {
                    const htmlResult = await mammoth.convertToHtml({ buffer });
                    const htmlContent = htmlResult.value;
                    sections = this.extractStructureFromHtml(htmlContent);
                } catch (htmlError) {
                    // HTML 转换失败不影响文本提取
                    console.warn('DOCX HTML 转换失败，跳过结构提取:', htmlError);
                }
            } catch (mammothError: any) {
                // 如果 mammoth 完全失败，尝试使用备用方法
                console.warn('Mammoth 解析失败，尝试备用方法:', mammothError.message);
                textContent = await this.parseWithFallback(buffer, actualFilename || 'document.docx');
            }

            // 如果文本为空，说明解析失败
            if (!textContent || textContent.trim().length === 0) {
                throw new Error('无法从 DOCX 文件中提取文本内容');
            }

            return {
                content: textContent,
                metadata: {
                    title: path.basename(actualFilename || 'document.docx', '.docx'),
                    wordCount: textContent.split(/\s+/).filter(w => w.length > 0).length,
                    language: 'zh',
                    extractedAt: new Date().toISOString(),
                },
                structure: {
                    type: 'document',
                    title: path.basename(actualFilename || 'document.docx', '.docx'),
                    sections: [], // DOCX 的结构信息不准确，使用空数组让分块器走文本分块路径
                },
                chunks: [],
            };
        } catch (error: any) {
            throw new Error(`DOCX parsing failed: ${error.message}`);
        }
    }

    /**
     * 验证文件是否为有效的 DOCX（ZIP）格式
     */
    private isValidDocx(buffer: Buffer): boolean {
        // DOCX 文件是 ZIP 格式，ZIP 文件以 PK 开头（0x50 0x4B）
        if (buffer.length < 4) {
            return false;
        }
        return buffer[0] === 0x50 && buffer[1] === 0x4B;
    }

    /**
     * 备用解析方法：使用 unzipper 直接提取 document.xml
     */
    private async parseWithFallback(buffer: Buffer, filename: string): Promise<string> {
        try {
            const unzipper = require('unzipper');
            
            // 创建可读流
            const directory = await unzipper.Open.buffer(buffer);
            
            // 查找 document.xml
            const documentXml = directory.files.find((file: any) => 
                file.path === 'word/document.xml'
            );
            
            if (!documentXml) {
                throw new Error('未找到 word/document.xml');
            }
            
            // 读取 XML 内容
            const xmlContent = await documentXml.buffer();
            const xmlText = xmlContent.toString('utf-8');
            
            // 简单提取文本（移除 XML 标签）
            let text = xmlText
                .replace(/<w:t[^>]*>/g, '')
                .replace(/<\/w:t>/g, ' ')
                .replace(/<[^>]+>/g, '')
                .replace(/\s+/g, ' ')
                .trim();
            
            // 清理特殊字符
            text = this.sanitizeText(text);
            
            return text;
        } catch (fallbackError: any) {
            // 如果备用方法也失败，尝试最后的方法：直接读取文本
            console.warn('备用解析方法失败，尝试直接提取文本:', fallbackError.message);
            try {
                // 将 buffer 转为字符串，提取可读文本
                const rawText = buffer.toString('utf-8', 0, Math.min(buffer.length, 1000000));
                // 提取所有可打印的中英文字符
                const extractedText = rawText
                    .replace(/[^\u4e00-\u9fa5a-zA-Z0-9\s\.,;:!?()（）。，、；：！？""'']/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();
                
                if (extractedText.length > 50) {
                    return this.sanitizeText(extractedText);
                }
                
                throw new Error('无法提取有效文本内容');
            } catch (lastError: any) {
                throw new Error(`所有解析方法均失败: ${lastError.message}`);
            }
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
     * 从 HTML 提取结构
     */
    private extractStructureFromHtml(html: string): DocumentSection[] {
        const sections: DocumentSection[] = [];

        // 使用正则提取标题
        const headingRegex = /<h(\d)>(.*?)<\/h\1>/gi;
        let match;
        let currentOffset = 0;

        while ((match = headingRegex.exec(html)) !== null) {
            const level = parseInt(match[1]);
            let title = match[2].replace(/<[^>]+>/g, '').trim();
            
            // 清理标题中的特殊字符
            title = this.sanitizeText(title);

            const titleLength = title.length;
            
            sections.push({
                title,
                level,
                content: '',
                startOffset: currentOffset,
                endOffset: currentOffset + Math.max(titleLength, 1), // 确保 endOffset > startOffset
                subsections: [],
            });
            
            currentOffset += titleLength + 1; // +1 for newline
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
