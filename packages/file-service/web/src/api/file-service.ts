/**
 * 文件服务 API 客户端
 * 提供与文件服务后端交互的方法
 */

/**
 * 文件上传结果
 */
export interface UploadResult {
    id: string;
    filename: string;
    originalFilename: string;
    mimeType: string;
    size: number;
    contentHash: string;
    createdAt: string;
}

/**
 * 文件元数据
 */
export interface FileMetadata {
    id: string;
    filename: string;
    originalFilename: string;
    mimeType: string;
    size: number;
    contentHash: string;
    storagePath: string;
    userId?: string;
    topicId?: string;
    customMetadata?: any;
    referenceCount: number;
    isDeleted: boolean;
    createdAt: string;
    updatedAt: string;
    deletedAt?: string;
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
    createdAt: string;
}

/**
 * 搜索选项
 */
export interface SearchOptions {
    filename?: string;
    mimeType?: string;
    userId?: string;
    topicId?: string;
    minSize?: number;
    maxSize?: number;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
}

/**
 * 搜索结果
 */
export interface SearchResult {
    files: FileMetadata[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

/**
 * 文件服务 API 客户端类
 */
export class FileServiceClient {
    private baseURL: string;
    private maxRetries: number;
    private retryDelay: number;

    constructor(baseURL: string = 'http://localhost:8914') {
        this.baseURL = baseURL;
        this.maxRetries = 3;
        this.retryDelay = 1000;
    }

    /**
     * 上传文件
     * @param files 文件数组
     * @param options 上传选项
     * @returns 上传结果数组
     */
    async uploadFiles(
        files: File[],
        options?: {
            userId?: string;
            topicId?: string;
            onProgress?: (progress: number) => void;
        }
    ): Promise<UploadResult[]> {
        const formData = new FormData();

        files.forEach(file => {
            formData.append('files', file);
        });

        if (options?.userId) {
            formData.append('userId', options.userId);
        }
        if (options?.topicId) {
            formData.append('topicId', options.topicId);
        }

        try {
            const response = await this.fetchWithRetry(`${this.baseURL}/files`, {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (!data.files) {
                throw new Error('服务器返回数据格式错误');
            }

            return data.files;
        } catch (error: any) {
            throw new Error(`文件上传失败: ${error.message}`);
        }
    }

    /**
     * 下载文件
     * @param id 文件 ID
     * @returns Blob 对象
     */
    async downloadFile(id: string): Promise<Blob> {
        try {
            const response = await this.fetchWithRetry(`${this.baseURL}/files/${id}`);

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            return await response.blob();
        } catch (error: any) {
            throw new Error(`文件下载失败: ${error.message}`);
        }
    }

    /**
     * 删除文件
     * @param id 文件 ID
     * @param hard 是否硬删除
     */
    async deleteFile(id: string, hard: boolean = false): Promise<void> {
        try {
            const url = `${this.baseURL}/files/${id}${hard ? '?hard=true' : ''}`;
            const response = await this.fetchWithRetry(url, {
                method: 'DELETE'
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
        } catch (error: any) {
            throw new Error(`文件删除失败: ${error.message}`);
        }
    }

    /**
     * 搜索文件
     * @param options 搜索选项
     * @returns 搜索结果
     */
    async searchFiles(options: SearchOptions): Promise<SearchResult> {
        try {
            const params = new URLSearchParams();

            // 处理分页参数
            const page = options.page || 1;
            const pageSize = options.pageSize || 20;
            const offset = (page - 1) * pageSize;

            // 添加查询参数
            if (options.filename) params.append('filename', options.filename);
            if (options.mimeType) params.append('mimeType', options.mimeType);
            if (options.userId) params.append('userId', options.userId);
            if (options.topicId) params.append('topicId', options.topicId);
            if (options.minSize) params.append('minSize', String(options.minSize));
            if (options.maxSize) params.append('maxSize', String(options.maxSize));
            if (options.startDate) params.append('startDate', options.startDate);
            if (options.endDate) params.append('endDate', options.endDate);
            
            params.append('limit', String(pageSize));
            params.append('offset', String(offset));
            
            if (options.sortBy) params.append('sortBy', options.sortBy);
            if (options.sortOrder) params.append('sortOrder', options.sortOrder);

            const response = await this.fetchWithRetry(
                `${this.baseURL}/files/search?${params}`
            );

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();
            
            // 转换为前端期望的格式
            return {
                files: data.files || [],
                total: data.total || 0,
                page: page,
                pageSize: pageSize,
                totalPages: Math.ceil((data.total || 0) / pageSize)
            };
        } catch (error: any) {
            throw new Error(`文件搜索失败: ${error.message}`);
        }
    }

    /**
     * 获取文件元数据
     * @param id 文件 ID
     * @returns 文件元数据
     */
    async getMetadata(id: string): Promise<FileMetadata> {
        try {
            const response = await this.fetchWithRetry(
                `${this.baseURL}/files/${id}/metadata`
            );

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();
            return data.metadata;
        } catch (error: any) {
            throw new Error(`获取文件元数据失败: ${error.message}`);
        }
    }

    /**
     * 获取文档结构（PageIndex）
     * @param id 文件 ID
     * @returns PageIndex 条目数组
     */
    async getStructure(id: string): Promise<PageIndexEntry[]> {
        try {
            const response = await this.fetchWithRetry(
                `${this.baseURL}/files/${id}/structure`
            );

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();
            // 后端返回 { structure: [...] }，提取 structure 字段
            return data.structure || [];
        } catch (error: any) {
            throw new Error(`获取文档结构失败: ${error.message}`);
        }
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
        options?: RequestInit,
        attempt: number = 1
    ): Promise<Response> {
        try {
            const response = await fetch(url, options);

            if (!response.ok && attempt < this.maxRetries) {
                // 对于 5xx 错误，进行重试
                if (response.status >= 500) {
                    await new Promise(resolve =>
                        setTimeout(resolve, this.retryDelay * attempt)
                    );
                    return this.fetchWithRetry(url, options, attempt + 1);
                }
            }

            return response;
        } catch (error: any) {
            if (attempt < this.maxRetries) {
                await new Promise(resolve =>
                    setTimeout(resolve, this.retryDelay * attempt)
                );
                return this.fetchWithRetry(url, options, attempt + 1);
            }
            throw error;
        }
    }
}

// 导出默认实例
export const fileServiceClient = new FileServiceClient();
