use std::net::SocketAddr;
use std::sync::Arc;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};
use tower_http::cors::CorsLayer;

use vector_store_service::{api, backends, interface::VectorStore};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // 加载环境变量
    dotenvy::dotenv().ok();
    
    // 初始化日志
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "vector_store_service=debug,tower_http=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    tracing::info!("向量存储服务启动中...");

    // 读取配置
    let backend_type = std::env::var("VECTOR_STORE_BACKEND")
        .unwrap_or_else(|_| "lancedb".to_string());
    let server_host = std::env::var("SERVER_HOST")
        .unwrap_or_else(|_| "0.0.0.0".to_string());
    let server_port = std::env::var("SERVER_PORT")
        .unwrap_or_else(|_| "8914".to_string())
        .parse::<u16>()?;
    
    tracing::info!("配置: backend={}, host={}, port={}", backend_type, server_host, server_port);

    // 初始化向量存储后端
    let store: Arc<dyn VectorStore> = match backend_type.as_str() {
        "lancedb" => {
            #[cfg(feature = "lancedb-backend")]
            {
                let db_path = std::env::var("LANCEDB_PATH")
                    .unwrap_or_else(|_| "./data/lancedb".to_string());
                let table_name = std::env::var("LANCEDB_TABLE_NAME")
                    .unwrap_or_else(|_| "knowledge_embeddings".to_string());
                let vector_dimension = std::env::var("VECTOR_DIMENSION")
                    .unwrap_or_else(|_| "1024".to_string())
                    .parse::<usize>()?;
                
                tracing::info!("初始化 LanceDB 后端: path={}, table={}, dimension={}", 
                    db_path, table_name, vector_dimension);
                
                let backend = backends::lancedb::LanceDBBackend::new(
                    &db_path,
                    &table_name,
                    vector_dimension,
                ).await?;
                
                Arc::new(backend)
            }
            #[cfg(not(feature = "lancedb-backend"))]
            {
                anyhow::bail!("LanceDB 后端未启用");
            }
        }
        "weaviate" => {
            #[cfg(feature = "weaviate-backend")]
            {
                let base_url = std::env::var("WEAVIATE_URL")
                    .unwrap_or_else(|_| "http://localhost:8080".to_string());
                let class_name = std::env::var("WEAVIATE_CLASS_NAME")
                    .unwrap_or_else(|_| "KnowledgeVector".to_string());
                
                tracing::info!("初始化 Weaviate 后端: url={}, class={}", base_url, class_name);
                
                let backend = backends::weaviate::WeaviateBackend::new(
                    &base_url,
                    &class_name,
                ).await?;
                
                Arc::new(backend)
            }
            #[cfg(not(feature = "weaviate-backend"))]
            {
                anyhow::bail!("Weaviate 后端未启用");
            }
        }
        _ => {
            anyhow::bail!("不支持的后端类型: {}", backend_type);
        }
    };

    tracing::info!("向量存储后端初始化成功");

    // 创建 API 路由
    let app = api::create_router(store)
        .layer(CorsLayer::permissive())
        .layer(tower_http::trace::TraceLayer::new_for_http());

    // 启动 HTTP 服务器
    let addr = SocketAddr::from((
        server_host.parse::<std::net::IpAddr>()?,
        server_port,
    ));
    
    tracing::info!("服务监听地址: {}", addr);
    tracing::info!("向量存储服务启动成功！");

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
