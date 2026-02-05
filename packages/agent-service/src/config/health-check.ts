/**
 * 系统健康检查服务
 * 在启动时验证所有模型和服务的连接状态
 */

import { exec } from 'child_process';
import * as path from 'path';
import { Client } from 'pg';
import { promisify } from 'util';
import { dbConfig, pool } from './database';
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
    private skipKnowledgeCheck: boolean = false;
    private skipMcpCheck: boolean = false;
    private healthy: boolean = true;

    /**
     * 设置为不健康（用于优雅停机）
     */
    setUnhealthy(): void {
        this.healthy = false;
        logger.info('健康检查状态已设置为不健康（优雅停机）');
    }

    /**
     * 检查是否健康
     */
    isHealthy(): boolean {
        return this.healthy;
    }

    /**
     * 执行所有健康检查
     * @param options 检查选项
     */
    async checkAll(options?: { skipApiCheck?: boolean; skipKnowledgeCheck?: boolean; skipMcpCheck?: boolean }): Promise<HealthCheckResult[]> {
        this.results = [];
        this.skipApiCheck = options?.skipApiCheck || false;
        this.skipKnowledgeCheck = options?.skipKnowledgeCheck || false;
        this.skipMcpCheck = options?.skipMcpCheck || false;

        logger.info('========================================');
        logger.info('开始系统健康检查');
        logger.info('========================================');

        await Promise.all([
            this.checkLLM(),
            this.checkDatabase(),
            this.checkVectorStore(),
            this.checkDbTool(),
            this.skipMcpCheck ? this.skipMcpPersonnelCheck() : this.checkMcpPersonnel(),
            this.checkOllamaService(),
            this.checkEmbeddingModel(),
            this.checkRerankerModel(),
            this.skipKnowledgeCheck ? this.skipKnowledgeServiceCheck() : this.checkKnowledgeService(),
            this.checkFileService(),
            this.skipApiCheck ? this.skipApiServiceCheck() : this.checkApiService(),
            this.checkWebService(),
        ]);

        this.printSummary();
        return this.results;
    }

    /**
     * 执行集群环境的健康检查
     * 检查所有外部依赖的连接状态和优雅停机状态
     * 用于 Kubernetes 就绪探针
     */
    async check(): Promise<{
        status: 'healthy' | 'unhealthy';
        checks: {
            postgres: { status: 'fulfilled' | 'rejected'; value?: void; reason?: any };
            vectorStore: { status: 'fulfilled' | 'rejected'; value?: void; reason?: any };
            shutdownStatus: { status: 'fulfilled' | 'rejected'; value?: void; reason?: any };
        };
        timestamp: string;
        reason?: string;
    }> {
        // 如果正在关闭，直接返回不健康
        if (!this.healthy) {
            return {
                status: 'unhealthy',
                checks: {
                    postgres: { status: 'rejected', reason: '服务正在关闭' },
                    vectorStore: { status: 'rejected', reason: '服务正在关闭' },
                    shutdownStatus: { status: 'rejected', reason: '服务正在关闭' }
                },
                timestamp: new Date().toISOString(),
                reason: '服务正在关闭'
            };
        }

        const checks = await Promise.allSettled([
            this.checkPostgreSQLConnection(),
            this.checkVectorStoreConnection(),
            this.checkShutdownStatus(),
        ]);

        const results = {
            postgres: checks[0],
            vectorStore: checks[1],
            shutdownStatus: checks[2],
        };

        // 任何依赖失败都返回不健康
        const allHealthy = checks.every(c => c.status === 'fulfilled');

        return {
            status: allHealthy ? 'healthy' : 'unhealthy',
            checks: results,
            timestamp: new Date().toISOString(),
        };
    }

    /**
     * 检查 PostgreSQL 连接
     * 用于集群环境的健康检查
     */
    private async checkPostgreSQLConnection(): Promise<void> {
        const client = await pool.connect();
        try {
            await client.query('SELECT 1');
            logger.debug('PostgreSQL 连接检查通过');
        } catch (error: any) {
            logger.error('PostgreSQL 连接检查失败', { error: error.message });
            throw new Error(`PostgreSQL 不可用: ${error.message}`);
        } finally {
            client.release();
        }
    }

    /**
     * 检查向量存储服务连接
     * 强制使用远程向量存储服务
     */
    private async checkVectorStoreConnection(): Promise<void> {
        try {
            const vectorStoreUrl = process.env.VECTOR_STORE_SERVICE_URL;

            if (!vectorStoreUrl) {
                throw new Error('未配置向量存储服务地址 (VECTOR_STORE_SERVICE_URL)');
            }

            // 检查远程向量存储服务
            const response = await fetch(`${vectorStoreUrl}/health`, {
                signal: AbortSignal.timeout(5000)
            });

            if (!response.ok) {
                throw new Error(`向量存储服务返回状态码 ${response.status}`);
            }

            const data = await response.json();
            logger.debug('向量存储服务连接检查通过', { status: data.status });
        } catch (error: any) {
            logger.error('向量存储服务连接检查失败', { error: error.message });
            throw new Error(`向量存储服务不可用: ${error.message}`);
        }
    }

    /**
     * 检查优雅停机状态
     * 用于集群环境的健康检查
     */
    private async checkShutdownStatus(): Promise<void> {
        if (!this.healthy) {
            throw new Error('服务正在优雅停机');
        }
        logger.debug('优雅停机状态检查通过');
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

    private async checkVectorStore(): Promise<void> {
        const startTime = Date.now();
        const serviceName = '向量存储服务';
        const vectorStoreUrl = process.env.VECTOR_STORE_SERVICE_URL;

        if (!vectorStoreUrl) {
            this.addResult({
                service: serviceName,
                status: 'disabled',
                message: '未配置',
                details: { note: '未设置 VECTOR_STORE_SERVICE_URL 环境变量' }
            });
            logger.info(`○ ${serviceName} 未配置`);
            return;
        }

        try {
            logger.info(`检查 ${serviceName}...`, { url: vectorStoreUrl });

            const response = await fetch(`${vectorStoreUrl}/health`, {
                method: 'GET',
                signal: AbortSignal.timeout(5000)
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const health = await response.json();
            const duration = Date.now() - startTime;

            this.addResult({
                service: serviceName,
                status: 'healthy',
                message: '连接正常',
                details: {
                    url: vectorStoreUrl,
                    status: health.status,
                    version: health.version
                },
                duration
            });

            logger.info(`✓ ${serviceName} 健康检查通过`, {
                url: vectorStoreUrl,
                duration: `${duration}ms`
            });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({
                service: serviceName,
                status: 'unhealthy',
                message: '连接失败',
                error: error.message,
                details: {
                    url: vectorStoreUrl,
                    note: '请确保向量存储服务已启动'
                },
                duration
            });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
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

            // 二进制检查 (可选)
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
                        logger.info(`${serviceName} 二进制检查通过`, { version: binaryVersion });
                    }
                } catch (error: any) {
                    // 二进制检查失败不影响整体判断,因为服务可能已经在运行
                    logger.debug(`${serviceName} 二进制检查失败 (可能不支持 --check 参数)`, { error: error.message });
                }
            }

            // HTTP 服务检查 (主要检查)
            let serviceCheckPassed = false;
            if (config.MCP_PERSONNEL_URL) {
                try {
                    // 尝试连接服务,任何响应都表示服务在运行
                    const response = await fetch(config.MCP_PERSONNEL_URL, {
                        signal: AbortSignal.timeout(3000),
                        method: 'GET'
                    });
                    // 任何 HTTP 响应都表示服务正在运行 (包括 404, 405 等)
                    serviceCheckPassed = true;
                    logger.info(`${serviceName} HTTP 检查通过`, { status: response.status });
                } catch (error: any) {
                    // 只有连接失败才表示服务未运行
                    if (error.name === 'TypeError' || error.code === 'ECONNREFUSED') {
                        logger.debug(`${serviceName} HTTP 检查失败 (服务未运行)`, { error: error.message });
                    } else {
                        // 其他错误(如超时)也可能表示服务在运行但响应慢
                        logger.debug(`${serviceName} HTTP 检查异常`, { error: error.message });
                    }
                }
            }

            const duration = Date.now() - startTime;

            // 判断逻辑: HTTP 检查通过即可,二进制检查是额外信息
            if (serviceCheckPassed) {
                this.addResult({
                    service: serviceName,
                    status: 'healthy',
                    message: '服务正常',
                    details: {
                        url: config.MCP_PERSONNEL_URL,
                        path: config.MCP_PERSONNEL_PATH,
                        version: binaryVersion,
                        binaryCheck: binaryCheckPassed ? '通过' : '未检查'
                    },
                    duration
                });
                logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
            } else {
                // 服务未运行时标记为已禁用,而不是异常
                this.addResult({
                    service: serviceName,
                    status: 'disabled',
                    message: '服务未启动',
                    details: {
                        url: config.MCP_PERSONNEL_URL,
                        path: config.MCP_PERSONNEL_PATH,
                        note: '这是可选服务,不影响核心功能'
                    },
                    duration
                });
                logger.info(`○ ${serviceName} 服务未启动 (可选服务)`, { duration: `${duration}ms` });
            }
        } catch (error: any) {
            const duration = Date.now() - startTime;
            // 捕获异常时也标记为已禁用
            this.addResult({
                service: serviceName,
                status: 'disabled',
                message: '服务未启动',
                error: error.message,
                details: {
                    url: config.MCP_PERSONNEL_URL,
                    path: config.MCP_PERSONNEL_PATH,
                    note: '这是可选服务,不影响核心功能'
                },
                duration
            });
            logger.info(`○ ${serviceName} 服务未启动 (可选服务)`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async skipMcpPersonnelCheck(): Promise<void> {
        const serviceName = 'MCP Personnel 服务';
        this.addResult({
            service: serviceName,
            status: 'disabled',
            message: '启动阶段跳过自检',
            details: {
                url: config.MCP_PERSONNEL_URL,
                path: config.MCP_PERSONNEL_PATH,
                note: '服务启动后可通过 Web 界面或 API 接口重新检查'
            }
        });
        logger.info(`○ ${serviceName} 启动阶段跳过自检`);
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

    private async checkEmbeddingModel(): Promise<void> {
        const startTime = Date.now();
        const serviceName = '嵌入模型 (Embedding)';

        if (config.EMBEDDING_PROVIDER !== 'ollama') {
            this.addResult({
                service: serviceName,
                status: 'disabled',
                message: '使用非 Ollama 提供商',
                details: {
                    provider: config.EMBEDDING_PROVIDER,
                    model: config.EMBEDDING_MODEL,
                    note: '当前使用其他嵌入服务提供商'
                }
            });
            logger.info(`○ ${serviceName} 使用非 Ollama 提供商`);
            return;
        }

        try {
            const embeddingModel = process.env.EMBEDDING_MODEL || 'qllama/bge-m3:f16';
            logger.info(`检查 ${serviceName}...`, { model: embeddingModel, baseUrl: config.OLLAMA_BASE_URL });

            // 检查模型是否存在
            const tagsResponse = await fetch(`${config.OLLAMA_BASE_URL}/api/tags`, { signal: AbortSignal.timeout(5000) });
            if (!tagsResponse.ok) throw new Error(`HTTP ${tagsResponse.status}`);
            const tagsData = await tagsResponse.json();
            const models = tagsData.models || [];
            const modelExists = models.some((m: any) => m.name === embeddingModel);

            if (!modelExists) {
                throw new Error(`模型 ${embeddingModel} 未安装`);
            }

            const duration = Date.now() - startTime;

            // 模型存在即认为正常，不进行实际嵌入测试（避免首次加载慢）
            this.addResult({
                service: serviceName,
                status: 'healthy',
                message: '模型已安装',
                details: {
                    model: embeddingModel,
                    baseUrl: config.OLLAMA_BASE_URL,
                    provider: config.EMBEDDING_PROVIDER,
                    note: '模型已安装，首次使用时会自动加载'
                },
                duration
            });
            logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({
                service: serviceName,
                status: 'unhealthy',
                message: '模型异常',
                error: error.message,
                details: {
                    model: process.env.EMBEDDING_MODEL || 'qllama/bge-m3:f16',
                    baseUrl: config.OLLAMA_BASE_URL,
                    provider: config.EMBEDDING_PROVIDER,
                    note: '请确保已安装嵌入模型: ollama pull qllama/bge-m3:f16'
                },
                duration
            });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkRerankerModel(): Promise<void> {
        const startTime = Date.now();
        const serviceName = 'Reranker 排序模型';

        // 即使禁用也要显示状态
        if (!config.ENABLE_RERANKER) {
            const duration = Date.now() - startTime;
            this.addResult({
                service: serviceName,
                status: 'disabled',
                message: 'Reranker 已禁用',
                details: {
                    model: config.RERANKER_MODEL,
                    enabled: false,
                    note: 'ENABLE_RERANKER 设置为 false,可在配置中启用'
                },
                duration
            });
            logger.info(`○ ${serviceName} 已禁用`);
            return;
        }

        try {
            const rerankerModel = config.RERANKER_MODEL || 'qllama/bge-reranker-v2-m3:latest';
            logger.info(`检查 ${serviceName}...`, { model: rerankerModel, baseUrl: config.OLLAMA_BASE_URL });

            // 检查模型是否存在
            const tagsResponse = await fetch(`${config.OLLAMA_BASE_URL}/api/tags`, { signal: AbortSignal.timeout(5000) });
            if (!tagsResponse.ok) throw new Error(`HTTP ${tagsResponse.status}`);
            const tagsData = await tagsResponse.json();
            const models = tagsData.models || [];

            // 支持模糊匹配：移除 :latest 后缀进行比较
            const normalizeModelName = (name: string) => name.replace(/:latest$/, '');
            const normalizedRerankerModel = normalizeModelName(rerankerModel);

            const modelExists = models.some((m: any) => {
                const normalizedName = normalizeModelName(m.name);
                return normalizedName === normalizedRerankerModel || m.name === rerankerModel;
            });

            if (!modelExists) {
                throw new Error(`模型 ${rerankerModel} 未安装`);
            }

            const duration = Date.now() - startTime;

            // 模型存在即认为正常
            this.addResult({
                service: serviceName,
                status: 'healthy',
                message: '模型已安装',
                details: {
                    model: rerankerModel,
                    baseUrl: config.OLLAMA_BASE_URL,
                    topK: config.RERANKER_TOP_K,
                    enabled: config.ENABLE_RERANKER
                },
                duration
            });
            logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({
                service: serviceName,
                status: 'unhealthy',
                message: '模型异常',
                error: error.message,
                details: {
                    model: config.RERANKER_MODEL,
                    baseUrl: config.OLLAMA_BASE_URL,
                    enabled: config.ENABLE_RERANKER,
                    note: '请安装 Reranker 模型: ollama pull qllama/bge-reranker-v2-m3:latest'
                },
                duration
            });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async checkKnowledgeService(): Promise<void> {
        const startTime = Date.now();
        const serviceName = '知识库服务';
        const knowledgeUrl = process.env.KNOWLEDGE_SERVICE_URL || 'http://localhost:8912';
        try {
            logger.info(`检查 ${serviceName}...`, { url: knowledgeUrl });
            const response = await fetch(`${knowledgeUrl}/health`, { signal: AbortSignal.timeout(5000) });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            const duration = Date.now() - startTime;
            this.addResult({
                service: serviceName,
                status: 'healthy',
                message: '服务正常',
                details: {
                    url: knowledgeUrl,
                    serviceStatus: data.status,
                    timestamp: data.timestamp
                },
                duration
            });
            logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;
            this.addResult({
                service: serviceName,
                status: 'unhealthy',
                message: '服务异常',
                error: error.message,
                details: {
                    url: knowledgeUrl,
                    note: '请确保知识库服务已启动 (cd packages/knowledge-service && bun run dev)'
                },
                duration
            });
            logger.error(`✗ ${serviceName} 健康检查失败`, { error: error.message, duration: `${duration}ms` });
        }
    }

    private async skipKnowledgeServiceCheck(): Promise<void> {
        const serviceName = '知识库服务';
        const knowledgeUrl = process.env.KNOWLEDGE_SERVICE_URL || 'http://localhost:8912';
        this.addResult({
            service: serviceName,
            status: 'disabled',
            message: '启动阶段跳过自检',
            details: {
                url: knowledgeUrl,
                note: '服务启动后可通过 Web 界面或 API 接口重新检查'
            }
        });
        logger.info(`○ ${serviceName} 启动阶段跳过自检`);
    }

    /**
     * 检查文件服务
     */
    private async checkFileService(): Promise<void> {
        const startTime = Date.now();
        const serviceName = '文件服务';
        const fileServiceUrl = process.env.FILE_SERVICE_URL || 'http://localhost:8914';

        try {
            logger.info(`检查 ${serviceName}...`, { url: fileServiceUrl });

            const response = await fetch(`${fileServiceUrl}/health`, {
                signal: AbortSignal.timeout(5000)
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();
            const duration = Date.now() - startTime;

            this.addResult({
                service: serviceName,
                status: 'healthy',
                message: '服务正常',
                details: {
                    url: fileServiceUrl,
                    serviceStatus: data.status,
                    database: data.database,
                    storage: data.storage,
                    timestamp: data.timestamp
                },
                duration
            });

            logger.info(`✓ ${serviceName} 健康检查通过`, { duration: `${duration}ms` });
        } catch (error: any) {
            const duration = Date.now() - startTime;

            this.addResult({
                service: serviceName,
                status: 'unhealthy',
                message: '服务异常',
                error: error.message,
                details: {
                    url: fileServiceUrl,
                    note: '请确保文件服务已启动 (cd packages/file-service && bun run dev)'
                },
                duration
            });

            logger.error(`✗ ${serviceName} 健康检查失败`, {
                error: error.message,
                duration: `${duration}ms`
            });
        }
    }

    private async checkApiService(): Promise<void> {
        const startTime = Date.now();
        const serviceName = 'Agent 服务';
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
        const serviceName = 'Agent 服务';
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

        // 输出异常服务详情
        const unhealthyServices = this.results.filter(r => r.status === 'unhealthy');
        if (unhealthyServices.length > 0) {
            logger.warn('异常服务详情:');
            unhealthyServices.forEach(service => {
                logger.warn(`  - ${service.service}: ${service.error}`);
            });
        }

        logger.info('========================================');

        // 输出所有正常服务的详细信息
        const healthyServices = this.results.filter(r => r.status === 'healthy');
        if (healthyServices.length > 0) {
            logger.info('正常运行的服务列表:');
            logger.info('========================================');

            healthyServices.forEach(service => {
                const details = service.details || {};
                let serviceInfo = `✓ ${service.service}`;

                // 提取服务地址和端口信息
                if (details.url) {
                    serviceInfo += ` - ${details.url}`;
                } else if (details.baseUrl) {
                    serviceInfo += ` - ${details.baseUrl}`;
                }

                // 添加版本信息
                if (details.version) {
                    serviceInfo += ` (v${details.version})`;
                }

                logger.info(serviceInfo);

                // 输出额外的详细信息
                if (details.database) {
                    logger.info(`  数据库: ${details.database}`);
                }
                if (details.modelCount !== undefined) {
                    logger.info(`  模型数量: ${details.modelCount}`);
                }
                if (details.model) {
                    logger.info(`  模型: ${details.model}`);
                }
                if (details.topK !== undefined) {
                    logger.info(`  Top-K: ${details.topK}`);
                }
                if (details.tableCount !== undefined) {
                    logger.info(`  表数量: ${details.tableCount}`);
                }
            });

            logger.info('========================================');
        }

        // 输出系统访问地址
        logger.info('系统访问地址:');
        logger.info('========================================');
        logger.info(`🌐 Web 前端:    http://localhost:${config.WEB_PORT || 8911}`);
        logger.info(`🤖 Agent 服务:  http://localhost:${config.API_PORT || 8910}`);
        logger.info(`📚 知识库服务:  http://localhost:${config.KNOWLEDGE_PORT || 8912}`);
        logger.info(`🗄️  MCP 服务:    http://localhost:${config.MCP_PERSONNEL_PORT || 8913}`);
        logger.info(`📁 文件服务:    http://localhost:${process.env.FILE_SERVICE_PORT || 8914}`);
        logger.info(`🔍 向量库服务:  http://localhost:${process.env.VECTOR_STORE_PORT || 8915}`);
        logger.info('========================================');

        if (unhealthy > 0) {
            logger.warn('部分服务存在异常，但系统将继续启动');
            logger.warn('请检查配置和服务状态，确保所有依赖服务正常运行');
        } else {
            logger.info('🎉 所有服务健康检查通过！系统已就绪');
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

export async function runHealthCheck(options?: { skipApiCheck?: boolean; skipKnowledgeCheck?: boolean; skipMcpCheck?: boolean }): Promise<HealthCheckResult[]> {
    const service = getHealthCheckService();
    return await service.checkAll(options);
}
