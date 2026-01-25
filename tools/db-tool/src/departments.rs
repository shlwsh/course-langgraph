//! 部门管理模块 - CRUD 操作

use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

/// 部门数据结构
#[derive(Debug, Serialize, Deserialize, sqlx::FromRow)]
pub struct Department {
    pub id: i32,
    pub name: String,
    pub code: Option<String>,
    pub description: Option<String>,
    pub parent_id: Option<i32>,
    pub created_at: Option<NaiveDateTime>,
}

/// 创建部门参数
#[derive(Debug, Deserialize)]
pub struct CreateDepartment {
    pub name: String,
    pub code: Option<String>,
    pub description: Option<String>,
    pub parent_id: Option<i32>,
}

/// 更新部门参数
#[derive(Debug, Deserialize)]
pub struct UpdateDepartment {
    pub name: Option<String>,
    pub code: Option<String>,
    pub description: Option<String>,
    pub parent_id: Option<i32>,
}

/// 查询所有部门
pub async fn list_departments(pool: &PgPool) -> Result<Vec<Department>, sqlx::Error> {
    let sql = "SELECT id, name, code, description, parent_id, created_at FROM departments ORDER BY id";
    eprintln!("SQL: {}", sql);
    
    sqlx::query_as::<_, Department>(sql)
    .fetch_all(pool)
    .await
}

/// 根据 ID 查询部门
pub async fn get_department(pool: &PgPool, id: i32) -> Result<Option<Department>, sqlx::Error> {
    let sql = "SELECT id, name, code, description, parent_id, created_at FROM departments WHERE id = $1";
    eprintln!("SQL: {} [id={}]", sql, id);

    sqlx::query_as::<_, Department>(sql)
    .bind(id)
    .fetch_optional(pool)
    .await
}

/// 创建部门
pub async fn create_department(pool: &PgPool, data: CreateDepartment) -> Result<Department, sqlx::Error> {
    let sql = r#"
        INSERT INTO departments (name, code, description, parent_id)
        VALUES ($1, $2, $3, $4)
        RETURNING id, name, code, description, parent_id, created_at
        "#;
    eprintln!("SQL: {} [name={}, code={:?}, description={:?}, parent_id={:?}]", 
        sql.trim(), data.name, data.code, data.description, data.parent_id);

    sqlx::query_as::<_, Department>(sql)
    .bind(&data.name)
    .bind(&data.code)
    .bind(&data.description)
    .bind(data.parent_id)
    .fetch_one(pool)
    .await
}

/// 更新部门
pub async fn update_department(
    pool: &PgPool,
    id: i32,
    data: UpdateDepartment,
) -> Result<Option<Department>, sqlx::Error> {
    // 先获取现有数据
    let existing = get_department(pool, id).await?;
    
    if let Some(dept) = existing {
        let name = data.name.unwrap_or(dept.name);
        let code = data.code.or(dept.code);
        let description = data.description.or(dept.description);
        let parent_id = data.parent_id.or(dept.parent_id);

        let sql = r#"
            UPDATE departments 
            SET name = $1, code = $2, description = $3, parent_id = $4
            WHERE id = $5
            RETURNING id, name, code, description, parent_id, created_at
            "#;
        eprintln!("SQL: {} [name={}, code={:?}, description={:?}, parent_id={:?}, id={}]", 
            sql.trim(), name, code, description, parent_id, id);

        let updated = sqlx::query_as::<_, Department>(sql)
        .bind(&name)
        .bind(&code)
        .bind(&description)
        .bind(parent_id)
        .bind(id)
        .fetch_one(pool)
        .await?;

        Ok(Some(updated))
    } else {
        Ok(None)
    }
}

/// 删除部门
pub async fn delete_department(pool: &PgPool, id: i32) -> Result<bool, sqlx::Error> {
    let sql = "DELETE FROM departments WHERE id = $1";
    eprintln!("SQL: {} [id={}]", sql, id);

    let result = sqlx::query(sql)
        .bind(id)
        .execute(pool)
        .await?;

    Ok(result.rows_affected() > 0)
}
