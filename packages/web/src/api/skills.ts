/**
 * Skill 管理 API 封装
 */

import { API_BASE } from '../config/api';
import type {
  SkillBrief,
  SkillDetail,
  SkillListResponse,
  ValidationResult,
  TestResult,
  CreateSkillParams,
  UpdateSkillParams
} from '../types/skill';

/**
 * API 响应包装
 */
interface ApiResponse<T = any> {
  status: 'success' | 'error';
  data?: T;
  message?: string;
  error?: string;
}

/**
 * 处理 API 响应
 */
async function handleResponse<T>(response: Response): Promise<T> {
  const data: ApiResponse<T> = await response.json();
  
  if (data.status === 'error') {
    throw new Error(data.message || data.error || '请求失败');
  }
  
  return data.data as T;
}

/**
 * 获取技能列表
 */
export async function getSkills(params?: {
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: 'name' | 'id';
  sortOrder?: 'asc' | 'desc';
}): Promise<SkillListResponse> {
  const queryParams = new URLSearchParams();
  
  if (params?.search) queryParams.append('search', params.search);
  if (params?.page) queryParams.append('page', params.page.toString());
  if (params?.limit) queryParams.append('limit', params.limit.toString());
  if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
  if (params?.sortOrder) queryParams.append('sortOrder', params.sortOrder);
  
  const response = await fetch(`${API_BASE}/skills?${queryParams}`);
  return handleResponse<SkillListResponse>(response);
}

/**
 * 获取技能详情
 */
export async function getSkillDetail(id: string): Promise<SkillDetail> {
  const response = await fetch(`${API_BASE}/skills/${id}`);
  return handleResponse<SkillDetail>(response);
}

/**
 * 创建技能
 */
export async function createSkill(params: CreateSkillParams): Promise<void> {
  const response = await fetch(`${API_BASE}/skills`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  
  await handleResponse(response);
}

/**
 * 更新技能
 */
export async function updateSkill(id: string, params: UpdateSkillParams): Promise<void> {
  const response = await fetch(`${API_BASE}/skills/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  
  await handleResponse(response);
}

/**
 * 删除技能
 */
export async function deleteSkill(id: string): Promise<void> {
  const response = await fetch(`${API_BASE}/skills/${id}`, {
    method: 'DELETE'
  });
  
  await handleResponse(response);
}

/**
 * 验证技能
 */
export async function validateSkill(params: {
  metadata: string;
  script: string;
}): Promise<ValidationResult> {
  const response = await fetch(`${API_BASE}/skills/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  
  return handleResponse<ValidationResult>(response);
}

/**
 * 测试技能
 */
export async function testSkill(id: string, params: any): Promise<TestResult> {
  const response = await fetch(`${API_BASE}/skills/${id}/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ params })
  });
  
  return handleResponse<TestResult>(response);
}

/**
 * 刷新缓存
 */
export async function refreshCache(): Promise<void> {
  const response = await fetch(`${API_BASE}/skills/refresh`, {
    method: 'POST'
  });
  
  await handleResponse(response);
}

/**
 * 清空缓存
 */
export async function clearCache(): Promise<void> {
  const response = await fetch(`${API_BASE}/skills/clear`, {
    method: 'POST'
  });
  
  await handleResponse(response);
}

/**
 * 获取缓存统计
 */
export async function getCacheStats(): Promise<{
  total: number;
  lastUpdated: string | null;
}> {
  const response = await fetch(`${API_BASE}/skills/stats`);
  return handleResponse(response);
}
