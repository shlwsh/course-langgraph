/**
 * 版本状态管理
 * 使用 Pinia 管理版本相关的状态
 */

import { VersionStatus, type FrontendVersionInfo } from '@/constants/version'
import {
  getVersion,
  getVersionHistory,
  getVersionStats,
  upgradeVersion,
  versionCache
} from '@/utils/version'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export const useVersionStore = defineStore('version', () => {
  // 状态
  const currentVersion = ref<FrontendVersionInfo | null>(null)
  const versionHistory = ref<FrontendVersionInfo[]>([])
  const versionStats = ref<any>(null)
  const status = ref<VersionStatus>(VersionStatus.LOADING)
  const error = ref<string | null>(null)
  const lastUpdated = ref<string | null>(null)

  // 计算属性
  const isLoading = computed(() => status.value === VersionStatus.LOADING)
  const isUpgrading = computed(() => status.value === VersionStatus.UPGRADING)
  const hasError = computed(() => status.value === VersionStatus.ERROR)
  const isReady = computed(() => status.value === VersionStatus.SUCCESS)

  const formattedVersion = computed(() => {
    return currentVersion.value ? `v${currentVersion.value.version}` : ''
  })

  const versionDate = computed(() => {
    if (!currentVersion.value) return ''
    const date = currentVersion.value.date
    return `${date.substring(0, 4)}-${date.substring(4, 6)}-${date.substring(6, 8)}`
  })

  const todayVersionCount = computed(() => {
    if (!versionHistory.value.length || !currentVersion.value) return 0
    const today = currentVersion.value.date
    return versionHistory.value.filter((v: FrontendVersionInfo) => v.date === today).length
  })

  // 操作方法
  const fetchVersion = async (useCache: boolean = true, retryOnError: boolean = false) => {
    try {
      status.value = VersionStatus.LOADING
      error.value = null

      // 尝试从缓存获取
      if (useCache) {
        const cached = versionCache.get<FrontendVersionInfo>('current-version')
        if (cached) {
          currentVersion.value = cached
          status.value = VersionStatus.SUCCESS
          return cached
        }
      }

      const versionInfo = await getVersion()
      currentVersion.value = versionInfo
      lastUpdated.value = new Date().toISOString()
      status.value = VersionStatus.SUCCESS

      // 缓存结果
      versionCache.set('current-version', versionInfo)

      return versionInfo
    } catch (err: any) {
      // 如果是启动阶段的连接错误,且允许重试,则静默处理
      if (retryOnError && (err.message?.includes('fetch') || err.message?.includes('Network'))) {
        console.debug('版本信息获取失败,将在后台重试:', err.message)
        status.value = VersionStatus.SUCCESS // 设置为成功状态,避免显示错误
        // 延迟重试
        setTimeout(() => {
          fetchVersion(false, false).catch(console.debug)
        }, 3000)
        return null
      }

      error.value = err.message || '获取版本信息失败'
      status.value = VersionStatus.ERROR
      console.error('获取版本信息失败:', err)
      throw err
    }
  }

  const upgrade = async (description?: string, force: boolean = false) => {
    try {
      status.value = VersionStatus.UPGRADING
      error.value = null

      const result = await upgradeVersion(description, force)

      if (result.success && result.upgraded) {
        // 更新当前版本信息
        if (result.versionInfo) {
          currentVersion.value = result.versionInfo
          versionCache.set('current-version', result.versionInfo)
        } else {
          // 如果没有返回版本信息，重新获取
          await fetchVersion(false)
        }

        // 清除历史缓存，强制重新获取
        versionCache.clear('version-history')

        lastUpdated.value = new Date().toISOString()
      }

      status.value = VersionStatus.SUCCESS
      return result
    } catch (err: any) {
      error.value = err.message || '版本升级失败'
      status.value = VersionStatus.ERROR
      console.error('版本升级失败:', err)
      throw err
    }
  }

  const fetchHistory = async (limit: number = 20, offset: number = 0, useCache: boolean = true) => {
    try {
      const cacheKey = `version-history-${limit}-${offset}`

      // 尝试从缓存获取
      if (useCache) {
        const cached = versionCache.get<FrontendVersionInfo[]>(cacheKey)
        if (cached) {
          versionHistory.value = cached
          return cached
        }
      }

      const historyData = await getVersionHistory(limit, offset)
      versionHistory.value = historyData.versions

      // 缓存结果
      versionCache.set(cacheKey, historyData.versions)

      return historyData
    } catch (err: any) {
      error.value = err.message || '获取版本历史失败'
      console.error('获取版本历史失败:', err)
      throw err
    }
  }

  const fetchStats = async (useCache: boolean = true) => {
    try {
      const cacheKey = 'version-stats'

      // 尝试从缓存获取
      if (useCache) {
        const cached = versionCache.get(cacheKey)
        if (cached) {
          versionStats.value = cached
          return cached
        }
      }

      const stats = await getVersionStats()
      versionStats.value = stats

      // 缓存结果
      versionCache.set(cacheKey, stats)

      return stats
    } catch (err: any) {
      error.value = err.message || '获取版本统计失败'
      console.error('获取版本统计失败:', err)
      throw err
    }
  }

  const refresh = async () => {
    // 清除所有缓存
    versionCache.clear()

    // 重新获取数据
    await Promise.all([
      fetchVersion(false),
      fetchHistory(20, 0, false),
      fetchStats(false)
    ])
  }

  const clearError = () => {
    error.value = null
    if (status.value === VersionStatus.ERROR) {
      status.value = VersionStatus.SUCCESS
    }
  }

  const reset = () => {
    currentVersion.value = null
    versionHistory.value = []
    versionStats.value = null
    status.value = VersionStatus.LOADING
    error.value = null
    lastUpdated.value = null
    versionCache.clear()
  }

  // 自动刷新功能
  let autoRefreshTimer: number | null = null

  const startAutoRefresh = (interval: number = 60000) => {
    stopAutoRefresh()
    autoRefreshTimer = window.setInterval(() => {
      fetchVersion(false).catch(console.error)
    }, interval)
  }

  const stopAutoRefresh = () => {
    if (autoRefreshTimer) {
      window.clearInterval(autoRefreshTimer)
      autoRefreshTimer = null
    }
  }

  // 版本比较功能
  const compareWithVersion = (targetVersion: string) => {
    if (!currentVersion.value) return 0

    const current = currentVersion.value.version.split('.').map(Number)
    const target = targetVersion.split('.').map(Number)

    for (let i = 0; i < Math.max(current.length, target.length); i++) {
      const currentPart = current[i] || 0
      const targetPart = target[i] || 0

      if (currentPart < targetPart) return -1
      if (currentPart > targetPart) return 1
    }

    return 0
  }

  const isNewerThan = (targetVersion: string) => {
    return compareWithVersion(targetVersion) > 0
  }

  const isOlderThan = (targetVersion: string) => {
    return compareWithVersion(targetVersion) < 0
  }

  const isSameAs = (targetVersion: string) => {
    return compareWithVersion(targetVersion) === 0
  }

  // 版本信息格式化
  const getVersionSummary = () => {
    if (!currentVersion.value) return null

    return {
      version: currentVersion.value.version,
      formatted: formattedVersion.value,
      date: versionDate.value,
      sequence: currentVersion.value.sequence,
      description: currentVersion.value.description,
      isLatest: true, // 假设当前版本就是最新版本
      dayCount: todayVersionCount.value
    }
  }

  return {
    // 状态
    currentVersion,
    versionHistory,
    versionStats,
    status,
    error,
    lastUpdated,

    // 计算属性
    isLoading,
    isUpgrading,
    hasError,
    isReady,
    formattedVersion,
    versionDate,
    todayVersionCount,

    // 方法
    fetchVersion,
    upgrade,
    fetchHistory,
    fetchStats,
    refresh,
    clearError,
    reset,
    startAutoRefresh,
    stopAutoRefresh,
    compareWithVersion,
    isNewerThan,
    isOlderThan,
    isSameAs,
    getVersionSummary
  }
})