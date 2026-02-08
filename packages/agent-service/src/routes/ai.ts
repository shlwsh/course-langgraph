/**
 * AI 服务 API 路由
 * 提供 Skill 生成、改进、验证等 AI 功能
 */

import { Hono } from 'hono';
import { logger } from '../config/index';
import { createAIService } from '../services/ai-service';
import type { GenerateSkillRequest, ImproveSkillRequest } from '../services/ai-service';

const ai = new Hono();

// 创建 AI 服务实例
const aiService = createAIService();

/**
 * POST /ai/generate - AI 生成 Skill
 * 
 * 请求体：
 * - description: 用户描述（必需）
 * - language: 语言（'zh' | 'en'，默认 'zh'）
 * - examples: 参考示例数组（可选）
 * - preferences: 用户偏好（可选）
 * 
 * 返回：
 * - metadata: 生成的元数据
 * - script: 生成的脚本
 * - log: 生成日志
 * - confidence: 置信度（0-1）
 */
ai.post('/generate', async (c) => {
    try {
        const body = await c.req.json();
        const { description, language = 'zh', examples, preferences } = body;
        
        // 验证必需字段
        if (!description || typeof description !== 'string' || description.trim() === '') {
            return c.json({
                status: 'error',
                message: '缺少必需字段: description'
            }, 400);
        }
        
        logger.info('[AI路由] 收到 Skill 生成请求', { 
            description: description.substring(0, 100),
            language,
            hasExamples: !!examples,
            hasPreferences: !!preferences
        });
        
        // 检查 AI 服务可用性
        const isAvailable = await aiService.checkAvailability();
        if (!isAvailable) {
            return c.json({
                status: 'error',
                message: 'AI 服务不可用，请检查 Ollama 是否正常运行'
            }, 503);
        }
        
        // 构建请求
        const request: GenerateSkillRequest = {
            description: description.trim(),
            language,
            examples: examples || [],
            preferences: preferences || {}
        };
        
        // 调用 AI 服务生成 Skill
        const startTime = Date.now();
        const result = await aiService.generateSkill(request);
        const duration = Date.now() - startTime;
        
        logger.info('[AI路由] Skill 生成成功', {
            duration,
            confidence: result.confidence,
            logSteps: result.log.length
        });
        
        // 返回结果
        return c.json({
            status: 'success',
            data: {
                metadata: result.metadata,
                script: result.script,
                log: result.log,
                confidence: result.confidence,
                duration
            }
        });
    } catch (error: any) {
        logger.error('[AI路由] Skill 生成失败', { error: error.message });
        
        // 根据错误类型返回不同的状态码
        if (error.message.includes('超时')) {
            return c.json({
                status: 'error',
                message: 'AI 服务响应超时，请稍后重试',
                error: error.message
            }, 504);
        }
        
        return c.json({
            status: 'error',
            message: 'Skill 生成失败',
            error: error.message
        }, 500);
    }
});

/**
 * POST /ai/improve - AI 改进 Skill
 * 
 * 请求体：
 * - skillId: Skill ID（必需）
 * - currentCode: 当前代码（必需）
 *   - metadata: YAML frontmatter
 *   - script: TypeScript 脚本
 * - aspects: 检查方面数组（必需）
 * - context: 上下文信息（可选）
 * 
 * 返回：
 * - suggestions: 改进建议数组
 * - overallScore: 整体评分
 */
ai.post('/improve', async (c) => {
    try {
        const body = await c.req.json();
        const { skillId, currentCode, aspects, context } = body;
        
        // 验证必需字段
        if (!skillId || typeof skillId !== 'string') {
            return c.json({
                status: 'error',
                message: '缺少必需字段: skillId'
            }, 400);
        }
        
        if (!currentCode || !currentCode.metadata || !currentCode.script) {
            return c.json({
                status: 'error',
                message: '缺少必需字段: currentCode (metadata, script)'
            }, 400);
        }
        
        if (!aspects || !Array.isArray(aspects) || aspects.length === 0) {
            return c.json({
                status: 'error',
                message: '缺少必需字段: aspects（至少选择一个检查方面）'
            }, 400);
        }
        
        // 验证 aspects 的值
        const validAspects = ['quality', 'error-handling', 'performance', 'security', 'documentation'];
        const invalidAspects = aspects.filter(a => !validAspects.includes(a));
        if (invalidAspects.length > 0) {
            return c.json({
                status: 'error',
                message: `无效的检查方面: ${invalidAspects.join(', ')}`,
                validAspects
            }, 400);
        }
        
        logger.info('[AI路由] 收到 Skill 改进请求', { 
            skillId,
            aspects,
            hasContext: !!context
        });
        
        // 检查 AI 服务可用性
        const isAvailable = await aiService.checkAvailability();
        if (!isAvailable) {
            return c.json({
                status: 'error',
                message: 'AI 服务不可用，请检查 Ollama 是否正常运行'
            }, 503);
        }
        
        // 构建请求
        const request: ImproveSkillRequest = {
            skillId,
            currentCode: {
                metadata: currentCode.metadata,
                script: currentCode.script
            },
            aspects,
            context: context || {}
        };
        
        // 调用 AI 服务分析 Skill
        const startTime = Date.now();
        const result = await aiService.improveSkill(request);
        const duration = Date.now() - startTime;
        
        logger.info('[AI路由] Skill 分析完成', {
            skillId,
            duration,
            suggestionsCount: result.suggestions.length
        });
        
        // 返回结果
        return c.json({
            status: 'success',
            data: {
                suggestions: result.suggestions,
                overallScore: result.overallScore,
                duration
            }
        });
    } catch (error: any) {
        logger.error('[AI路由] Skill 分析失败', { error: error.message });
        
        // 根据错误类型返回不同的状态码
        if (error.message.includes('超时')) {
            return c.json({
                status: 'error',
                message: 'AI 服务响应超时，请稍后重试',
                error: error.message
            }, 504);
        }
        
        return c.json({
            status: 'error',
            message: 'Skill 分析失败',
            error: error.message
        }, 500);
    }
});

/**
 * GET /ai/status - 检查 AI 服务状态
 * 
 * 返回：
 * - available: 是否可用
 * - config: 配置信息
 */
ai.get('/status', async (c) => {
    try {
        logger.info('[AI路由] 检查 AI 服务状态');
        
        const isAvailable = await aiService.checkAvailability();
        
        // 根据环境变量决定返回哪个配置
        const provider = process.env.DASHSCOPE_API_KEY ? 'dashscope' : 'ollama';
        const baseUrl = provider === 'dashscope'
            ? (process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1')
            : (process.env.OLLAMA_BASE_URL || 'http://localhost:11434');
        
        return c.json({
            status: 'success',
            data: {
                available: isAvailable,
                config: {
                    provider,
                    baseUrl,
                    model: process.env.DASHSCOPE_MODEL || 'qwen2.5-coder:7b',
                    temperature: parseFloat(process.env.LLM_TEMPERATURE || '0.7')
                }
            }
        });
    } catch (error: any) {
        logger.error('[AI路由] 检查 AI 服务状态失败', { error: error.message });
        
        return c.json({
            status: 'error',
            message: '检查 AI 服务状态失败',
            error: error.message
        }, 500);
    }
});

export { ai };
