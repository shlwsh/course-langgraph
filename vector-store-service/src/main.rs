use std::net::SocketAddr;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // 初始化日志
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "vector_store_service=debug,tower_http=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    tracing::info!("向量存储服务启动中...");

    // TODO: 初始化向量存储后端
    // TODO: 创建 API 路由
    // TODO: 启动 HTTP 服务器

    let addr = SocketAddr::from(([0, 0, 0, 0], 8080));
    tracing::info!("服务监听地址: {}", addr);

    // 占位：等待实现完整的服务器逻辑
    tracing::warn!("服务器逻辑尚未实现，这是一个占位入口");

    Ok(())
}
