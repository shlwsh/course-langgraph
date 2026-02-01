/**
 * 测试流式搜索功能
 * 
 * 使用方法:
 * bun run packages/api/test-stream-search.ts
 */

const API_BASE = 'http://localhost:3000';

async function testStreamSearch() {
    console.log('🔍 开始测试流式搜索...\n');

    const searchQuery = {
        query: '人工智能',
        datasetIds: [], // 留空将搜索所有知识库
        options: {
            searchMode: 'hybrid',
            limit: 10
        },
        preprocessConfig: {
            enableNormalization: true,
            enableExpansion: true,
            enableEntityRecognition: true
        }
    };

    console.log('📝 搜索参数:', JSON.stringify(searchQuery, null, 2));
    console.log('\n' + '='.repeat(80) + '\n');

    try {
        const response = await fetch(`${API_BASE}/api/search/stream`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(searchQuery)
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const reader = response.body?.getReader();
        if (!reader) {
            throw new Error('无法获取响应流');
        }

        const decoder = new TextDecoder();
        let buffer = '';
        let eventCount = 0;

        while (true) {
            const { done, value } = await reader.read();

            if (done) {
                console.log('\n✅ 流式搜索完成');
                break;
            }

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
                if (!line.trim() || line.startsWith(':')) continue;

                if (line.startsWith('event:')) {
                    const eventType = line.substring(6).trim();
                    continue;
                }

                if (line.startsWith('data:')) {
                    try {
                        const data = JSON.parse(line.substring(5).trim());
                        eventCount++;
                        handleEvent(data);
                    } catch (e) {
                        console.error('❌ 解析事件失败:', e);
                    }
                }
            }
        }

        console.log(`\n📊 总共接收到 ${eventCount} 个事件`);

    } catch (error: any) {
        console.error('❌ 测试失败:', error.message);
        process.exit(1);
    }
}

function handleEvent(data: any) {
    const { stage, status, message, details, method, count, results, error } = data;

    // 处理阶段事件
    if (stage) {
        const statusIcon = getStatusIcon(status);
        console.log(`\n${statusIcon} [${stage.toUpperCase()}] ${message}`);

        if (details) {
            if (stage === 'preprocessing') {
                console.log(`   原始查询: ${details.original}`);
                console.log(`   标准化: ${details.normalized}`);
                if (details.expansions?.length) {
                    console.log(`   扩展查询: ${details.expansions.join(', ')}`);
                }
                if (details.entities?.length) {
                    console.log(`   实体识别: ${details.entities.map((e: any) => `${e.text}(${e.type})`).join(', ')}`);
                }
                if (details.processingTime !== undefined) {
                    console.log(`   耗时: ${details.processingTime}ms`);
                }
            } else if (stage === 'recall') {
                if (details.counts) {
                    console.log(`   关键词: ${details.counts.keyword} 条`);
                    console.log(`   PageIndex: ${details.counts.pageindex} 条`);
                    console.log(`   向量: ${details.counts.vector} 条`);
                    console.log(`   扩展: ${details.counts.expanded} 条`);
                }
                if (details.totalTime !== undefined) {
                    console.log(`   耗时: ${details.totalTime}ms`);
                }
            } else if (stage === 'merge') {
                if (details.mergedCount !== undefined) {
                    console.log(`   合并结果: ${details.mergedCount} 条`);
                }
                if (details.topScore !== undefined) {
                    console.log(`   最高分: ${details.topScore.toFixed(3)}`);
                }
                if (details.mergeTime !== undefined) {
                    console.log(`   耗时: ${details.mergeTime}ms`);
                }
            } else if (stage === 'rerank') {
                if (details.candidateCount !== undefined) {
                    console.log(`   候选数: ${details.candidateCount}`);
                }
                if (details.finalCount !== undefined) {
                    console.log(`   精排结果: ${details.finalCount} 条`);
                }
                if (details.rerankTime !== undefined) {
                    console.log(`   耗时: ${details.rerankTime}ms`);
                }
            } else if (stage === 'filter') {
                if (details.total !== undefined) {
                    console.log(`   总结果: ${details.total} 条`);
                }
                if (details.returned !== undefined) {
                    console.log(`   返回: ${details.returned} 条`);
                }
            }
        }
    }

    // 处理召回方法事件
    if (method) {
        const statusIcon = getStatusIcon(status);
        const methodLabel = getMethodLabel(method);
        const countStr = count !== undefined ? ` (${count} 条)` : '';
        console.log(`   ${statusIcon} ${methodLabel}${countStr}`);
    }

    // 处理权重配置
    if (data.weights) {
        console.log(`   权重配置:`);
        console.log(`     - 向量: ${(data.weights.vectorWeight * 100).toFixed(0)}%`);
        console.log(`     - 关键词: ${(data.weights.keywordWeight * 100).toFixed(0)}%`);
        console.log(`     - PageIndex: ${(data.weights.pageIndexWeight * 100).toFixed(0)}%`);
    }

    // 处理最终结果
    if (results) {
        console.log(`\n📄 搜索结果 (${results.length} 条):`);
        results.slice(0, 3).forEach((result: any, index: number) => {
            console.log(`\n   ${index + 1}. ${result.metadata?.filename || '未知文件'}`);
            console.log(`      相似度: ${(result.score * 100).toFixed(1)}%`);
            console.log(`      内容: ${result.content.substring(0, 100)}...`);
            if (result.metadata?.relevanceFactors) {
                const factors = result.metadata.relevanceFactors;
                const factorStrs = [];
                if (factors.vectorScore) factorStrs.push(`向量:${factors.vectorScore.toFixed(3)}`);
                if (factors.keywordScore) factorStrs.push(`关键词:${factors.keywordScore.toFixed(3)}`);
                if (factors.pageIndexScore) factorStrs.push(`PageIndex:${factors.pageIndexScore.toFixed(3)}`);
                if (factorStrs.length > 0) {
                    console.log(`      因子: ${factorStrs.join(', ')}`);
                }
            }
        });
        if (results.length > 3) {
            console.log(`\n   ... 还有 ${results.length - 3} 条结果`);
        }
    }

    // 处理搜索完成
    if (data.searchTime !== undefined) {
        console.log(`\n⏱️  总耗时: ${data.searchTime}ms`);
        console.log(`📊 总结果数: ${data.totalResults}`);
        console.log(`📦 返回结果: ${data.returnedResults}`);
    }

    // 处理错误
    if (error) {
        console.error(`\n❌ 错误: ${error}`);
    }
}

function getStatusIcon(status: string): string {
    switch (status) {
        case 'start':
            return '🔄';
        case 'complete':
            return '✅';
        case 'warning':
            return '⚠️';
        case 'skipped':
            return '⏭️';
        default:
            return '📍';
    }
}

function getMethodLabel(method: string): string {
    const labels: Record<string, string> = {
        keyword: '关键词搜索',
        pageindex: 'PageIndex 推理',
        vector: '向量相似度',
        expanded: '扩展查询'
    };
    return labels[method] || method;
}

// 运行测试
testStreamSearch().catch(console.error);
