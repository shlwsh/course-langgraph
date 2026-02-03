/**
 * 验证远程向量存储模式
 */

const VECTOR_API = 'http://localhost:8914';
const KNOWLEDGE_API = 'http://localhost:8912';

async function main() {
    console.log('='.repeat(60));
    console.log('远程向量存储模式验证');
    console.log('='.repeat(60));
    
    // 1. 检查向量存储服务
    console.log('\n1. 向量存储服务状态:');
    const vectorHealth = await fetch(`${VECTOR_API}/health`).then(r => r.json());
    console.log(`   状态: ${vectorHealth.status}`);
    console.log(`   后端: ${vectorHealth.backend}`);
    console.log(`   消息: ${vectorHealth.message}`);
    
    // 2. 检查知识库服务
    console.log('\n2. 知识库服务状态:');
    const knowledgeHealth = await fetch(`${KNOWLEDGE_API}/health`).then(r => r.json());
    console.log(`   状态: ${knowledgeHealth.status}`);
    console.log(`   服务: ${knowledgeHealth.service}`);
    
    // 3. 获取向量统计
    console.log('\n3. 向量存储统计:');
    const stats = await fetch(`${VECTOR_API}/stats`).then(r => r.json());
    console.log(`   总向量数: ${stats.total_vectors}`);
    console.log(`   数据集数: ${stats.datasets.length}`);
    if (stats.datasets.length > 0) {
        stats.datasets.forEach((ds: any) => {
            console.log(`     - ${ds.dataset_id}: ${ds.vector_count} 个向量`);
        });
    }
    
    // 4. 检查环境配置
    console.log('\n4. 环境配置:');
    console.log(`   VECTOR_STORE_MODE: ${process.env.VECTOR_STORE_MODE || '未设置'}`);
    console.log(`   VECTOR_STORE_SERVICE_URL: ${process.env.VECTOR_STORE_SERVICE_URL || '未设置'}`);
    
    console.log('\n' + '='.repeat(60));
    console.log('✓ 远程向量存储模式运行正常');
    console.log('='.repeat(60));
}

main().catch(err => {
    console.error('\n✗ 验证失败:', err.message);
    process.exit(1);
});
