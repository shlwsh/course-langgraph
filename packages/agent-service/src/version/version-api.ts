/**
 * 版本管理API路由
 * 提供版本信息查询、升级等HTTP接口
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { VersionManager } from './version-manager';
import { VersionStorage } from './version-storage';
import { loadVersionConfig } from '../config/version';
import { logger } from '../config/index';
import {
  VersionApiResponse,
  VersionUpgradeRequest,
  VersionQueryOptions
} from './types';

// 创建版本API路由实例
export const versionApi = new Hono();

// 全局实例
let versionManager: VersionManager | null = null;
let versionStorage: VersionStorage | null = null;

/**
 * 获取版本管理器实例
 */
async function getVersionManager(): Promise<VersionManager> {
  if (!versionManager) {
    const config = await loadVersionConfig();
    versionManager = new VersionManager(config);
  }
  return versionManager;
}

/**
 * 获取版本存储实例
 */
function getVersionStorage(): VersionStorage {
  if (!versionStorage) {
    versionStorage = new VersionStorage();
  }
  return versionStorage;
}

/**
 * 创建API响应
 */
function createApiResponse<T>(
  status: 'success' | 'error',
  data?: T,
  message?: string
): VersionApiResponse<T> {
  return {
    status,
    data,
    message,
    timestamp: new Date().toISOString()
  };
}

/**
 * 获取当前版本信息
 * GET /api/version
 */
versionApi.get('/', async (c) => {
  try {
    const storage = getVersionStorage();
    const result = await storage.readCurrentVersion();

    if (!result.success) {
      // 如果版本文件不存在，尝试初始化
      if (result.error?.includes('不存在')) {
        logger.info('版本文件不存在，正在初始化版本系统');
        const initResult = await storage.initializeVersionSystem();
        
        if (initResult.success) {
          return c.json(createApiResponse('success', initResult.data));
        } else {
          return c.json(
            createApiResponse('error', null, `初始化版本系统失败: ${initResult.error}`),
            500
          );
        }
      }

      return c.json(
        createApiResponse('error', null, result.error),
        500
      );
    }

    const versionInfo = result.data!;
    
    // 添加格式化信息
    const manager = await getVersionManager();
    const responseData = {
      ...versionInfo,
      formatted: manager.formatVersion(versionInfo),
      details: manager.getVersionDetails(versionInfo)
    };

    logger.debug('获取版本信息成功', { version: versionInfo.version });
    return c.json(createApiResponse('success', responseData));

  } catch (error: any) {
    logger.error('获取版本信息失败', { error: error.message });
    return c.json(
      createApiResponse('error', null, `获取版本信息失败: ${error.message}`),
      500
    );
  }
});

/**
 * 升级版本
 * POST /api/version/upgrade
 */
versionApi.post('/upgrade', async (c) => {
  try {
    // 解析请求体
    const body = await c.req.json().catch(() => ({}));
    const { description, force = false } = body as VersionUpgradeRequest;

    const storage = getVersionStorage();
    const manager = await getVersionManager();

    // 获取当前版本
    const currentResult = await storage.readCurrentVersion();
    if (!currentResult.success) {
      return c.json(
        createApiResponse('error', null, `获取当前版本失败: ${currentResult.error}`),
        500
      );
    }

    const currentVersion = currentResult.data!;

    // 执行版本升级
    const upgradeResult = manager.upgradeVersion(currentVersion, description);
    
    if (!upgradeResult.success) {
      return c.json(
        createApiResponse('error', upgradeResult, upgradeResult.error),
        400
      );
    }

    // 如果没有实际升级（版本相同），直接返回
    if (!upgradeResult.upgraded) {
      return c.json(createApiResponse('success', upgradeResult, '版本已是最新'));
    }

    // 创建新版本信息
    const newVersionInfo = manager.createVersionInfo(upgradeResult.newVersion, description);

    // 保存新版本
    const saveResult = await storage.saveCurrentVersion(newVersionInfo);
    if (!saveResult.success) {
      return c.json(
        createApiResponse('error', null, `保存新版本失败: ${saveResult.error}`),
        500
      );
    }

    // 添加到历史记录
    await storage.addVersionToHistory(newVersionInfo);

    logger.info('版本升级成功', {
      oldVersion: upgradeResult.oldVersion,
      newVersion: upgradeResult.newVersion,
      description
    });

    return c.json(createApiResponse('success', {
      ...upgradeResult,
      versionInfo: newVersionInfo
    }, '版本升级成功'));

  } catch (error: any) {
    logger.error('版本升级失败', { error: error.message });
    return c.json(
      createApiResponse('error', null, `版本升级失败: ${error.message}`),
      500
    );
  }
});

/**
 * 获取版本历史
 * GET /api/version/history
 */
versionApi.get('/history', async (c) => {
  try {
    // 解析查询参数
    const limit = parseInt(c.req.query('limit') || '10');
    const offset = parseInt(c.req.query('offset') || '0');

    const storage = getVersionStorage();
    const result = await storage.readVersionHistory();

    if (!result.success) {
      return c.json(
        createApiResponse('error', null, result.error),
        500
      );
    }

    const history = result.data!;
    
    // 分页处理
    const totalCount = history.versions.length;
    const paginatedVersions = history.versions
      .slice(offset, offset + limit);

    const responseData = {
      versions: paginatedVersions,
      currentVersion: history.currentVersion,
      lastUpdated: history.lastUpdated,
      totalCount,
      offset,
      limit,
      hasMore: offset + limit < totalCount
    };

    logger.debug('获取版本历史成功', { 
      totalCount, 
      returnedCount: paginatedVersions.length 
    });

    return c.json(createApiResponse('success', responseData));

  } catch (error: any) {
    logger.error('获取版本历史失败', { error: error.message });
    return c.json(
      createApiResponse('error', null, `获取版本历史失败: ${error.message}`),
      500
    );
  }
});

/**
 * 获取版本配置
 * GET /api/version/config
 */
versionApi.get('/config', async (c) => {
  try {
    const config = await loadVersionConfig();
    
    logger.debug('获取版本配置成功', { config });
    return c.json(createApiResponse('success', config));

  } catch (error: any) {
    logger.error('获取版本配置失败', { error: error.message });
    return c.json(
      createApiResponse('error', null, `获取版本配置失败: ${error.message}`),
      500
    );
  }
});

/**
 * 获取版本统计信息
 * GET /api/version/stats
 */
versionApi.get('/stats', async (c) => {
  try {
    const storage = getVersionStorage();
    
    // 获取当前版本
    const currentResult = await storage.readCurrentVersion();
    if (!currentResult.success) {
      return c.json(
        createApiResponse('error', null, currentResult.error),
        500
      );
    }

    // 获取版本历史
    const historyResult = await storage.readVersionHistory();
    if (!historyResult.success) {
      return c.json(
        createApiResponse('error', null, historyResult.error),
        500
      );
    }

    const currentVersion = currentResult.data!;
    const history = historyResult.data!;

    // 计算统计信息
    const today = new Date().toISOString().substring(0, 10).replace(/-/g, '');
    const todayVersions = history.versions.filter(v => v.date === today);
    
    const stats = {
      currentVersion: currentVersion.version,
      totalVersions: history.totalCount,
      todayVersions: todayVersions.length,
      lastUpdated: history.lastUpdated,
      systemAge: history.versions.length > 0 
        ? Math.ceil((Date.now() - new Date(history.versions[0].timestamp).getTime()) / (1000 * 60 * 60 * 24))
        : 0
    };

    logger.debug('获取版本统计成功', { stats });
    return c.json(createApiResponse('success', stats));

  } catch (error: any) {
    logger.error('获取版本统计失败', { error: error.message });
    return c.json(
      createApiResponse('error', null, `获取版本统计失败: ${error.message}`),
      500
    );
  }
});

/**
 * 健康检查
 * GET /api/version/health
 */
versionApi.get('/health', async (c) => {
  try {
    const storage = getVersionStorage();
    
    // 检查版本文件是否存在和可读
    const versionResult = await storage.readCurrentVersion();
    const historyResult = await storage.readVersionHistory();
    const configResult = await storage.readVersionConfig();

    const health = {
      status: 'healthy',
      checks: {
        versionFile: versionResult.success,
        historyFile: historyResult.success,
        configFile: configResult.success
      },
      timestamp: new Date().toISOString()
    };

    const allHealthy = Object.values(health.checks).every(check => check);
    if (!allHealthy) {
      health.status = 'degraded';
    }

    return c.json(createApiResponse('success', health));

  } catch (error: any) {
    logger.error('版本系统健康检查失败', { error: error.message });
    return c.json(
      createApiResponse('error', {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      }),
      500
    );
  }
});

// 错误处理中间件
versionApi.onError((err, c) => {
  logger.error('版本API错误', { 
    error: err.message,
    path: c.req.path,
    method: c.req.method
  });
  
  return c.json(
    createApiResponse('error', null, '服务器内部错误'),
    500
  );
});