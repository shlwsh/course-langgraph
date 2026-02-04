/**
 * 文档解析器
 * 支持多种文档格式的解析
 */

import { readFileSync } from 'fs';
import { DOCXParser } from './parsers/docx-parser';
import { PDFParserKreuzberg } from './parsers/pdf-parser-kreuzberg';
import type { DocumentMetadata, DocumentStructure, ParsedDocument } from './types';

/**
 * 文档解析器接口
 */
export interface DocumentParser {
    /**
     * 支持的文件类型
     */
    supportedTypes: string[];

    /**
     * 解析文档
     */
    parse(filePath: string): Promise<ParsedDocument>;

    /**
     * 提取元数据
     */
    extractMetadata(filePath: string): Promise<DocumentMetadata>;
}

/**
 * 纯文本解析器
 */
export class TextParser implements DocumentParser {
    supportedTypes = ['txt', 'text', 'log'];

    async parse(filePath: string): Promise<ParsedDocument> {
        const content = readFileSync(filePath, 'utf-8');
        const metadata = await this.extractMetadata(filePath);

        return {
            content,
            metadata,
            structure: this.analyzeStructure(content),
            chunks: [], // 将由 chunker 处理
        };
    }

    async extractMetadata(filePath: string): Promise<DocumentMetadata> {
        const stats = await Bun.file(filePath).stat();
        const content = readFileSync(filePath, 'utf-8');

        return {
            wordCount: this.countWords(content),
            language: this.detectLanguage(content),
            createdDate: stats.birthtime?.toISOString(),
            modifiedDate: stats.mtime.toISOString(),
        };
    }

    private analyzeStructure(content: string): DocumentStructure {
        return {
            type: 'document',
            sections: [],
        };
    }

    private countWords(text: string): number {
        return text.split(/\s+/).filter(word => word.length > 0).length;
    }

    private detectLanguage(text: string): string {
        const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
        const totalChars = text.length;

        return chineseChars / totalChars > 0.3 ? 'zh' : 'en';
    }
}

/**
 * Markdown 解析器
 */
export class MarkdownParser implements DocumentParser {
    supportedTypes = ['md', 'markdown'];

    async parse(filePath: string): Promise<ParsedDocument> {
        const content = readFileSync(filePath, 'utf-8');
        const metadata = await this.extractMetadata(filePath);
        const structure = this.analyzeStructure(content);

        return {
            content,
            metadata,
            structure,
            chunks: [],
        };
    }

    async extractMetadata(filePath: string): Promise<DocumentMetadata> {
        const stats = await Bun.file(filePath).stat();
        const content = readFileSync(filePath, 'utf-8');

        // 提取 YAML front matter
        const frontMatter = this.extractFrontMatter(content);

        return {
            title: frontMatter.title || this.extractTitle(content),
            author: frontMatter.author,
            tags: frontMatter.tags,
            wordCount: this.countWords(content),
            language: this.detectLanguage(content),
            createdDate: frontMatter.date || stats.birthtime?.toISOString(),
            modifiedDate: stats.mtime.toISOString(),
        };
    }

    private extractFrontMatter(content: string): Record<string, any> {
        const match = content.match(/^---\n([\s\S]*?)\n---/);
        if (!match) return {};

        const yaml = match[1];
        const result: Record<string, any> = {};

        // 简单的 YAML 解析
        yaml.split('\n').forEach(line => {
            const [key, ...valueParts] = line.split(':');
            if (key && valueParts.length > 0) {
                const value = valueParts.join(':').trim();
                result[key.trim()] = value;
            }
        });

        return result;
    }

    private extractTitle(content: string): string | undefined {
        const match = content.match(/^#\s+(.+)$/m);
        return match ? match[1] : undefined;
    }

    private analyzeStructure(content: string): DocumentStructure {
        const sections: any[] = [];
        const lines = content.split('\n');
        let currentOffset = 0;

        for (const line of lines) {
            const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
            if (headingMatch) {
                const level = headingMatch[1].length;
                const title = headingMatch[2];

                sections.push({
                    level,
                    title,
                    startOffset: currentOffset,
                    endOffset: currentOffset + line.length,
                    subsections: [],
                });
            }

            currentOffset += line.length + 1; // +1 for newline
        }

        return {
            type: 'document',
            title: this.extractTitle(content),
            sections,
        };
    }

    private countWords(text: string): number {
        // 移除代码块和链接
        const cleanText = text
            .replace(/```[\s\S]*?```/g, '')
            .replace(/`[^`]+`/g, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

        return cleanText.split(/\s+/).filter(word => word.length > 0).length;
    }

    private detectLanguage(text: string): string {
        const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
        const totalChars = text.length;

        return chineseChars / totalChars > 0.3 ? 'zh' : 'en';
    }
}

/**
 * JSON 解析器
 */
export class JsonParser implements DocumentParser {
    supportedTypes = ['json'];

    async parse(filePath: string): Promise<ParsedDocument> {
        const content = readFileSync(filePath, 'utf-8');
        const metadata = await this.extractMetadata(filePath);

        // 格式化 JSON 为可读文本
        try {
            const jsonData = JSON.parse(content);
            const formattedContent = this.formatJson(jsonData);

            return {
                content: formattedContent,
                metadata,
                structure: { type: 'document', sections: [] },
                chunks: [],
            };
        } catch (error) {
            throw new Error(`Invalid JSON file: ${error}`);
        }
    }

    async extractMetadata(filePath: string): Promise<DocumentMetadata> {
        const stats = await Bun.file(filePath).stat();

        return {
            language: 'json',
            createdDate: stats.birthtime?.toISOString(),
            modifiedDate: stats.mtime.toISOString(),
        };
    }

    private formatJson(data: any, indent = 0): string {
        const spaces = '  '.repeat(indent);

        if (typeof data === 'object' && data !== null) {
            if (Array.isArray(data)) {
                return data.map(item => `${spaces}- ${this.formatJson(item, indent + 1)}`).join('\n');
            } else {
                return Object.entries(data)
                    .map(([key, value]) => `${spaces}${key}: ${this.formatJson(value, indent + 1)}`)
                    .join('\n');
            }
        }

        return String(data);
    }
}

/**
 * 文档解析器工厂
 */
export class DocumentParserFactory {
    private parsers: Map<string, DocumentParser> = new Map();

    constructor() {
        this.registerParser(new TextParser());
        this.registerParser(new MarkdownParser());
        this.registerParser(new JsonParser());
        this.registerParser(new PDFParserKreuzberg()); // 使用 Kreuzberg 解析器
        this.registerParser(new DOCXParser());
    }

    /**
     * 注册解析器
     */
    registerParser(parser: DocumentParser): void {
        for (const type of parser.supportedTypes) {
            this.parsers.set(type.toLowerCase(), parser);
        }
    }

    /**
     * 获取解析器
     */
    getParser(fileType: string): DocumentParser | null {
        return this.parsers.get(fileType.toLowerCase()) || null;
    }

    /**
     * 检查是否支持该文件类型
     */
    isSupported(fileType: string): boolean {
        return this.parsers.has(fileType.toLowerCase());
    }

    /**
     * 获取所有支持的文件类型
     */
    getSupportedTypes(): string[] {
        return Array.from(this.parsers.keys());
    }
}

/**
 * 创建默认解析器工厂
 */
export function createParserFactory(): DocumentParserFactory {
    return new DocumentParserFactory();
}
