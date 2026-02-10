/**
 * 模式切换器
 * 
 * 管理文本编辑模式和工作流设计模式之间的切换，
 * 包括数据转换、草稿管理和状态同步。
 */

import type { WorkflowData } from '../types/workflow';
import type { WorkflowDSL } from '../types/workflow-dsl';
import { workflowDataToDSL, dslToWorkflowData, parseWorkflowDSL } from './workflow-dsl-parser';
import { mergeWorkflowToFrontmatter, extractFrontmatter, extractBody, mergeFrontmatterAndBody } from './workflow-dsl-serializer';
import { workflowToCode } from './workflow-converter';

/**
 * 切换结果
 */
export interface SwitchResult {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * 文本模式切换结果
 */
export interface TextModeSwitchResult extends SwitchResult {
  metadata?: string;
  script?: string;
}

/**
 * 工作流模式切换结果
 */
export interface WorkflowModeSwitchResult extends SwitchResult {
  workflowData?: WorkflowData;
}

/**
 * 从工作流模式切换到文本模式
 * 
 * @param workflowData - 当前画布数据
 * @param existingMetadata - 现有 SKILL.md frontmatter
 * @returns 更新后的 SKILL.md 内容和 process.ts 代码
 */
export function switchToTextMode(
  workflowData: WorkflowData,
  existingMetadata: string
): TextModeSwitchResult {
  try {
    console.log('开始切换到文本模式', { nodeCount: workflowData.nodes.length });

    // 1. 将 WorkflowData 转换为 WorkflowDSL
    const dsl: WorkflowDSL = workflowDataToDSL(workflowData, 'workflow');

    // 2. 合并到 frontmatter
    const updatedFrontmatter = mergeWorkflowToFrontmatter(existingMetadata, dsl);

    // 3. 生成 process.ts 代码
    const conversionResult = workflowToCode(workflowData);

    if (conversionResult.issues && conversionResult.issues.some(i => i.type === 'error')) {
      const errorMessages = conversionResult.issues
        .filter(i => i.type === 'error')
        .map(i => i.message)
        .join('; ');
      
      console.error('工作流转换为代码失败:', errorMessages);
      
      return {
        success: false,
        error: `转换失败: ${errorMessages}`
      };
    }

    console.log('切换到文本模式成功');

    return {
      success: true,
      metadata: updatedFrontmatter,
      script: conversionResult.script
    };
  } catch (error: any) {
    console.error('切换到文本模式失败:', error);
    
    return {
      success: false,
      error: `切换失败: ${error.message}`
    };
  }
}

/**
 * 从文本模式切换到工作流模式
 * 
 * @param metadata - SKILL.md frontmatter
 * @returns 工作流数据或错误信息
 */
export function switchToWorkflowMode(metadata: string): WorkflowModeSwitchResult {
  try {
    console.log('开始切换到工作流模式');

    // 1. 解析 workflow 字段
    const parseResult = parseWorkflowDSL(metadata);

    if (!parseResult.success) {
      const errorMessages = parseResult.errors
        ?.map(e => e.message)
        .join('; ') || '未知错误';
      
      console.error('解析 workflow 失败:', errorMessages);
      
      return {
        success: false,
        error: `解析失败: ${errorMessages}`
      };
    }

    if (!parseResult.data) {
      console.warn('未找到 workflow 定义');
      
      return {
        success: false,
        error: '未找到 workflow 定义'
      };
    }

    // 2. 转换为 WorkflowData
    const workflowData = dslToWorkflowData(parseResult.data);

    console.log('切换到工作流模式成功', { nodeCount: workflowData.nodes.length });

    return {
      success: true,
      workflowData
    };
  } catch (error: any) {
    console.error('切换到工作流模式失败:', error);
    
    return {
      success: false,
      error: `切换失败: ${error.message}`
    };
  }
}

/**
 * 草稿数据
 */
interface DraftData {
  content: any;
  timestamp: number;
}

/**
 * 草稿过期时间（24小时）
 */
const DRAFT_EXPIRY_MS = 24 * 60 * 60 * 1000;

/**
 * 保存草稿到 localStorage
 * 
 * @param skillId - 技能 ID
 * @param mode - 模式（'text' 或 'workflow'）
 * @param content - 草稿内容
 */
export function saveDraft(skillId: string, mode: string, content: any): void {
  try {
    const key = `skill_draft_${skillId}_${mode}`;
    const draft: DraftData = {
      content,
      timestamp: Date.now()
    };

    localStorage.setItem(key, JSON.stringify(draft));
    console.log('草稿已保存', { skillId, mode });
  } catch (error: any) {
    console.error('保存草稿失败:', error);
  }
}

/**
 * 从 localStorage 恢复草稿
 * 
 * @param skillId - 技能 ID
 * @param mode - 模式（'text' 或 'workflow'）
 * @returns 草稿内容，如果不存在或已过期则返回 null
 */
export function loadDraft(skillId: string, mode: string): any | null {
  try {
    const key = `skill_draft_${skillId}_${mode}`;
    const draftStr = localStorage.getItem(key);

    if (!draftStr) {
      return null;
    }

    const draft: DraftData = JSON.parse(draftStr);

    // 检查是否过期
    if (Date.now() - draft.timestamp > DRAFT_EXPIRY_MS) {
      console.log('草稿已过期，自动删除', { skillId, mode });
      localStorage.removeItem(key);
      return null;
    }

    console.log('草稿已恢复', { skillId, mode });
    return draft.content;
  } catch (error: any) {
    console.error('恢复草稿失败:', error);
    return null;
  }
}

/**
 * 清除草稿
 * 
 * @param skillId - 技能 ID
 * @param mode - 模式（'text' 或 'workflow'），如果不指定则清除所有模式的草稿
 */
export function clearDraft(skillId: string, mode?: string): void {
  try {
    if (mode) {
      const key = `skill_draft_${skillId}_${mode}`;
      localStorage.removeItem(key);
      console.log('草稿已清除', { skillId, mode });
    } else {
      // 清除所有模式的草稿
      ['text', 'workflow'].forEach(m => {
        const key = `skill_draft_${skillId}_${m}`;
        localStorage.removeItem(key);
      });
      console.log('所有草稿已清除', { skillId });
    }
  } catch (error: any) {
    console.error('清除草稿失败:', error);
  }
}

/**
 * 保存最后编辑模式
 * 
 * @param skillId - 技能 ID
 * @param mode - 模式（'text' 或 'workflow'）
 */
export function saveLastMode(skillId: string, mode: string): void {
  try {
    const key = `skill_last_mode_${skillId}`;
    localStorage.setItem(key, mode);
    console.log('最后编辑模式已保存', { skillId, mode });
  } catch (error: any) {
    console.error('保存最后编辑模式失败:', error);
  }
}

/**
 * 获取最后编辑模式
 * 
 * @param skillId - 技能 ID
 * @returns 最后编辑模式，如果不存在则返回 'text'
 */
export function getLastMode(skillId: string): string {
  try {
    const key = `skill_last_mode_${skillId}`;
    const mode = localStorage.getItem(key);
    return mode || 'text';
  } catch (error: any) {
    console.error('获取最后编辑模式失败:', error);
    return 'text';
  }
}

/**
 * 保存画布视口状态
 * 
 * @param skillId - 技能 ID
 * @param viewport - 视口状态
 */
export function saveViewport(
  skillId: string,
  viewport: { zoom: number; x: number; y: number }
): void {
  try {
    const key = `skill_viewport_${skillId}`;
    localStorage.setItem(key, JSON.stringify(viewport));
    console.log('画布视口状态已保存', { skillId, viewport });
  } catch (error: any) {
    console.error('保存画布视口状态失败:', error);
  }
}

/**
 * 获取画布视口状态
 * 
 * @param skillId - 技能 ID
 * @returns 视口状态，如果不存在则返回默认值
 */
export function getViewport(skillId: string): { zoom: number; x: number; y: number } {
  try {
    const key = `skill_viewport_${skillId}`;
    const viewportStr = localStorage.getItem(key);

    if (!viewportStr) {
      return { zoom: 1, x: 0, y: 0 };
    }

    return JSON.parse(viewportStr);
  } catch (error: any) {
    console.error('获取画布视口状态失败:', error);
    return { zoom: 1, x: 0, y: 0 };
  }
}

/**
 * 清理过期的草稿
 * 
 * 遍历所有 localStorage 中的草稿，删除过期的
 */
export function cleanupExpiredDrafts(): void {
  try {
    const now = Date.now();
    const keysToRemove: string[] = [];

    // 遍历所有 localStorage 键
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      
      if (key && key.startsWith('skill_draft_')) {
        try {
          const draftStr = localStorage.getItem(key);
          if (draftStr) {
            const draft: DraftData = JSON.parse(draftStr);
            
            if (now - draft.timestamp > DRAFT_EXPIRY_MS) {
              keysToRemove.push(key);
            }
          }
        } catch (error) {
          // 解析失败的草稿也删除
          keysToRemove.push(key);
        }
      }
    }

    // 删除过期的草稿
    keysToRemove.forEach(key => {
      localStorage.removeItem(key);
    });

    if (keysToRemove.length > 0) {
      console.log('已清理过期草稿', { count: keysToRemove.length });
    }
  } catch (error: any) {
    console.error('清理过期草稿失败:', error);
  }
}
