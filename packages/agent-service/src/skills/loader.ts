/**
 * 技能加载器
 * 负责扫描和加载所有可用的技能
 */

import * as fs from "fs";
import * as path from "path";
import { pool } from "../config/database";
import { logger } from "../config/index";
import { SkillCache } from "./cache";
import type { ParsedSkill } from "./parser";
import { parseSkillDefinition, parseSkillMetadata } from "./parser";

export interface Skill extends ParsedSkill {
  id: string;
  path: string;
  workflow?: any; // 工作流 DSL 内容（YAML 字符串或解析后的对象）
}

export interface SkillBrief {
  id: string;
  name: string;
  description: string;
}

// 初始化技能缓存
const skillCache = new SkillCache(pool);

/**
 * 获取技能目录的绝对路径
 */
function getSkillsDirectory(): string {
  // 优先使用环境变量（绝对路径）
  if (process.env.SKILLS_DIR && path.isAbsolute(process.env.SKILLS_DIR)) {
    return process.env.SKILLS_DIR;
  }

  // 默认：从 packages/agent-service 向上查找 skills 目录
  const cwd = process.cwd();

  // 尝试多个可能的位置
  const possiblePaths = [
    path.join(cwd, "../../skills"), // 从 packages/agent-service 运行时
    path.join(cwd, "skills"), // 从项目根目录运行时
  ];

  for (const p of possiblePaths) {
    const absPath = path.resolve(p);
    if (fs.existsSync(absPath)) {
      return absPath;
    }
  }

  // 返回默认路径
  return path.resolve(cwd, "../../skills");
}

/**
 * 扫描技能目录
 */
function scanSkillsDirectory(skillsDir: string): string[] {
  if (!fs.existsSync(skillsDir)) {
    logger.warn("技能目录不存在", { skillsDir });
    return [];
  }

  const entries = fs.readdirSync(skillsDir, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(skillsDir, entry.name));
}

/**
 * 从文件系统扫描技能元数据
 */
async function scanSkillsFromFileSystem(): Promise<SkillBrief[]> {
  try {
    const skillsDir = getSkillsDirectory();
    const skillPaths = scanSkillsDirectory(skillsDir);
    const briefs: SkillBrief[] = [];

    for (const skillPath of skillPaths) {
      try {
        const metadata = parseSkillMetadata(skillPath);
        briefs.push({
          id: path.basename(skillPath),
          name: metadata.name,
          description: metadata.description,
        });
      } catch (error: any) {
        logger.debug("跳过无效技能目录", { skillPath, error: error.message });
      }
    }

    logger.info("从文件系统扫描到技能", { count: briefs.length });
    return briefs;
  } catch (error: any) {
    logger.error("扫描文件系统技能失败", { error: error.message });
    return [];
  }
}

/**
 * 仅加载所有技能的元数据（优先从缓存）
 */
export async function loadSkillsMetadata(): Promise<SkillBrief[]> {
  try {
    // 1. 尝试从 PostgreSQL 缓存读取
    logger.debug("尝试从缓存加载技能元数据");
    const cached = await skillCache.getSkills();

    if (cached && cached.length > 0) {
      logger.info("从缓存加载技能元数据", { count: cached.length });
      return cached;
    }

    // 2. 缓存未命中，扫描文件系统
    logger.info("缓存未命中，从文件系统扫描技能");
    const skills = await scanSkillsFromFileSystem();

    // 3. 更新缓存
    if (skills.length > 0) {
      logger.debug("更新技能缓存");
      await skillCache.setSkills(skills);
    }

    return skills;
  } catch (error: any) {
    logger.error("加载技能元数据失败", { error: error.message });
    // 降级：直接从文件系统读取
    return await scanSkillsFromFileSystem();
  }
}

/**
 * 刷新技能缓存
 * 强制从文件系统重新扫描并更新缓存
 */
export async function refreshSkillsCache(): Promise<SkillBrief[]> {
  try {
    logger.info("开始刷新技能缓存");

    // 从文件系统扫描
    const skills = await scanSkillsFromFileSystem();

    // 更新缓存
    if (skills.length > 0) {
      await skillCache.setSkills(skills);
      logger.info("技能缓存刷新成功", { count: skills.length });
    } else {
      logger.warn("未扫描到任何技能");
    }

    return skills;
  } catch (error: any) {
    logger.error("刷新技能缓存失败", { error: error.message });
    throw error;
  }
}

/**
 * 获取技能缓存统计信息
 */
export async function getSkillsCacheStats() {
  return await skillCache.getStats();
}

/**
 * 导出技能缓存实例（供其他模块使用）
 */
export { skillCache };
export async function loadFullSkill(skillId: string): Promise<Skill | null> {
  try {
    const skillsDir = getSkillsDirectory();
    const skillPath = path.join(skillsDir, skillId);

    if (!fs.existsSync(skillPath)) {
      logger.warn("请求的技能不存在", { skillId });
      return null;
    }

    const parsed = parseSkillDefinition(skillPath);
    const absoluteScriptPath = parsed.scriptPath
      ? path.resolve(parsed.scriptPath)
      : undefined;

    // 检查是否有工作流文件引用
    let workflowDSL: any = null;
    const workflowFileRef = parsed.metadata.workflowFile;

    if (workflowFileRef) {
      const workflowFileName =
        typeof workflowFileRef === "string" ? workflowFileRef : "workflow.yaml";
      const workflowFilePath = path.join(skillPath, workflowFileName);

      if (fs.existsSync(workflowFilePath)) {
        try {
          const workflowContent = fs.readFileSync(workflowFilePath, "utf-8");
          // 这里暂时存储原始内容，后续在执行时解析
          workflowDSL = workflowContent;

          logger.info("工作流文件加载成功", {
            skillId,
            workflowFile: workflowFileName,
          });
        } catch (error: any) {
          logger.warn("读取工作流文件失败", {
            skillId,
            workflowFile: workflowFileName,
            error: error.message,
          });
        }
      } else {
        logger.warn("工作流文件不存在", {
          skillId,
          workflowFile: workflowFileName,
        });
      }
    }

    return {
      id: skillId,
      path: skillPath,
      ...parsed,
      scriptPath: absoluteScriptPath,
      workflow: workflowDSL,
    };
  } catch (error: any) {
    logger.error("加载完整技能失败", { skillId, error: error.message });
    return null;
  }
}

/**
 * 加载所有技能 (全量加载 - 保持兼容)
 */
export async function loadSkills(): Promise<Skill[]> {
  try {
    const enabled = process.env.SKILLS_ENABLED !== "false";

    if (!enabled) {
      logger.info("技能系统已禁用");
      return [];
    }

    // 获取绝对路径
    const skillsDir = getSkillsDirectory();

    logger.info("开始加载技能", { skillsDir });

    const skillPaths = scanSkillsDirectory(skillsDir);
    const skills: Skill[] = [];

    for (const skillPath of skillPaths) {
      try {
        const parsed = parseSkillDefinition(skillPath);
        const skillId = path.basename(skillPath);

        // 确保 scriptPath 是绝对路径
        const absoluteScriptPath = parsed.scriptPath
          ? path.resolve(parsed.scriptPath)
          : undefined;

        skills.push({
          id: skillId,
          path: skillPath,
          ...parsed,
          scriptPath: absoluteScriptPath,
        });

        logger.debug("技能加载成功", {
          id: skillId,
          name: parsed.metadata.name,
          scriptPath: absoluteScriptPath,
        });
      } catch (error: any) {
        logger.error("加载技能失败", {
          skillPath,
          error: error.message,
        });
      }
    }

    logger.info("技能加载完成", { count: skills.length });
    return skills;
  } catch (error: any) {
    logger.error("技能系统初始化失败", { error: error.message });
    return [];
  }
}
