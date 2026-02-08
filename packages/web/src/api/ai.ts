/**
 * AI 服务 API 客户端
 */

import type {
  GenerateSkillRequest,
  GenerateSkillResponse,
  ImproveSkillRequest,
  ImproveSkillResponse,
  AIServiceStatus
} from '../types/ai';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8910';

/**
 * 生成 Skill
 */
export async function generateSkill(request: GenerateSkillRequest): Promise<GenerateSkillResponse> {
  const response = await fetch(`${API_BASE_URL}/api/ai/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(request)
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Skill 生成失败');
  }

  const result = await response.json();
  return result.data;
}

/**
 * 改进 Skill
 */
export async function improveSkill(request: ImproveSkillRequest): Promise<ImproveSkillResponse> {
  const response = await fetch(`${API_BASE_URL}/api/ai/improve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(request)
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Skill 分析失败');
  }

  const result = await response.json();
  return result.data;
}

/**
 * 检查 AI 服务状态
 */
export async function checkAIServiceStatus(): Promise<AIServiceStatus> {
  const response = await fetch(`${API_BASE_URL}/api/ai/status`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json'
    }
  });

  if (!response.ok) {
    throw new Error('无法获取 AI 服务状态');
  }

  const result = await response.json();
  return result.data;
}
