/**
 * 网页爬虫服务
 * 爬取网站内容并同步到知识库
 */

import axios from 'axios';
import * as cheerio from 'cheerio';
import type { WebCrawlDataSourceConfig } from '../types';
import { DocumentService } from '../document-service';

export interface CrawlResult {
    totalProcessed: number;
    successful: number;
    failed: number;
    newDocuments: number;
    errors: Array<{ source: string; error: string }>;
}

export class WebCrawlerService {
    private visitedUrls: Set<string> = new Set();
    private userAgent: string;

    constructor(private documentService: DocumentService) {
        this.userAgent = 'Mozilla/5.0 (compatible; KnowledgeBaseCrawler/1.0)';
    }

    /**
     * 爬取网站
     */
    async crawl(
        datasetId: string,
        config: WebCrawlDataSourceConfig
    ): Promise<CrawlResult> {
        this.visitedUrls.clear();
        this.userAgent = config.userAgent || this.userAgent;

        const result: CrawlResult = {
            totalProcessed: 0,
            successful: 0,
            failed: 0,
            newDocuments: 0,
            errors: [],
        };

        for (const url of config.urls) {
            try {
                await this.crawlUrl(
                    datasetId,
                    url,
                    config,
                    0,
                    result
                );
            } catch (error: any) {
                result.errors.push({
                    source: url,
                    error: error.message,
                });
            }
        }

        return result;
    }

    /**
     * 爬取单个 URL
     */
    private async crawlUrl(
        datasetId: string,
        url: string,
        config: WebCrawlDataSourceConfig,
        depth: number,
        result: CrawlResult
    ): Promise<void> {
        // 检查深度限制
        if (depth > config.maxDepth) {
            return;
        }

        // 检查是否已访问
        if (this.visitedUrls.has(url)) {
            return;
        }

        // 检查 robots.txt
        if (config.respectRobotsTxt) {
            const allowed = await this.checkRobotsTxt(url);
            if (!allowed) {
                console.log(`Blocked by robots.txt: ${url}`);
                return;
            }
        }

        this.visitedUrls.add(url);
        result.totalProcessed++;

        try {
            // 延迟请求
            if (config.crawlDelay > 0) {
                await this.delay(config.crawlDelay);
            }

            // 获取页面内容
            const response = await axios.get(url, {
                headers: {
                    'User-Agent': this.userAgent,
                },
                timeout: 30000,
            });

            const html = response.data;
            const $ = cheerio.load(html);

            // 提取页面标题
            const title = $('title').text() || this.extractTitleFromUrl(url);

            // 提取主要内容
            const content = this.extractContent($);

            // 转换为 Markdown
            const markdown = this.htmlToMarkdown($, content);

            // 创建文档
            await this.documentService.createDocumentFromContent(
                datasetId,
                markdown,
                `${this.sanitizeFilename(title)}.md`,
                {
                    source: 'web_crawl',
                    url,
                    crawledAt: new Date().toISOString(),
                    depth,
                }
            );

            result.successful++;
            result.newDocuments++;

            // 提取链接并递归爬取
            if (depth < config.maxDepth) {
                const links = this.extractLinks($, url, config.followExternalLinks);

                for (const link of links) {
                    await this.crawlUrl(datasetId, link, config, depth + 1, result);
                }
            }
        } catch (error: any) {
            result.failed++;
            result.errors.push({
                source: url,
                error: error.message,
            });
        }
    }

    /**
     * 检查 robots.txt
     */
    private async checkRobotsTxt(url: string): Promise<boolean> {
        try {
            const urlObj = new URL(url);
            const robotsUrl = `${urlObj.protocol}//${urlObj.host}/robots.txt`;

            const response = await axios.get(robotsUrl, {
                timeout: 5000,
                validateStatus: (status) => status < 500,
            });

            if (response.status === 404) {
                return true; // 没有 robots.txt，允许爬取
            }

            const robotsTxt = response.data;
            // 简单的 robots.txt 解析（实际应该更复杂）
            const disallowPattern = /Disallow:\s*(.+)/gi;
            let match;

            while ((match = disallowPattern.exec(robotsTxt)) !== null) {
                const disallowPath = match[1].trim();
                if (urlObj.pathname.startsWith(disallowPath)) {
                    return false;
                }
            }

            return true;
        } catch (error) {
            // 如果无法获取 robots.txt，默认允许
            return true;
        }
    }

    /**
     * 提取页面主要内容
     */
    private extractContent($: cheerio.CheerioAPI): cheerio.Cheerio<cheerio.Element> {
        // 移除不需要的元素
        $('script, style, nav, header, footer, aside, .advertisement, .ads').remove();

        // 尝试找到主要内容区域
        const mainSelectors = [
            'main',
            'article',
            '[role="main"]',
            '.content',
            '.main-content',
            '#content',
            '#main',
        ];

        for (const selector of mainSelectors) {
            const main = $(selector);
            if (main.length > 0) {
                return main;
            }
        }

        // 如果找不到主要内容，返回 body
        return $('body');
    }

    /**
     * 将 HTML 转换为 Markdown
     */
    private htmlToMarkdown($: cheerio.CheerioAPI, content: cheerio.Cheerio<cheerio.Element>): string {
        const lines: string[] = [];

        content.find('h1, h2, h3, h4, h5, h6, p, ul, ol, pre, blockquote').each((_, elem) => {
            const $elem = $(elem);
            const tagName = elem.tagName.toLowerCase();

            switch (tagName) {
                case 'h1':
                    lines.push(`# ${$elem.text().trim()}`);
                    break;
                case 'h2':
                    lines.push(`## ${$elem.text().trim()}`);
                    break;
                case 'h3':
                    lines.push(`### ${$elem.text().trim()}`);
                    break;
                case 'h4':
                    lines.push(`#### ${$elem.text().trim()}`);
                    break;
                case 'h5':
                    lines.push(`##### ${$elem.text().trim()}`);
                    break;
                case 'h6':
                    lines.push(`###### ${$elem.text().trim()}`);
                    break;
                case 'p':
                    lines.push($elem.text().trim());
                    break;
                case 'ul':
                    $elem.find('li').each((_, li) => {
                        lines.push(`- ${$(li).text().trim()}`);
                    });
                    break;
                case 'ol':
                    $elem.find('li').each((i, li) => {
                        lines.push(`${i + 1}. ${$(li).text().trim()}`);
                    });
                    break;
                case 'pre':
                    lines.push(`\`\`\`\n${$elem.text().trim()}\n\`\`\``);
                    break;
                case 'blockquote':
                    lines.push(`> ${$elem.text().trim()}`);
                    break;
            }
        });

        return lines.join('\n\n');
    }

    /**
     * 提取链接
     */
    private extractLinks(
        $: cheerio.CheerioAPI,
        baseUrl: string,
        followExternal: boolean
    ): string[] {
        const links: string[] = [];
        const baseUrlObj = new URL(baseUrl);

        $('a[href]').each((_, elem) => {
            const href = $(elem).attr('href');
            if (!href) return;

            try {
                const absoluteUrl = new URL(href, baseUrl).href;
                const urlObj = new URL(absoluteUrl);

                // 跳过非 HTTP(S) 链接
                if (!urlObj.protocol.startsWith('http')) {
                    return;
                }

                // 检查是否为外部链接
                const isExternal = urlObj.host !== baseUrlObj.host;

                if (!isExternal || followExternal) {
                    links.push(absoluteUrl);
                }
            } catch (error) {
                // 忽略无效的 URL
            }
        });

        return [...new Set(links)]; // 去重
    }

    /**
     * 从 URL 提取标题
     */
    private extractTitleFromUrl(url: string): string {
        try {
            const urlObj = new URL(url);
            const pathname = urlObj.pathname;
            const parts = pathname.split('/').filter(p => p);
            return parts[parts.length - 1] || urlObj.host;
        } catch (error) {
            return 'untitled';
        }
    }

    /**
     * 清理文件名
     */
    private sanitizeFilename(filename: string): string {
        return filename
            .replace(/[<>:"/\\|?*]/g, '_')
            .replace(/\s+/g, '_')
            .substring(0, 200);
    }

    /**
     * 延迟函数
     */
    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
