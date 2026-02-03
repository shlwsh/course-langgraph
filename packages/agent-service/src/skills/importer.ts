import { promises as fs } from 'fs';
import * as fsSync from 'fs';
import path from 'path';
import { SkillCache } from './cache';
import { parseSkillMetadata } from './parser';
import { logger } from '../config/index';
import type { SkillBrief } from './loader';

/**
 * 技能导入器
 * 支持从指定文件夹扫描并导入技能到缓存
 */
export class SkillImporter {
    private skillCache: SkillCache;
    
    constructor(skillCache: SkillCache) {
        this.skillCache = skillCache;
    }
    
    /**
     * 从指定文件夹导入技能
     * @param skillsPath 技能文件夹路径
     * @returns 导入结果
     */
    async importFromFolder(skillsPath: string): Promise<ImportResult> {
        const startTime = Date.now();
        logger.info('开始从文件夹导入技能', { skillsPath });
        
        try {
            // 1. 验证路径是否存在
            await this.validatePath(skillsPath);
            
            // 2. 扫描技能文件夹
            const skills = await this.scanSkillsFromPath(skillsPath);
            
            // 3. 验证技能定义格式
            const validationResults = await this.validateSkills(skills);
            
            // 4. 过滤有效技能
            const validSkills = skills.filter((_, index) => validationResults[index].isValid);
            const invalidSkills = skills.filter((_, index) => !validationResults[index].isValid);
            
            // 5. 更新缓存
            if (validSkills.length > 0) {
                await this.skillCache.setSkills(validSkills);
            }
            
            const duration = Date.now() - startTime;
            const result: ImportResult = {
                success: true,
                totalFound: skills.length,
                validCount: validSkills.length,
                invalidCount: invalidSkills.length,
                duration,
                validSkills,
                invalidSkills: invalidSkills.map((skill, originalIndex) => {
                    const validationIndex = skills.findIndex(s => s.id === skill.id);
                    return {
                        skill,
                        error: validationResults[validationIndex]?.error || '未知错误'
                    };
                })
            };
            
            logger.info('技能导入完成', {
                totalFound: result.totalFound,
                validCount: result.validCount,
                invalidCount: result.invalidCount,
                duration
            });
            
            return result;
            
        } catch (error: any) {
            const duration = Date.now() - startTime;
            logger.error('技能导入失败', { skillsPath, error: error.message, duration });
            
            return {
                success: false,
                totalFound: 0,
                validCount: 0,
                invalidCount: 0,
                duration,
                error: error.message,
                validSkills: [],
                invalidSkills: []
            };
        }
    }
    
    /**
     * 验证路径是否存在且可访问
     */
    private async validatePath(skillsPath: string): Promise<void> {
        try {
            const stats = await fs.stat(skillsPath);
            if (!stats.isDirectory()) {
                throw new Error(`路径不是文件夹: ${skillsPath}`);
            }
        } catch (error: any) {
            if (error.code === 'ENOENT') {
                throw new Error(`路径不存在: ${skillsPath}`);
            }
            if (error.code === 'EACCES') {
                throw new Error(`无权限访问路径: ${skillsPath}`);
            }
            throw error;
        }
    }
    
    /**
     * 从指定路径扫描技能
     */
    private async scanSkillsFromPath(skillsPath: string): Promise<SkillBrief[]> {
        const briefs: SkillBrief[] = [];
        
        try {
            // 读取目录
            const entries = await fs.readdir(skillsPath, { withFileTypes: true });
            const skillFolders = entries.filter(entry => entry.isDirectory());
            
            for (const folder of skillFolders) {
                const folderPath = path.join(skillsPath, folder.name);
                
                try {
                    // 尝试解析技能元数据
                    const metadata = parseSkillMetadata(folderPath);
                    briefs.push({
                        id: folder.name,
                        name: metadata.name,
                        description: metadata.description
                    });
                } catch (error: any) {
                    logger.debug('跳过无效技能目录', { 
                        folder: folder.name, 
                        error: error.message 
                    });
                }
            }
            
            logger.info('从路径扫描到技能', { path: skillsPath, count: briefs.length });
            return briefs;
            
        } catch (error: any) {
            logger.error('扫描技能路径失败', { skillsPath, error: error.message });
            throw error;
        }
    }
    
    /**
     * 验证技能定义格式
     */
    private async validateSkills(skills: SkillBrief[]): Promise<ValidationResult[]> {
        const results: ValidationResult[] = [];
        
        for (const skill of skills) {
            try {
                const validation = await this.validateSingleSkill(skill);
                results.push(validation);
            } catch (error: any) {
                results.push({
                    isValid: false,
                    error: `验证技能失败: ${error.message}`
                });
            }
        }
        
        return results;
    }
    
    /**
     * 验证单个技能
     */
    private async validateSingleSkill(skill: SkillBrief): Promise<ValidationResult> {
        // 1. 检查必需字段
        if (!skill.id || !skill.name) {
            return {
                isValid: false,
                error: '缺少必需字段: id 或 name'
            };
        }
        
        // 2. 检查 ID 格式
        if (!/^[a-zA-Z0-9-_]+$/.test(skill.id)) {
            return {
                isValid: false,
                error: 'ID 格式无效，只能包含字母、数字、连字符和下划线'
            };
        }
        
        // 3. 检查名称长度
        if (skill.name.length > 100) {
            return {
                isValid: false,
                error: '技能名称过长（最大100字符）'
            };
        }
        
        // 4. 检查描述长度
        if (skill.description && skill.description.length > 500) {
            return {
                isValid: false,
                error: '技能描述过长（最大500字符）'
            };
        }
        
        return {
            isValid: true
        };
    }
    
    /**
     * 获取技能文件夹统计信息
     */
    async getSkillsFolderStats(skillsPath: string): Promise<FolderStats> {
        try {
            await this.validatePath(skillsPath);
            
            const entries = await fs.readdir(skillsPath, { withFileTypes: true });
            const folders = entries.filter(entry => entry.isDirectory());
            
            let skillFolders = 0;
            let totalFiles = 0;
            
            for (const folder of folders) {
                const folderPath = path.join(skillsPath, folder.name);
                const skillMdPath = path.join(folderPath, 'SKILL.md');
                
                try {
                    await fs.access(skillMdPath);
                    skillFolders++;
                    
                    // 统计文件数量
                    const folderEntries = await fs.readdir(folderPath, { withFileTypes: true });
                    totalFiles += folderEntries.filter(entry => entry.isFile()).length;
                } catch {
                    // 忽略没有 SKILL.md 的文件夹
                }
            }
            
            return {
                totalFolders: folders.length,
                skillFolders,
                totalFiles,
                path: skillsPath
            };
            
        } catch (error: any) {
            throw new Error(`获取文件夹统计信息失败: ${error.message}`);
        }
    }
}

/**
 * 导入结果接口
 */
export interface ImportResult {
    success: boolean;
    totalFound: number;
    validCount: number;
    invalidCount: number;
    duration: number;
    error?: string;
    validSkills: SkillBrief[];
    invalidSkills: Array<{
        skill: SkillBrief;
        error: string;
    }>;
}

/**
 * 验证结果接口
 */
interface ValidationResult {
    isValid: boolean;
    error?: string;
}

/**
 * 文件夹统计信息接口
 */
export interface FolderStats {
    totalFolders: number;
    skillFolders: number;
    totalFiles: number;
    path: string;
}
