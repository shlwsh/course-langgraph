/// 向量数据库后端实现
/// 
/// 支持多种向量数据库后端，通过统一接口访问

#[cfg(feature = "lancedb-backend")]
pub mod lancedb;

// 未来可以添加更多后端
// #[cfg(feature = "weaviate-backend")]
// pub mod weaviate;
// 
// #[cfg(feature = "qdrant-backend")]
// pub mod qdrant;
