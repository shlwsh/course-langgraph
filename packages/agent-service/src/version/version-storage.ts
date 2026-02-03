/**
 * 版本存储管理器
 * 负责版本信息的持久化存储和读取
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  VersionInfo,
  VersionHistory,
  VersionConfig,
  StorageResult,
  VERSION_FILES,
  DEFAULT_VERSION_CONFIG
} from './types';

export class VersionStorage {
  private rootPath: string;
  private backupPath: string;

  constructor(rootPath?: string) {
    // 如果没有指定路径，使用项目根目录（向上两级目录）
    if (!rootPath) {
      const currentDir = process.cwd();
      // 如果当前目录以 packages/agent-service 结尾，则向上两级到项目根目录
      if (currentDir.endsWith('packages\\api') || currentDir.endsWith('packages/agent-service')) {
        rootPath = path.resolve(currentDir, '../..');
      } else {
        rootPath = currentDir;
      }
    }
    
    this.rootPath = rootPath;
    this.backupPath = path.join(rootPath, VERSION_FILES.BACKUP_DIR);
    this.ensureDirectories();
  }

  /**
   * 读取当前版本信息
   * @returns 版本信息或错误
   */
  async readCurrentVersion(): Promise<StorageResult<VersionInfo>> {
    try {
      const filePath = path.join(this.rootPath, VERSION_FILES.VERSION);
      
      if (!fs.existsSync(filePath)) {
        return {
          success: false,
          error: '版本文件不存在'
        };
      }

      const content = fs.readFileSync(filePath, 'utf-8');
      const versionInfo = JSON.parse(content) as VersionInfo;

      // 验证版本信息的完整性
      if (!this.validateVersionInfo(versionInfo)) {
        return {
          success: false,
          error: '版本文件格式不正确'
        };
      }

      return {
        success: true,
        data: versionInfo
      };
    } catch (error: any) {
      return {
        success: false,
        error: `读取版本文件失败: ${error.message}`
      };
    }
  }

  /**
   * 保存当前版本信息
   * @param versionInfo 版本信息
   * @returns 操作结果
   */
  async saveCurrentVersion(versionInfo: VersionInfo): Promise<StorageResult<void>> {
    try {
      const filePath = path.join(this.rootPath, VERSION_FILES.VERSION);
      
      // 备份现有版本文件
      if (fs.existsSync(filePath)) {
        await this.backupVersionFile();
      }

      // 保存新版本信息
      const content = JSON.stringify(versionInfo, null, 2);
      fs.writeFileSync(filePath, content, 'utf-8');

      return {
        success: true
      };
    } catch (error: any) {
      return {
        success: false,
        error: `保存版本文件失败: ${error.message}`
      };
    }
  }

  /**
   * 读取版本历史
   * @returns 版本历史或错误
   */
  async readVersionHistory(): Promise<StorageResult<VersionHistory>> {
    try {
      const filePath = path.join(this.rootPath, VERSION_FILES.HISTORY);
      
      if (!fs.existsSync(filePath)) {
        // 如果历史文件不存在，创建空的历史记录
        const emptyHistory: VersionHistory = {
          versions: [],
          currentVersion: '',
          lastUpdated: new Date().toISOString(),
          totalCount: 0
        };
        
        await this.saveVersionHistory(emptyHistory);
        return {
          success: true,
          data: emptyHistory
        };
      }

      const content = fs.readFileSync(filePath, 'utf-8');
      const history = JSON.parse(content) as VersionHistory;

      return {
        success: true,
        data: history
      };
    } catch (error: any) {
      return {
        success: false,
        error: `读取版本历史失败: ${error.message}`
      };
    }
  }

  /**
   * 保存版本历史
   * @param history 版本历史
   * @returns 操作结果
   */
  async saveVersionHistory(history: VersionHistory): Promise<StorageResult<void>> {
    try {
      const filePath = path.join(this.rootPath, VERSION_FILES.HISTORY);
      const content = JSON.stringify(history, null, 2);
      fs.writeFileSync(filePath, content, 'utf-8');

      return {
        success: true
      };
    } catch (error: any) {
      return {
        success: false,
        error: `保存版本历史失败: ${error.message}`
      };
    }
  }

  /**
   * 添加版本到历史记录
   * @param versionInfo 版本信息
   * @returns 操作结果
   */
  async addVersionToHistory(versionInfo: VersionInfo): Promise<StorageResult<void>> {
    try {
      const historyResult = await this.readVersionHistory();
      if (!historyResult.success) {
        return historyResult;
      }

      const history = historyResult.data!;
      
      // 添加新版本到历史记录
      history.versions.push(versionInfo);
      history.currentVersion = versionInfo.version;
      history.lastUpdated = new Date().toISOString();
      history.totalCount = history.versions.length;

      // 限制历史记录数量
      const config = await this.readVersionConfig();
      const maxCount = config.success ? config.data!.maxHistoryCount : DEFAULT_VERSION_CONFIG.maxHistoryCount;
      
      if (history.versions.length > maxCount) {
        history.versions = history.versions.slice(-maxCount);
        history.totalCount = history.versions.length;
      }

      return await this.saveVersionHistory(history);
    } catch (error: any) {
      return {
        success: false,
        error: `添加版本历史失败: ${error.message}`
      };
    }
  }

  /**
   * 读取版本配置
   * @returns 版本配置或错误
   */
  async readVersionConfig(): Promise<StorageResult<VersionConfig>> {
    try {
      const filePath = path.join(this.rootPath, VERSION_FILES.CONFIG);
      
      if (!fs.existsSync(filePath)) {
        // 如果配置文件不存在，创建默认配置
        await this.saveVersionConfig(DEFAULT_VERSION_CONFIG);
        return {
          success: true,
          data: DEFAULT_VERSION_CONFIG
        };
      }

      const content = fs.readFileSync(filePath, 'utf-8');
      const config = JSON.parse(content) as VersionConfig;

      // 合并默认配置，确保所有字段都存在
      const mergedConfig = { ...DEFAULT_VERSION_CONFIG, ...config };

      return {
        success: true,
        data: mergedConfig
      };
    } catch (error: any) {
      return {
        success: false,
        error: `读取版本配置失败: ${error.message}`
      };
    }
  }

  /**
   * 保存版本配置
   * @param config 版本配置
   * @returns 操作结果
   */
  async saveVersionConfig(config: VersionConfig): Promise<StorageResult<void>> {
    try {
      const filePath = path.join(this.rootPath, VERSION_FILES.CONFIG);
      const content = JSON.stringify(config, null, 2);
      fs.writeFileSync(filePath, content, 'utf-8');

      return {
        success: true
      };
    } catch (error: any) {
      return {
        success: false,
        error: `保存版本配置失败: ${error.message}`
      };
    }
  }

  /**
   * 备份版本文件
   * @returns 操作结果
   */
  async backupVersionFile(): Promise<StorageResult<string>> {
    try {
      const sourceFile = path.join(this.rootPath, VERSION_FILES.VERSION);
      
      if (!fs.existsSync(sourceFile)) {
        return {
          success: false,
          error: '源版本文件不存在'
        };
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFileName = `version-${timestamp}.json`;
      const backupFile = path.join(this.backupPath, backupFileName);

      fs.copyFileSync(sourceFile, backupFile);

      // 清理旧的备份文件（保留最近10个）
      await this.cleanupBackups(10);

      return {
        success: true,
        data: backupFile
      };
    } catch (error: any) {
      return {
        success: false,
        error: `备份版本文件失败: ${error.message}`
      };
    }
  }

  /**
   * 恢复版本文件
   * @param backupFileName 备份文件名
   * @returns 操作结果
   */
  async restoreVersionFile(backupFileName: string): Promise<StorageResult<void>> {
    try {
      const backupFile = path.join(this.backupPath, backupFileName);
      const targetFile = path.join(this.rootPath, VERSION_FILES.VERSION);

      if (!fs.existsSync(backupFile)) {
        return {
          success: false,
          error: '备份文件不存在'
        };
      }

      fs.copyFileSync(backupFile, targetFile);

      return {
        success: true
      };
    } catch (error: any) {
      return {
        success: false,
        error: `恢复版本文件失败: ${error.message}`
      };
    }
  }

  /**
   * 获取备份文件列表
   * @returns 备份文件列表
   */
  async getBackupFiles(): Promise<StorageResult<string[]>> {
    try {
      if (!fs.existsSync(this.backupPath)) {
        return {
          success: true,
          data: []
        };
      }

      const files = fs.readdirSync(this.backupPath)
        .filter(file => file.startsWith('version-') && file.endsWith('.json'))
        .sort((a, b) => b.localeCompare(a)); // 按时间倒序

      return {
        success: true,
        data: files
      };
    } catch (error: any) {
      return {
        success: false,
        error: `获取备份文件列表失败: ${error.message}`
      };
    }
  }

  /**
   * 初始化版本系统
   * @param initialVersion 初始版本号
   * @returns 操作结果
   */
  async initializeVersionSystem(initialVersion?: string): Promise<StorageResult<VersionInfo>> {
    try {
      // 检查是否已经初始化
      const currentResult = await this.readCurrentVersion();
      if (currentResult.success) {
        return {
          success: true,
          data: currentResult.data!
        };
      }

      // 创建初始版本
      const today = new Date();
      const dateStr = this.formatDate(today);
      const version = initialVersion || `10.${dateStr}.001`;

      const versionInfo: VersionInfo = {
        version,
        majorVersion: 10,
        date: dateStr,
        sequence: 1,
        timestamp: today.toISOString(),
        description: '系统初始版本'
      };

      // 保存初始版本
      const saveResult = await this.saveCurrentVersion(versionInfo);
      if (!saveResult.success) {
        return saveResult;
      }

      // 添加到历史记录
      await this.addVersionToHistory(versionInfo);

      return {
        success: true,
        data: versionInfo
      };
    } catch (error: any) {
      return {
        success: false,
        error: `初始化版本系统失败: ${error.message}`
      };
    }
  }

  /**
   * 确保必要的目录存在
   */
  private ensureDirectories(): void {
    if (!fs.existsSync(this.backupPath)) {
      fs.mkdirSync(this.backupPath, { recursive: true });
    }
  }

  /**
   * 验证版本信息的完整性
   * @param versionInfo 版本信息
   * @returns 是否有效
   */
  private validateVersionInfo(versionInfo: any): versionInfo is VersionInfo {
    return (
      versionInfo &&
      typeof versionInfo.version === 'string' &&
      typeof versionInfo.majorVersion === 'number' &&
      typeof versionInfo.date === 'string' &&
      typeof versionInfo.sequence === 'number' &&
      typeof versionInfo.timestamp === 'string'
    );
  }

  /**
   * 格式化日期为 YYYYMMDD 格式
   * @param date 日期对象
   * @returns 格式化的日期字符串
   */
  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}${month}${day}`;
  }

  /**
   * 清理旧的备份文件
   * @param keepCount 保留的备份文件数量
   */
  private async cleanupBackups(keepCount: number): Promise<void> {
    try {
      const backupResult = await this.getBackupFiles();
      if (!backupResult.success || !backupResult.data) {
        return;
      }

      const files = backupResult.data;
      if (files.length <= keepCount) {
        return;
      }

      // 删除多余的备份文件
      const filesToDelete = files.slice(keepCount);
      for (const file of filesToDelete) {
        const filePath = path.join(this.backupPath, file);
        fs.unlinkSync(filePath);
      }
    } catch (error) {
      // 清理失败不影响主要功能，只记录错误
      console.warn('清理备份文件失败:', error);
    }
  }
}