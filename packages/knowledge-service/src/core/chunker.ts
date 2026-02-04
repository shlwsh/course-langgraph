/**
 * 文档分块工具
 * 负责将文档内容分割成适合处理的块
 */

import crypto from 'crypto';
import type { ChunkType, ParsedChunk } from './types';

export interface ChunkOptions {
    chunkSize: number;      // 块大小 (字符数)
    chunkOverlap: number;   // 块重叠大小
    minChunkSize?: number;  // 最小块大小
}

/**
 * 文档分块器
 */
export class DocumentChunker {
    private options: Required<ChunkOptions>;

    constructor(options: ChunkOptions) {
        this.options = {
            ...options,
            minChunkSize: options.minChunkSize || Math.floor(options.chunkSize * 0.5),
        };
    }

    /**
     * 分块文本内容
     */
    chunkText(content: string): ParsedChunk[] {
        const chunks: ParsedChunk[] = [];
        const { chunkSize, chunkOverlap, minChunkSize } = this.options;

        // 如果内容为空,返回空数组
        if (!content || content.trim().length === 0) {
            return chunks;
        }

        // 如果内容很短,直接作为一个块返回
        if (content.length <= chunkSize) {
            chunks.push({
                content: content.trim(),
                startOffset: 0,
                endOffset: content.length,
                chunkType: 'text',
                metadata: {},
            });
            return chunks;
        }

        // 首先按段落分割
        const paragraphs = this.splitIntoParagraphs(content);

        let currentChunk = '';
        let currentOffset = 0;
        let chunkStartOffset = 0;

        for (const paragraph of paragraphs) {
            const paragraphWithNewline = paragraph + '\n\n';

            // 如果当前块加上新段落超过大小限制
            if (currentChunk.length + paragraphWithNewline.length > chunkSize) {
                // 保存当前块(如果不为空)
                if (currentChunk.length >= minChunkSize) {
                    chunks.push({
                        content: currentChunk.trim(),
                        startOffset: chunkStartOffset,
                        endOffset: currentOffset,
                        chunkType: 'text',
                        metadata: {},
                    });

                    // 计算重叠部分
                    const overlapText = this.getOverlapText(currentChunk, chunkOverlap);
                    chunkStartOffset = currentOffset - overlapText.length;
                    currentChunk = overlapText;
                }
            }

            currentChunk += paragraphWithNewline;
            currentOffset += paragraphWithNewline.length;
        }

        // 保存最后一个块
        if (currentChunk.trim().length > 0) {
            chunks.push({
                content: currentChunk.trim(),
                startOffset: chunkStartOffset,
                endOffset: currentOffset,
                chunkType: 'text',
                metadata: {},
            });
        }

        return chunks;
    }

    /**
     * 智能分块 (考虑文档结构)
     */
    smartChunk(content: string, structure?: any): ParsedChunk[] {
        // 如果有结构信息且有章节,按结构分块
        if (structure && structure.sections && structure.sections.length > 0) {
            return this.chunkByStructure(content, structure);
        }

        // 否则使用基础文本分块
        return this.chunkText(content);
    }

    /**
     * 按文档结构分块
     */
    private chunkByStructure(content: string, structure: any): ParsedChunk[] {
        const chunks: ParsedChunk[] = [];
        const { chunkSize } = this.options;

        // 遍历文档结构
        for (const section of structure.sections) {
            const sectionContent = content.substring(
                section.startOffset,
                section.endOffset
            );

            // 如果章节内容小于块大小,作为一个整体
            if (sectionContent.length <= chunkSize) {
                chunks.push({
                    content: sectionContent,
                    startOffset: section.startOffset,
                    endOffset: section.endOffset,
                    chunkType: this.detectChunkType(sectionContent),
                    metadata: {
                        sectionTitle: section.title,
                        sectionLevel: section.level,
                    },
                });
            } else {
                // 否则进一步分块
                const subChunks = this.chunkText(sectionContent);
                chunks.push(
                    ...subChunks.map(chunk => ({
                        ...chunk,
                        startOffset: section.startOffset + chunk.startOffset,
                        endOffset: section.startOffset + chunk.endOffset,
                        metadata: {
                            ...chunk.metadata,
                            sectionTitle: section.title,
                            sectionLevel: section.level,
                        },
                    }))
                );
            }
        }

        return chunks;
    }

    /**
     * 分割成段落
     */
    private splitIntoParagraphs(content: string): string[] {
        // 按双换行符分割段落
        return content
            .split(/\n\s*\n/)
            .map(p => p.trim())
            .filter(p => p.length > 0);
    }

    /**
     * 获取重叠文本
     */
    private getOverlapText(text: string, overlapSize: number): string {
        if (text.length <= overlapSize) {
            return text;
        }

        // 尝试在句子边界处分割
        const lastPart = text.slice(-overlapSize);
        const sentenceEnd = lastPart.search(/[.!?]\s/);

        if (sentenceEnd !== -1) {
            return lastPart.slice(sentenceEnd + 2);
        }

        return lastPart;
    }

    /**
     * 检测块类型
     */
    private detectChunkType(content: string): ChunkType {
        // 检测代码块
        if (content.includes('```') || /^\s{4,}/m.test(content)) {
            return 'code';
        }

        // 检测列表
        if (/^[\s]*[-*+]\s/m.test(content) || /^[\s]*\d+\.\s/m.test(content)) {
            return 'list';
        }

        // 检测标题
        if (/^#{1,6}\s/.test(content)) {
            return 'header';
        }

        // 检测表格
        if (/\|.*\|/.test(content) && /[-:]+\|/.test(content)) {
            return 'table';
        }

        return 'text';
    }

    /**
     * 计算文本的 token 数量 (简单估算)
     */
    static estimateTokenCount(text: string): number {
        // 简单估算: 1 token ≈ 4 个字符 (英文)
        // 中文: 1 token ≈ 1.5 个字符
        const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
        const otherChars = text.length - chineseChars;

        return Math.ceil(chineseChars / 1.5 + otherChars / 4);
    }

    /**
     * 计算内容哈希
     */
    static hashContent(content: string): string {
        return crypto.createHash('sha256').update(content).digest('hex');
    }
}

/**
 * 创建默认分块器
 */
export function createDefaultChunker(chunkSize = 512, chunkOverlap = 50): DocumentChunker {
    return new DocumentChunker({ chunkSize, chunkOverlap });
}
