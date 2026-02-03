use async_trait::async_trait;
use serde::{Deserialize, Serialize};

use crate::error::Result;

/// 统一向量存储接口
/// 
/// 所有向量数据库后端都需要实现此接口
#[async_trait]
pub trait VectorStore: Send + Sync {
    /// 添加向量
    async fn add_vectors(&self, request: AddVectorsRequest) -> Result<AddVectorsResponse>;
    
    /// 搜索向量
    async fn search(&self, request: SearchRequest) -> Result<SearchResponse>;
    
    /// 删除向量（按文档 ID）
    async fn delete_by_document(&self, document_id: &str) -> Result<()>;
    
    /// 删除向量（按数据集 ID）
    async fn delete_by_dataset(&self, dataset_id: &str) -> Result<()>;
    
    /// 获取统计信息
    async fn get_stats(&self, dataset_id: Option<&str>) -> Result<StatsResponse>;
    
    /// 健康检查
    async fn health_check(&self) -> Result<HealthStatus>;
}

/// 添加向量请求
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddVectorsRequest {
    pub vectors: Vec<VectorRecord>,
}

/// 向量记录
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VectorRecord {
    pub chunk_id: String,
    pub document_id: String,
    pub dataset_id: String,
    pub embedding: Vec<f32>,
    pub content: String,
    pub metadata: serde_json::Value,
}

/// 添加向量响应
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddVectorsResponse {
    pub count: usize,
}

/// 搜索请求
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchRequest {
    pub embedding: Vec<f32>,
    pub dataset_id: String,
    pub limit: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filter: Option<serde_json::Value>,
}

/// 搜索响应
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResponse {
    pub results: Vec<SearchResult>,
}

/// 搜索结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    pub chunk_id: String,
    pub document_id: String,
    pub dataset_id: String,
    pub content: String,
    pub similarity: f32,
    pub metadata: serde_json::Value,
}

/// 统计信息响应
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatsResponse {
    pub total_vectors: usize,
    pub datasets: Vec<DatasetStats>,
}

/// 数据集统计信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DatasetStats {
    pub dataset_id: String,
    pub vector_count: usize,
}

/// 健康状态
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthStatus {
    pub status: String,
    pub backend: String,
    pub message: Option<String>,
}
