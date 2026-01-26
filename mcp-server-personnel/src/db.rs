use sqlx::postgres::{PgPool, PgPoolOptions};
use serde::{Deserialize, Serialize};
use std::env;
use anyhow::Result;

#[derive(Debug, Serialize, Deserialize, sqlx::FromRow)]
pub struct Employee {
    pub id: i32,
    pub name: String,
    pub department: String,
    pub role: String,
    // Add other fields as necessary based on assumptions or schema
    // Assuming a simple schema for now
}

pub struct DbState {
    pub pool: PgPool,
}

impl DbState {
    pub async fn new() -> Result<Self> {
        let database_url = env::var("DATABASE_URL").expect("DATABASE_URL must be set");
        let pool = PgPoolOptions::new()
            .max_connections(5)
            .connect(&database_url)
            .await?;
        
        Ok(Self { pool })
    }

    pub async fn find_employees(&self, query: &str) -> Result<Vec<Employee>> {
        // Simple search by name or department
        let search = format!("%{}%", query);
        let employees = sqlx::query_as::<_, Employee>(
            "SELECT id, name, department, role FROM employees WHERE name ILIKE $1 OR department ILIKE $1"
        )
        .bind(search)
        .fetch_all(&self.pool)
        .await?;

        Ok(employees)
    }
}
