/**
 * Notion 同步服务
 * 从 Notion 同步页面内容到知识库
 */

import { Client } from '@notionhq/client';
import type { NotionDataSourceConfig } from '../types';
import { DocumentService } from '../document-service';

export interface NotionSyncResult {
    totalProcessed: number;
    successful: number;
    failed: number;
    newDocuments: number;
    errors: Array<{ source: string; error: string }>;
}

export class NotionSyncService {
    private notion: Client | null = null;

    constructor(private documentService: DocumentService) { }

    /**
     * 初始化 Notion 客户端
     */
    private initClient(apiKey: string): void {
        this.notion = new Client({ auth: apiKey });
    }

    /**
     * 同步 Notion 数据源
     */
    async sync(
        datasetId: string,
        config: NotionDataSourceConfig
    ): Promise<NotionSyncResult> {
        this.initClient(config.apiKey);

        const result: NotionSyncResult = {
            totalProcessed: 0,
            successful: 0,
            failed: 0,
            newDocuments: 0,
            errors: [],
        };

        try {
            // 同步 Database
            if (config.databaseId) {
                await this.syncDatabase(datasetId, config, result);
            }

            // 同步指定的 Pages
            if (config.pageIds && config.pageIds.length > 0) {
                await this.syncPages(datasetId, config, result);
            }
        } catch (error: any) {
            result.errors.push({
                source: 'notion_sync',
                error: error.message,
            });
        }

        return result;
    }

    /**
     * 同步 Notion Database
     */
    private async syncDatabase(
        datasetId: string,
        config: NotionDataSourceConfig,
        result: NotionSyncResult
    ): Promise<void> {
        if (!this.notion || !config.databaseId) return;

        try {
            // 查询 Database 中的所有页面
            const response = await this.notion.databases.query({
                database_id: config.databaseId,
            });

            for (const page of response.results) {
                result.totalProcessed++;

                try {
                    await this.syncPage(datasetId, page.id, config);
                    result.successful++;
                    result.newDocuments++;
                } catch (error: any) {
                    result.failed++;
                    result.errors.push({
                        source: `page_${page.id}`,
                        error: error.message,
                    });
                }
            }
        } catch (error: any) {
            throw new Error(`Failed to query database: ${error.message}`);
        }
    }

    /**
     * 同步指定的 Pages
     */
    private async syncPages(
        datasetId: string,
        config: NotionDataSourceConfig,
        result: NotionSyncResult
    ): Promise<void> {
        if (!config.pageIds) return;

        for (const pageId of config.pageIds) {
            result.totalProcessed++;

            try {
                await this.syncPage(datasetId, pageId, config);
                result.successful++;
                result.newDocuments++;
            } catch (error: any) {
                result.failed++;
                result.errors.push({
                    source: `page_${pageId}`,
                    error: error.message,
                });
            }
        }
    }

    /**
     * 同步单个 Page
     */
    private async syncPage(
        datasetId: string,
        pageId: string,
        config: NotionDataSourceConfig
    ): Promise<void> {
        if (!this.notion) return;

        // 获取页面信息
        const page = await this.notion.pages.retrieve({ page_id: pageId });

        // 获取页面内容（blocks）
        const blocks = await this.notion.blocks.children.list({
            block_id: pageId,
        });

        // 提取页面标题
        const title = this.extractPageTitle(page);

        // 转换 blocks 为 Markdown
        const content = await this.blocksToMarkdown(blocks.results, config.includeSubpages);

        // 创建文档
        await this.documentService.createDocumentFromContent(
            datasetId,
            content,
            `${title}.md`,
            {
                source: 'notion',
                pageId,
                syncedAt: new Date().toISOString(),
                properties: config.syncProperties ? this.extractProperties(page) : undefined,
            }
        );
    }

    /**
     * 提取页面标题
     */
    private extractPageTitle(page: any): string {
        if (page.properties?.title?.title?.[0]?.plain_text) {
            return page.properties.title.title[0].plain_text;
        }
        if (page.properties?.Name?.title?.[0]?.plain_text) {
            return page.properties.Name.title[0].plain_text;
        }
        return `Untitled_${page.id}`;
    }

    /**
     * 提取页面属性
     */
    private extractProperties(page: any): Record<string, any> {
        const properties: Record<string, any> = {};

        if (page.properties) {
            for (const [key, value] of Object.entries(page.properties)) {
                properties[key] = this.extractPropertyValue(value);
            }
        }

        return properties;
    }

    /**
     * 提取属性值
     */
    private extractPropertyValue(property: any): any {
        switch (property.type) {
            case 'title':
                return property.title?.[0]?.plain_text || '';
            case 'rich_text':
                return property.rich_text?.[0]?.plain_text || '';
            case 'number':
                return property.number;
            case 'select':
                return property.select?.name;
            case 'multi_select':
                return property.multi_select?.map((s: any) => s.name);
            case 'date':
                return property.date?.start;
            case 'checkbox':
                return property.checkbox;
            case 'url':
                return property.url;
            case 'email':
                return property.email;
            case 'phone_number':
                return property.phone_number;
            default:
                return null;
        }
    }

    /**
     * 将 Notion blocks 转换为 Markdown
     */
    private async blocksToMarkdown(
        blocks: any[],
        includeSubpages: boolean
    ): Promise<string> {
        const lines: string[] = [];

        for (const block of blocks) {
            const text = await this.blockToMarkdown(block, includeSubpages);
            if (text) {
                lines.push(text);
            }
        }

        return lines.join('\n\n');
    }

    /**
     * 将单个 block 转换为 Markdown
     */
    private async blockToMarkdown(
        block: any,
        includeSubpages: boolean
    ): Promise<string> {
        if (!this.notion) return '';

        switch (block.type) {
            case 'paragraph':
                return this.richTextToMarkdown(block.paragraph.rich_text);

            case 'heading_1':
                return `# ${this.richTextToMarkdown(block.heading_1.rich_text)}`;

            case 'heading_2':
                return `## ${this.richTextToMarkdown(block.heading_2.rich_text)}`;

            case 'heading_3':
                return `### ${this.richTextToMarkdown(block.heading_3.rich_text)}`;

            case 'bulleted_list_item':
                return `- ${this.richTextToMarkdown(block.bulleted_list_item.rich_text)}`;

            case 'numbered_list_item':
                return `1. ${this.richTextToMarkdown(block.numbered_list_item.rich_text)}`;

            case 'code':
                const code = this.richTextToMarkdown(block.code.rich_text);
                const language = block.code.language || '';
                return `\`\`\`${language}\n${code}\n\`\`\``;

            case 'quote':
                return `> ${this.richTextToMarkdown(block.quote.rich_text)}`;

            case 'divider':
                return '---';

            case 'child_page':
                if (includeSubpages && this.notion) {
                    // 递归获取子页面内容
                    const childBlocks = await this.notion.blocks.children.list({
                        block_id: block.id,
                    });
                    const childContent = await this.blocksToMarkdown(
                        childBlocks.results,
                        includeSubpages
                    );
                    return `## ${block.child_page.title}\n\n${childContent}`;
                }
                return `[子页面: ${block.child_page.title}]`;

            default:
                return '';
        }
    }

    /**
     * 将 rich text 转换为 Markdown
     */
    private richTextToMarkdown(richText: any[]): string {
        if (!richText || richText.length === 0) return '';

        return richText.map(text => {
            let result = text.plain_text;

            if (text.annotations?.bold) {
                result = `**${result}**`;
            }
            if (text.annotations?.italic) {
                result = `*${result}*`;
            }
            if (text.annotations?.code) {
                result = `\`${result}\``;
            }
            if (text.annotations?.strikethrough) {
                result = `~~${result}~~`;
            }
            if (text.href) {
                result = `[${result}](${text.href})`;
            }

            return result;
        }).join('');
    }
}
