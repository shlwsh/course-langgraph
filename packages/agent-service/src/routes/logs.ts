/**
 * 追踪日志查询接口
 * 提供追踪事件的查询、过滤和统计功能
 */

import { Hono } from "hono";
import { pool } from "../config/database";
import { logger } from "../config";

const app = new Hono();

/**
 * GET /logs/traces
 * 查询追踪事件列表（支持分页和过滤）
 */
app.get("/traces", async (c) => {
    try {
        const {
            run_id,
            type,
            start_time,
            end_time,
            page = "1",
            page_size = "20",
        } = c.req.query();

        // 构建查询条件
        const conditions: string[] = [];
        const params: any[] = [];
        let paramIndex = 1;

        if (run_id) {
            conditions.push(`(run_id = $${paramIndex} OR parent_run_id = $${paramIndex})`);
            params.push(run_id);
            paramIndex++;
        }

        if (type) {
            conditions.push(`type = $${paramIndex}`);
            params.push(type);
            paramIndex++;
        }

        if (start_time) {
            conditions.push(`timestamp >= $${paramIndex}`);
            params.push(start_time);
            paramIndex++;
        }

        if (end_time) {
            conditions.push(`timestamp <= $${paramIndex}`);
            params.push(end_time);
            paramIndex++;
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        // 计算总数
        const countResult = await pool.query(
            `SELECT COUNT(*) as total FROM trace_events ${whereClause}`,
            params
        );
        const total = parseInt(countResult.rows[0].total);

        // 分页查询
        const pageNum = parseInt(page);
        const pageSizeNum = parseInt(page_size);
        const offset = (pageNum - 1) * pageSizeNum;

        params.push(pageSizeNum, offset);
        const dataResult = await pool.query(
            `SELECT * FROM trace_events 
             ${whereClause}
             ORDER BY timestamp DESC
             LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
            params
        );

        return c.json({
            success: true,
            data: {
                items: dataResult.rows,
                pagination: {
                    page: pageNum,
                    page_size: pageSizeNum,
                    total,
                    total_pages: Math.ceil(total / pageSizeNum),
                },
            },
        });
    } catch (error: any) {
        logger.error("查询追踪事件失败", { error: error.message });
        return c.json(
            {
                success: false,
                error: error.message,
            },
            500
        );
    }
});

/**
 * GET /logs/traces/:run_id
 * 获取指定 run_id 的完整追踪树
 */
app.get("/traces/:run_id", async (c) => {
    try {
        const runId = c.req.param("run_id");

        // 查询该 run_id 及其所有子事件
        const result = await pool.query(
            `SELECT * FROM trace_events 
             WHERE run_id = $1 OR parent_run_id = $1
             ORDER BY timestamp`,
            [runId]
        );

        if (result.rows.length === 0) {
            return c.json(
                {
                    success: false,
                    error: "未找到追踪记录",
                },
                404
            );
        }

        return c.json({
            success: true,
            data: {
                run_id: runId,
                events: result.rows,
            },
        });
    } catch (error: any) {
        logger.error("查询追踪详情失败", { error: error.message });
        return c.json(
            {
                success: false,
                error: error.message,
            },
            500
        );
    }
});

/**
 * GET /logs/stats
 * 获取追踪统计信息
 */
app.get("/stats", async (c) => {
    try {
        const { start_time, end_time } = c.req.query();

        // 构建时间范围条件
        const conditions: string[] = [];
        const params: any[] = [];
        let paramIndex = 1;

        if (start_time) {
            conditions.push(`timestamp >= $${paramIndex}`);
            params.push(start_time);
            paramIndex++;
        }

        if (end_time) {
            conditions.push(`timestamp <= $${paramIndex}`);
            params.push(end_time);
            paramIndex++;
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        // 统计总运行次数（graph_start 事件数）
        const totalRunsResult = await pool.query(
            `SELECT COUNT(*) as count FROM trace_events 
             ${whereClause} ${whereClause ? "AND" : "WHERE"} type = 'graph_start'`,
            params
        );

        // 统计总 Token 使用量
        const totalTokensResult = await pool.query(
            `SELECT 
                SUM((token_usage->>'totalTokens')::int) as total_tokens
             FROM trace_events 
             ${whereClause} ${whereClause ? "AND" : "WHERE"} token_usage IS NOT NULL`,
            params
        );

        // 统计错误次数
        const totalErrorsResult = await pool.query(
            `SELECT COUNT(*) as count FROM trace_events 
             ${whereClause} ${whereClause ? "AND" : "WHERE"} type = 'error'`,
            params
        );

        // 统计平均延迟（graph_end 事件的平均 duration）
        const avgLatencyResult = await pool.query(
            `SELECT AVG(duration) as avg_latency FROM trace_events 
             ${whereClause} ${whereClause ? "AND" : "WHERE"} type = 'graph_end' AND duration IS NOT NULL`,
            params
        );

        // 按事件类型统计
        const typeStatsResult = await pool.query(
            `SELECT type, COUNT(*) as count FROM trace_events 
             ${whereClause}
             GROUP BY type
             ORDER BY count DESC`,
            params
        );

        return c.json({
            success: true,
            data: {
                total_runs: parseInt(totalRunsResult.rows[0].count),
                total_tokens: parseInt(totalTokensResult.rows[0].total_tokens || "0"),
                total_errors: parseInt(totalErrorsResult.rows[0].count),
                avg_latency: parseFloat(avgLatencyResult.rows[0].avg_latency || "0"),
                type_stats: typeStatsResult.rows,
            },
        });
    } catch (error: any) {
        logger.error("查询追踪统计失败", { error: error.message });
        return c.json(
            {
                success: false,
                error: error.message,
            },
            500
        );
    }
});

/**
 * GET /logs/token-usage
 * 获取 Token 使用统计
 */
app.get("/token-usage", async (c) => {
    try {
        const { start_time, end_time } = c.req.query();

        // 构建时间范围条件
        const conditions: string[] = ["token_usage IS NOT NULL"];
        const params: any[] = [];
        let paramIndex = 1;

        if (start_time) {
            conditions.push(`timestamp >= $${paramIndex}`);
            params.push(start_time);
            paramIndex++;
        }

        if (end_time) {
            conditions.push(`timestamp <= $${paramIndex}`);
            params.push(end_time);
            paramIndex++;
        }

        const whereClause = `WHERE ${conditions.join(" AND ")}`;

        // 总 Token 使用量
        const totalResult = await pool.query(
            `SELECT 
                SUM((token_usage->>'promptTokens')::int) as prompt_tokens,
                SUM((token_usage->>'completionTokens')::int) as completion_tokens,
                SUM((token_usage->>'totalTokens')::int) as total_tokens
             FROM trace_events ${whereClause}`,
            params
        );

        // 按模型统计（从 name 字段提取）
        const byModelResult = await pool.query(
            `SELECT 
                name as model,
                SUM((token_usage->>'promptTokens')::int) as prompt_tokens,
                SUM((token_usage->>'completionTokens')::int) as completion_tokens,
                SUM((token_usage->>'totalTokens')::int) as total_tokens
             FROM trace_events ${whereClause}
             GROUP BY name
             ORDER BY total_tokens DESC`,
            params
        );

        // 按日期统计（最近 7 天）
        const dailyTrendResult = await pool.query(
            `SELECT 
                DATE(timestamp) as date,
                SUM((token_usage->>'totalTokens')::int) as tokens
             FROM trace_events ${whereClause}
             GROUP BY DATE(timestamp)
             ORDER BY date DESC
             LIMIT 7`,
            params
        );

        return c.json({
            success: true,
            data: {
                total: {
                    promptTokens: parseInt(totalResult.rows[0].prompt_tokens || "0"),
                    completionTokens: parseInt(totalResult.rows[0].completion_tokens || "0"),
                    totalTokens: parseInt(totalResult.rows[0].total_tokens || "0"),
                },
                by_model: byModelResult.rows.map((row) => ({
                    model: row.model,
                    promptTokens: parseInt(row.prompt_tokens || "0"),
                    completionTokens: parseInt(row.completion_tokens || "0"),
                    totalTokens: parseInt(row.total_tokens || "0"),
                })),
                daily_trend: dailyTrendResult.rows.map((row) => ({
                    date: row.date,
                    tokens: parseInt(row.tokens || "0"),
                })),
            },
        });
    } catch (error: any) {
        logger.error("查询 Token 使用统计失败", { error: error.message });
        return c.json(
            {
                success: false,
                error: error.message,
            },
            500
        );
    }
});

/**
 * DELETE /logs/traces
 * 清理过期的追踪日志
 */
app.delete("/traces", async (c) => {
    try {
        const { days = "30" } = c.req.query();
        const daysNum = parseInt(days);

        const result = await pool.query(
            `DELETE FROM trace_events 
             WHERE timestamp < NOW() - INTERVAL '${daysNum} days'
             RETURNING id`,
        );

        logger.info(`清理了 ${result.rowCount} 条过期追踪日志`, { days: daysNum });

        return c.json({
            success: true,
            data: {
                deleted_count: result.rowCount,
            },
        });
    } catch (error: any) {
        logger.error("清理追踪日志失败", { error: error.message });
        return c.json(
            {
                success: false,
                error: error.message,
            },
            500
        );
    }
});

export default app;
