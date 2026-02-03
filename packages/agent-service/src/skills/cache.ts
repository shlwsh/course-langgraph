/**
 * 技能缓存服务（基于 PostgreSQL）
 * 用于缓存技能元数据，避免每次请求都扫描文件系统
 */

import { Pool } from 'pg';
import { logger } from '../config/index';
import type { SkillBrief } from './loader';

export interface CachedSkill extends SkillBrief {
    scriptPath?: string;
    metadata?: Record<string, any>;
    updatedAt?: Date;
    createdAt?: Date;
}

/**
 * 技能缓存服务类
 */
export class SkillCache {
    private pgPool: Pool;
    
    constructor(pgPool: Pool) {
        this.pgPool = pgPool;
        logger.info('技能缓存初始化（PostgreSQL）');
    }
    
    /**
     * 获取缓存的技能列表
     */
    async getSkills(): Promise<SkillBrief[] | null> {
        try {
            const result = await this.pgPool.query(
                'SELECT id, name, description FROM skills_metadata ORDER BY name'
            );
            
            if (result.rows.length > 0) {
                logger.debug('从 PostgreSQL 加载技能', { count: result.rows.length });
                return result.rows.map(row => ({
                    id: row.id,
                    name: row.name,
                    description: row.description || ''
                }));
            }
            
            logger.debug('PostgreSQL 技能缓存为空');
            return null;
        } catch (error: any) {
            logger.error('从 PostgreSQL 读取技能缓存失败', { error: error.message });
            return null;
        }
    }
    
    /**
     * 获取单个技能详情
     */
    async getSkill(skillId: string): Promise<CachedSkill | null> {
        try {
            const result = await this.pgPool.query(
                'SELECT * FROM skills_metadata WHERE id = $1',
                [skillId]
            );
            
            if (result.rows.length > 0) {
                const row = result.rows[0];
                return {
                    id: row.id,
                    name: row.name,
                    description: row.description || '',
                    scriptPath: row.script_path,
                    metadata: row.metadata,
                    updatedAt: row.updated_at,
                    createdAt: row.created_at
                };
            }
            
            return null;
        } catch (error: any) {
            logger.error('从 PostgreSQL 读取技能详情失败', { 
                skillId, 
                error: error.message 
            });
            return null;
        }
    }
    
    /**
     * 设置技能缓存（批量）
     */
    async setSkills(skills: SkillBrief[]): Promise<void> {
        if (skills.length === 0) {
            logger.warn('尝试设置空技能列表');
            return;
        }

        const client = await this.pgPool.connect();
        try {
            await client.query('BEGIN');
            
            logger.debug('清空旧的技能缓存数据');
            await client.query('DELETE FROM skills_metadata');
            
            logger.debug('批量插入新的技能数据', { count: skills.length });
            for (const skill of skills) {
                await client.query(
                    `INSERT INTO skills_metadata (id, name, description, updated_at)
                     VALUES ($1, $2, $3, NOW())`,
                    [skill.id, skill.name, skill.description || '']
                );
            }
            
            await client.query('COMMIT');
            logger.info('技能缓存已更新到 PostgreSQL', { count: skills.length });
        } catch (error: any) {
            await client.query('ROLLBACK');
            logger.error('设置 PostgreSQL 技能缓存失败', { error: error.message });
            throw error;
        } finally {
            client.release();
        }
    }
    
    /**
     * 更新单个技能
     */
    async updateSkill(skill: CachedSkill): Promise<void> {
        try {
            const result = await this.pgPool.query(
                `INSERT INTO skills_metadata (id, name, description, script_path, metadata, updated_at)
                 VALUES ($1, $2, $3, $4, $5, NOW())
                 ON CONFLICT (id) DO UPDATE
                 SET name = $2, description = $3, script_path = $4, metadata = $5, updated_at = NOW()`,
                [
                    skill.id, 
                    skill.name, 
                    skill.description || '', 
                    skill.scriptPath || null,
                    skill.metadata ? JSON.stringify(skill.metadata) : null
                ]
            );
            
            logger.info('技能已更新', { skillId: skill.id });
        } catch (error: any) {
            logger.error('更新技能失败', { 
                skillId: skill.id, 
                error: error.message 
            });
            throw error;
        }
    }
    
    /**
     * 删除单个技能
     */
    async deleteSkill(skillId: string): Promise<boolean> {
        try {
            const result = await this.pgPool.query(
                'DELETE FROM skills_metadata WHERE id = $1',
                [skillId]
            );
            
            const deleted = result.rowCount && result.rowCount > 0;
            if (deleted) {
                logger.info('技能已删除', { skillId });
            } else {
                logger.warn('技能不存在', { skillId });
            }
            
            return deleted;
        } catch (error: any) {
            logger.error('删除技能失败', { 
                skillId, 
                error: error.message 
            });
            throw error;
        }
    }
    
    /**
     * 清除所有技能缓存
     */
    async clearSkills(): Promise<void> {
        try {
            const result = await this.pgPool.query('DELETE FROM skills_metadata');
            const count = result.rowCount || 0;
            logger.info('PostgreSQL 技能缓存已清除', { count });
        } catch (error: any) {
            logger.error('清除 PostgreSQL 技能缓存失败', { error: error.message });
            throw error;
        }
    }
    
    /**
     * 获取缓存统计信息
     */
    async getStats(): Promise<{ total: number; lastUpdated: Date | null }> {
        try {
            const countResult = await this.pgPool.query(
                'SELECT COUNT(*) as total FROM skills_metadata'
            );
            
            const timeResult = await this.pgPool.query(
                'SELECT MAX(updated_at) as last_updated FROM skills_metadata'
            );
            
            return {
                total: parseInt(countResult.rows[0].total),
                lastUpdated: timeResult.rows[0].last_updated
            };
        } catch (error: any) {
            logger.error('获取技能缓存统计失败', { error: error.message });
            return { total: 0, lastUpdated: null };
        }
    }
}
