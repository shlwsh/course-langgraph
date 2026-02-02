/**
 * 系统健康检查服务
 * 在启动时验证所有模型和服务的连接状态
 */

import { exec } from 'child_process';
import * as path from 'path';
import { Client } from 'pg';
import { promisify } from 'util';
import { getEmbeddingService } from '../knowledge/embedding-service';
import { lanceDBVectorStore } from '../knowledge/lancedb-vector-store';
import { getRerankService } from '../knowledge/rerank-service';
import { dbConfig } from './database';
import { config, logger } from './index';
import { llm } from './model';

const execAsync = promisify(exec);

export interface HealthCheckResult {
    service: string;
    status: 'healthy' | 'unhealthy' | 'disabled';
    message: string;
    details?: Record<string, any>;
    error?: string;
    duration?: number;
}

export class HealthCheckService {
    private results: HealthCheckResult[] = [];
    private skipApiCheck: boolean = false;

    /**
     * 执行所有健康检查
     * @param options 检查选项
     */
    async checkAll(options?: { skipApiCheck?: boolean }): Promise<HealthCheckResult[]> {
        this.results = [];
        this.skipApiCheck = options?.skipApiCheck || false;

        logger.info('========================================');
        logger.info('开始系统健康检查');
        logger.info('========================================');

        await Promise.all([
            this.checkLLM(),
            this.checkEmbedding(),
            this.checkReranker(),
            this.checkVectorStore(),
            this.checkDatabase(),
            this.checkDbTool(),
            this.checkMcpPersonnel(),
            this.checkOllamaService(),
            this.skipApiCheck ? this.skipApiServiceCheck() : this.checkApiService(),
            this.checkWebService(),
        ]);

        this.printSummary();
        return this.results;
    }

    private async checkLLM(): Promise<void> {
        const startTime = Date.now();
        const serviceName = '大语言模型 (LLM)';
        try {
            logger.info(`检查 ${serviceName}...`, { model: config.DASHSCOPE_MODEL, baseUrl: config.DASHSCOPE_BASE_URL });
            const response = await llm.invoke('你好', { timeout: 10000 });
            const duration = Date.now() - startTime;
            if (response && response.content) {
                this.addResult({ service: serviceName, status: 'healthy', message: '连接正常', details: { model: config.DASHSCOPE_MODEL, baseUrl: config.DASHSCOPE_BASE_URL, responseLength: response.content.toString().length }, duration });
                logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
            } else {
                throw new Error('响应内容为空');
            }
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '连接失败', error: error.message, details: { model: config.DASHSCOPE_MODEL, baseUrl: config.DASHSCOPE_BASE_URL }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkEmbedding(): Promise<void> {
        const startTime = Date.now();
        const serviceName = '嵌入模型 (Embedding)';
        try {
            const embeddingService = getEmbeddingService();
            const info = embeddingService.getInfo();
            logger.info(`检查 ${serviceName}...`, { provider: info.provider, model: info.model, baseUrl: info.baseUrl });
            const result = await embeddingService.embedText('测试文本', { timeout: 15000, maxRetries: 1 });
            const duration = Date.now() - startTime;
            if (result && result.embedding && result.embedding.length > 0) {
                this.addResult({ service: serviceName, status: 'healthy', message: '连接正常', details: { provider: info.provider, model: info.model, baseUrl: info.baseUrl, dimensions: result.dimensions }, duration });
                logger.info(`✓ ${serviceName} 健康检查通过`, { dimensions: result.dimensions, duration: `${duration}ms` });
            } else {
                throw new Error('嵌入向量为空');
            }
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '连接失败', error: error.message, details: { provider: config.EMBEDDING_PROVIDER, model: config.EMBEDDING_MODEL }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkReranker(): Promise<void> {
        const startTime = Date.now();
        const serviceName = '重排序模型 (Reranker)';
        try {
            const rerankService = getRerankService();
            const info = rerankService.getInfo();
            if (!info.enabled) {
                this.addResult({ service: serviceName, status: 'disabled', message: '已禁用', details: info });
                logger.info(`○ ${serviceName} 已禁用`);
                return;
            }
            logger.info(`检查 ${serviceName}...`, { model: info.model, baseUrl: info.baseUrl });
            const testCandidates = [{
                documentId: 'test_doc',
                chunkId: 'test1',
                content: '这是一个测试文档',
                score: 0.8,
                metadata: {
                    filename: 'test.txt',
                    fileType: 'text/plain',
                    chunkIndex: 0,
                    documentMetadata: {},
                    relevanceFactors: { combinedScore: 0.8 }
                }
            }];
            const results = await rerankService.rerank('测试查询', testCandidates, 1);
            const duration = Date.now() - startTime;
            if (results && results.length > 0) {
                this.addResult({ service: serviceName, status: 'healthy', message: '连接正常', details: { model: info.model, baseUrl: info.baseUrl, topK: info.topK }, duration });
                logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
            } else {
                throw new Error('重排序结果为空');
            }
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '连接失败', error: error.message, details: { model: config.RERANKER_MODEL, baseUrl: config.OLLAMA_BASE_URL }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkVectorStore(): Promise<void> {
        const startTime = Date.now();
        const serviceName = '向量数据库 (LanceDB)';
        try {
            logger.info(`检查 ${serviceName}...`);
            await lanceDBVectorStore.initialize();
            const stats = await lanceDBVectorStore.getStats();
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'healthy', message: '连接正常', details: { totalVectors: stats.total, datasetCount: stats.byDataset ? Object.keys(stats.byDataset).length : 0 }, duration });
            logger.info(`✓ ${serviceName} 健康检查通过`, { totalVectors: stats.total, duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '连接失败', error: error.message, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkDatabase(): Promise<void> {
        const startTime = Date.now();
        const serviceName = 'PostgreSQL 数据库';
        let client: Client | null = null;
        try {
            logger.info(`检查 ${serviceName}...`);
            client = new Client({ host: dbConfig.host, port: dbConfig.port, database: dbConfig.database, user: dbConfig.user, password: dbConfig.password });
            await client.connect();
            const result = await client.query('SELECT version()');
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'healthy', message: '连接正常', details: { host: dbConfig.host, port: dbConfig.port, database: dbConfig.database, version: result.rows[0]?.version?.split(' ').slice(0, 2).join(' ') }, duration });
            logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '连接失败', error: error.message, details: { host: dbConfig.host, port: dbConfig.port, database: dbConfig.database }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        } finally {
            if (client) await client.end();
        }
    }

    private async checkDbTool(): Promise<void> {
        const startTime = Date.now();
        const serviceName = 'DB Tool 工具';
        if (!config.DB_TOOL_PATH) {
            this.addResult({ service: serviceName, status: 'disabled', message: '未配置', details: { note: '未设置 DB_TOOL_PATH 环境变量' } });
            logger.info(`○ ${serviceName} 未配置`);
            return;
        }
        try {
            logger.info(`检查 ${serviceName}...`, { path: config.DB_TOOL_PATH });
            const resolvedPath = path.resolve(config.DB_TOOL_PATH);
            const quotedPath = process.platform === 'win32' ? `"${resolvedPath}"` : resolvedPath;
            const command = `${quotedPath} check`;
            const { stdout } = await execAsync(command, { timeout: 10000 });
            const response = JSON.parse(stdout);
            const duration = Date.now() - startTime;
            if (response.success) {
                this.addResult({ service: serviceName, status: 'healthy', message: '工具正常', details: { path: config.DB_TOOL_PATH, version: response.data?.version || 'unknown' }, duration });
                logger.info(`✓ ${serviceName} 健康检查通过`, { version: response.data?.version, duration: `${duration}ms` });
            } else {
                throw new Error(response.error || '工具自检失败');
            }
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '工具异常', error: error.message, details: { path: config.DB_TOOL_PATH }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkMcpPersonnel(): Promise<void> {
        const startTime = Date.now();
        const serviceName = 'MCP Personnel 服务';
        if (!config.MCP_PERSONNEL_PATH && !config.MCP_PERSONNEL_URL) {
            this.addResult({ service: serviceName, status: 'disabled', message: '未配置', details: { note: '未设置 MCP_PERSONNEL_PATH 或 MCP_PERSONNEL_URL' } });
            logger.info(`○ ${serviceName} 未配置`);
            return;
        }
        try {
            logger.info(`检查 ${serviceName}...`, { path: config.MCP_PERSONNEL_PATH, url: config.MCP_PERSONNEL_URL });
            let binaryCheckPassed = false;
            let binaryVersion = 'unknown';
            if (config.MCP_PERSONNEL_PATH) {
                try {
                    const resolvedPath = path.resolve(config.MCP_PERSONNEL_PATH);
                    const quotedPath = process.platform === 'win32' ? `"${resolvedPath}"` : resolvedPath;
                    const command = `${quotedPath} --check`;
                    const { stdout } = await execAsync(command, { timeout: 10000 });
                    const response = JSON.parse(stdout);
                    if (response.success) {
                        binaryCheckPassed = true;
                        binaryVersion = response.data?.version || 'unknown';
                    }
                } catch (error: any) {
                    logger.warn(`${serviceName} 二进制检查失败`, { error: error.message });
                }
            }
            let serviceCheckPassed = false;
            if (config.MCP_PERSONNEL_URL) {
                try {
                    const response = await fetch(config.MCP_PERSONNEL_URL, { signal: AbortSignal.timeout(5000) });
                    if (response.ok || response.status === 404) {
                        serviceCheckPassed = true;
                    }
                } catch (error: any) {
                    logger.warn(`${serviceName} HTTP 检查失败`, { error: error.message });
                }
            }
            const duration = Date.now() - startTime;
            const isHealthy = (config.MCP_PERSONNEL_PATH ? binaryCheckPassed : true) && (config.MCP_PERSONNEL_URL ? serviceCheckPassed : true);
            if (isHealthy) {
                this.addResult({ service: serviceName, status: 'healthy', message: '服务正常', details: { path: config.MCP_PERSONNEL_PATH, url: config.MCP_PERSONNEL_URL, version: binaryVersion, binaryCheck: binaryCheckPassed ? '通过' : '未检查', serviceCheck: serviceCheckPassed ? '通过' : '未检查' }, duration });
                logger.info(`✓ ${serviceName} 健康检查通过`, { version: binaryVersion, duration: `${duration}ms` });
            } else {
                throw new Error('服务检查未通过');
            }
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '服务异常', error: error.message, details: { path: config.MCP_PERSONNEL_PATH, url: config.MCP_PERSONNEL_URL }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkOllamaService(): Promise<void> {
        const startTime = Date.now();
        const serviceName = 'Ollama 服务';
        try {
            logger.info(`检查 ${serviceName}...`, { baseUrl: config.OLLAMA_BASE_URL });
            const response = await fetch(`${config.OLLAMA_BASE_URL}/api/tags`, { signal: AbortSignal.timeout(5000) });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            const duration = Date.now() - startTime;
            const models = data.models || [];
            const modelNames = models.map((m: any) => m.name);
            this.addResult({ service: serviceName, status: 'healthy', message: '服务正常', details: { baseUrl: config.OLLAMA_BASE_URL, modelCount: models.length, models: modelNames.slice(0, 5) }, duration });
            logger.info(`✓ ${serviceName} 健康检查通过`, { modelCount: models.length, duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '服务异常', error: error.message, details: { baseUrl: config.OLLAMA_BASE_URL }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkApiService(): Promise<void> {
        const startTime = Date.now();
        const serviceName = 'API 服务';
        try {
            const apiUrl = `http://localhost:${config.API_PORT}`;
            logger.info(`检查 ${serviceName}...`, { url: apiUrl, port: config.API_PORT });
            const response = await fetch(`${apiUrl}/api/sessions`, { signal: AbortSignal.timeout(3000) });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'healthy', message: '服务正常', details: { url: apiUrl, port: config.API_PORT }, duration });
            logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '服务异常', error: error.message, details: { port: config.API_PORT }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async skipApiServiceCheck(): Promise<void> {
        const serviceName = 'API 服务';
        this.addResult({
            service: serviceName,
            status: 'disabled',
            message: '启动阶段跳过自检',
            details: {
                port: config.API_PORT,
                note: '服务启动后可通过 Web 界面或 API 接口重新检查'
            }
        });
        logger.info(`○ ${serviceName} 启动阶段跳过自检`);
    }

    private async checkWebService(): Promise<void> {
        const startTime = Date.now();
        const serviceName = 'Web 前端服务';
        try {
            const webUrl = `http://localhost:${config.WEB_PORT}`;
            logger.info(`检查 ${serviceName}...`, { url: webUrl, port: config.WEB_PORT });
            const response = await fetch(webUrl, { signal: AbortSignal.timeout(3000) });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'healthy', message: '服务正常', details: { url: webUrl, port: config.WEB_PORT }, duration });
            logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({ service: serviceName, status: 'unhealthy', message: '服务异常', error: error.message, details: { port: config.WEB_PORT, note: '请确保 Web 服务已启动 (bun run dev:web)' }, duration });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private addResult(result: HealthCheckResult): void {
        this.results.push(result);
    }

    private printSummary(): void {
        logger.info('========================================');
        logger.info('健康检查总结');
        logger.info('========================================');
        const healthy = this.results.filter(r => r.status === 'healthy').length;
        const unhealthy = this.results.filter(r => r.status === 'unhealthy').length;
        const disabled = this.results.filter(r => r.status === 'disabled').length;
        const total = this.results.length;
        logger.info(`总计: ${total} 项检查`);
        logger.info(`✓ 健康: ${healthy} 项`);
        if (unhealthy > 0) logger.warn(`✗ 异常: ${unhealthy} 项`);
        if (disabled > 0) logger.info(`○ 禁用: ${disabled} 项`);
        const unhealthyServices = this.results.filter(r => r.status === 'unhealthy');
        if (unhealthyServices.length > 0) {
            logger.warn('异常服务详情:');
            unhealthyServices.forEach(service => {
                logger.warn(`  - ${service.service}: ${service.error}`);
            });
        }
        logger.info('========================================');
        if (unhealthy > 0) {
            logger.warn('部分服务存在异常，但系统将继续启动');
            logger.warn('请检查配置和服务状态，确保所有依赖服务正常运行');
        } else {
            logger.info('所有服务健康检查通过！');
        }
        logger.info('========================================');
    }

    getResults(): HealthCheckResult[] {
        return this.results;
    }
}

let healthCheckServiceInstance: HealthCheckService | null = null;

export function getHealthCheckService(): HealthCheckService {
    if (!healthCheckServiceInstance) {
        healthCheckServiceInstance = new HealthCheckService();
    }
    return healthCheckServiceInstance;
}

export async function runHealthCheck(options?: { skipApiCheck?: boolean }): Promise<HealthCheckResult[]> {
    const service = getHealthCheckService();
    return await service.checkAll(options);
}
