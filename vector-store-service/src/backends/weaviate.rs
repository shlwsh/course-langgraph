use async_trait::async_trait;
use reqwest::Client;
use serde::{Deserialize, Serialize};

use crate::error::{Result, VectorStoreError};
use crate::interface::*;

/// Weaviate 后端实现
pub struct WeaviateBackend {
    client: Client,
    base_url: String,
    class_name: String,
}

/// Weaviate 对象
#[derive(Debug, Serialize, Deserialize)]
struct WeaviateObject {
    id: Option<String>,
    class: String,
    properties: serde_json::Value,
    vector: Option<Vec<f32>>,
}

/// Weaviate 查询响应
#[derive(Debug, Deserialize)]
struct WeaviateQueryResponse {
    data: WeaviateQueryData,
}

#[derive(Debug, Deserialize)]
struct WeaviateQueryData {
    #[serde(rename = "Get")]
    get: serde_json::Value,
}

impl WeaviateBackend {
    /// 创建新的 Weaviate 后端实例
    pub async fn new(base_url: &str, class_name: &str) -> Result<Self> {
        tracing::info!("初始化 Weaviate 后端: url={}, class={}", base_url, class_name);
        
        let client = Client::new();
        
        let backend = Self {
            client,
            base_url: base_url.trim_end_matches('/').to_string(),
            class_name: class_name.to_string(),
        };
        
        // 确保 class 存在
        backend.ensure_class_exists().await?;
        
        tracing::info!("Weaviate 后端初始化成功");
        Ok(backend)
    }
    
    /// 确保 class 存在
    async fn ensure_class_exists(&self) -> Result<()> {
        let url = format!("{}/v1/schema/{}", self.base_url, self.class_name);
        
        let response = self.client
            .get(&url)
            .send()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("检查 class 失败: {}", e)))?;
        
        if response.status().as_u16() == 404 {
            tracing::info!("Class 不存在，创建新 class: {}", self.class_name);
            self.create_class().await?;
        }
        
        Ok(())
    }
    
    /// 创建 class
    async fn create_class(&self) -> Result<()> {
        let url = format!("{}/v1/schema", self.base_url);
        
        let schema = serde_json::json!({
            "class": self.class_name,
            "description": "向量存储",
            "vectorizer": "none",
            "properties": [
                {
                    "name": "chunk_id",
                    "dataType": ["string"],
                    "description": "文档块 ID"
                },
                {
                    "name": "document_id",
                    "dataType": ["string"],
                    "description": "文档 ID"
                },
                {
                    "name": "dataset_id",
                    "dataType": ["string"],
                    "description": "数据集 ID"
                },
                {
                    "name": "content",
                    "dataType": ["text"],
                    "description": "文本内容"
                },
                {
                    "name": "model",
                    "dataType": ["string"],
                    "description": "模型名称"
                },
                {
                    "name": "created_at",
                    "dataType": ["int"],
                    "description": "创建时间"
                }
            ]
        });
        
        let response = self.client
            .post(&url)
            .json(&schema)
            .send()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("创建 class 失败: {}", e)))?;
        
        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(VectorStoreError::DatabaseError(format!("创建 class 失败: {}", error_text)));
        }
        
        tracing::info!("Class 创建成功: {}", self.class_name);
        Ok(())
    }
}

#[async_trait]
impl VectorStore for WeaviateBackend {
    async fn add_vectors(&self, request: AddVectorsRequest) -> Result<AddVectorsResponse> {
        tracing::debug!("添加向量: count={}", request.vectors.len());
        
        if request.vectors.is_empty() {
            return Ok(AddVectorsResponse { count: 0 });
        }
        
        let url = format!("{}/v1/batch/objects", self.base_url);
        
        // 准备批量对象
        let objects: Vec<WeaviateObject> = request.vectors
            .iter()
            .map(|record| WeaviateObject {
                id: Some(record.chunk_id.clone()),
                class: self.class_name.clone(),
                properties: serde_json::json!({
                    "chunk_id": record.chunk_id,
                    "document_id": record.document_id,
                    "dataset_id": record.dataset_id,
                    "content": record.content,
                    "model": record.metadata.get("model").and_then(|v| v.as_str()).unwrap_or("unknown"),
                    "created_at": chrono::Utc::now().timestamp_millis(),
                }),
                vector: Some(record.embedding.clone()),
            })
            .collect();
        
        let batch_request = serde_json::json!({
            "objects": objects
        });
        
        let response = self.client
            .post(&url)
            .json(&batch_request)
            .send()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("添加向量失败: {}", e)))?;
        
        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(VectorStoreError::DatabaseError(format!("添加向量失败: {}", error_text)));
        }
        
        tracing::info!("向量添加成功: count={}", request.vectors.len());
        
        Ok(AddVectorsResponse {
            count: request.vectors.len(),
        })
    }
    
    async fn search(&self, request: SearchRequest) -> Result<SearchResponse> {
        tracing::debug!(
            "搜索向量: dataset_id={}, limit={}",
            request.dataset_id,
            request.limit
        );
        
        let url = format!("{}/v1/graphql", self.base_url);
        
        // 构建 GraphQL 查询
        let query = format!(
            r#"{{
                Get {{
                    {} (
                        nearVector: {{
                            vector: {:?}
                        }}
                        where: {{
                            path: ["dataset_id"]
                            operator: Equal
                            valueString: "{}"
                        }}
                        limit: {}
                    ) {{
                        chunk_id
                        document_id
                        dataset_id
                        content
                        _additional {{
                            distance
                        }}
                    }}
                }}
            }}"#,
            self.class_name,
            request.embedding,
            request.dataset_id,
            request.limit
        );
        
        let graphql_request = serde_json::json!({
            "query": query
        });
        
        let response = self.client
            .post(&url)
            .json(&graphql_request)
            .send()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("搜索失败: {}", e)))?;
        
        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(VectorStoreError::DatabaseError(format!("搜索失败: {}", error_text)));
        }
        
        let query_response: WeaviateQueryResponse = response
            .json()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("解析响应失败: {}", e)))?;
        
        // 解析结果
        let mut results = Vec::new();
        
        if let Some(objects) = query_response.data.get.get(&self.class_name).and_then(|v| v.as_array()) {
            for obj in objects {
                let chunk_id = obj.get("chunk_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let document_id = obj.get("document_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let dataset_id = obj.get("dataset_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let content = obj.get("content").and_then(|v| v.as_str()).unwrap_or("").to_string();
                
                let distance = obj.get("_additional")
                    .and_then(|v| v.get("distance"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(1.0) as f32;
                
                let similarity = 1.0 - distance;
                
                results.push(SearchResult {
                    chunk_id,
                    document_id,
                    dataset_id,
                    content,
                    similarity,
                    metadata: serde_json::json!({}),
                });
            }
        }
        
        tracing::info!("搜索完成: 找到 {} 个结果", results.len());
        
        Ok(SearchResponse { results })
    }
    
    async fn delete_by_document(&self, document_id: &str) -> Result<()> {
        tracing::debug!("删除文档向量: document_id={}", document_id);
        
        let url = format!("{}/v1/batch/objects", self.base_url);
        
        let delete_request = serde_json::json!({
            "match": {
                "class": self.class_name,
                "where": {
                    "path": ["document_id"],
                    "operator": "Equal",
                    "valueString": document_id
                }
            }
        });
        
        let response = self.client
            .delete(&url)
            .json(&delete_request)
            .send()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("删除失败: {}", e)))?;
        
        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(VectorStoreError::DatabaseError(format!("删除失败: {}", error_text)));
        }
        
        tracing::info!("文档向量删除成功: document_id={}", document_id);
        Ok(())
    }
    
    async fn delete_by_dataset(&self, dataset_id: &str) -> Result<()> {
        tracing::debug!("删除数据集向量: dataset_id={}", dataset_id);
        
        let url = format!("{}/v1/batch/objects", self.base_url);
        
        let delete_request = serde_json::json!({
            "match": {
                "class": self.class_name,
                "where": {
                    "path": ["dataset_id"],
                    "operator": "Equal",
                    "valueString": dataset_id
                }
            }
        });
        
        let response = self.client
            .delete(&url)
            .json(&delete_request)
            .send()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("删除失败: {}", e)))?;
        
        if !response.status().is_success() {
            let error_text = response.text().await.unwrap_or_default();
            return Err(VectorStoreError::DatabaseError(format!("删除失败: {}", error_text)));
        }
        
        tracing::info!("数据集向量删除成功: dataset_id={}", dataset_id);
        Ok(())
    }
    
    async fn get_stats(&self, _dataset_id: Option<&str>) -> Result<StatsResponse> {
        tracing::debug!("获取统计信息");
        
        // Weaviate 的统计信息查询比较复杂，这里简化实现
        // 实际生产环境可能需要使用聚合查询
        
        Ok(StatsResponse {
            total_vectors: 0,
            datasets: vec![],
        })
    }
    
    async fn health_check(&self) -> Result<HealthStatus> {
        let url = format!("{}/v1/.well-known/ready", self.base_url);
        
        match self.client.get(&url).send().await {
            Ok(response) if response.status().is_success() => Ok(HealthStatus {
                status: "healthy".to_string(),
                backend: "weaviate".to_string(),
                message: Some("连接正常".to_string()),
            }),
            Ok(response) => Ok(HealthStatus {
                status: "unhealthy".to_string(),
                backend: "weaviate".to_string(),
                message: Some(format!("状态码: {}", response.status())),
            }),
            Err(e) => Ok(HealthStatus {
                status: "unhealthy".to_string(),
                backend: "weaviate".to_string(),
                message: Some(format!("连接失败: {}", e)),
            }),
        }
    }
}
