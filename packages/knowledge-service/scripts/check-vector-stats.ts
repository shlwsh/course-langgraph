/**
 * 检查向量库统计信息
 */

const datasetId = process.argv[2] || '59da6e44-4cc7-4738-b79a-8075d60862fc';

async function checkVectorStats() {
    const { lanceDBVectorStore } = await import('../src/core/lancedb-vector-store');
    await lanceDBVectorStore.initialize();
    
    const stats = await lanceDBVectorStore.getStats(datasetId);
    console.log('向量库统计:', JSON.stringify(stats, null, 2));
    
    process.exit(0);
}

checkVectorStats();
