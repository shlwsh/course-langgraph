/**
 * 版本管理器
 * 负责版本号的生成、解析和升级逻辑
 */

import {
  VersionInfo,
  VersionConfig,
  VersionUpgradeResult,
  ParsedVersion,
  DEFAULT_VERSION_CONFIG,
  VERSION_REGEX,
  DATE_REGEX
} from './types';

export class VersionManager {
  private config: VersionConfig;

  constructor(config: Partial<VersionConfig> = {}) {
    this.config = { ...DEFAULT_VERSION_CONFIG, ...config };
  }

  /**
   * 生成新版本号
   * @param lastVersion 上一个版本信息
   * @param description 版本描述
   * @returns 新版本信息
   */
  generateVersion(lastVersion?: VersionInfo, description?: string): VersionInfo {
    const today = this.formatDate(new Date());
    const majorVersion = this.config.majorVersion;
    
    let sequence = 1;
    
    // 如果存在上一个版本且是同一天，则序号递增
    if (lastVersion && lastVersion.date === today) {
      sequence = lastVersion.sequence + 1;
      
      // 检查序号是否超出范围
      if (sequence > 999) {
        throw new Error('同一天内版本序号已达到最大值 999');
      }
    }
    
    const sequenceStr = sequence.toString().padStart(this.config.sequenceLength, '0');
    const version = `${majorVersion}.${today}.${sequenceStr}`;
    
    return {
      version,
      majorVersion,
      date: today,
      sequence,
      timestamp: new Date().toISOString(),
      description
    };
  }

  /**
   * 解析版本号
   * @param versionString 版本号字符串
   * @returns 解析结果
   */
  parseVersion(versionString: string): ParsedVersion {
    if (!versionString || typeof versionString !== 'string') {
      return {
        valid: false,
        error: '版本号不能为空'
      };
    }

    const match = versionString.match(VERSION_REGEX);
    if (!match) {
      return {
        valid: false,
        error: '版本号格式不正确，应为 主版本.日期.序号 格式'
      };
    }

    const [, majorVersionStr, dateStr, sequenceStr] = match;
    const majorVersion = parseInt(majorVersionStr, 10);
    const sequence = parseInt(sequenceStr, 10);

    // 验证日期格式
    if (!DATE_REGEX.test(dateStr)) {
      return {
        valid: false,
        error: '日期格式不正确，应为 YYYYMMDD 格式'
      };
    }

    // 验证日期有效性
    const year = parseInt(dateStr.substring(0, 4), 10);
    const month = parseInt(dateStr.substring(4, 6), 10);
    const day = parseInt(dateStr.substring(6, 8), 10);

    if (year < 2020 || year > 2100) {
      return {
        valid: false,
        error: '年份超出有效范围 (2020-2100)'
      };
    }

    if (month < 1 || month > 12) {
      return {
        valid: false,
        error: '月份超出有效范围 (01-12)'
      };
    }

    if (day < 1 || day > 31) {
      return {
        valid: false,
        error: '日期超出有效范围 (01-31)'
      };
    }

    // 验证序号范围
    if (sequence < 1 || sequence > 999) {
      return {
        valid: false,
        error: '序号超出有效范围 (001-999)'
      };
    }

    return {
      valid: true,
      majorVersion,
      date: dateStr,
      sequence
    };
  }

  /**
   * 创建版本信息对象
   * @param versionString 版本号字符串
   * @param description 版本描述
   * @returns 版本信息对象
   */
  createVersionInfo(versionString: string, description?: string): VersionInfo {
    const parsed = this.parseVersion(versionString);
    if (!parsed.valid) {
      throw new Error(`无法创建版本信息: ${parsed.error}`);
    }

    return {
      version: versionString,
      majorVersion: parsed.majorVersion!,
      date: parsed.date!,
      sequence: parsed.sequence!,
      timestamp: new Date().toISOString(),
      description
    };
  }

  /**
   * 升级版本
   * @param currentVersion 当前版本信息
   * @param description 升级描述
   * @returns 升级结果
   */
  upgradeVersion(currentVersion: VersionInfo, description?: string): VersionUpgradeResult {
    try {
      const newVersion = this.generateVersion(currentVersion, description);
      
      return {
        success: true,
        oldVersion: currentVersion.version,
        newVersion: newVersion.version,
        upgraded: true,
        timestamp: new Date().toISOString()
      };
    } catch (error: any) {
      return {
        success: false,
        oldVersion: currentVersion.version,
        newVersion: currentVersion.version,
        upgraded: false,
        timestamp: new Date().toISOString(),
        error: error.message
      };
    }
  }

  /**
   * 比较版本号
   * @param version1 版本号1
   * @param version2 版本号2
   * @returns 比较结果：-1(version1 < version2), 0(相等), 1(version1 > version2)
   */
  compareVersions(version1: string, version2: string): number {
    const parsed1 = this.parseVersion(version1);
    const parsed2 = this.parseVersion(version2);

    if (!parsed1.valid || !parsed2.valid) {
      throw new Error('无法比较无效的版本号');
    }

    // 比较主版本号
    if (parsed1.majorVersion! !== parsed2.majorVersion!) {
      return parsed1.majorVersion! > parsed2.majorVersion! ? 1 : -1;
    }

    // 比较日期
    if (parsed1.date! !== parsed2.date!) {
      return parsed1.date! > parsed2.date! ? 1 : -1;
    }

    // 比较序号
    if (parsed1.sequence! !== parsed2.sequence!) {
      return parsed1.sequence! > parsed2.sequence! ? 1 : -1;
    }

    return 0;
  }

  /**
   * 验证版本号是否有效
   * @param versionString 版本号字符串
   * @returns 是否有效
   */
  isValidVersion(versionString: string): boolean {
    return this.parseVersion(versionString).valid;
  }

  /**
   * 获取版本号的显示格式
   * @param versionInfo 版本信息
   * @returns 格式化的版本号
   */
  formatVersion(versionInfo: VersionInfo): string {
    return `版本 ${versionInfo.version}`;
  }

  /**
   * 获取版本详细信息
   * @param versionInfo 版本信息
   * @returns 详细信息字符串
   */
  getVersionDetails(versionInfo: VersionInfo): string {
    const date = this.parseDate(versionInfo.date);
    return [
      `版本号: ${versionInfo.version}`,
      `主版本: ${versionInfo.majorVersion}`,
      `发布日期: ${date.year}-${date.month}-${date.day}`,
      `当日序号: ${versionInfo.sequence}`,
      `创建时间: ${new Date(versionInfo.timestamp).toLocaleString('zh-CN')}`,
      versionInfo.description ? `描述: ${versionInfo.description}` : ''
    ].filter(Boolean).join('\n');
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
   * 解析日期字符串
   * @param dateString YYYYMMDD 格式的日期字符串
   * @returns 解析后的日期对象
   */
  private parseDate(dateString: string): { year: string; month: string; day: string } {
    return {
      year: dateString.substring(0, 4),
      month: dateString.substring(4, 6),
      day: dateString.substring(6, 8)
    };
  }

  /**
   * 获取当前配置
   * @returns 版本配置
   */
  getConfig(): VersionConfig {
    return { ...this.config };
  }

  /**
   * 更新配置
   * @param newConfig 新配置
   */
  updateConfig(newConfig: Partial<VersionConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }
}