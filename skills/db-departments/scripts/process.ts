/**
 * 部门管理技能脚本
 * 调用 Rust db-tool 执行数据库操作
 */

import { exec } from "child_process";
import { promisify } from "util";
import * as path from "path";
import * as fs from "fs";

const execAsync = promisify(exec);

export interface DepartmentParams {
    action?: "list" | "get" | "create" | "update" | "delete" | "init";
    id?: number;
    name?: string;
    code?: string;
    description?: string;
    parent_id?: number;
    input?: any; // 兼容技能系统的通用输入
}

export interface DepartmentResult {
    success: boolean;
    data?: any;
    error?: string;
}

/**
 * 获取 db-tool 可执行文件路径
 */
function getDbToolPath(): string {
    // 优先从环境变量获取
    if (process.env.DB_TOOL_PATH) {
        return process.env.DB_TOOL_PATH;
    }

    const isWindows = process.platform === 'win32';
    const exeExt = isWindows ? '.exe' : '';
    const toolName = `db-tool${exeExt}`;

    const possiblePaths = [
        // 相对于当前脚本路径
        path.join(__dirname, "../../../tools/db-tool/target/release", toolName),
        // 相对于项目根目录
        path.join(process.cwd(), "tools/db-tool/target/release", toolName),
        path.join(process.cwd(), "../../tools/db-tool/target/release", toolName),
    ];

    for (const p of possiblePaths) {
        if (fs.existsSync(p)) {
            return p;
        }
    }

    // 回退方案：如果没找到，返回一个相对于项目根目录的路径
    return path.join(process.cwd(), "tools/db-tool/target/release", toolName);
}

/**
 * 构建 CLI 命令
 */
function buildCommand(params: DepartmentParams): string {
    const toolPath = getDbToolPath();
    let cmd = toolPath;

    const action = params.action || "list";

    switch (action) {
        case "init":
            cmd += " init";
            break;

        case "list":
            cmd += " departments list";
            break;

        case "get":
            if (!params.id) throw new Error("查询部门需要提供 id");
            cmd += ` departments get --id ${params.id}`;
            break;

        case "create":
            if (!params.name) throw new Error("创建部门需要提供 name");
            cmd += ` departments create --name "${params.name}"`;
            if (params.code) cmd += ` --code "${params.code}"`;
            if (params.description) cmd += ` --description "${params.description}"`;
            if (params.parent_id) cmd += ` --parent-id ${params.parent_id}`;
            break;

        case "update":
            if (!params.id) throw new Error("更新部门需要提供 id");
            cmd += ` departments update --id ${params.id}`;
            if (params.name) cmd += ` --name "${params.name}"`;
            if (params.code) cmd += ` --code "${params.code}"`;
            if (params.description) cmd += ` --description "${params.description}"`;
            if (params.parent_id) cmd += ` --parent-id ${params.parent_id}`;
            break;

        case "delete":
            if (!params.id) throw new Error("删除部门需要提供 id");
            cmd += ` departments delete --id ${params.id}`;
            break;

        default:
            // 默认执行 list
            cmd += " departments list";
    }

    return cmd;
}

import { dispatchCustomEvent } from "@langchain/core/callbacks/dispatch";
import type { RunnableConfig } from "@langchain/core/runnables";

/**
 * 格式化部门列表为简洁的表格形式
 */
function formatDepartmentList(departments: any[]): string {
    if (!departments || departments.length === 0) {
        return "暂无部门数据";
    }

    // 构建表格
    const header = "| ID | 部门名称 | 部门代码 | 上级部门ID | 描述 |";
    const separator = "|---|---|---|---|---|";
    const rows = departments.map(dept =>
        `| ${dept.id || '-'} | ${dept.name || '-'} | ${dept.code || '-'} | ${dept.parent_id || '-'} | ${dept.description || '-'} |`
    );

    return [
        `共找到 ${departments.length} 个部门：\n`,
        header,
        separator,
        ...rows
    ].join('\n');
}

/**
 * 格式化单个部门信息
 */
function formatDepartment(dept: any): string {
    return `部门信息：
- ID: ${dept.id}
- 名称: ${dept.name}
- 代码: ${dept.code || '无'}
- 上级部门ID: ${dept.parent_id || '无'}
- 描述: ${dept.description || '无'}`;
}

/**
 * 执行技能
 */
export async function execute(params: DepartmentParams, config?: RunnableConfig): Promise<DepartmentResult> {
    try {
        // 解析 input 参数（兼容技能系统）
        if (params.input && typeof params.input === 'object') {
            params = { ...params, ...params.input };
        }

        const command = buildCommand(params);
        const action = params.action || "list";

        // Log the exact command and tool path
        const toolPath = getDbToolPath();
        console.error("[db-departments] Resolved Tool Path:", toolPath);
        console.error("[db-departments] Tool Exists:", fs.existsSync(toolPath));
        console.log("[db-departments] 执行命令:", command);

        // 设置环境变量
        const env = {
            ...process.env,
            DATABASE_URL: process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/personnel_db"
        };

        const { stdout, stderr } = await execAsync(command, {
            env,
            timeout: 30000 // 30秒超时
        });

        if (stderr) {
            console.error("[db-departments] stderr:", stderr);

            // 尝试解析 SQL 并通过自定义事件发送
            if (config) {
                const lines = stderr.split('\n');
                const sqlLines = lines.filter(line => line.trim().startsWith('SQL:'));

                for (const sqlLine of sqlLines) {
                    const sql = sqlLine.replace('SQL:', '').trim();
                    await dispatchCustomEvent("sql_query", {
                        sql: sql,
                        tool: "db_departments",
                        timestamp: new Date().toISOString()
                    }, config);
                }
            }
        }

        console.log("[db-departments] 输出:", stdout);

        // 解析 JSON 输出 - 尝试提取 JSON（以防有干扰输出）
        let result;
        const trimmedStdout = stdout.trim();
        try {
            result = JSON.parse(trimmedStdout);
        } catch (e) {
            const jsonMatch = trimmedStdout.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                result = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error(`无法解析工具输出为 JSON: ${trimmedStdout}`);
            }
        }

        // 对于 list 操作，格式化输出为简洁表格
        if (action === "list" && result.success && result.data) {
            const formattedData = formatDepartmentList(result.data);
            return {
                success: true,
                data: formattedData
            };
        }

        // 对于 get 操作，格式化单个部门信息
        if (action === "get" && result.success && result.data) {
            const formattedData = formatDepartment(result.data);
            return {
                success: true,
                data: formattedData
            };
        }

        return result;
    } catch (error: any) {
        console.error("[db-departments] 错误:", error);
        return {
            success: false,
            error: `执行失败: ${error.message}`
        };
    }
}
