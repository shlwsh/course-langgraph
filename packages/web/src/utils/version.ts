/**
 * 版本管理工具函数
 * 提供版本信息获取、升级等功能
 */

import { VERSION_API_ENDPOINTS, type FrontendVersionInfo } from '@/constants/version'

/**
 * API响应接口
 */
interface ApiResponse<T = any> {
  status: 'success' | 'error'
  data?: T
  message?: string
  timestamp: string
}

/**
 * 版本升级请求接口
 */
interface VersionUpgradeRequest {
  description?: string
  force?: boolean
}

/**
 * 版本升级结果接口
 */
interface VersionUpgradeResult {
  success: boolean
  oldVersion: string
  newVersion: string
  upgraded: boolean
  timestamp: string
  error?: string
  versionInfo?: FrontendVersionInfo
}

/**
 * 版本历史接口
 */
interface VersionHistoryResponse {
  versions: FrontendVersionInfo[]
  currentVersion: string
  lastUpdated: string
  totalCount: number
  offset: number
  limit: number
  hasMore: boolean
}

/**
 * 版本统计接口
 */
interface VersionStats {
  currentVersion: string
  totalVersions: number
  todayVersions: number
  lastUpdated: string
  systemAge: number
}

/**
 * HTTP请求封装
 */
async function apiRequest<T>(
  url: string, 
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    },
    ...options
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`)
  }

  const result: ApiResponse<T> = await response.json()
  
  if (result.status === 'error') {
    throw new Error(result.message || '请求失败')
  }

  return result.data as T
}

/**
 * 获取当前版本信息
 * @returns 版本信息
 */
export async function getVersion(): Promise<FrontendVersionInfo> {
  try {
    const data = await apiRequest<FrontendVersionInfo>(VERSION_API_ENDPOINTS.GET_VERSION)
    return data
  } catch (error: any) {
    console.error('获取版本信息失败:', error)
    throw new Error(`获取版本信息失败: ${error.message}`)
  }
}

/**
 * 升级版本
 * @param description 版本描述
 * @param force 是否强制升级
 * @returns 升级结果
 */
export async function upgradeVersion(
  description?: string, 
  force: boolean = false
): Promise<VersionUpgradeResult> {
  try {
    const requestBody: VersionUpgradeRequest = { description, force }
    
    const data = await apiRequest<VersionUpgradeResult>(
      VERSION_API_ENDPOINTS.UPGRADE_VERSION,
      {
        method: 'POST',
        body: JSON.stringify(requestBody)
      }
    )
    
    return data
  } catch (error: any) {
    console.error('版本升级失败:', error)
    throw new Error(`版本升级失败: ${error.message}`)
  }
}

/**
 * 获取版本历史
 * @param limit 限制数量
 * @param offset 偏移量
 * @returns 版本历史
 */
export async function getVersionHistory(
  limit: number = 10, 
  offset: number = 0
): Promise<VersionHistoryResponse> {
  try {
    const url = `${VERSION_API_ENDPOINTS.GET_HISTORY}?limit=${limit}&offset=${offset}`
    const data = await apiRequest<VersionHistoryResponse>(url)
    return data
  } catch (error: any) {
    console.error('获取版本历史失败:', error)
    throw new Error(`获取版本历史失败: ${error.message}`)
  }
}

/**
 * 获取版本统计信息
 * @returns 版本统计
 */
export async function getVersionStats(): Promise<VersionStats> {
  try {
    const data = await apiRequest<VersionStats>('/api/version/stats')
    return data
  } catch (error: any) {
    console.error('获取版本统计失败:', error)
    throw new Error(`获取版本统计失败: ${error.message}`)
  }
}

/**
 * 检查版本系统健康状态
 * @returns 健康状态
 */
export async function checkVersionHealth(): Promise<{
  status: string
  checks: Record<string, boolean>
  timestamp: string
}> {
  try {
    const data = await apiRequest<{
      status: string
      checks: Record<string, boolean>
      timestamp: string
    }>('/api/version/health')
    return data
  } catch (error: any) {
    console.error('版本健康检查失败:', error)
    throw new Error(`版本健康检查失败: ${error.message}`)
  }
}

/**
 * 格式化版本信息为显示文本
 * @param versionInfo 版本信息
 * @returns 格式化的显示文本
 */
export function formatVersionDisplay(versionInfo: FrontendVersionInfo): {
  primary: string
  secondary: string
  tooltip: string
} {
  const date = parseVersionDate(versionInfo.version)
  const sequence = versionInfo.sequence
  
  return {
    primary: `v${versionInfo.version}`,
    secondary: `${date} #${sequence}`,
    tooltip: versionInfo.description || `版本 ${versionInfo.version}，发布于 ${date}`
  }
}

/**
 * 解析版本号中的日期
 * @param version 版本号
 * @returns 格式化的日期
 */
export function parseVersionDate(version: string): string {
  const parts = version.split('.')
  if (parts.length !== 3) {
    return ''
  }
  
  const date = parts[1]
  if (date.length !== 8) {
    return ''
  }
  
  const year = date.substring(0, 4)
  const month = date.substring(4, 6)
  const day = date.substring(6, 8)
  
  return `${year}-${month}-${day}`
}

/**
 * 比较两个版本号
 * @param version1 版本1
 * @param version2 版本2
 * @returns 比较结果：-1(version1 < version2), 0(相等), 1(version1 > version2)
 */
export function compareVersions(version1: string, version2: string): number {
  const parts1 = version1.split('.').map(Number)
  const parts2 = version2.split('.').map(Number)
  
  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const part1 = parts1[i] || 0
    const part2 = parts2[i] || 0
    
    if (part1 < part2) return -1
    if (part1 > part2) return 1
  }
  
  return 0
}

/**
 * 检查版本号是否有效
 * @param version 版本号
 * @returns 是否有效
 */
export function isValidVersion(version: string): boolean {
  const versionRegex = /^(\d+)\.(\d{8})\.(\d{3})$/
  return versionRegex.test(version)
}

/**
 * 获取版本号的各个部分
 * @param version 版本号
 * @returns 版本号各部分
 */
export function parseVersion(version: string): {
  majorVersion: number
  date: string
  sequence: number
  valid: boolean
} {
  const versionRegex = /^(\d+)\.(\d{8})\.(\d{3})$/
  const match = version.match(versionRegex)
  
  if (!match) {
    return {
      majorVersion: 0,
      date: '',
      sequence: 0,
      valid: false
    }
  }
  
  return {
    majorVersion: parseInt(match[1], 10),
    date: match[2],
    sequence: parseInt(match[3], 10),
    valid: true
  }
}

/**
 * 创建版本缓存管理器
 */
export class VersionCache {
  private cache: Map<string, { data: any; timestamp: number }> = new Map()
  private readonly TTL = 5 * 60 * 1000 // 5分钟缓存

  /**
   * 获取缓存数据
   * @param key 缓存键
   * @returns 缓存数据或null
   */
  get<T>(key: string): T | null {
    const cached = this.cache.get(key)
    if (!cached) return null
    
    if (Date.now() - cached.timestamp > this.TTL) {
      this.cache.delete(key)
      return null
    }
    
    return cached.data as T
  }

  /**
   * 设置缓存数据
   * @param key 缓存键
   * @param data 数据
   */
  set<T>(key: string, data: T): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now()
    })
  }

  /**
   * 清除缓存
   * @param key 缓存键，不提供则清除所有
   */
  clear(key?: string): void {
    if (key) {
      this.cache.delete(key)
    } else {
      this.cache.clear()
    }
  }

  /**
   * 清理过期缓存
   */
  cleanup(): void {
    const now = Date.now()
    for (const [key, cached] of this.cache.entries()) {
      if (now - cached.timestamp > this.TTL) {
        this.cache.delete(key)
      }
    }
  }
}

// 全局版本缓存实例
export const versionCache = new VersionCache()

// 定期清理缓存
setInterval(() => {
  versionCache.cleanup()
}, 60000) // 每分钟清理一次