import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../config/index';
import type { Dataset, CreateDatasetInput, UpdateDatasetInput } from './types';

/**
 * 知识库服务 - 使用文件系统存储
 */
class KnowledgeService {
    private dataDir: string;
    private datasetsFile: string;
    private datasets: Map<string, Dataset>;

    constructor() {
        // 数据存储目录
        this.dataDir = path.join(process.cwd(), 'data', 'knowledge');
        this.datasetsFile = path.join(this.dataDir, 'datasets.json');
        this.datasets = new Map();

        this.initialize();
    }

    /**
     * 初始化数据目录和加载数据
     */
    private initialize() {
        try {
            // 确保数据目录存在
            if (!fs.existsSync(this.dataDir)) {
                fs.mkdirSync(this.dataDir, { recursive: true });
                logger.info('知识库数据目录已创建', { path: this.dataDir });
            }

            // 加载已有数据
            if (fs.existsSync(this.datasetsFile)) {
                const data = fs.readFileSync(this.datasetsFile, 'utf-8');
                const datasets = JSON.parse(data) as Dataset[];
                datasets.forEach(dataset => {
                    this.datasets.set(dataset.id, dataset);
                });
                logger.info('知识库数据加载完成', { count: datasets.length });
            } else {
                // 创建空文件
                this.saveToFile();
                logger.info('知识库数据文件已初始化');
            }
        } catch (error: any) {
            logger.error('知识库服务初始化失败', { error: error.message });
        }
    }

    /**
     * 保存数据到文件
     */
    private saveToFile() {
        try {
            const datasets = Array.from(this.datasets.values());
            const jsonContent = JSON.stringify(datasets, null, 2);
            // 使用 UTF-8 BOM 确保中文正确显示
            const utf8Bom = '\uFEFF';
            fs.writeFileSync(this.datasetsFile, utf8Bom + jsonContent, 'utf-8');
            logger.debug('知识库数据已保存', { count: datasets.length });
        } catch (error: any) {
            logger.error('保存知识库数据失败', { error: error.message });
            throw error;
        }
    }

    /**
     * 生成唯一 ID
     */
    private generateId(): string {
        return `dataset_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 获取所有知识库
     */
    getAllDatasets(): Dataset[] {
        return Array.from(this.datasets.values());
    }

    /**
     * 根据 ID 获取知识库
     */
    getDatasetById(id: string): Dataset | null {
        return this.datasets.get(id) || null;
    }

    /**
     * 创建知识库
     */
    createDataset(input: CreateDatasetInput): Dataset {
        const now = new Date().toISOString();
        const dataset: Dataset = {
            id: this.generateId(),
            name: input.name,
            description: input.description,
            accessLevel: input.accessLevel,
            indexingConfig: input.indexingConfig,
            documentCount: 0,
            totalSize: 0,
            createdAt: now,
            updatedAt: now
        };

        this.datasets.set(dataset.id, dataset);
        this.saveToFile();

        logger.info('知识库创建成功', { id: dataset.id, name: dataset.name });
        return dataset;
    }

    /**
     * 更新知识库
     */
    updateDataset(id: string, input: UpdateDatasetInput): Dataset | null {
        const dataset = this.datasets.get(id);
        if (!dataset) {
            logger.warn('知识库不存在', { id });
            return null;
        }

        const updated: Dataset = {
            ...dataset,
            name: input.name ?? dataset.name,
            description: input.description ?? dataset.description,
            accessLevel: input.accessLevel ?? dataset.accessLevel,
            indexingConfig: input.indexingConfig ?? dataset.indexingConfig,
            updatedAt: new Date().toISOString()
        };

        this.datasets.set(id, updated);
        this.saveToFile();

        logger.info('知识库更新成功', { id, name: updated.name });
        return updated;
    }

    /**
     * 删除知识库
     */
    deleteDataset(id: string): boolean {
        const dataset = this.datasets.get(id);
        if (!dataset) {
            logger.warn('知识库不存在', { id });
            return false;
        }

        this.datasets.delete(id);
        this.saveToFile();

        logger.info('知识库删除成功', { id, name: dataset.name });
        return true;
    }

    /**
     * 检查知识库名称是否已存在
     */
    isNameExists(name: string, excludeId?: string): boolean {
        for (const dataset of this.datasets.values()) {
            if (dataset.name === name && dataset.id !== excludeId) {
                return true;
            }
        }
        return false;
    }
}

// 导出单例
export const knowledgeService = new KnowledgeService();
