use async_trait::async_trait;
use std::sync::Arc;
use vectordb::{connect, Connection, Table};
use arrow_array::{RecordBatch, RecordBatchIterator, Float32Array, StringArray, Int64Array, FixedSizeListArray};
use arrow_schema::{Schema, Field, DataType};

use crate::error::{Result, VectorStoreError};
use crate::interface::*;

/// LanceDB 后端实现
pub struct LanceDBBackend {
    db_path: String,
    table_name: String,
    vector_dimension: usize,
}

impl LanceDBBackend {
    /// 创建新的 LanceDB 后端实例
    pub async fn new(db_path: &str, table_name: &str, vector_dimension: usize) -> Result<Self> {
        tracing::info!("初始化 LanceDB 后端: path={}, table={}, dimension={}", db_path, table_name, vector_dimension);
        
        let backend = Self {
            db_path: db_path.to_string(),
            table_name: table_name.to_string(),
            vector_dimension,
        };
        
        // 确保表存在
        backend.ensure_table_exists().await?;
        
        tracing::info!("LanceDB 后端初始化成功");
        Ok(backend)
    }
    
    /// 获取连接
    async fn get_connection(&self) -> Result<Connection> {
        connect(&self.db_path)
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("连接失败: {}", e)))
    }
    
    /// 确保表存在
    async fn ensure_table_exists(&self) -> Result<()> {
        let connection = self.get_connection().await?;
        
        let table_names = connection
            .table_names()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("获取表列表失败: {}", e)))?;
        
        if !table_names.contains(&self.table_name) {
            tracing::info!("表不存在，创建新表: {}", self.table_name);
            self.create_table(&connection).await?;
        }
        
        Ok(())
    }
    
    /// 创建表
    async fn create_table(&self, connection: &Connection) -> Result<()> {
        // 创建 schema
        let schema = Arc::new(Schema::new(vec![
            Field::new("chunk_id", DataType::Utf8, false),
            Field::new("document_id", DataType::Utf8, false),
            Field::new("dataset_id", DataType::Utf8, false),
            Field::new("content", DataType::Utf8, false),
            Field::new("vector", DataType::FixedSizeList(
                Arc::new(Field::new("item", DataType::Float32, true)),
                self.vector_dimension as i32,
            ), false),
            Field::new("model", DataType::Utf8, false),
            Field::new("created_at", DataType::Int64, false),
        ]));
        
        // 创建空的 RecordBatch
        let chunk_ids = StringArray::from(Vec::<String>::new());
        let document_ids = StringArray::from(Vec::<String>::new());
        let dataset_ids = StringArray::from(Vec::<String>::new());
        let contents = StringArray::from(Vec::<String>::new());
        
        // 创建空的向量数组
        let values = Float32Array::from(Vec::<f32>::new());
        let vectors = FixedSizeListArray::new(
            Arc::new(Field::new("item", DataType::Float32, true)),
            self.vector_dimension as i32,
            Arc::new(values),
            None,
        );
        
        let models = StringArray::from(Vec::<String>::new());
        let created_ats = Int64Array::from(Vec::<i64>::new());
        
        let batch = RecordBatch::try_new(
            schema.clone(),
            vec![
                Arc::new(chunk_ids),
                Arc::new(document_ids),
                Arc::new(dataset_ids),
                Arc::new(contents),
                Arc::new(vectors),
                Arc::new(models),
                Arc::new(created_ats),
            ],
        ).map_err(|e| VectorStoreError::DatabaseError(format!("创建 RecordBatch 失败: {}", e)))?;
        
        // 创建表
        let batches = RecordBatchIterator::new(vec![Ok(batch)], schema.clone());
        
        connection
            .create_table(&self.table_name, Box::new(batches))
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("创建表失败: {}", e)))?;
        
        tracing::info!("表创建成功: {}", self.table_name);
        Ok(())
    }
    
    /// 获取表
    async fn get_table(&self) -> Result<Table> {
        let connection = self.get_connection().await?;
        connection
            .open_table(&self.table_name)
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("打开表失败: {}", e)))
    }
}

#[async_trait]
impl VectorStore for LanceDBBackend {
    async fn add_vectors(&self, request: AddVectorsRequest) -> Result<AddVectorsResponse> {
        tracing::debug!("添加向量: count={}", request.vectors.len());
        
        if request.vectors.is_empty() {
            return Ok(AddVectorsResponse { count: 0 });
        }
        
        let table = self.get_table().await?;
        
        // 准备数据
        let mut chunk_ids = Vec::new();
        let mut document_ids = Vec::new();
        let mut dataset_ids = Vec::new();
        let mut contents = Vec::new();
        let mut vector_values = Vec::new();
        let mut models = Vec::new();
        let mut created_ats = Vec::new();
        
        for record in &request.vectors {
            chunk_ids.push(record.chunk_id.clone());
            document_ids.push(record.document_id.clone());
            dataset_ids.push(record.dataset_id.clone());
            contents.push(record.content.clone());
            vector_values.extend_from_slice(&record.embedding);
            models.push(record.metadata.get("model").and_then(|v| v.as_str()).unwrap_or("unknown").to_string());
            created_ats.push(chrono::Utc::now().timestamp_millis());
        }
        
        // 创建 RecordBatch
        let schema = Arc::new(Schema::new(vec![
            Field::new("chunk_id", DataType::Utf8, false),
            Field::new("document_id", DataType::Utf8, false),
            Field::new("dataset_id", DataType::Utf8, false),
            Field::new("content", DataType::Utf8, false),
            Field::new("vector", DataType::FixedSizeList(
                Arc::new(Field::new("item", DataType::Float32, true)),
                self.vector_dimension as i32,
            ), false),
            Field::new("model", DataType::Utf8, false),
            Field::new("created_at", DataType::Int64, false),
        ]));
        
        // 创建向量数组
        let values = Float32Array::from(vector_values);
        let vectors = FixedSizeListArray::new(
            Arc::new(Field::new("item", DataType::Float32, true)),
            self.vector_dimension as i32,
            Arc::new(values),
            None,
        );
        
        let batch = RecordBatch::try_new(
            schema.clone(),
            vec![
                Arc::new(StringArray::from(chunk_ids)),
                Arc::new(StringArray::from(document_ids)),
                Arc::new(StringArray::from(dataset_ids)),
                Arc::new(StringArray::from(contents)),
                Arc::new(vectors),
                Arc::new(StringArray::from(models)),
                Arc::new(Int64Array::from(created_ats)),
            ],
        ).map_err(|e| VectorStoreError::DatabaseError(format!("创建 RecordBatch 失败: {}", e)))?;
        
        // 添加到表
        let batches = RecordBatchIterator::new(vec![Ok(batch)], schema);
        table
            .add(Box::new(batches))
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("添加向量失败: {}", e)))?;
        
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
        
        let table = self.get_table().await?;
        
        // 执行向量搜索
        let query_result = table
            .vector_search(request.embedding.clone())
            .map_err(|e| VectorStoreError::DatabaseError(format!("创建搜索失败: {}", e)))?
            .limit(request.limit)
            .filter(format!("dataset_id = '{}'", request.dataset_id))
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("执行搜索失败: {}", e)))?;
        
        // 转换结果
        let mut results = Vec::new();
        
        for batch in query_result {
            let batch = batch.map_err(|e| VectorStoreError::DatabaseError(format!("读取结果失败: {}", e)))?;
            
            let chunk_ids = batch.column(0).as_any().downcast_ref::<StringArray>()
                .ok_or_else(|| VectorStoreError::InternalError("chunk_id 列类型错误".to_string()))?;
            let document_ids = batch.column(1).as_any().downcast_ref::<StringArray>()
                .ok_or_else(|| VectorStoreError::InternalError("document_id 列类型错误".to_string()))?;
            let dataset_ids = batch.column(2).as_any().downcast_ref::<StringArray>()
                .ok_or_else(|| VectorStoreError::InternalError("dataset_id 列类型错误".to_string()))?;
            let contents = batch.column(3).as_any().downcast_ref::<StringArray>()
                .ok_or_else(|| VectorStoreError::InternalError("content 列类型错误".to_string()))?;
            
            // 获取距离（相似度）
            let distances = if let Some(col) = batch.column_by_name("_distance") {
                col.as_any().downcast_ref::<Float32Array>()
            } else {
                None
            };
            
            for i in 0..batch.num_rows() {
                let similarity = if let Some(dists) = distances {
                    1.0 - dists.value(i)  // 距离转相似度
                } else {
                    0.0
                };
                
                results.push(SearchResult {
                    chunk_id: chunk_ids.value(i).to_string(),
                    document_id: document_ids.value(i).to_string(),
                    dataset_id: dataset_ids.value(i).to_string(),
                    content: contents.value(i).to_string(),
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
        
        let table = self.get_table().await?;
        
        table
            .delete(&format!("document_id = '{}'", document_id))
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("删除失败: {}", e)))?;
        
        tracing::info!("文档向量删除成功: document_id={}", document_id);
        Ok(())
    }
    
    async fn delete_by_dataset(&self, dataset_id: &str) -> Result<()> {
        tracing::debug!("删除数据集向量: dataset_id={}", dataset_id);
        
        let table = self.get_table().await?;
        
        table
            .delete(&format!("dataset_id = '{}'", dataset_id))
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("删除失败: {}", e)))?;
        
        tracing::info!("数据集向量删除成功: dataset_id={}", dataset_id);
        Ok(())
    }
    
    async fn get_stats(&self, dataset_id: Option<&str>) -> Result<StatsResponse> {
        tracing::debug!("获取统计信息: dataset_id={:?}", dataset_id);
        
        let table = self.get_table().await?;
        
        // 查询所有数据
        let query_result = table
            .query()
            .await
            .map_err(|e| VectorStoreError::DatabaseError(format!("查询失败: {}", e)))?;
        
        let mut total_count = 0;
        let mut dataset_counts: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
        
        for batch in query_result {
            let batch = batch.map_err(|e| VectorStoreError::DatabaseError(format!("读取结果失败: {}", e)))?;
            
            let dataset_ids = batch.column(2).as_any().downcast_ref::<StringArray>()
                .ok_or_else(|| VectorStoreError::InternalError("dataset_id 列类型错误".to_string()))?;
            
            for i in 0..batch.num_rows() {
                let ds_id = dataset_ids.value(i).to_string();
                *dataset_counts.entry(ds_id).or_insert(0) += 1;
                total_count += 1;
            }
        }
        
        let datasets = dataset_counts
            .into_iter()
            .map(|(dataset_id, vector_count)| DatasetStats {
                dataset_id,
                vector_count,
            })
            .collect();
        
        Ok(StatsResponse {
            total_vectors: total_count,
            datasets,
        })
    }
    
    async fn health_check(&self) -> Result<HealthStatus> {
        // 尝试获取连接
        match self.get_connection().await {
            Ok(connection) => {
                match connection.table_names().await {
                    Ok(_) => Ok(HealthStatus {
                        status: "healthy".to_string(),
                        backend: "lancedb".to_string(),
                        message: Some("连接正常".to_string()),
                    }),
                    Err(e) => Ok(HealthStatus {
                        status: "unhealthy".to_string(),
                        backend: "lancedb".to_string(),
                        message: Some(format!("获取表列表失败: {}", e)),
                    }),
                }
            }
            Err(e) => Ok(HealthStatus {
                status: "unhealthy".to_string(),
                backend: "lancedb".to_string(),
                message: Some(format!("连接失败: {}", e)),
            }),
        }
    }
}
