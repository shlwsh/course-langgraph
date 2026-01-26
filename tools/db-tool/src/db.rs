//! 数据库连接模块

use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;
use std::env;

/// 创建数据库连接池
pub async fn create_pool() -> Result<PgPool, sqlx::Error> {
    let database_url = env::var("DATABASE_URL")
        .expect("DATABASE_URL 环境变量未设置");

    PgPoolOptions::new()
        .max_connections(5)
        .connect(&database_url)
        .await
}

/// 初始化数据库表
pub async fn init_tables(pool: &PgPool) -> Result<(), sqlx::Error> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS departments (
            id SERIAL PRIMARY KEY,
            name VARCHAR(100) NOT NULL UNIQUE,
            code VARCHAR(50) UNIQUE,
            location TEXT,
            description TEXT,
            parent_id INTEGER REFERENCES departments(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        "#,
    )
    .execute(pool)
    .await?;

    Ok(())
}
