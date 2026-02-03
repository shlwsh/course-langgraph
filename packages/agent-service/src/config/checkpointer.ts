/**
 * LangGraph Checkpointer 配置
 * 使用 PostgreSQL 实现会话状态持久化
 */

import { Pool, PoolConfig } from 'pg';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { logger } from './index';

/**
 * 创建 Checkpointer 专用连接池
 */
export function createCheckpointerPool(): Pool {
    const config: PoolConfig = {
        host: process.env.POSTGRES_HOST || process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.POSTGRES_PORT || process.env.DB_PORT || '5432'),
        database: process.env.POSTGRES_DB || process.env.DB_NAME || 'personnel_db',
        user: process.env.POSTGRES_USER || process.env.DB_USER || 'postgres',
        password: process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD || 'postgres',
        max: parseInt(process.env.POSTGRES_POOL_MAX || '20'),
        min: parseInt(process.env.POSTGRES_POOL_MIN || '2'),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
    };

    const pool = new Pool(config);

    // 连接池事件监听
    pool.on('connect', () => {
        logger.debug('Checkpointer 连接池: 新连接已建立');
    });

    pool.on('error', (err) => {
        logger.error('Checkpointer 连接池错误', { error: err.message });
    });

    return pool;
}

// 全局 Checkpointer 连接池实例
export const checkpointerPool = createCheckpointerPool();

/**
 * 初始化 Checkpointer
 * 使用 PostgresSaver v1.0.0 的新表结构（checkpoint_blobs）
 */
export async function initializeCheckpointer(): Promise<PostgresSaver> {
    try {
        logger.info('初始化 LangGraph Checkpointer (PostgreSQL)');

        // 创建 PostgresSaver 实例
        const checkpointer = PostgresSaver.fromConnString(
            process.env.DATABASE_URL || 
            `postgresql://${process.env.DB_USER || 'postgres'}:${process.env.DB_PASSWORD || 'postgres'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || '5432'}/${process.env.DB_NAME || 'personnel_db'}`
        );

        // 初始化表结构（创建 checkpoint_blobs 和 checkpoint_migrations 表）
        await checkpointer.setup();

        logger.info('Checkpointer 初始化完成 (PostgreSQL 持久化存储)');
        return checkpointer;
    } catch (error: any) {
        logger.error('Checkpointer 初始化失败', { error: error.message });
        throw error;
    }
}

/**
 * 测试 Checkpointer 连接
 */
export async function testCheckpointerConnection(): Promise<boolean> {
    const client = await checkpointerPool.connect();
    try {
        await client.query('SELECT 1');
        logger.debug('Checkpointer 连接测试成功');
        return true;
    } catch (error: any) {
        logger.error('Checkpointer 连接测试失败', { error: error.message });
        return false;
    } finally {
        client.release();
    }
}

/**
 * 优雅关闭 Checkpointer 连接池
 */
export async function closeCheckpointerPool(): Promise<void> {
    try {
        await checkpointerPool.end();
        logger.info('Checkpointer 连接池已关闭');
    } catch (error: any) {
        logger.error('关闭 Checkpointer 连接池失败', { error: error.message });
        throw error;
    }
}

// 进程退出时自动关闭连接池
process.on('SIGTERM', closeCheckpointerPool);
process.on('SIGINT', closeCheckpointerPool);
