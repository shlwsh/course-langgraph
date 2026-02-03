/**
 * PostgreSQL 追踪器测试脚本
 * 测试追踪事件的写入和查询功能
 */

import { PostgresTracer } from "../src/tracing/postgres-tracer";
import { pool } from "../src/config/database";

async function testPostgresTracer() {
    console.log("🧪 开始测试 PostgreSQL 追踪器...\n");

    const tracer = new PostgresTracer({ batchSize: 3, flushInterval: 2000 });

    try {
        // 测试 1: 模拟 Graph 执行
        console.log("📝 测试 1: 模拟 Graph 执行");
        const runId = "test-run-" + Date.now();
        
        await tracer.handleChainStart(
            { id: ["test-graph"] },
            { query: "测试查询" },
            runId
        );

        // 模拟 LLM 调用
        const llmRunId = "test-llm-" + Date.now();
        await tracer.handleLLMStart(
            { id: ["openai", "gpt-4"] },
            ["你好，请回答问题"],
            llmRunId,
            runId
        );

        // 等待一下模拟处理时间
        await new Promise(resolve => setTimeout(resolve, 100));

        await tracer.handleLLMEnd(
            {
                generations: [[{ text: "这是测试回复" }]],
                llmOutput: {
                    tokenUsage: {
                        promptTokens: 10,
                        completionTokens: 20,
                        totalTokens: 30,
                    },
                },
            },
            llmRunId
        );

        // 模拟 Tool 调用
        const toolRunId = "test-tool-" + Date.now();
        await tracer.handleToolStart(
            { id: ["search-tool"] },
            "搜索关键词",
            toolRunId,
            runId
        );

        await new Promise(resolve => setTimeout(resolve, 50));

        await tracer.handleToolEnd("搜索结果", toolRunId);

        // Graph 结束
        await tracer.handleChainEnd(
            { answer: "最终答案" },
            runId
        );

        console.log("✅ 测试 1 完成：已记录 6 个追踪事件\n");

        // 等待批量刷新（确保所有事件都已写入）
        console.log("⏳ 等待批量刷新到数据库...");
        await new Promise(resolve => setTimeout(resolve, 6000));

        // 测试 2: 查询追踪事件（包括子事件）
        console.log("\n📊 测试 2: 查询追踪事件");
        const result = await pool.query(
            `SELECT * FROM trace_events 
             WHERE run_id = $1 OR parent_run_id = $1 
             ORDER BY timestamp`,
            [runId]
        );

        console.log(`✅ 查询到 ${result.rows.length} 条追踪事件:`);
        result.rows.forEach((row, index) => {
            console.log(`  ${index + 1}. [${row.type}] ${row.name || "N/A"} - ${row.duration || 0}ms`);
        });

        // 测试 3: 验证数据完整性
        console.log("\n🔍 测试 3: 验证数据完整性");
        const expectedTypes = ["graph_start", "llm_start", "llm_end", "tool_start", "tool_end", "graph_end"];
        const actualTypes = result.rows.map(r => r.type);
        
        const allMatch = expectedTypes.every(type => actualTypes.includes(type));
        if (allMatch) {
            console.log("✅ 所有事件类型都已记录");
        } else {
            console.log("❌ 事件类型不完整");
            console.log("  期望:", expectedTypes);
            console.log("  实际:", actualTypes);
        }

        // 测试 4: 验证 Token 统计
        console.log("\n📈 测试 4: 验证 Token 统计");
        const llmEndEvent = result.rows.find(r => r.type === "llm_end");
        if (llmEndEvent && llmEndEvent.token_usage) {
            console.log("✅ Token 使用量已记录:");
            console.log(`  - Prompt Tokens: ${llmEndEvent.token_usage.promptTokens}`);
            console.log(`  - Completion Tokens: ${llmEndEvent.token_usage.completionTokens}`);
            console.log(`  - Total Tokens: ${llmEndEvent.token_usage.totalTokens}`);
        } else {
            console.log("❌ Token 使用量未记录");
        }

        // 测试 5: 测试错误处理
        console.log("\n⚠️ 测试 5: 测试错误处理");
        const errorRunId = "test-error-" + Date.now();
        await tracer.handleChainStart(
            { id: ["error-graph"] },
            { query: "错误测试" },
            errorRunId
        );
        await tracer.handleChainError(new Error("模拟错误"), errorRunId);

        // 等待刷新
        await new Promise(resolve => setTimeout(resolve, 3000));

        const errorResult = await pool.query(
            "SELECT * FROM trace_events WHERE run_id = $1 AND type = 'error'",
            [errorRunId]
        );

        if (errorResult.rows.length > 0) {
            console.log("✅ 错误事件已记录:");
            console.log(`  - 错误信息: ${errorResult.rows[0].error}`);
        } else {
            console.log("❌ 错误事件未记录");
        }

        // 关闭追踪器
        await tracer.shutdown();
        console.log("\n✅ PostgreSQL 追踪器测试完成！");

    } catch (error: any) {
        console.error("\n❌ 测试失败:", error.message);
        throw error;
    } finally {
        await pool.end();
    }
}

// 运行测试
testPostgresTracer().catch(err => {
    console.error("测试执行失败:", err);
    process.exit(1);
});
