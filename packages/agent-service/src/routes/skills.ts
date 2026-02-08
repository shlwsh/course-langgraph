/**
 * 技能管理 API 路由
 */

import { Hono } from 'hono';
import { logger } from '../config/index';
import { 
    loadSkillsMetadata, 
    refreshSkillsCache, 
    getSkillsCacheStats,
    skillCache,
    loadFullSkill
} from '../skills/loader';
import { SkillImporter } from '../skills/importer';
import { validateParams } from '../skills/validator';
import { executeSkill } from '../skills/executor';
import * as fs from 'fs';
import * as path from 'path';

const skills = new Hono();

/**
 * GET /skills - 获取技能列表（支持搜索、分页、排序）
 * 查询参数：
 * - search: 搜索关键词（匹配名称和描述）
 * - page: 页码（默认 1）
 * - limit: 每页数量（默认 20）
 * - sortBy: 排序字段（name, id, 默认 name）
 * - sortOrder: 排序方向（asc, desc, 默认 asc）
 */
skills.get('/', async (c) => {
    try {
        // 解析查询参数
        const search = c.req.query('search') || '';
        const page = parseInt(c.req.query('page') || '1');
        const limit = parseInt(c.req.query('limit') || '20');
        const sortBy = c.req.query('sortBy') || 'name';
        const sortOrder = c.req.query('sortOrder') || 'asc';
        
        logger.info('获取技能列表', { search, page, limit, sortBy, sortOrder });
        
        // 从缓存加载所有技能
        let skillsList = await loadSkillsMetadata();
        
        // 搜索过滤
        if (search) {
            const searchLower = search.toLowerCase();
            skillsList = skillsList.filter(skill => 
                skill.name.toLowerCase().includes(searchLower) ||
                skill.description.toLowerCase().includes(searchLower) ||
                skill.id.toLowerCase().includes(searchLower)
            );
        }
        
        // 排序
        skillsList.sort((a, b) => {
            let aVal: string, bVal: string;
            
            if (sortBy === 'name') {
                aVal = a.name.toLowerCase();
                bVal = b.name.toLowerCase();
            } else {
                aVal = a.id.toLowerCase();
                bVal = b.id.toLowerCase();
            }
            
            if (sortOrder === 'desc') {
                return bVal.localeCompare(aVal);
            } else {
                return aVal.localeCompare(bVal);
            }
        });
        
        // 分页
        const total = skillsList.length;
        const totalPages = Math.ceil(total / limit);
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + limit;
        const paginatedSkills = skillsList.slice(startIndex, endIndex);
        
        return c.json({
            status: 'success',
            data: {
                skills: paginatedSkills,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages,
                    hasNext: page < totalPages,
                    hasPrev: page > 1
                }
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
 * POST /skills/validate - 验证技能定义
 * 请求体：
 * - metadata: YAML frontmatter 内容（字符串）
 * - script: TypeScript 脚本内容（字符串）
 * 
 * 验证内容：
 * - YAML frontmatter 格式
 * - 必需字段（name, description）
 * - 参数 Schema 格式
 * - TypeScript 基本语法（检查 execute 函数）
 */
skills.post('/validate', async (c) => {
    try {
        const body = await c.req.json();
        const { metadata: metadataStr, script } = body;
        
        logger.info('验证技能定义');
        
        const errors: Array<{ field: string; message: string; line?: number }> = [];
        const warnings: Array<{ field: string; message: string }> = [];
        
        // 1. 验证 YAML frontmatter
        let metadata: any;
        try {
            // 简单的 YAML 解析验证
            if (!metadataStr || typeof metadataStr !== 'string') {
                errors.push({
                    field: 'metadata',
                    message: 'metadata 必须是字符串'
                });
            } else {
                // 尝试解析 YAML（简化版）
                const lines = metadataStr.split('\n');
                metadata = {};
                
                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i].trim();
                    if (!line || line.startsWith('#')) continue;
                    
                    const colonIndex = line.indexOf(':');
                    if (colonIndex > 0) {
                        const key = line.substring(0, colonIndex).trim();
                        const value = line.substring(colonIndex + 1).trim();
                        metadata[key] = value;
                    }
                }
            }
        } catch (error: any) {
            errors.push({
                field: 'metadata',
                message: `YAML 格式错误: ${error.message}`
            });
        }
        
        // 2. 验证必需字段
        if (metadata) {
            if (!metadata.name || metadata.name === '') {
                errors.push({
                    field: 'metadata.name',
                    message: '缺少必需字段: name'
                });
            }
            
            if (!metadata.description || metadata.description === '') {
                errors.push({
                    field: 'metadata.description',
                    message: '缺少必需字段: description'
                });
            }
            
            // 验证参数 Schema（如果存在）
            if (metadata.params) {
                try {
                    // 这里简化处理，实际应该解析完整的 params 对象
                    if (typeof metadata.params === 'string' && metadata.params.trim() === '') {
                        warnings.push({
                            field: 'metadata.params',
                            message: 'params 字段为空'
                        });
                    }
                } catch (error: any) {
                    errors.push({
                        field: 'metadata.params',
                        message: `参数 Schema 格式错误: ${error.message}`
                    });
                }
            }
        }
        
        // 3. 验证 TypeScript 脚本
        if (script && typeof script === 'string') {
            // 检查是否包含 execute 函数
            if (!script.includes('execute')) {
                errors.push({
                    field: 'script',
                    message: '脚本必须包含 execute 函数'
                });
            }
            
            // 基本语法检查（检查括号匹配）
            const openBraces = (script.match(/{/g) || []).length;
            const closeBraces = (script.match(/}/g) || []).length;
            if (openBraces !== closeBraces) {
                errors.push({
                    field: 'script',
                    message: '括号不匹配'
                });
            }
            
            const openParens = (script.match(/\(/g) || []).length;
            const closeParens = (script.match(/\)/g) || []).length;
            if (openParens !== closeParens) {
                errors.push({
                    field: 'script',
                    message: '圆括号不匹配'
                });
            }
        } else if (!script) {
            warnings.push({
                field: 'script',
                message: '未提供脚本内容'
            });
        }
        
        // 返回验证结果
        const isValid = errors.length === 0;
        
        return c.json({
            status: 'success',
            data: {
                valid: isValid,
                errors,
                warnings
            }
        });
    } catch (error: any) {
        logger.error('验证技能失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '验证技能失败',
            error: error.message
        }, 500);
    }
});

/**
 * GET /skills/:id - 获取单个技能详情
 * 返回完整的 Skill 详情，包括：
 * - metadata: 元数据（name, description, version, author, params）
 * - content: SKILL.md 的正文内容
 * - script: process.ts 的源代码
 * - examples: 示例文件列表
 */
skills.get('/:id', async (c) => {
    try {
        const skillId = c.req.param('id');
        logger.info('获取技能详情', { skillId });
        
        // 加载完整的 Skill 数据
        const skill = await loadFullSkill(skillId);
        
        if (!skill) {
            return c.json({
                status: 'error',
                message: '技能不存在'
            }, 404);
        }
        
        // 读取脚本内容
        let scriptContent: string | undefined;
        if (skill.scriptPath && fs.existsSync(skill.scriptPath)) {
            scriptContent = fs.readFileSync(skill.scriptPath, 'utf-8');
        }
        
        // 检查示例文件
        const examplesDir = path.join(skill.path, 'examples');
        let examples: string[] = [];
        if (fs.existsSync(examplesDir)) {
            const files = fs.readdirSync(examplesDir);
            examples = files.filter(f => !f.startsWith('.'));
        }
        
        return c.json({
            status: 'success',
            data: {
                id: skill.id,
                metadata: skill.metadata,
                content: skill.content,
                script: scriptContent,
                scriptPath: skill.scriptPath,
                examples,
                hasExamples: examples.length > 0
            }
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
 * POST /skills - 创建新技能
 * 请求体：
 * - id: 技能 ID（kebab-case 格式）
 * - name: 技能名称
 * - description: 技能描述
 * - template: 模板名称（可选，如 'basic', 'api-call' 等）
 * - metadata: 额外的元数据（可选）
 * - script: 脚本内容（可选，如果不提供则使用模板或空白）
 */
skills.post('/', async (c) => {
    try {
        const body = await c.req.json();
        const { id: skillId, name, description, template, metadata: extraMetadata, script } = body;
        
        logger.info('创建新技能', { skillId, name, template });
        
        // 1. 验证必需字段
        if (!skillId || !name || !description) {
            return c.json({
                status: 'error',
                message: '缺少必需字段: id, name, description'
            }, 400);
        }
        
        // 2. 验证 ID 格式（kebab-case）
        const kebabCaseRegex = /^[a-z0-9]+(-[a-z0-9]+)*$/;
        if (!kebabCaseRegex.test(skillId)) {
            return c.json({
                status: 'error',
                message: 'Skill ID 必须是 kebab-case 格式（小写字母、数字和连字符）'
            }, 400);
        }
        
        // 3. 检查 ID 唯一性
        const existingSkills = await loadSkillsMetadata();
        if (existingSkills.some(s => s.id === skillId)) {
            return c.json({
                status: 'error',
                message: `Skill ID "${skillId}" 已存在`
            }, 409);
        }
        
        // 4. 获取 skills 目录
        const skillsDir = process.env.SKILLS_DIR || path.resolve(process.cwd(), '../../skills');
        const skillPath = path.join(skillsDir, skillId);
        
        // 5. 创建目录结构
        if (fs.existsSync(skillPath)) {
            return c.json({
                status: 'error',
                message: `技能目录已存在: ${skillPath}`
            }, 409);
        }
        
        fs.mkdirSync(skillPath, { recursive: true });
        fs.mkdirSync(path.join(skillPath, 'scripts'), { recursive: true });
        fs.mkdirSync(path.join(skillPath, 'examples'), { recursive: true });
        
        // 6. 生成 SKILL.md 内容
        const version = extraMetadata?.version || '1.0.0';
        const author = extraMetadata?.author || 'Unknown';
        
        let skillMdContent = `---
name: ${name}
description: ${description}
version: ${version}
author: ${author}
---

# ${name}

${description}

## 使用方法

TODO: 添加使用说明

## 参数

TODO: 定义参数

## 示例

TODO: 添加示例
`;
        
        // 7. 生成脚本内容
        let scriptContent = script;
        if (!scriptContent) {
            if (template === 'basic') {
                scriptContent = `/**
 * ${name}
 * ${description}
 */

export interface Params {
    // TODO: 定义参数类型
}

export async function execute(params: Params): Promise<any> {
    // TODO: 实现技能逻辑
    return {
        success: true,
        message: '执行成功'
    };
}
`;
            } else {
                // 空白模板
                scriptContent = `/**
 * ${name}
 */

export async function execute(params: any): Promise<any> {
    // TODO: 实现技能逻辑
    return {};
}
`;
            }
        }
        
        // 8. 写入文件
        try {
            fs.writeFileSync(path.join(skillPath, 'SKILL.md'), skillMdContent, 'utf-8');
            fs.writeFileSync(path.join(skillPath, 'scripts', 'process.ts'), scriptContent, 'utf-8');
            
            logger.info('技能文件创建成功', { skillPath });
        } catch (error: any) {
            // 创建失败，清理目录
            if (fs.existsSync(skillPath)) {
                fs.rmSync(skillPath, { recursive: true, force: true });
            }
            throw new Error(`写入文件失败: ${error.message}`);
        }
        
        // 9. 更新缓存
        await skillCache.updateSkill({
            id: skillId,
            name,
            description,
            scriptPath: path.join(skillPath, 'scripts', 'process.ts'),
            metadata: extraMetadata
        });
        
        logger.info('技能创建成功', { skillId });
        
        return c.json({
            status: 'success',
            message: '技能创建成功',
            data: {
                id: skillId,
                name,
                description,
                path: skillPath
            }
        }, 201);
    } catch (error: any) {
        logger.error('创建技能失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '创建技能失败',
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
 * 请求体：
 * - metadata: YAML frontmatter 内容（字符串）
 * - content: SKILL.md 正文内容（字符串）
 * - script: process.ts 脚本内容（字符串）
 * 
 * 实现事务性保存：
 * 1. 先写入文件系统
 * 2. 文件系统成功后更新数据库缓存
 * 3. 任一失败则回滚
 */
skills.put('/:id', async (c) => {
    try {
        const skillId = c.req.param('id');
        const body = await c.req.json();
        const { metadata: metadataStr, content, script } = body;
        
        logger.info('更新技能信息', { skillId });
        
        // 1. 验证技能是否存在
        const existingSkills = await loadSkillsMetadata();
        const existingSkill = existingSkills.find(s => s.id === skillId);
        
        if (!existingSkill) {
            return c.json({
                status: 'error',
                message: '技能不存在'
            }, 404);
        }
        
        // 2. 获取技能路径
        const skillsDir = process.env.SKILLS_DIR || path.resolve(process.cwd(), '../../skills');
        const skillPath = path.join(skillsDir, skillId);
        const skillMdPath = path.join(skillPath, 'SKILL.md');
        const scriptPath = path.join(skillPath, 'scripts', 'process.ts');
        
        // 3. 备份现有文件（用于回滚）
        let skillMdBackup: string | null = null;
        let scriptBackup: string | null = null;
        
        try {
            if (fs.existsSync(skillMdPath)) {
                skillMdBackup = fs.readFileSync(skillMdPath, 'utf-8');
            }
            if (fs.existsSync(scriptPath)) {
                scriptBackup = fs.readFileSync(scriptPath, 'utf-8');
            }
        } catch (error: any) {
            logger.error('备份文件失败', { error: error.message });
            throw new Error(`备份文件失败: ${error.message}`);
        }
        
        try {
            // 4. 写入文件系统
            if (metadataStr !== undefined && content !== undefined) {
                const newSkillMd = `---\n${metadataStr}\n---\n\n${content}`;
                fs.writeFileSync(skillMdPath, newSkillMd, 'utf-8');
                logger.debug('SKILL.md 更新成功');
            }
            
            if (script !== undefined) {
                fs.writeFileSync(scriptPath, script, 'utf-8');
                logger.debug('process.ts 更新成功');
            }
            
            // 5. 解析更新后的元数据
            let parsedMetadata: any = {};
            if (metadataStr) {
                const lines = metadataStr.split('\n');
                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed || trimmed.startsWith('#')) continue;
                    
                    const colonIndex = trimmed.indexOf(':');
                    if (colonIndex > 0) {
                        const key = trimmed.substring(0, colonIndex).trim();
                        const value = trimmed.substring(colonIndex + 1).trim();
                        parsedMetadata[key] = value;
                    }
                }
            }
            
            // 6. 更新数据库缓存
            await skillCache.updateSkill({
                id: skillId,
                name: parsedMetadata.name || existingSkill.name,
                description: parsedMetadata.description || existingSkill.description,
                scriptPath,
                metadata: parsedMetadata
            });
            
            logger.info('技能更新成功', { skillId });
            
            return c.json({
                status: 'success',
                message: '技能更新成功'
            });
        } catch (error: any) {
            // 7. 回滚文件系统
            logger.error('更新失败，开始回滚', { error: error.message });
            
            try {
                if (skillMdBackup !== null) {
                    fs.writeFileSync(skillMdPath, skillMdBackup, 'utf-8');
                }
                if (scriptBackup !== null) {
                    fs.writeFileSync(scriptPath, scriptBackup, 'utf-8');
                }
                logger.info('文件回滚成功');
            } catch (rollbackError: any) {
                logger.error('文件回滚失败', { error: rollbackError.message });
            }
            
            throw error;
        }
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
 * DELETE /skills/:id - 删除技能（软删除）
 * 实现软删除：
 * 1. 将技能目录移动到 .trash 目录
 * 2. 从数据库缓存中移除
 * 3. 返回删除确认信息
 */
skills.delete('/:id', async (c) => {
    try {
        const skillId = c.req.param('id');
        logger.info('删除技能', { skillId });
        
        // 1. 验证技能是否存在
        const existingSkills = await loadSkillsMetadata();
        const existingSkill = existingSkills.find(s => s.id === skillId);
        
        if (!existingSkill) {
            return c.json({
                status: 'error',
                message: '技能不存在'
            }, 404);
        }
        
        // 2. 获取路径
        const skillsDir = process.env.SKILLS_DIR || path.resolve(process.cwd(), '../../skills');
        const skillPath = path.join(skillsDir, skillId);
        const trashDir = path.join(skillsDir, '.trash');
        const trashPath = path.join(trashDir, `${skillId}_${Date.now()}`);
        
        // 3. 确保 .trash 目录存在
        if (!fs.existsSync(trashDir)) {
            fs.mkdirSync(trashDir, { recursive: true });
        }
        
        // 4. 移动到 .trash 目录（软删除）
        try {
            if (fs.existsSync(skillPath)) {
                fs.renameSync(skillPath, trashPath);
                logger.info('技能已移动到回收站', { skillId, trashPath });
            } else {
                logger.warn('技能目录不存在', { skillPath });
            }
        } catch (error: any) {
            logger.error('移动到回收站失败', { error: error.message });
            throw new Error(`移动到回收站失败: ${error.message}`);
        }
        
        // 5. 从数据库缓存中删除
        const deleted = await skillCache.deleteSkill(skillId);
        
        if (!deleted) {
            logger.warn('技能在缓存中不存在', { skillId });
        }
        
        return c.json({
            status: 'success',
            message: '技能删除成功',
            data: {
                id: skillId,
                name: existingSkill.name,
                trashPath
            }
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
 * POST /skills/:id/test - 测试技能执行
 * 请求体：
 * - params: 技能参数（对象）
 * 
 * 返回：
 * - success: 是否成功
 * - output: 执行结果
 * - error: 错误信息（如果失败）
 * - duration: 执行耗时（毫秒）
 */
skills.post('/:id/test', async (c) => {
    try {
        const skillId = c.req.param('id');
        const body = await c.req.json();
        const { params } = body;
        
        logger.info('测试技能执行', { skillId, params });
        
        // 1. 加载完整的 Skill
        const skill = await loadFullSkill(skillId);
        
        if (!skill) {
            return c.json({
                status: 'error',
                message: '技能不存在'
            }, 404);
        }
        
        if (!skill.scriptPath) {
            return c.json({
                status: 'error',
                message: '技能没有可执行脚本'
            }, 400);
        }
        
        // 2. 验证参数（如果有参数 Schema）
        if (skill.metadata.params && params) {
            const validation = validateParams(params, skill.metadata.params);
            if (!validation.valid) {
                return c.json({
                    status: 'error',
                    message: '参数验证失败',
                    errors: validation.errors
                }, 400);
            }
        }
        
        // 3. 执行技能
        const startTime = Date.now();
        const result = await executeSkill(skill, params || {});
        const duration = Date.now() - startTime;
        
        // 4. 记录测试历史到数据库（可选）
        try {
            const { pool } = await import('../config/database');
            await pool.query(
                `INSERT INTO skill_test_history (skill_id, params, result, success, duration, tested_at)
                 VALUES ($1, $2, $3, $4, $5, NOW())`,
                [
                    skillId,
                    JSON.stringify(params || {}),
                    JSON.stringify(result.output),
                    result.success,
                    duration
                ]
            );
        } catch (dbError: any) {
            logger.warn('记录测试历史失败', { error: dbError.message });
            // 不影响测试结果返回
        }
        
        // 5. 返回结果
        return c.json({
            status: 'success',
            data: {
                success: result.success,
                output: result.output,
                error: result.error,
                duration,
                timestamp: new Date().toISOString()
            }
        });
    } catch (error: any) {
        logger.error('测试技能失败', { error: error.message });
        return c.json({
            status: 'error',
            message: '测试技能失败',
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
