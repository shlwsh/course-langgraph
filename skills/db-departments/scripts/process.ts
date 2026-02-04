/**
 * 部门管理与 SQL 执行技能
 * 支持部门 CRUD 操作和动态 SQL 查询
 */

import { dispatchCustomEvent } from "@langchain/core/callbacks/dispatch";
import type { RunnableConfig } from "@langchain/core/runnables";
import { Pool } from "pg";

export interface DepartmentParams {
  action?: "list" | "get" | "create" | "update" | "delete" | "query";
  id?: number;
  name?: string;
  code?: string;
  description?: string;
  parent_id?: number;
  sql?: string; // 用于自定义 SQL 查询
  input?: any; // 兼容技能系统的通用输入
}

export interface DepartmentResult {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * 获取数据库连接池
 */
function getDbPool(): Pool {
  const databaseUrl =
    process.env.DATABASE_URL ||
    "postgres://postgres:postgres@localhost:5432/personnel_db";

  return new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
}

/**
 * 格式化部门列表为简洁的表格形式
 */
function formatDepartmentList(departments: any[]): string {
  if (!departments || departments.length === 0) {
    return "暂无部门数据";
  }

  const header = "| ID | 部门名称 | 部门代码 | 上级部门ID | 描述 |";
  const separator = "|---|---|---|---|---|";
  const rows = departments.map(
    (dept) =>
      `| ${dept.id || "-"} | ${dept.name || "-"} | ${dept.code || "-"} | ${
        dept.parent_id || "-"
      } | ${dept.description || "-"} |`,
  );

  return [
    `共找到 ${departments.length} 个部门：\n`,
    header,
    separator,
    ...rows,
  ].join("\n");
}

/**
 * 格式化单个部门信息
 */
function formatDepartment(dept: any): string {
  return `部门信息：
- ID: ${dept.id}
- 名称: ${dept.name}
- 代码: ${dept.code || "无"}
- 上级部门ID: ${dept.parent_id || "无"}
- 描述: ${dept.description || "无"}`;
}

/**
 * 格式化查询结果为表格
 */
function formatQueryResult(rows: any[]): string {
  if (!rows || rows.length === 0) {
    return "查询结果为空";
  }

  const columns = Object.keys(rows[0]);
  const header = "| " + columns.join(" | ") + " |";
  const separator = "|" + columns.map(() => "---").join("|") + "|";
  const dataRows = rows.map((row) => {
    const values = columns.map((col) => {
      const val = row[col];
      if (val === null || val === undefined) return "-";
      if (typeof val === "object") return JSON.stringify(val);
      return String(val);
    });
    return "| " + values.join(" | ") + " |";
  });

  return [
    `查询返回 ${rows.length} 行数据：\n`,
    header,
    separator,
    ...dataRows,
  ].join("\n");
}

/**
 * 执行技能
 */
export async function execute(
  params: DepartmentParams,
  config?: RunnableConfig,
): Promise<DepartmentResult> {
  const pool = getDbPool();

  try {
    // 解析 input 参数（兼容技能系统）
    if (params.input && typeof params.input === "object") {
      params = { ...params, ...params.input };
    }

    const action = params.action || "list";
    console.log(`[db-departments] 执行操作: ${action}`, params);

    let result: any;
    let sql: string;
    let sqlParams: any[] = [];

    // 根据操作类型构建 SQL
    switch (action) {
      case "list":
        sql =
          "SELECT id, name, code, description, parent_id, created_at FROM departments ORDER BY id";
        result = await pool.query(sql);

        // 发送 SQL 事件
        if (config) {
          await dispatchCustomEvent(
            "sql_query",
            {
              sql,
              tool: "db_departments",
              timestamp: new Date().toISOString(),
            },
            config,
          );
        }

        return {
          success: true,
          data: formatDepartmentList(result.rows),
        };

      case "get":
        if (!params.id) {
          throw new Error("查询部门需要提供 id");
        }
        sql = "SELECT * FROM departments WHERE id = $1";
        sqlParams = [params.id];
        result = await pool.query(sql, sqlParams);

        if (config) {
          await dispatchCustomEvent(
            "sql_query",
            {
              sql,
              params: sqlParams,
              tool: "db_departments",
              timestamp: new Date().toISOString(),
            },
            config,
          );
        }

        if (result.rows.length === 0) {
          return {
            success: false,
            error: `未找到 ID 为 ${params.id} 的部门`,
          };
        }

        return {
          success: true,
          data: formatDepartment(result.rows[0]),
        };

      case "create":
        if (!params.name) {
          throw new Error("创建部门需要提供 name");
        }
        sql = `INSERT INTO departments (name, code, description, parent_id) 
               VALUES ($1, $2, $3, $4) RETURNING *`;
        sqlParams = [
          params.name,
          params.code || null,
          params.description || null,
          params.parent_id || null,
        ];
        result = await pool.query(sql, sqlParams);

        if (config) {
          await dispatchCustomEvent(
            "sql_query",
            {
              sql,
              params: sqlParams,
              tool: "db_departments",
              timestamp: new Date().toISOString(),
            },
            config,
          );
        }

        return {
          success: true,
          data: `部门创建成功：\n${formatDepartment(result.rows[0])}`,
        };

      case "update":
        if (!params.id) {
          throw new Error("更新部门需要提供 id");
        }

        const updates: string[] = [];
        const updateParams: any[] = [];
        let paramIndex = 1;

        if (params.name !== undefined) {
          updates.push(`name = $${paramIndex++}`);
          updateParams.push(params.name);
        }
        if (params.code !== undefined) {
          updates.push(`code = $${paramIndex++}`);
          updateParams.push(params.code);
        }
        if (params.description !== undefined) {
          updates.push(`description = $${paramIndex++}`);
          updateParams.push(params.description);
        }
        if (params.parent_id !== undefined) {
          updates.push(`parent_id = $${paramIndex++}`);
          updateParams.push(params.parent_id);
        }

        if (updates.length === 0) {
          throw new Error("至少需要提供一个要更新的字段");
        }

        updateParams.push(params.id);
        sql = `UPDATE departments SET ${updates.join(
          ", ",
        )} WHERE id = $${paramIndex} RETURNING *`;
        result = await pool.query(sql, updateParams);

        if (config) {
          await dispatchCustomEvent(
            "sql_query",
            {
              sql,
              params: updateParams,
              tool: "db_departments",
              timestamp: new Date().toISOString(),
            },
            config,
          );
        }

        if (result.rows.length === 0) {
          return {
            success: false,
            error: `未找到 ID 为 ${params.id} 的部门`,
          };
        }

        return {
          success: true,
          data: `部门更新成功：\n${formatDepartment(result.rows[0])}`,
        };

      case "delete":
        if (!params.id) {
          throw new Error("删除部门需要提供 id");
        }
        sql = "DELETE FROM departments WHERE id = $1 RETURNING *";
        sqlParams = [params.id];
        result = await pool.query(sql, sqlParams);

        if (config) {
          await dispatchCustomEvent(
            "sql_query",
            {
              sql,
              params: sqlParams,
              tool: "db_departments",
              timestamp: new Date().toISOString(),
            },
            config,
          );
        }

        if (result.rows.length === 0) {
          return {
            success: false,
            error: `未找到 ID 为 ${params.id} 的部门`,
          };
        }

        return {
          success: true,
          data: `部门删除成功：${result.rows[0].name} (ID: ${result.rows[0].id})`,
        };

      case "query":
        if (!params.sql) {
          throw new Error("自定义查询需要提供 sql 参数");
        }

        // 安全检查：只允许 SELECT 语句
        const trimmedSql = params.sql.trim().toUpperCase();
        if (!trimmedSql.startsWith("SELECT")) {
          throw new Error("出于安全考虑，自定义查询只支持 SELECT 语句");
        }

        console.log(`[db-departments] 执行自定义 SQL: ${params.sql}`);
        result = await pool.query(params.sql);

        if (config) {
          await dispatchCustomEvent(
            "sql_query",
            {
              sql: params.sql,
              tool: "db_departments",
              timestamp: new Date().toISOString(),
            },
            config,
          );
        }

        return {
          success: true,
          data: formatQueryResult(result.rows),
        };

      default:
        throw new Error(`不支持的操作类型: ${action}`);
    }
  } catch (error: any) {
    console.error("[db-departments] 执行失败:", error);
    return {
      success: false,
      error: `执行失败: ${error.message}`,
    };
  } finally {
    await pool.end();
  }
}
