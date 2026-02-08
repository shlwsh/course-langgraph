/**
 * 技能数据一致性检查器
 * 负责在系统启动时检查文件系统和数据库缓存的一致性
 */

import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../config/index';
import { parseSkillMetadata } from './parser';
import { SkillCache } from './cache';
import type { SkillBrief } from './loader';

export interface ConsistencyCheckResult {
  consistent: boolean;
  totalFileSystem: number;
  totalCache: number;
  missingInCache: string[];
  missingInFileSystem: string[];
  outdated: string[];
  fixed: boolean;
}

/**
 * 获取技能目录路径
 */
function getSkillsDirectory(): string {
  if (process.env.SKILLS_DIR && path.isAbsolute(process.env.SKILLS_DIR)) {
    return process.env.SKILLS_DIR;
  }
  
  const cwd = process.cwd();
  const possiblePaths = [
    path.join(cwd, '../../skills'),
    path.join(cwd, 'skills'),
    '/Users/smz/trae_work/my-langgraph-app/skills'
  ];
  
  for (const p of possiblePaths) {
    const absPath = path.resolve(p);
    if (fs.existsSync(absPath)) {
      return absPath;
    }
  }
  
  return path.resolve(cwd, '../../skills');
}

/**
 * 扫描文件系统中的技能
 */
function scanFileSystemSkills(): Map<string, SkillBrief> {
  const skillsMap = new Map<string, SkillBrief>();
  const skillsDir = getSkillsDirectory();
  
  if (!fs.existsSync(skillsDir)) {
    logger.warn('技能目录不存在', { skillsDir });
    return skillsMap;
  }
  
  const entries = fs.readdirSync(skillsDir, { withFileTypes: true });
  
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('.')) continue; // 跳过隐藏目录
    
    const skillPath = path.join(skillsDir, entry.name);
    
    try {
      const metadata = parseSkillMetadata(skillPath);
      skillsMap.set(entry.name, {
        id: entry.name,
        name: metadata.name,
        description: metadata.description
      });
    } catch (error: any) {
      logger.debug('跳过无效技能目录', { 
        skillPath, 
        error: error.message 
      });
    }
  }
  
  return skillsMap;
}

/**
 * 检查数据一致性
 */
export async function checkConsistency(
  skillCache: SkillCache,
  autoFix: boolean = true
): Promise<ConsistencyCheckResult> {
  logger.info('开始检查技能数据一致性');
  
  const result: ConsistencyCheckResult = {
    consistent: true,
    totalFileSystem: 0,
    totalCache: 0,
    missingInCache: [],
    missingInFileSystem: [],
    outdated: [],
    fixed: false
  };
  
  try {
    // 1. 扫描文件系统
    const fileSystemSkills = scanFileSystemSkills();
    result.totalFileSystem = fileSystemSkills.size;
    
    logger.info('文件系统技能扫描完成', { count: result.totalFileSystem });
    
    // 2. 获取缓存中的技能
    const cachedSkills = await skillCache.getSkills();
    const cacheMap = new Map<string, SkillBrief>();
    
    if (cachedSkills) {
      for (const skill of cachedSkills) {
        cacheMap.set(skill.id, skill);
      }
    }
    
    result.totalCache = cacheMap.size;
    logger.info('缓存技能加载完成', { count: result.totalCache });
    
    // 3. 检查文件系统中存在但缓存中缺失的技能
    for (const [id, skill] of fileSystemSkills) {
      if (!cacheMap.has(id)) {
        result.missingInCache.push(id);
        result.consistent = false;
      }
    }
    
    // 4. 检查缓存中存在但文件系统中缺失的技能
    for (const [id] of cacheMap) {
      if (!fileSystemSkills.has(id)) {
        result.missingInFileSystem.push(id);
        result.consistent = false;
      }
    }
    
    // 5. 记录不一致情况
    if (!result.consistent) {
      logger.warn('检测到数据不一致', {
        missingInCache: result.missingInCache.length,
        missingInFileSystem: result.missingInFileSystem.length
      });
      
      if (result.missingInCache.length > 0) {
        logger.warn('缓存中缺失的技能', { 
          skills: result.missingInCache 
        });
      }
      
      if (result.missingInFileSystem.length > 0) {
        logger.warn('文件系统中缺失的技能', { 
          skills: result.missingInFileSystem 
        });
      }
    } else {
      logger.info('数据一致性检查通过');
    }
    
    // 6. 自动修复（如果启用）
    if (autoFix && !result.consistent) {
      logger.info('开始自动修复数据不一致');
      
      try {
        // 以文件系统为准，更新缓存
        const allSkills = Array.from(fileSystemSkills.values());
        await skillCache.setSkills(allSkills);
        
        result.fixed = true;
        logger.info('数据不一致已自动修复', { 
          totalSkills: allSkills.length 
        });
      } catch (error: any) {
        logger.error('自动修复失败', { error: error.message });
        result.fixed = false;
      }
    }
    
  } catch (error: any) {
    logger.error('一致性检查失败', { error: error.message });
    throw error;
  }
  
  return result;
}

/**
 * 在系统启动时执行一致性检查
 */
export async function runStartupConsistencyCheck(
  skillCache: SkillCache
): Promise<void> {
  logger.info('执行启动时一致性检查');
  
  try {
    const result = await checkConsistency(skillCache, true);
    
    if (result.consistent) {
      logger.info('✓ 技能数据一致性检查通过', {
        totalSkills: result.totalFileSystem
      });
    } else if (result.fixed) {
      logger.info('✓ 技能数据不一致已自动修复', {
        totalSkills: result.totalFileSystem,
        missingInCache: result.missingInCache.length,
        missingInFileSystem: result.missingInFileSystem.length
      });
    } else {
      logger.warn('⚠ 技能数据不一致，但未能自动修复', {
        totalFileSystem: result.totalFileSystem,
        totalCache: result.totalCache
      });
    }
  } catch (error: any) {
    logger.error('启动时一致性检查失败', { error: error.message });
    // 不抛出错误，允许系统继续启动
  }
}
