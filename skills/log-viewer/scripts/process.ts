/**
 * 日志查看技能脚本
 * 读取项目日志文件的最后 N 行
 */

import * as fs from "fs";
import * as path from "path";

export interface LogViewerParams {
    lines?: number;
}

export interface LogViewerResult {
    success: boolean;
    logs?: string[];
    count?: number;
    path?: string;
    error?: string;
}

/**
 * 执行日志读取
 */
export async function execute(params: LogViewerParams): Promise<LogViewerResult> {
    try {
        const linesToRead = params.lines || 10;

        // 日志文件路径（相对于 skills 目录）
        const logFilePath = path.join(process.cwd(), "logs", "app.log");

        // 检查文件是否存在
        if (!fs.existsSync(logFilePath)) {
            return {
                success: false,
                error: "日志文件不存在。请确保服务已启动并产生了日志。"
            };
        }

        // 读取日志文件
        const content = fs.readFileSync(logFilePath, "utf-8");
        const allLines = content.trim().split("\n");
        const lastLines = allLines.slice(-linesToRead);

        return {
            success: true,
            logs: lastLines,
            count: lastLines.length,
            path: logFilePath
        };
    } catch (error: any) {
        return {
            success: false,
            error: `读取日志失败: ${error.message}`
        };
    }
}
