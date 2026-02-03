/**
 * 向量存储服务类型定义
 */

/**
 * 向量记录
 */
export interface VectorRecord {
    chunk_id: string;
    document_id: string;
    dataset_id: string;
    embedding: number[];
    content: string;
    metadata: Record<string, any>;
}

/**
 * 添加向量请求
 */
export interface AddVectorsRequest {
    vectors: VectorRecord[];
}

/**
 * 添加向量响应
 */
export interface AddVectorsResponse {
    count: number;
}

/**
 * 搜索请求
 */
export interface SearchRequest {
    embedding: number[];
    dataset_id: string;
    limit: number;
    filter?: Record<string, any>;
}

/**
 * 搜索结果
 */
export interface SearchResult {
    chunk_id: string;
    document_id: string;
    dataset_id: string;
    content: string;
    similarity: number;
    metadata: Record<string, any>;
}

/**
 * 搜索响应
 */
export interface SearchResponse {
    results: SearchResult[];
}

/**
 * 统计信息响应
 */
export interface StatsResponse {
    total_vectors: number;
    datasets: DatasetStats[];
}

/**
 * 数据集统计
 */
export interface DatasetStats {
    dataset_id: string;
    vector_count: number;
}

/**
 * 健康状态
 */
export interface HealthStatus {
    status: 'healthy' | 'unhealthy';
    backend: string;
    message?: string;
}

/**
 * 向量存储接口
 */
export interface IVectorStore {
    /**
     * 初始化
     */
    initialize(): Promise<void>;
    
    /**
     * 添加向量
     */
    addVectors(request: AddVectorsRequest): Promise<AddVectorsResponse>;
    
    /**
     * 搜索向量
     */
    search(request: SearchRequest): Promise<SearchResponse>;
    
    /**
     * 删除文档向量
     */
    deleteByDocument(documentId: string): Promise<void>;
    
    /**
     * 删除数据集向量
     */
    deleteByDataset(datasetId: string): Promise<void>;
    
    /**
     * 获取统计信息
     */
    getStats(datasetId?: string): Promise<StatsResponse>;
    
    /**
     * 健康检查
     */
    healthCheck(): Promise<HealthStatus>;
}
