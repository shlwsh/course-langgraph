/**
 * Ollama 模型测试脚本
 * 测试嵌入模型和 Reranker 模型是否正常工作
 * 
 * 使用方法:
 * bun run packages/agent-service/scripts/test-ollama.ts
 */

import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '.env') });

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'bge-m3';
const RERANKER_MODEL = process.env.RERANKER_MODEL || 'qbu';

async function testOllamaConnection() {
    console.log('\n🔍 测试 Ollama 连接...');
    console.log(`   URL: ${OLLAMA_BASE_URL}`);
    
    try {
        const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        console.log('✅ Ollama 服务正常');
        console.log(`   已安装模型数量: ${data.models?.length || 0}`);
        
        if (data.models && data.models.length > 0) {
            console.log('\n   已安装的模型:');
            data.models.forEach((model: any) => {
                console.log(`   - ${model.name} (${formatBytes(model.size)})`);
            });
        }
        
        return data.models || [];
    } catch (error: any) {
        console.error('❌ Ollama 服务连接失败:', error.message);
        console.error('   请确保 Ollama 服务正在运行: ollama serve');
        throw error;
    }
}

async function testEmbeddingModel(modelName: string) {
    console.log(`\n🔍 测试嵌入模型: ${modelName}`);
    
    const testText = '这是一个测试文本';
    
    try {
        const startTime = Date.now();
        const response = await fetch(`${OLLAMA_BASE_URL}/api/embeddings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modelName,
                prompt: testText
            })
        });
        
        if (!response.ok) {
            const error = await response.text();
            throw new Error(`HTTP ${response.status}: ${error}`);
        }
        
        const data = await response.json();
        const duration = Date.now() - startTime;
        
        if (data.embedding && Array.isArray(data.embedding)) {
            console.log('✅ 嵌入模型正常');
            console.log(`   向量维度: ${data.embedding.length}`);
            console.log(`   处理时间: ${duration}ms`);
            console.log(`   示例向量: [${data.embedding.slice(0, 5).map((v: number) => v.toFixed(4)).join(', ')}...]`);
            return true;
        } else {
            throw new Error('返回数据格式错误');
        }
    } catch (error: any) {
        console.error('❌ 嵌入模型测试失败:', error.message);
        
        // 尝试其他可能的模型名称
        const alternatives = [
            'bge-m3:f16',
            'bge-m3:latest',
            'qllama/bge-m3:f16',
            'qllama/bge-m3:latest'
        ];
        
        console.log('\n   💡 尝试以下模型名称:');
        for (const alt of alternatives) {
            console.log(`      - ${alt}`);
        }
        
        return false;
    }
}

async function testRerankerModel(modelName: string) {
    console.log(`\n🔍 测试 Reranker 模型: ${modelName}`);
    
    const query = '人工智能的应用';
    const documents = [
        '人工智能在医疗领域有广泛应用',
        '机器学习是人工智能的重要分支',
        '今天天气很好'
    ];
    
    try {
        const startTime = Date.now();
        
        // Ollama 的 reranker 使用 embeddings API
        const queryResponse = await fetch(`${OLLAMA_BASE_URL}/api/embeddings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modelName,
                prompt: query
            })
        });
        
        if (!queryResponse.ok) {
            const error = await queryResponse.text();
            throw new Error(`HTTP ${queryResponse.status}: ${error}`);
        }
        
        const queryData = await queryResponse.json();
        const duration = Date.now() - startTime;
        
        if (queryData.embedding && Array.isArray(queryData.embedding)) {
            console.log('✅ Reranker 模型正常');
            console.log(`   向量维度: ${queryData.embedding.length}`);
            console.log(`   处理时间: ${duration}ms`);
            return true;
        } else {
            throw new Error('返回数据格式错误');
        }
    } catch (error: any) {
        console.error('❌ Reranker 模型测试失败:', error.message);
        
        // 尝试其他可能的模型名称
        const alternatives = [
            'bge-reranker-v2-m3',
            'bge-reranker-v2-m3:latest',
            'qllama/bge-reranker-v2-m3:latest',
            'qllama/bge-reranker-v2-m3'
        ];
        
        console.log('\n   💡 尝试以下模型名称:');
        for (const alt of alternatives) {
            console.log(`      - ${alt}`);
        }
        
        return false;
    }
}

async function suggestConfiguration(models: any[]) {
    console.log('\n📝 建议的配置:');
    console.log('='.repeat(60));
    
    // 查找嵌入模型
    const embeddingModels = models.filter(m => 
        m.name.includes('bge-m3') || m.name.includes('embedding')
    );
    
    // 查找 reranker 模型
    const rerankerModels = models.filter(m => 
        m.name.includes('reranker')
    );
    
    console.log('\n# 在 .env 文件中设置:\n');
    
    if (embeddingModels.length > 0) {
        console.log('# 嵌入模型配置');
        console.log('EMBEDDING_PROVIDER=ollama');
        console.log(`EMBEDDING_MODEL=${embeddingModels[0].name}`);
        console.log('OLLAMA_BASE_URL=http://localhost:11434');
        console.log('ENABLE_VECTOR_SEARCH=true');
    } else {
        console.log('# ⚠️  未找到嵌入模型，建议安装:');
        console.log('# ollama pull bge-m3');
        console.log('ENABLE_VECTOR_SEARCH=false');
    }
    
    console.log('');
    
    if (rerankerModels.length > 0) {
        console.log('# Reranker 配置');
        console.log('ENABLE_RERANKER=true');
        console.log(`RERANKER_MODEL=${rerankerModels[0].name}`);
        console.log('RERANKER_TOP_K=10');
    } else {
        console.log('# ⚠️  未找到 Reranker 模型，建议安装:');
        console.log('# ollama pull bge-reranker-v2-m3');
        console.log('ENABLE_RERANKER=false');
    }
    
    console.log('\n' + '='.repeat(60));
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

async function main() {
    console.log('🚀 Ollama 模型测试');
    console.log('='.repeat(60));
    
    try {
        // 1. 测试连接
        const models = await testOllamaConnection();
        
        // 2. 测试嵌入模型
        const embeddingOk = await testEmbeddingModel(EMBEDDING_MODEL);
        
        // 3. 测试 Reranker 模型
        const rerankerOk = await testRerankerModel(RERANKER_MODEL);
        
        // 4. 建议配置
        await suggestConfiguration(models);
        
        // 5. 总结
        console.log('\n📊 测试总结:');
        console.log('='.repeat(60));
        console.log(`✅ Ollama 服务: 正常`);
        console.log(`${embeddingOk ? '✅' : '❌'} 嵌入模型 (${EMBEDDING_MODEL}): ${embeddingOk ? '正常' : '失败'}`);
        console.log(`${rerankerOk ? '✅' : '❌'} Reranker 模型 (${RERANKER_MODEL}): ${rerankerOk ? '正常' : '失败'}`);
        
        if (!embeddingOk || !rerankerOk) {
            console.log('\n⚠️  部分模型测试失败，请检查模型名称配置');
            console.log('   运行 "ollama list" 查看已安装的模型');
            console.log('   根据上面的建议更新 .env 配置');
        } else {
            console.log('\n🎉 所有模型测试通过！');
        }
        
    } catch (error: any) {
        console.error('\n❌ 测试失败:', error.message);
        process.exit(1);
    }
}

main().catch(console.error);
