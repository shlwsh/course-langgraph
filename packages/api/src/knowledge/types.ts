/**
 * 知识库数据模型
 */

export interface IndexingConfig {
    enableVector: boolean;
    enablePageIndex: boolean;
    enableKeyword: boolean;
    vectorModel: string;
    chunkSize: number;
    chunkOverlap: number;
    searchWeights: {
        vectorWeight: number;
        keywordWeight: number;
        pageIndexWeight: number;
    };
}

export interface Dataset {
    id: string;
    name: string;
    description?: string;
    accessLevel: 'private' | 'team' | 'public';
    indexingConfig: IndexingConfig;
    documentCount: number;
    totalSize: number;
    createdAt: string;
    updatedAt: string;
}

export interface CreateDatasetInput {
    name: string;
    description?: string;
    accessLevel: 'private' | 'team' | 'public';
    indexingConfig: IndexingConfig;
}

export interface UpdateDatasetInput {
    name?: string;
    description?: string;
    accessLevel?: 'private' | 'team' | 'public';
    indexingConfig?: IndexingConfig;
}
