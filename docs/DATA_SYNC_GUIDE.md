# 数据自动同步功能技术指南

本文档详细说明了 MCP Server 中的数据自动同步功能的实现机制、配置方法及冥等性保证。

## 1. 功能概述

数据自动同步功能旨在确保服务启动时，底层数据库（PostgreSQL）具有正确的 Schema 结构和必要的初始化数据。这对于开发环境快速搭建、测试环境重置以及生产环境的自动初始化至关重要。

### 核心特性
- **自动 Schema 迁移**：自动创建缺失的数据表 (`employees`, `departments`)。
- **智能数据预置**：仅在数据缺失或不足时补充测试数据，避免覆盖现有业务数据。
- **冥等性设计**：支持多次重复运行，不会导致重复数据插入或 SQL 错误。
- **可配置开关**：通过环境变量控制功能启停。

## 2. 技术实现

同步逻辑由 Rust 模块 `src/sync.rs` 实现，并在服务启动阶段（`src/main.rs`）同步调用。

### 2.1 流程图

```mermaid
graph TD
    A[服务启动] --> B{检查 SYNC_ENABLED};
    B -- false --> C[跳过同步];
    B -- true --> D[执行 sync::run_sync];
    D --> E[同步表结构 (Schema)];
    E --> F[同步基础数据 (Seed Data)];
    F --> G[同步完成];
```

### 2.2 冥等性保障机制

| 操作         | 策略                     | SQL 实现示例                                                |
| ------------ | ------------------------ | ----------------------------------------------------------- |
| **创建表**   | `IF NOT EXISTS`          | `CREATE TABLE IF NOT EXISTS employees ...`                  |
| **插入部门** | `ON CONFLICT DO NOTHING` | `INSERT INTO departments ... ON CONFLICT (name) DO NOTHING` |
| **插入人员** | 数量检查 (Count Check)   | `SELECT count(*) ...` (若 < 10 则补充)                      |

> **注意**：人员数据的插入目前采用简单的数量检查策略。如果表中已有部分数据但不足 10 条，系统会追加预置的测试数据。此策略适用于开发测试场景。

## 3. 配置说明

在 `.env` 文件中设置以下变量来控制同步行为：

```ini
#启用数据同步 (默认为 true)
SYNC_ENABLED=true
```

若设置为 `false`，服务启动时将完全跳过同步步骤。

## 4. 数据库 Schema 定义

### Employees (人员表)
| 字段       | 类型        | 说明     |
| ---------- | ----------- | -------- |
| id         | SERIAL (PK) | 自增主键 |
| name       | TEXT        | 姓名     |
| department | TEXT        | 所属部门 |
| role       | TEXT        | 职位     |

### Departments (部门表) - 统一 Schema
| 字段        | 类型         | 约束   | 说明                  |
| ----------- | ------------ | ------ | --------------------- |
| id          | SERIAL (PK)  |        | 自增主键              |
| name        | VARCHAR(100) | UNIQUE | 部门名称 (有唯一索引) |
| code        | VARCHAR(50)  | UNIQUE | 部门代码              |
| location    | TEXT         |        | 办公地点              |
| description | TEXT         |        | 部门描述              |
| parent_id   | INTEGER      | FK     | 上级部门 ID           |
| created_at  | TIMESTAMP    |        | 创建时间              |

## 5. 预期日志输出

成功执行同步时，Rust Console 将输出如下日志：

```
[INFO] Starting data synchronization...
[INFO] Synced table: employees
[INFO] Synced table: departments
[INFO] Seeding employees data (current count: 0)...
[INFO] Seeding departments data...
[INFO] Data synchronization completed.
```
