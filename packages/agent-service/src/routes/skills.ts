/**
 * 技能管理 API 路由
 */

import { Hono } from 'hono';
import { logger } from '../config/index';
import { 
    loadSkillsMetadata, 
    refreshSkillsCache, 
    getSkillsCacheStats,
    skillCache 
} from '../skills/loader';
import { SkillImporter } from '../skills/importer';

const skills = new Hono();

/**
 * GET /skills - 获取技能列表
 */
skills.get('/', async (c) => {
    try {
        logger.info('获取技能列表');
        const skillsList = await loadSkillsMetadata();
        
        return c.json({
            status: 'success',
            data: {
                skills: skillsList,
                count: skillsList.length
            }
        });
    } catch (error: any) {
        logger.error('获取技能列表失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '获取技能列表失败',
            error: error.message
        }, 500);
    }
});

/**
 * GET /skills/stats - 获取技能缓存统计信息
 */
skills.get('/stats', async (c) => {
    try {
        const stats = await getSkillsCacheStats();
        
        return c.json({
            status: 'success',
            data: stats
        });
    } catch (error: any) {
        logger.error('获取技能统计失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '获取技能统计失败',
            error: error.message
        }, 500);
    }
});

/**
 * GET /skills/:id - 获取单个技能详情
 */
skills.get('/:id', async (c) => {
    try {
        const skillId = c.req.param('id');
        logger.info('获取技能详情', { skillId });
        
        const skill = await skillCache.getSkill(skillId);
        
        if (!skill) {
            return c.json({
                status: 'error',
                message: '技能不存在'
            }, 404);
        }
        
        return c.json({
            status: 'success',
            data: skill
        });
    } catch (error: any) {
        logger.error('获取技能详情失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '获取技能详情失败',
            error: error.message
        }, 500);
    }
});

/**
 * POST /skills/refresh - 刷新技能缓存
 */
skills.post('/refresh', async (c) => {
    try {
        logger.info('刷新技能缓存');
        const skillsList = await refreshSkillsCache();
        
        return c.json({
            status: 'success',
            message: '技能缓存刷新成功',
            data: {
                skills: skillsList,
                count: skillsList.length
            }
        });
    } catch (error: any) {
        logger.error('刷新技能缓存失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '刷新技能缓存失败',
            error: error.message
        }, 500);
    }
});

/**
 * PUT /skills/:id - 更新技能信息
 */
skills.put('/:id', async (c) => {
    try {
        const skillId = c.req.param('id');
        const body = await c.req.json();
        
        logger.info('更新技能信息', { skillId });
        
        // 验证必需字段
        if (!body.name) {
            return c.json({
                status: 'error',
                message: '技能名称不能为空'
            }, 400);
        }
        
        await skillCache.updateSkill({
            id: skillId,
            name: body.name,
            description: body.description || '',
            scriptPath: body.scriptPath,
            metadata: body.metadata
        });
        
        return c.json({
            status: 'success',
            message: '技能更新成功'
        });
    } catch (error: any) {
        logger.error('更新技能失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '更新技能失败',
            error: error.message
        }, 500);
    }
});

/**
 * DELETE /skills/:id - 删除技能
 */
skills.delete('/:id', async (c) => {
    try {
        const skillId = c.req.param('id');
        logger.info('删除技能', { skillId });
        
        const deleted = await skillCache.deleteSkill(skillId);
        
        if (!deleted) {
            return c.json({
                status: 'error',
                message: '技能不存在'
            }, 404);
        }
        
        return c.json({
            status: 'success',
            message: '技能删除成功'
        });
    } catch (error: any) {
        logger.error('删除技能失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '删除技能失败',
            error: error.message
        }, 500);
    }
});

/**
 * POST /skills/clear - 清空技能缓存
 */
skills.post('/clear', async (c) => {
    try {
        logger.info('清空技能缓存');
        await skillCache.clearSkills();
        
        return c.json({
            status: 'success',
            message: '技能缓存已清空'
        });
    } catch (error: any) {
        logger.error('清空技能缓存失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '清空技能缓存失败',
            error: error.message
        }, 500);
    }
});

/**
 * POST /skills/import - 从文件夹导入技能
 */
skills.post('/import', async (c) => {
    try {
        const body = await c.req.json();
        const { path: skillsPath } = body;
        
        if (!skillsPath) {
            return c.json({
                status: 'error',
                message: '请提供技能文件夹路径'
            }, 400);
        }
        
        logger.info('开始导入技能', { skillsPath });
        
        const importer = new SkillImporter(skillCache);
        const result = await importer.importFromFolder(skillsPath);
        
        if (!result.success) {
            return c.json({
                status: 'error',
                message: '技能导入失败',
                error: result.error,
                data: result
            }, 500);
        }
        
        return c.json({
            status: 'success',
            message: '技能导入成功',
            data: result
        });
    } catch (error: any) {
        logger.error('技能导入失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '技能导入失败',
            error: error.message
        }, 500);
    }
});

/**
 * POST /skills/import/stats - 获取技能文件夹统计信息
 */
skills.post('/import/stats', async (c) => {
    try {
        const body = await c.req.json();
        const { path: skillsPath } = body;
        
        if (!skillsPath) {
            return c.json({
                status: 'error',
                message: '请提供技能文件夹路径'
            }, 400);
        }
        
        const importer = new SkillImporter(skillCache);
        const stats = await importer.getSkillsFolderStats(skillsPath);
        
        return c.json({
            status: 'success',
            data: stats
        });
    } catch (error: any) {
        logger.error('获取文件夹统计失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '获取文件夹统计失败',
            error: error.message
        }, 500);
    }
});

export { skills };
