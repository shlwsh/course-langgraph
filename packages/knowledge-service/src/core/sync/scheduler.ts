/**
 * 同步调度器
 * 管理定时同步任务
 */

import * as cron from 'node-cron';
import { Pool } from 'pg';
import { config } from '../../config';
import { DocumentService } from '../document-service';
import { NotionSyncService } from './notion-service';
import { WebCrawlerService } from './web-crawler';
import { KnowledgeRepository } from '../repository';
import type { DataSourceConfig } from '../types';

interface ScheduledTask {
    datasetId: string;
    cronExpression: string;
    task: cron.ScheduledTask;
}

export class SyncScheduler {
    private scheduledTasks: Map<string, ScheduledTask> = new Map();
    private repository: KnowledgeRepository;
    private documentService: DocumentService;
    private notionService: NotionSyncService;
    private crawlerService: WebCrawlerService;

    constructor(private pool: Pool) {
        this.repository = new KnowledgeRepository(pool);
        this.documentService = new DocumentService(pool, config.UPLOAD_DIR);
        this.notionService = new NotionSyncService(this.documentService);
        this.crawlerService = new WebCrawlerService(this.documentService);
    }

    /**
     * 启动调度器
     */
    async start(): Promise<void> {
        console.log('Starting sync scheduler...');

        // 加载所有启用自动同步的数据源
        const datasets = this.repository.getAllDatasets();

        for (const dataset of datasets) {
            if (dataset.dataSourceConfig && dataset.dataSourceConfig.enabled) {
                await this.scheduleDataset(dataset.id, dataset.dataSourceConfig);
            }
        }

        console.log(`Scheduled ${this.scheduledTasks.size} sync tasks`);
    }

    /**
     * 停止调度器
     */
    stop(): void {
        console.log('Stopping sync scheduler...');

        for (const [datasetId, scheduled] of this.scheduledTasks) {
            scheduled.task.stop();
            console.log(`Stopped sync task for dataset: ${datasetId}`);
        }

        this.scheduledTasks.clear();
    }

    /**
     * 为数据集安排同步任务
     */
    async scheduleDataset(datasetId: string, config: DataSourceConfig): Promise<void> {
        // 检查是否启用自动同步
        if (!('autoSync' in config) || !config.autoSync) {
            return;
        }

        // 取消已存在的任务
        this.unscheduleDataset(datasetId);

        // 计算 cron 表达式
        const cronExpression = this.getCronExpression(config);
        if (!cronExpression) {
            console.warn(`Invalid sync interval for dataset ${datasetId}`);
            return;
        }

        // 验证 cron 表达式
        if (!cron.validate(cronExpression)) {
            console.error(`Invalid cron expression: ${cronExpression}`);
            return;
        }

        // 创建定时任务
        const task = cron.schedule(cronExpression, async () => {
            console.log(`Running scheduled sync for dataset: ${datasetId}`);

            try {
                await this.runSync(datasetId, config);
            } catch (error: any) {
                console.error(`Scheduled sync failed for dataset ${datasetId}:`, error.message);
            }
        });

        this.scheduledTasks.set(datasetId, {
            datasetId,
            cronExpression,
            task,
        });

        console.log(`Scheduled sync for dataset ${datasetId}: ${cronExpression}`);
    }

    /**
     * 取消数据集的同步任务
     */
    unscheduleDataset(datasetId: string): void {
        const scheduled = this.scheduledTasks.get(datasetId);
        if (scheduled) {
            scheduled.task.stop();
            this.scheduledTasks.delete(datasetId);
            console.log(`Unscheduled sync for dataset: ${datasetId}`);
        }
    }

    /**
     * 执行同步
     */
    async runSync(datasetId: string, config: DataSourceConfig): Promise<void> {
        console.log(`Starting sync for dataset ${datasetId}, type: ${config.type}`);

        try {
            switch (config.type) {
                case 'notion':
                    await this.notionService.sync(datasetId, config);
                    break;

                case 'web_crawl':
                    await this.crawlerService.crawl(datasetId, config);
                    break;

                case 'file_upload':
                case 'api':
                    // 这些类型不需要主动同步
                    break;

                default:
                    console.warn(`Unknown data source type: ${(config as any).type}`);
            }

            console.log(`Sync completed for dataset ${datasetId}`);
        } catch (error: any) {
            console.error(`Sync failed for dataset ${datasetId}:`, error.message);
            throw error;
        }
    }

    /**
     * 获取 cron 表达式
     */
    private getCronExpression(config: DataSourceConfig): string | null {
        if (!('syncInterval' in config) || !config.syncInterval) {
            return null;
        }

        const interval = config.syncInterval;

        // 根据间隔（分钟）生成 cron 表达式
        if (interval < 60) {
            // 每 N 分钟
            return `*/${interval} * * * *`;
        } else if (interval < 1440) {
            // 每 N 小时
            const hours = Math.floor(interval / 60);
            return `0 */${hours} * * *`;
        } else {
            // 每 N 天
            const days = Math.floor(interval / 1440);
            return `0 0 */${days} * *`;
        }
    }

    /**
     * 获取所有已调度的任务
     */
    getScheduledTasks(): Array<{ datasetId: string; cronExpression: string }> {
        return Array.from(this.scheduledTasks.values()).map(({ datasetId, cronExpression }) => ({
            datasetId,
            cronExpression,
        }));
    }
}
