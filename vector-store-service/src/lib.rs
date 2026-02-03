/// 向量存储服务库
/// 
/// 提供统一的向量存储接口，支持多种向量数据库后端

pub mod interface;
pub mod backends;
pub mod api;
pub mod error;

// 重新导出核心类型
pub use interface::{VectorStore, AddVectorsRequest, SearchRequest, SearchResponse};
pub use error::{VectorStoreError, Result};
