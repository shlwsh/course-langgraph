/**
 * 追踪日志 API 测试脚本
 * 测试日志查询、过滤和统计接口
 */

const BASE_URL = "http://localhost:8910/api/logs";

async function testLogsAPI() {
    console.log("🧪 开始测试追踪日志 API...\n");

    try {
        // 测试 1: 查询追踪事件列表
        console.log("📝 测试 1: 查询追踪事件列表");
        const listResponse = await fetch(`${BASE_URL}/traces?page=1&page_size=10`);
        const listData = await listResponse.json();
        
        if (listData.success) {
            console.log(`✅ 查询成功，共 ${listData.data.pagination.total} 条记录`);
            console.log(`   当前页: ${listData.data.pagination.page}/${listData.data.pagination.total_pages}`);
            console.log(`   前 3 条记录:`);
            listData.data.items.slice(0, 3).forEach((item: any, index: number) => {
                console.log(`   ${index + 1}. [${item.type}] ${item.name || "N/A"} - ${item.run_id.substring(0, 20)}...`);
            });
        } else {
            console.log("❌ 查询失败:", listData.error);
        }

        // 测试 2: 按类型过滤
        console.log("\n📝 测试 2: 按类型过滤（llm_start）");
        const filterResponse = await fetch(`${BASE_URL}/traces?type=llm_start&page_size=5`);
        const filterData = await filterResponse.json();
        
        if (filterData.success) {
            console.log(`✅ 查询成功，共 ${filterData.data.pagination.total} 条 llm_start 事件`);
        } else {
            console.log("❌ 查询失败:", filterData.error);
        }

        // 测试 3: 查询指定 run_id 的追踪树
        if (listData.success && listData.data.items.length > 0) {
            const firstRunId = listData.data.items[0].run_id;
            console.log(`\n📝 测试 3: 查询追踪树 (run_id: ${firstRunId.substring(0, 30)}...)`);
            
            const treeResponse = await fetch(`${BASE_URL}/traces/${firstRunId}`);
            const treeData = await treeResponse.json();
            
            if (treeData.success) {
                console.log(`✅ 查询成功，共 ${treeData.data.events.length} 个事件`);
                console.log("   事件流程:");
                treeData.data.events.forEach((event: any, index: number) => {
                    const indent = event.parent_run_id ? "    " : "  ";
                    console.log(`${indent}${index + 1}. [${event.type}] ${event.name || "N/A"}`);
                });
            } else {
                console.log("❌ 查询失败:", treeData.error);
            }
        }

        // 测试 4: 查询统计信息
        console.log("\n📝 测试 4: 查询统计信息");
        const statsResponse = await fetch(`${BASE_URL}/stats`);
        const statsData = await statsResponse.json();
        
        if (statsData.success) {
            console.log("✅ 统计信息:");
            console.log(`   总运行次数: ${statsData.data.total_runs}`);
            console.log(`   总 Token 使用: ${statsData.data.total_tokens}`);
            console.log(`   总错误次数: ${statsData.data.total_errors}`);
            console.log(`   平均延迟: ${statsData.data.avg_latency.toFixed(2)}ms`);
            console.log("   事件类型分布:");
            statsData.data.type_stats.forEach((stat: any) => {
                console.log(`     - ${stat.type}: ${stat.count}`);
            });
        } else {
            console.log("❌ 查询失败:", statsData.error);
        }

        // 测试 5: 查询 Token 使用统计
        console.log("\n📝 测试 5: 查询 Token 使用统计");
        const tokenResponse = await fetch(`${BASE_URL}/token-usage`);
        const tokenData = await tokenResponse.json();
        
        if (tokenData.success) {
            console.log("✅ Token 使用统计:");
            console.log(`   总 Prompt Tokens: ${tokenData.data.total.promptTokens}`);
            console.log(`   总 Completion Tokens: ${tokenData.data.total.completionTokens}`);
            console.log(`   总 Tokens: ${tokenData.data.total.totalTokens}`);
            
            if (tokenData.data.by_model.length > 0) {
                console.log("   按模型统计:");
                tokenData.data.by_model.slice(0, 3).forEach((model: any) => {
                    console.log(`     - ${model.model}: ${model.totalTokens} tokens`);
                });
            }
            
            if (tokenData.data.daily_trend.length > 0) {
                console.log("   最近趋势:");
                tokenData.data.daily_trend.slice(0, 3).forEach((day: any) => {
                    console.log(`     - ${day.date}: ${day.tokens} tokens`);
                });
            }
        } else {
            console.log("❌ 查询失败:", tokenData.error);
        }

        console.log("\n✅ 追踪日志 API 测试完成！");

    } catch (error: any) {
        console.error("\n❌ 测试失败:", error.message);
        throw error;
    }
}

// 运行测试
testLogsAPI().catch(err => {
    console.error("测试执行失败:", err);
    process.exit(1);
});
