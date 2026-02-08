/**
 * Skill 管理 Store
 * 管理技能列表、当前技能和相关状态
 */

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { SkillBrief, SkillDetail, SkillMetadata } from '../types/skill';
import * as skillApi from '../api/skills';

export const useSkillStore = defineStore('skill', () => {
  // 状态
  const skills = ref<SkillBrief[]>([]);
  const currentSkill = ref<SkillDetail | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  
  // 分页状态
  const currentPage = ref(1);
  const pageSize = ref(20);
  const totalSkills = ref(0);
  
  // 搜索和排序状态
  const searchQuery = ref('');
  const sortBy = ref<'name' | 'id'>('name');
  const sortOrder = ref<'asc' | 'desc'>('asc');
  
  // 缓存
  const skillDetailsCache = ref<Map<string, { data: SkillDetail; timestamp: number }>>(new Map());
  const listCache = ref<Map<string, { skills: SkillBrief[]; total: number; timestamp: number }>>(new Map());
  const CACHE_TTL = 5 * 60 * 1000; // 5 分钟缓存过期时间
  
  // 计算属性
  const totalPages = computed(() => Math.ceil(totalSkills.value / pageSize.value));
  
  const hasNextPage = computed(() => currentPage.value < totalPages.value);
  const hasPrevPage = computed(() => currentPage.value > 1);
  
  /**
   * 生成列表缓存键
   */
  function getListCacheKey(): string {
    return `${searchQuery.value}_${sortBy.value}_${sortOrder.value}_${currentPage.value}_${pageSize.value}`;
  }
  
  /**
   * 检查缓存是否有效
   */
  function isCacheValid(timestamp: number): boolean {
    return Date.now() - timestamp < CACHE_TTL;
  }
  
  /**
   * 清空所有缓存
   */
  function clearAllCache() {
    skillDetailsCache.value.clear();
    listCache.value.clear();
  }
  
  /**
   * 清空列表缓存
   */
  function clearListCache() {
    listCache.value.clear();
  }
  
  /**
   * 清空详情缓存
   */
  function clearDetailCache(id?: string) {
    if (id) {
      skillDetailsCache.value.delete(id);
    } else {
      skillDetailsCache.value.clear();
    }
  }
  
  // Actions
  
  /**
   * 加载技能列表（带缓存）
   */
  async function loadSkills(forceRefresh = false) {
    const cacheKey = getListCacheKey();
    
    // 检查缓存
    if (!forceRefresh && listCache.value.has(cacheKey)) {
      const cached = listCache.value.get(cacheKey)!;
      if (isCacheValid(cached.timestamp)) {
        skills.value = cached.skills;
        totalSkills.value = cached.total;
        return;
      }
    }
    
    loading.value = true;
    error.value = null;
    
    try {
      const result = await skillApi.getSkills({
        page: currentPage.value,
        limit: pageSize.value,
        search: searchQuery.value || undefined,
        sortBy: sortBy.value,
        sortOrder: sortOrder.value
      });
      
      skills.value = result.skills;
      totalSkills.value = result.pagination.total;
      
      // 更新缓存
      listCache.value.set(cacheKey, {
        skills: result.skills,
        total: result.pagination.total,
        timestamp: Date.now()
      });
    } catch (err: any) {
      error.value = err.message || '加载技能列表失败';
      throw err;
    } finally {
      loading.value = false;
    }
  }
  
  /**
   * 加载技能详情（带缓存）
   */
  async function loadSkillDetail(id: string, forceRefresh = false) {
    // 检查缓存
    if (!forceRefresh && skillDetailsCache.value.has(id)) {
      const cached = skillDetailsCache.value.get(id)!;
      if (isCacheValid(cached.timestamp)) {
        currentSkill.value = cached.data;
        return;
      }
    }
    
    loading.value = true;
    error.value = null;
    
    try {
      const detail = await skillApi.getSkillDetail(id);
      currentSkill.value = detail;
      
      // 更新缓存
      skillDetailsCache.value.set(id, {
        data: detail,
        timestamp: Date.now()
      });
    } catch (err: any) {
      error.value = err.message || '加载技能详情失败';
      throw err;
    } finally {
      loading.value = false;
    }
  }
  
  /**
   * 创建技能
   */
  async function createSkill(data: {
    id: string;
    name: string;
    description: string;
    template?: string;
    metadata?: Record<string, any>;
    script?: string;
  }) {
    loading.value = true;
    error.value = null;
    
    try {
      await skillApi.createSkill(data);
      clearListCache(); // 清空列表缓存
      await loadSkills(true); // 强制刷新列表
    } catch (err: any) {
      error.value = err.message || '创建技能失败';
      throw err;
    } finally {
      loading.value = false;
    }
  }
  
  /**
   * 更新技能
   */
  async function updateSkill(id: string, data: {
    metadata?: string;
    content?: string;
    script?: string;
  }) {
    loading.value = true;
    error.value = null;
    
    try {
      await skillApi.updateSkill(id, data);
      
      // 清空相关缓存
      clearDetailCache(id);
      clearListCache();
      
      // 如果当前正在查看这个技能，重新加载详情
      if (currentSkill.value?.id === id) {
        await loadSkillDetail(id, true);
      }
      
      await loadSkills(true); // 强制刷新列表
    } catch (err: any) {
      error.value = err.message || '更新技能失败';
      throw err;
    } finally {
      loading.value = false;
    }
  }
  
  /**
   * 删除技能
   */
  async function deleteSkill(id: string) {
    loading.value = true;
    error.value = null;
    
    try {
      await skillApi.deleteSkill(id);
      
      // 清空相关缓存
      clearDetailCache(id);
      clearListCache();
      
      // 如果删除的是当前技能，清空当前技能
      if (currentSkill.value?.id === id) {
        currentSkill.value = null;
      }
      
      await loadSkills(true); // 强制刷新列表
    } catch (err: any) {
      error.value = err.message || '删除技能失败';
      throw err;
    } finally {
      loading.value = false;
    }
  }
  
  /**
   * 测试技能
   */
  async function testSkill(id: string, params: any) {
    loading.value = true;
    error.value = null;
    
    try {
      return await skillApi.testSkill(id, params);
    } catch (err: any) {
      error.value = err.message || '测试技能失败';
      throw err;
    } finally {
      loading.value = false;
    }
  }
  
  /**
   * 验证技能
   */
  async function validateSkill(data: { metadata: string; script: string }) {
    loading.value = true;
    error.value = null;
    
    try {
      return await skillApi.validateSkill(data);
    } catch (err: any) {
      error.value = err.message || '验证技能失败';
      throw err;
    } finally {
      loading.value = false;
    }
  }
  
  /**
   * 刷新缓存
   */
  async function refreshCache() {
    loading.value = true;
    error.value = null;
    
    try {
      await skillApi.refreshCache();
      clearAllCache(); // 清空所有缓存
      await loadSkills(true); // 强制刷新列表
    } catch (err: any) {
      error.value = err.message || '刷新缓存失败';
      throw err;
    } finally {
      loading.value = false;
    }
  }
  
  /**
   * 设置搜索关键词
   */
  function setSearchQuery(query: string) {
    searchQuery.value = query;
    currentPage.value = 1; // 重置到第一页
  }
  
  /**
   * 设置排序
   */
  function setSort(field: 'name' | 'id', order: 'asc' | 'desc') {
    sortBy.value = field;
    sortOrder.value = order;
  }
  
  /**
   * 切换排序
   */
  function toggleSort(field: 'name' | 'id') {
    if (sortBy.value === field) {
      sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy.value = field;
      sortOrder.value = 'asc';
    }
  }
  
  /**
   * 切换页码
   */
  function setPage(page: number) {
    if (page < 1 || page > totalPages.value) return;
    currentPage.value = page;
  }
  
  /**
   * 下一页
   */
  function nextPage() {
    if (hasNextPage.value) {
      currentPage.value++;
    }
  }
  
  /**
   * 上一页
   */
  function prevPage() {
    if (hasPrevPage.value) {
      currentPage.value--;
    }
  }
  
  /**
   * 清空当前技能
   */
  function clearCurrentSkill() {
    currentSkill.value = null;
  }
  
  /**
   * 清空错误
   */
  function clearError() {
    error.value = null;
  }
  
  return {
    // 状态
    skills,
    currentSkill,
    loading,
    error,
    currentPage,
    pageSize,
    totalSkills,
    searchQuery,
    sortBy,
    sortOrder,
    
    // 计算属性
    totalPages,
    hasNextPage,
    hasPrevPage,
    
    // Actions
    loadSkills,
    loadSkillDetail,
    createSkill,
    updateSkill,
    deleteSkill,
    testSkill,
    validateSkill,
    refreshCache,
    setSearchQuery,
    setSort,
    toggleSort,
    setPage,
    nextPage,
    prevPage,
    clearCurrentSkill,
    clearError,
    clearAllCache,
    clearListCache,
    clearDetailCache
  };
});
