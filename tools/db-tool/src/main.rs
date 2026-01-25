//! db-tool - 数据库访问工具
//! 
//! 用于 Agent 系统访问 PostgreSQL 数据库

mod db;
mod departments;

use clap::{Parser, Subcommand};
use serde::Serialize;
use std::process;

/// 统一响应格式
#[derive(Serialize)]
struct Response<T: Serialize> {
    success: bool,
    data: Option<T>,
    error: Option<String>,
}

impl<T: Serialize> Response<T> {
    fn success(data: T) -> Self {
        Response {
            success: true,
            data: Some(data),
            error: None,
        }
    }

    #[allow(dead_code)]
    fn error(msg: String) -> Response<()> {
        Response {
            success: false,
            data: None,
            error: Some(msg),
        }
    }
}

/// 数据库访问工具
#[derive(Parser)]
#[command(name = "db-tool")]
#[command(about = "数据库访问工具 - 支持部门管理等 CRUD 操作")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// 初始化数据库表
    Init,
    /// 检查工具状态和版本
    Check,
    /// 部门管理
    Departments {
        #[command(subcommand)]
        action: DepartmentAction,
    },
}

#[derive(Subcommand)]
enum DepartmentAction {
    /// 查询所有部门
    List,
    /// 查询单个部门
    Get {
        #[arg(long)]
        id: i32,
    },
    /// 创建部门
    Create {
        #[arg(long)]
        name: String,
        #[arg(long)]
        code: Option<String>,
        #[arg(long)]
        description: Option<String>,
        #[arg(long)]
        parent_id: Option<i32>,
    },
    /// 更新部门
    Update {
        #[arg(long)]
        id: i32,
        #[arg(long)]
        name: Option<String>,
        #[arg(long)]
        code: Option<String>,
        #[arg(long)]
        description: Option<String>,
        #[arg(long)]
        parent_id: Option<i32>,
    },
    /// 删除部门
    Delete {
        #[arg(long)]
        id: i32,
    },
}

fn output_json<T: Serialize>(response: &Response<T>) {
    println!("{}", serde_json::to_string(response).unwrap());
}

fn output_error(msg: &str) {
    println!("{{\"success\":false,\"data\":null,\"error\":\"{}\"}}", msg.replace("\"", "\\\""));
}

#[tokio::main]
async fn main() {
    // 加载 .env 文件
    dotenvy::dotenv().ok();

    let cli = Cli::parse();

    // 创建数据库连接
    let pool = match db::create_pool().await {
        Ok(p) => p,
        Err(e) => {
            output_error(&format!("数据库连接失败: {}", e));
            process::exit(1);
        }
    };

    match cli.command {
        Commands::Init => {
            match db::init_tables(&pool).await {
                Ok(()) => output_json(&Response::success("数据库表初始化成功")),
                Err(e) => output_error(&format!("初始化失败: {}", e)),
            }
        }
        Commands::Check => {
            output_json(&Response::success(serde_json::json!({
                "version": env!("CARGO_PKG_VERSION"),
                "status": "ok",
                "database": "connected"
            })));
        }
        Commands::Departments { action } => {
            match action {
                DepartmentAction::List => {
                    match departments::list_departments(&pool).await {
                        Ok(list) => output_json(&Response::success(list)),
                        Err(e) => output_error(&format!("查询失败: {}", e)),
                    }
                }
                DepartmentAction::Get { id } => {
                    match departments::get_department(&pool, id).await {
                        Ok(Some(dept)) => output_json(&Response::success(dept)),
                        Ok(None) => output_error(&format!("部门 ID {} 不存在", id)),
                        Err(e) => output_error(&format!("查询失败: {}", e)),
                    }
                }
                DepartmentAction::Create { name, code, description, parent_id } => {
                    let data = departments::CreateDepartment {
                        name,
                        code,
                        description,
                        parent_id,
                    };
                    match departments::create_department(&pool, data).await {
                        Ok(dept) => output_json(&Response::success(dept)),
                        Err(e) => output_error(&format!("创建失败: {}", e)),
                    }
                }
                DepartmentAction::Update { id, name, code, description, parent_id } => {
                    let data = departments::UpdateDepartment {
                        name,
                        code,
                        description,
                        parent_id,
                    };
                    match departments::update_department(&pool, id, data).await {
                        Ok(Some(dept)) => output_json(&Response::success(dept)),
                        Ok(None) => output_error(&format!("部门 ID {} 不存在", id)),
                        Err(e) => output_error(&format!("更新失败: {}", e)),
                    }
                }
                DepartmentAction::Delete { id } => {
                    match departments::delete_department(&pool, id).await {
                        Ok(true) => output_json(&Response::success("删除成功")),
                        Ok(false) => output_error(&format!("部门 ID {} 不存在", id)),
                        Err(e) => output_error(&format!("删除失败: {}", e)),
                    }
                }
            }
        }
    }
}
