use thiserror::Error;

/// 向量存储错误类型
#[derive(Error, Debug)]
pub enum VectorStoreError {
    #[error("数据库错误: {0}")]
    DatabaseError(String),
    
    #[error("序列化错误: {0}")]
    SerializationError(#[from] serde_json::Error),
    
    #[error("IO 错误: {0}")]
    IoError(#[from] std::io::Error),
    
    #[error("配置错误: {0}")]
    ConfigError(String),
    
    #[error("未找到: {0}")]
    NotFound(String),
    
    #[error("无效参数: {0}")]
    InvalidParameter(String),
    
    #[error("内部错误: {0}")]
    InternalError(String),
}

/// Result 类型别名
pub type Result<T> = std::result::Result<T, VectorStoreError>;
