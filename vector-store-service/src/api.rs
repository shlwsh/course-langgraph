use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{delete, get, post},
    Json, Router,
};
use serde_json::json;

use crate::interface::*;
use crate::error::VectorStoreError;

/// API 错误响应
pub struct ApiError(VectorStoreError);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, message) = match self.0 {
            VectorStoreError::NotFound(msg) => (StatusCode::NOT_FOUND, msg),
            VectorStoreError::InvalidParameter(msg) => (StatusCode::BAD_REQUEST, msg),
            VectorStoreError::ConfigError(msg) => (StatusCode::INTERNAL_SERVER_ERROR, msg),
            _ => (StatusCode::INTERNAL_SERVER_ERROR, self.0.to_string()),
        };

        let body = Json(json!({
            "error": message,
        }));

        (status, body).into_response()
    }
}

impl<E> From<E> for ApiError
where
    E: Into<VectorStoreError>,
{
    fn from(err: E) -> Self {
        Self(err.into())
    }
}

/// 创建 API 路由
pub fn create_router(store: Arc<dyn VectorStore>) -> Router {
    Router::new()
        .route("/vectors", post(add_vectors))
        .route("/search", post(search))
        .route("/vectors/document/:id", delete(delete_by_document))
        .route("/vectors/dataset/:id", delete(delete_by_dataset))
        .route("/stats", get(get_stats))
        .route("/health", get(health_check))
        .with_state(store)
}

/// 添加向量
async fn add_vectors(
    State(store): State<Arc<dyn VectorStore>>,
    Json(request): Json<AddVectorsRequest>,
) -> Result<Json<AddVectorsResponse>, ApiError> {
    let response = store.add_vectors(request).await?;
    Ok(Json(response))
}

/// 搜索向量
async fn search(
    State(store): State<Arc<dyn VectorStore>>,
    Json(request): Json<SearchRequest>,
) -> Result<Json<SearchResponse>, ApiError> {
    let response = store.search(request).await?;
    Ok(Json(response))
}

/// 删除文档向量
async fn delete_by_document(
    State(store): State<Arc<dyn VectorStore>>,
    Path(document_id): Path<String>,
) -> Result<StatusCode, ApiError> {
    store.delete_by_document(&document_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// 删除数据集向量
async fn delete_by_dataset(
    State(store): State<Arc<dyn VectorStore>>,
    Path(dataset_id): Path<String>,
) -> Result<StatusCode, ApiError> {
    store.delete_by_dataset(&dataset_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// 获取统计信息
async fn get_stats(
    State(store): State<Arc<dyn VectorStore>>,
) -> Result<Json<StatsResponse>, ApiError> {
    let response = store.get_stats(None).await?;
    Ok(Json(response))
}

/// 健康检查
async fn health_check(
    State(store): State<Arc<dyn VectorStore>>,
) -> Result<Json<HealthStatus>, ApiError> {
    let status = store.health_check().await?;
    Ok(Json(status))
}
