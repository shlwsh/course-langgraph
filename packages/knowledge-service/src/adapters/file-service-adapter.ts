/**
 * 文件服务适配器
 * 将知识库服务的 PageIndex 调用重定向到文件服务
 */

import { getKnowledgeLogger } from '../config/logger';

const logger = getKnowledgeLogger();

/**
 * 文件上传选项
 */
export interface FileUploadOptions {
    userId?: string;
    topicId?: string;
}

/**
 * PageIndex 条目
 */
export interface PageIndexEntry {
    id: string;
    fileId: string;
    nodeType: string;
    title?: string;
    content?: string;
    level?: number;
    position: number;
    parentId?: string;
    path?: string;
    semanticTags?: string[];
    metadata?: any;
    createdAt: Date;
}

/**
 * 文件服务适配器配置
 */
export interface FileServiceAdapterConfig {
    baseURL?: string;
    timeout?: number;
    retryCount?: number;
}

/**
 * 文件服务适配器类
 * 提供与文件服务交互的方法
 */
export class FileServiceAdapter {
    private baseURL: string;
    private timeout: number;
    private retryCount: number;

    constructor(config: FileServiceAdapterConfig = {}) {
        this.baseURL = config.baseURL || process.env.FILE_SERVICE_URL || 'http://localhost:8914';
        this.timeout = config.timeout || 30000;
        this.retryCount = config.retryCount || 3;

        logger.info('文件服务适配器已初始化', {
            baseURL: this.baseURL,
            timeout: this.timeout,
            retryCount: this.retryCount
        });
    }

    /**
     * 上传文件到文件服务
     * @param file 文件对象（Buffer 或 Blob）
     * @param filename 文件名
     * @param options 上传选项
     * @returns 文件 ID
     */
    async uploadFile(
        file: Buffer | Blob,
        filename: string,
        options?: FileUploadOptions
    ): Promise<string> {
        logger.info('开始上传文件到文件服务', { filename, options });

        try {
            const formData = new FormData();

            // 将 Buffer 转换为 Blob
            const blob = file instanceof Buffer
                ? new Blob([file], { type: 'application/octet-stream' })
                : file;

            formData.append('files', blob, filename);

            if (options?.userId) {
                formData.append('userId', options.userId);
            }
            if (options?.topicId) {
                formData.append('topicId', options.topicId);
            }

            const response = await this.fetchWithRetry(`${this.baseURL}/files`, {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (!data.files || data.files.length === 0) {
                throw new Error('文件服务返回的数据格式错误');
            }

            const fileId = data.files[0].id;
            logger.info('文件上传成功', { fileId, filename });

            return fileId;
        } catch (error: any) {
            logger.error('文件上传失败', {
                filename,
                error: error.message,
                stack: error.stack
            });
            throw new Error(`文件上传失败: ${error.message}`);
        }
    }

    /**
     * 构建 PageIndex
     * @param fileId 文件 ID
     */
    async buildPageIndex(fileId: string): Promise<void> {
        logger.info('开始构建 PageIndex', { fileId });

        try {
            await this.fetchWithRetry(`${this.baseURL}/files/${fileId}/index`, {
                method: 'POST'
            });

            logger.info('PageIndex 构建成功', { fileId });
        } catch (error: any) {
            logger.error('PageIndex 构建失败', {
                fileId,
                error: error.message,
                stack: error.stack
            });
            throw new Error(`PageIndex 构建失败: ${error.message}`);
        }
    }

    /**
     * 获取文档结构
     * @param fileId 文件 ID
     * @returns PageIndex 条目数组
     */
    async getStructure(fileId: string): Promise<PageIndexEntry[]> {
        logger.info('获取文档结构', { fileId });

        try {
            const response = await this.fetchWithRetry(
                `${this.baseURL}/files/${fileId}/structure`
            );

            const data = await response.json();

            if (!data.structure) {
                throw new Error('文件服务返回的数据格式错误');
            }

            logger.info('文档结构获取成功', {
                fileId,
                entryCount: data.structure.length
            });

            return data.structure;
        } catch (error: any) {
            logger.error('文档结构获取失败', {
                fileId,
                error: error.message,
                stack: error.stack
            });
            throw new Error(`文档结构获取失败: ${error.message}`);
        }
    }

    /**
     * 搜索 PageIndex
     * 注意：文件服务当前不提供 PageIndex 搜索接口
     * 此方法预留用于未来扩展
     * @param query 搜索查询
     * @param fileIds 文件 ID 数组（可选）
     * @returns PageIndex 条目数组
     */
    async searchPageIndex(query: string, fileIds?: string[]): Promise<PageIndexEntry[]> {
        logger.warn('PageIndex 搜索功能待实现', { query, fileIds });
        throw new Error('PageIndex 搜索功能待实现');
    }

    /**
     * 带重试的 fetch 方法
     * @param url 请求 URL
     * @param options 请求选项
     * @param attempt 当前尝试次数
     * @returns Response 对象
     */
    private async fetchWithRetry(
        url: string,
        options: RequestInit,
        attempt: number = 1
    ): Promise<Response> {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), this.timeout);

            logger.debug('发起 HTTP 请求', {
                url,
                method: options.method || 'GET',
                attempt
            });

            const response = await fetch(url, {
                ...options,
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            logger.debug('HTTP 请求成功', {
                url,
                status: response.status,
                attempt
            });

            return response;

        } catch (error: any) {
            logger.warn('HTTP 请求失败', {
                url,
                attempt,
                error: error.message
            });

            if (attempt < this.retryCount) {
                const delay = Math.pow(2, attempt) * 1000; // 指数退避
                logger.info('等待后重试', { delay, nextAttempt: attempt + 1 });

                await new Promise(resolve => setTimeout(resolve, delay));
                return this.fetchWithRetry(url, options, attempt + 1);
            }

            logger.error('HTTP 请求最终失败', {
                url,
                attempts: attempt,
                error: error.message
            });

            throw error;
        }
    }
}
