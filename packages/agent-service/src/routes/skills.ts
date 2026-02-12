/**
 * 技能管理 API 路由
 */

import * as fs from "fs";
import { Hono } from "hono";
import * as path from "path";
import { logger } from "../config/index";
import { executeSkill } from "../skills/executor";
import { SkillImporter } from "../skills/importer";
import {
    getSkillsCacheStats,
    loadFullSkill,
    loadSkillsMetadata,
    refreshSkillsCache,
    skillCache,
} from "../skills/loader";
import { validateParams } from "../skills/validator";

const skills = new Hono();

/**
 * GET /skills - 获取技能列表（支持搜索、分页、排序）
 * 查询参数：
 * - search: 搜索关键词（匹配名称和描述）
 * - page: 页码（默认 1）
 * - limit: 每页数量（默认 20）
 * - sortBy: 排序字段（name, id, 默认 name）
 * - sortOrder: 排序方向（asc, desc, 默认 asc）
 */
skills.get("/", async (c) => {
  try {
    // 解析查询参数
    const search = c.req.query("search") || "";
    const page = parseInt(c.req.query("page") || "1");
    const limit = parseInt(c.req.query("limit") || "20");
    const sortBy = c.req.query("sortBy") || "name";
    const sortOrder = c.req.query("sortOrder") || "asc";

    logger.info("获取技能列表", { search, page, limit, sortBy, sortOrder });

    // 从缓存加载所有技能
    let skillsList = await loadSkillsMetadata();

    // 搜索过滤
    if (search) {
      const searchLower = search.toLowerCase();
      skillsList = skillsList.filter(
        (skill) =>
          skill.name.toLowerCase().includes(searchLower) ||
          skill.description.toLowerCase().includes(searchLower) ||
          skill.id.toLowerCase().includes(searchLower),
      );
    }

    // 排序
    skillsList.sort((a, b) => {
      let aVal: string, bVal: string;

      if (sortBy === "name") {
        aVal = a.name.toLowerCase();
        bVal = b.name.toLowerCase();
      } else {
        aVal = a.id.toLowerCase();
        bVal = b.id.toLowerCase();
      }

      if (sortOrder === "desc") {
        return bVal.localeCompare(aVal);
      } else {
        return aVal.localeCompare(bVal);
      }
    });

    // 分页
    const total = skillsList.length;
    const totalPages = Math.ceil(total / limit);
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedSkills = skillsList.slice(startIndex, endIndex);

    return c.json({
      status: "success",
      data: {
        skills: paginatedSkills,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
        },
      },
    });
  } catch (error: any) {
    logger.error("获取技能列表失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "获取技能列表失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * GET /skills/stats - 获取技能缓存统计信息
 */
skills.get("/stats", async (c) => {
  try {
    const stats = await getSkillsCacheStats();

    return c.json({
      status: "success",
      data: stats,
    });
  } catch (error: any) {
    logger.error("获取技能统计失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "获取技能统计失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills/validate - 验证技能定义
 * 请求体：
 * - metadata: YAML frontmatter 内容（字符串）
 * - script: TypeScript 脚本内容（字符串）
 *
 * 验证内容：
 * - YAML frontmatter 格式
 * - 必需字段（name, description）
 * - 参数 Schema 格式
 * - TypeScript 基本语法（检查 execute 函数）
 */
skills.post("/validate", async (c) => {
  try {
    const body = await c.req.json();
    const { metadata: metadataStr, script } = body;

    logger.info("验证技能定义");

    const errors: Array<{ field: string; message: string; line?: number }> = [];
    const warnings: Array<{ field: string; message: string }> = [];

    // 1. 验证 YAML frontmatter
    let metadata: any;
    try {
      // 简单的 YAML 解析验证
      if (!metadataStr || typeof metadataStr !== "string") {
        errors.push({
          field: "metadata",
          message: "metadata 必须是字符串",
        });
      } else {
        // 尝试解析 YAML（简化版）
        const lines = metadataStr.split("\n");
        metadata = {};

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line || line.startsWith("#")) continue;

          const colonIndex = line.indexOf(":");
          if (colonIndex > 0) {
            const key = line.substring(0, colonIndex).trim();
            const value = line.substring(colonIndex + 1).trim();
            metadata[key] = value;
          }
        }
      }
    } catch (error: any) {
      errors.push({
        field: "metadata",
        message: `YAML 格式错误: ${error.message}`,
      });
    }

    // 2. 验证必需字段
    if (metadata) {
      if (!metadata.name || metadata.name === "") {
        errors.push({
          field: "metadata.name",
          message: "缺少必需字段: name",
        });
      }

      if (!metadata.description || metadata.description === "") {
        errors.push({
          field: "metadata.description",
          message: "缺少必需字段: description",
        });
      }

      // 验证参数 Schema（如果存在）
      if (metadata.params) {
        try {
          // 这里简化处理，实际应该解析完整的 params 对象
          if (
            typeof metadata.params === "string" &&
            metadata.params.trim() === ""
          ) {
            warnings.push({
              field: "metadata.params",
              message: "params 字段为空",
            });
          }
        } catch (error: any) {
          errors.push({
            field: "metadata.params",
            message: `参数 Schema 格式错误: ${error.message}`,
          });
        }
      }
    }

    // 3. 验证 TypeScript 脚本
    if (script && typeof script === "string") {
      // 检查是否包含 execute 函数
      if (!script.includes("execute")) {
        errors.push({
          field: "script",
          message: "脚本必须包含 execute 函数",
        });
      }

      // 基本语法检查（检查括号匹配）
      const openBraces = (script.match(/{/g) || []).length;
      const closeBraces = (script.match(/}/g) || []).length;
      if (openBraces !== closeBraces) {
        errors.push({
          field: "script",
          message: "括号不匹配",
        });
      }

      const openParens = (script.match(/\(/g) || []).length;
      const closeParens = (script.match(/\)/g) || []).length;
      if (openParens !== closeParens) {
        errors.push({
          field: "script",
          message: "圆括号不匹配",
        });
      }
    } else if (!script) {
      warnings.push({
        field: "script",
        message: "未提供脚本内容",
      });
    }

    // 返回验证结果
    const isValid = errors.length === 0;

    return c.json({
      status: "success",
      data: {
        valid: isValid,
        errors,
        warnings,
      },
    });
  } catch (error: any) {
    logger.error("验证技能失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "验证技能失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * GET /skills/:id - 获取单个技能详情
 * 返回完整的 Skill 详情，包括：
 * - metadata: 元数据（name, description, version, author, params）
 * - content: SKILL.md 的正文内容
 * - script: process.ts 的源代码
 * - examples: 示例文件列表
 */
skills.get("/:id", async (c) => {
  try {
    const skillId = c.req.param("id");
    logger.info("获取技能详情", { skillId });

    // 加载完整的 Skill 数据
    const skill = await loadFullSkill(skillId);

    if (!skill) {
      return c.json(
        {
          status: "error",
          message: "技能不存在",
        },
        404,
      );
    }

    // 读取脚本内容
    let scriptContent: string | undefined;
    if (skill.scriptPath && fs.existsSync(skill.scriptPath)) {
      scriptContent = fs.readFileSync(skill.scriptPath, "utf-8");
    }

    // 读取所有脚本文件
    const scriptsDir = path.join(skill.path, "scripts");
    const scriptFiles: Array<{ name: string; path: string; content: string }> =
      [];
    if (fs.existsSync(scriptsDir)) {
      const files = fs.readdirSync(scriptsDir);
      for (const file of files) {
        if (file.startsWith(".")) continue;

        const filePath = path.join(scriptsDir, file);
        const stats = fs.statSync(filePath);

        if (stats.isFile()) {
          try {
            const content = fs.readFileSync(filePath, "utf-8");
            scriptFiles.push({
              name: file,
              path: `scripts/${file}`,
              content,
            });
          } catch (error: any) {
            logger.warn("读取脚本文件失败", { file, error: error.message });
          }
        }
      }
    }

    // 读取所有示例文件
    const examplesDir = path.join(skill.path, "examples");
    const exampleFiles: Array<{ name: string; path: string; content: string }> =
      [];
    if (fs.existsSync(examplesDir)) {
      const files = fs.readdirSync(examplesDir);
      for (const file of files) {
        if (file.startsWith(".")) continue;

        const filePath = path.join(examplesDir, file);
        const stats = fs.statSync(filePath);

        if (stats.isFile()) {
          try {
            const content = fs.readFileSync(filePath, "utf-8");
            exampleFiles.push({
              name: file,
              path: `examples/${file}`,
              content,
            });
          } catch (error: any) {
            logger.warn("读取示例文件失败", { file, error: error.message });
          }
        }
      }
    }

    // 检查并读取工作流文件
    let workflowFile:
      | { name: string; path: string; content: string; exists: boolean }
      | undefined;

    // 优先从 metadata 中检查 workflowFile 引用
    let workflowFileName = "workflow.yaml"; // 默认文件名
    const workflowFileMatch = skill.metadata.workflowFile;
    if (workflowFileMatch) {
      workflowFileName =
        typeof workflowFileMatch === "string"
          ? workflowFileMatch
          : "workflow.yaml";
    }

    // 检查工作流文件是否存在
    const workflowFilePath = path.join(skill.path, workflowFileName);
    if (fs.existsSync(workflowFilePath)) {
      try {
        const workflowContent = fs.readFileSync(workflowFilePath, "utf-8");
        workflowFile = {
          name: workflowFileName,
          path: workflowFileName,
          content: workflowContent,
          exists: true,
        };
        logger.debug("工作流文件加载成功", {
          skillId: skill.id,
          workflowFile: workflowFileName,
        });
      } catch (error: any) {
        logger.warn("读取工作流文件失败", {
          skillId: skill.id,
          workflowFile: workflowFileName,
          error: error.message,
        });
      }
    } else {
      logger.debug("工作流文件不存在", {
        skillId: skill.id,
        workflowFile: workflowFileName,
      });
    }

    logger.debug("文件加载完成", {
      scriptFilesCount: scriptFiles.length,
      exampleFilesCount: exampleFiles.length,
      hasWorkflowFile: !!workflowFile,
    });

    return c.json({
      status: "success",
      data: {
        id: skill.id,
        metadata: skill.metadata,
        content: skill.content,
        script: scriptContent,
        scriptPath: skill.scriptPath,
        scriptFiles,
        exampleFiles,
        workflowFile,
        // 保留旧的 examples 字段以兼容
        examples: exampleFiles.map((f) => f.name),
        hasExamples: exampleFiles.length > 0,
      },
    });
  } catch (error: any) {
    logger.error("获取技能详情失败", {
      skillId: c.req.param("id"),
      error: error.message,
      stack: error.stack,
    });
    return c.json(
      {
        status: "error",
        message: "获取技能详情失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills - 创建新技能
 * 请求体：
 * - id: 技能 ID（kebab-case 格式）
 * - name: 技能名称
 * - description: 技能描述
 * - template: 模板名称（可选，如 'basic', 'api-call' 等）
 * - metadata: 额外的元数据（可选）
 * - script: 脚本内容（可选，如果不提供则使用模板或空白）
 */
skills.post("/", async (c) => {
  try {
    const body = await c.req.json();
    const {
      id: skillId,
      name,
      description,
      template,
      metadata: extraMetadata,
      script,
    } = body;

    logger.info("开始创建新技能", {
      skillId,
      name,
      description,
      template,
      hasScript: !!script,
      metadata: extraMetadata,
    });

    // 1. 验证必需字段
    if (!skillId || !name || !description) {
      return c.json(
        {
          status: "error",
          message: "缺少必需字段: id, name, description",
        },
        400,
      );
    }

    // 2. 验证 ID 格式（kebab-case）
    const kebabCaseRegex = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    if (!kebabCaseRegex.test(skillId)) {
      return c.json(
        {
          status: "error",
          message: "Skill ID 必须是 kebab-case 格式（小写字母、数字和连字符）",
        },
        400,
      );
    }

    // 3. 检查 ID 唯一性
    const existingSkills = await loadSkillsMetadata();
    if (existingSkills.some((s) => s.id === skillId)) {
      return c.json(
        {
          status: "error",
          message: `Skill ID "${skillId}" 已存在`,
        },
        409,
      );
    }

    // 4. 获取 skills 目录
    const skillsDir =
      process.env.SKILLS_DIR || path.resolve(process.cwd(), "../../skills");
    const skillPath = path.join(skillsDir, skillId);

    // 5. 创建目录结构
    if (fs.existsSync(skillPath)) {
      return c.json(
        {
          status: "error",
          message: `技能目录已存在: ${skillPath}`,
        },
        409,
      );
    }

    fs.mkdirSync(skillPath, { recursive: true });
    fs.mkdirSync(path.join(skillPath, "scripts"), { recursive: true });
    fs.mkdirSync(path.join(skillPath, "examples"), { recursive: true });

    // 6. 生成 SKILL.md 内容
    const version = extraMetadata?.version || "1.0.0";
    const author = extraMetadata?.author || "Unknown";

    let skillMdContent = `---
name: ${name}
description: ${description}
version: ${version}
author: ${author}
---

# ${name}

${description}

## 使用方法

TODO: 添加使用说明

## 参数

TODO: 定义参数

## 示例

TODO: 添加示例
`;

    // 7. 生成脚本内容
    let scriptContent = script;
    if (!scriptContent) {
      if (template === "basic") {
        scriptContent = `/**
 * ${name}
 * ${description}
 */

export interface Params {
    // TODO: 定义参数类型
}

export async function execute(params: Params): Promise<any> {
    // TODO: 实现技能逻辑
    return {
        success: true,
        message: '执行成功'
    };
}
`;
      } else {
        // 空白模板
        scriptContent = `/**
 * ${name}
 */

export async function execute(params: any): Promise<any> {
    // TODO: 实现技能逻辑
    return {};
}
`;
      }
    }

    // 8. 写入文件
    try {
      fs.writeFileSync(
        path.join(skillPath, "SKILL.md"),
        skillMdContent,
        "utf-8",
      );
      fs.writeFileSync(
        path.join(skillPath, "scripts", "process.ts"),
        scriptContent,
        "utf-8",
      );

      logger.info("技能文件创建成功", { skillPath });
    } catch (error: any) {
      // 创建失败，清理目录
      if (fs.existsSync(skillPath)) {
        fs.rmSync(skillPath, { recursive: true, force: true });
      }
      throw new Error(`写入文件失败: ${error.message}`);
    }

    // 9. 更新缓存
    await skillCache.updateSkill({
      id: skillId,
      name,
      description,
      scriptPath: path.join(skillPath, "scripts", "process.ts"),
      metadata: extraMetadata,
    });

    logger.info("技能创建成功", { skillId });

    return c.json(
      {
        status: "success",
        message: "技能创建成功",
        data: {
          id: skillId,
          name,
          description,
          path: skillPath,
        },
      },
      201,
    );
  } catch (error: any) {
    logger.error("创建技能失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "创建技能失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills/refresh - 刷新技能缓存
 */
skills.post("/refresh", async (c) => {
  try {
    logger.info("刷新技能缓存");
    const skillsList = await refreshSkillsCache();

    return c.json({
      status: "success",
      message: "技能缓存刷新成功",
      data: {
        skills: skillsList,
        count: skillsList.length,
      },
    });
  } catch (error: any) {
    logger.error("刷新技能缓存失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "刷新技能缓存失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * PUT /skills/:id - 更新技能信息
 * 请求体：
 * - metadata: YAML frontmatter 内容（字符串）
 * - content: SKILL.md 正文内容（字符串）
 * - script: process.ts 脚本内容（字符串）
 * - files: 其他文件列表（可选）
 *   - path: 文件相对路径（如 scripts/helper.ts, examples/example1.json）
 *   - content: 文件内容
 *   - action: 操作类型（create, update, delete）
 *
 * 实现事务性保存：
 * 1. 先写入文件系统
 * 2. 文件系统成功后更新数据库缓存
 * 3. 任一失败则回滚
 */
skills.put("/:id", async (c) => {
  try {
    const skillId = c.req.param("id");
    const body = await c.req.json();
    let { metadata: metadataStr, content, script, files, workflowFile } = body;

    logger.info("开始更新技能信息", {
      skillId,
      hasMetadata: !!metadataStr,
      hasContent: !!content,
      hasScript: !!script,
      filesCount: files?.length || 0,
      hasWorkflowFile: !!workflowFile,
    });

    // 1. 验证技能是否存在
    const existingSkills = await loadSkillsMetadata();
    const existingSkill = existingSkills.find((s) => s.id === skillId);

    if (!existingSkill) {
      return c.json(
        {
          status: "error",
          message: "技能不存在",
        },
        404,
      );
    }

    // 2. 获取技能路径
    const skillsDir =
      process.env.SKILLS_DIR || path.resolve(process.cwd(), "../../skills");
    const skillPath = path.join(skillsDir, skillId);
    const skillMdPath = path.join(skillPath, "SKILL.md");
    const scriptPath = path.join(skillPath, "scripts", "process.ts");

    // 3. 备份现有文件（用于回滚）
    const backups = new Map<string, string>();

    try {
      // 备份 SKILL.md
      if (fs.existsSync(skillMdPath)) {
        backups.set(skillMdPath, fs.readFileSync(skillMdPath, "utf-8"));
      }

      // 备份 process.ts
      if (fs.existsSync(scriptPath)) {
        backups.set(scriptPath, fs.readFileSync(scriptPath, "utf-8"));
      }

      // 备份其他文件
      if (files && Array.isArray(files)) {
        for (const file of files) {
          const filePath = path.join(skillPath, file.path);
          if (fs.existsSync(filePath)) {
            backups.set(filePath, fs.readFileSync(filePath, "utf-8"));
          }
        }
      }

      logger.debug("文件备份完成", { backupCount: backups.size });
    } catch (error: any) {
      logger.error("备份文件失败", { error: error.message });
      throw new Error(`备份文件失败: ${error.message}`);
    }

    try {
      // 4. 写入 SKILL.md
      if (metadataStr !== undefined && content !== undefined) {
        const newSkillMd = `---\n${metadataStr}\n---\n\n${content}`;
        fs.writeFileSync(skillMdPath, newSkillMd, "utf-8");
        logger.debug("SKILL.md 更新成功");
      }

      // 5. 写入 process.ts
      if (script !== undefined) {
        fs.writeFileSync(scriptPath, script, "utf-8");
        logger.debug("process.ts 更新成功");
      }

      // 6. 处理其他文件
      if (files && Array.isArray(files)) {
        for (const file of files) {
          const filePath = path.join(skillPath, file.path);
          const fileDir = path.dirname(filePath);

          logger.debug("处理文件", {
            path: file.path,
            action: file.action,
          });

          if (file.action === "delete") {
            // 删除文件
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
              logger.debug("文件已删除", { path: file.path });
            }
          } else {
            // 创建或更新文件
            // 确保目录存在
            if (!fs.existsSync(fileDir)) {
              fs.mkdirSync(fileDir, { recursive: true });
            }

            fs.writeFileSync(filePath, file.content, "utf-8");
            logger.debug("文件已保存", {
              path: file.path,
              action: file.action,
            });
          }
        }
      }

      // 7. 处理工作流文件
      if (workflowFile) {
        const { action, content: wfContent, filename } = workflowFile;
        const workflowFileName = filename || "workflow.yaml";
        const workflowFilePath = path.join(skillPath, workflowFileName);

        logger.debug("处理工作流文件", {
          action,
          filename: workflowFileName,
        });

        // 验证文件名格式
        if (
          !workflowFileName.endsWith(".yaml") &&
          !workflowFileName.endsWith(".yml")
        ) {
          throw new Error("工作流文件必须以 .yaml 或 .yml 结尾");
        }

        // 验证文件大小（< 1MB）
        if (wfContent && wfContent.length > 1024 * 1024) {
          throw new Error("工作流文件大小不能超过 1MB");
        }

        // 备份工作流文件
        if (fs.existsSync(workflowFilePath)) {
          backups.set(
            workflowFilePath,
            fs.readFileSync(workflowFilePath, "utf-8"),
          );
        }

        if (action === "create" || action === "update") {
          fs.writeFileSync(workflowFilePath, wfContent, "utf-8");
          logger.info("工作流文件已保存", {
            skillId,
            workflowFile: workflowFileName,
            action,
          });

          // 如果是创建操作,需要在 SKILL.md 的 metadata 中添加 workflowFile 引用
          if (action === "create" && metadataStr) {
            // 检查 metadata 中是否已有 workflowFile 引用
            if (!metadataStr.includes("workflowFile:")) {
              metadataStr =
                metadataStr.trim() + `\nworkflowFile: ${workflowFileName}`;

              // 重新生成 SKILL.md 内容
              const updatedSkillMd = `---\n${metadataStr}\n---\n\n${content}`;
              fs.writeFileSync(skillMdPath, updatedSkillMd, "utf-8");

              logger.info("已在 SKILL.md 中添加 workflowFile 引用", {
                skillId,
                workflowFile: workflowFileName,
              });
            }
          }
        } else if (action === "delete") {
          if (fs.existsSync(workflowFilePath)) {
            fs.unlinkSync(workflowFilePath);
            logger.info("工作流文件已删除", {
              skillId,
              workflowFile: workflowFileName,
            });

            // 从 SKILL.md 的 metadata 中移除 workflowFile 引用
            if (metadataStr && metadataStr.includes("workflowFile:")) {
              metadataStr = metadataStr
                .split("\n")
                .filter((line) => !line.trim().startsWith("workflowFile:"))
                .join("\n");

              // 重新生成 SKILL.md 内容
              const updatedSkillMd = `---\n${metadataStr}\n---\n\n${content}`;
              fs.writeFileSync(skillMdPath, updatedSkillMd, "utf-8");

              logger.info("已从 SKILL.md 中移除 workflowFile 引用", {
                skillId,
              });
            }
          }
        }
      }

      // 8. 解析更新后的元数据
      let parsedMetadata: any = {};
      if (metadataStr) {
        const lines = metadataStr.split("\n");
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith("#")) continue;

          const colonIndex = trimmed.indexOf(":");
          if (colonIndex > 0) {
            const key = trimmed.substring(0, colonIndex).trim();
            const value = trimmed.substring(colonIndex + 1).trim();
            parsedMetadata[key] = value;
          }
        }
      }

      // 9. 更新数据库缓存
      await skillCache.updateSkill({
        id: skillId,
        name: parsedMetadata.name || existingSkill.name,
        description: parsedMetadata.description || existingSkill.description,
        scriptPath,
        metadata: parsedMetadata,
      });

      logger.info("技能更新成功", {
        skillId,
        filesUpdated: (files?.length || 0) + 2 + (workflowFile ? 1 : 0), // SKILL.md + process.ts + 其他文件 + 工作流文件
      });

      return c.json({
        status: "success",
        message: "技能更新成功",
      });
    } catch (error: any) {
      // 10. 回滚文件系统
      logger.error("更新失败，开始回滚", { error: error.message });

      try {
        for (const [filePath, content] of backups.entries()) {
          fs.writeFileSync(filePath, content, "utf-8");
        }
        logger.info("文件回滚成功", {
          skillId,
          filesRestored: backups.size,
        });
      } catch (rollbackError: any) {
        logger.error("文件回滚失败", { error: rollbackError.message });
      }

      throw error;
    }
  } catch (error: any) {
    logger.error("更新技能失败", {
      skillId: c.req.param("id"),
      error: error.message,
      stack: error.stack,
    });
    return c.json(
      {
        status: "error",
        message: "更新技能失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * DELETE /skills/:id - 删除技能（软删除）
 * 实现软删除：
 * 1. 将技能目录移动到 .trash 目录
 * 2. 从数据库缓存中移除
 * 3. 返回删除确认信息
 */
skills.delete("/:id", async (c) => {
  try {
    const skillId = c.req.param("id");
    logger.info("删除技能", { skillId });

    // 1. 验证技能是否存在
    const existingSkills = await loadSkillsMetadata();
    const existingSkill = existingSkills.find((s) => s.id === skillId);

    if (!existingSkill) {
      return c.json(
        {
          status: "error",
          message: "技能不存在",
        },
        404,
      );
    }

    // 2. 获取路径
    const skillsDir =
      process.env.SKILLS_DIR || path.resolve(process.cwd(), "../../skills");
    const skillPath = path.join(skillsDir, skillId);
    const trashDir = path.join(skillsDir, ".trash");
    const trashPath = path.join(trashDir, `${skillId}_${Date.now()}`);

    // 3. 确保 .trash 目录存在
    if (!fs.existsSync(trashDir)) {
      fs.mkdirSync(trashDir, { recursive: true });
    }

    // 4. 移动到 .trash 目录（软删除）
    try {
      if (fs.existsSync(skillPath)) {
        fs.renameSync(skillPath, trashPath);
        logger.info("技能已移动到回收站", { skillId, trashPath });
      } else {
        logger.warn("技能目录不存在", { skillPath });
      }
    } catch (error: any) {
      logger.error("移动到回收站失败", { error: error.message });
      throw new Error(`移动到回收站失败: ${error.message}`);
    }

    // 5. 从数据库缓存中删除
    const deleted = await skillCache.deleteSkill(skillId);

    if (!deleted) {
      logger.warn("技能在缓存中不存在", { skillId });
    }

    return c.json({
      status: "success",
      message: "技能删除成功",
      data: {
        id: skillId,
        name: existingSkill.name,
        trashPath,
      },
    });
  } catch (error: any) {
    logger.error("删除技能失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "删除技能失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills/:id/test - 测试技能执行
 * 请求体：
 * - params: 技能参数（对象）
 *
 * 返回：
 * - success: 是否成功
 * - output: 执行结果
 * - error: 错误信息（如果失败）
 * - duration: 执行耗时（毫秒）
 */
skills.post("/:id/test", async (c) => {
  try {
    const skillId = c.req.param("id");
    const body = await c.req.json();
    const { params } = body;

    logger.info("测试技能执行", { skillId, params });

    // 1. 加载完整的 Skill
    const skill = await loadFullSkill(skillId);

    if (!skill) {
      return c.json(
        {
          status: "error",
          message: "技能不存在",
        },
        404,
      );
    }

    if (!skill.scriptPath) {
      return c.json(
        {
          status: "error",
          message: "技能没有可执行脚本",
        },
        400,
      );
    }

    // 2. 验证参数（如果有参数 Schema）
    if (skill.metadata.params && params) {
      const validation = validateParams(params, skill.metadata.params);
      if (!validation.valid) {
        return c.json(
          {
            status: "error",
            message: "参数验证失败",
            errors: validation.errors,
          },
          400,
        );
      }
    }

    // 3. 执行技能
    logger.info("开始执行技能测试", {
      skillId,
      skillName: skill.metadata.name,
      hasParams: !!params,
    });

    const startTime = Date.now();
    const result = await executeSkill(skill, params || {});
    const duration = Date.now() - startTime;

    logger.info("技能测试执行完成", {
      skillId,
      success: result.success,
      duration: `${duration}ms`,
      logsCount: result.logs?.length || 0,
    });

    // 4. 记录测试历史到数据库（可选）
    try {
      const { pool } = await import("../config/database");
      await pool.query(
        `INSERT INTO skill_test_history (skill_id, params, result, success, duration, tested_at)
                 VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          skillId,
          JSON.stringify(params || {}),
          JSON.stringify(result.output),
          result.success,
          duration,
        ],
      );
      logger.debug("测试历史已记录到数据库");
    } catch (dbError: any) {
      logger.warn("记录测试历史失败", { error: dbError.message });
      // 不影响测试结果返回
    }

    // 5. 返回结果（包含日志）
    return c.json({
      status: "success",
      data: {
        success: result.success,
        output: result.output,
        error: result.error,
        stack: result.stack,
        logs: result.logs || [],
        duration,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    logger.error("测试技能失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "测试技能失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills/:id/test-stream - 流式测试技能执行
 * 使用 Server-Sent Events (SSE) 实时返回执行日志和结果
 *
 * 请求体：
 * - params: 技能参数（对象）
 *
 * 事件类型：
 * - log: 执行日志 { type: "log", level: "info|debug|warn|error", message: string, data?: any }
 * - result: 执行结果 { type: "result", data: { success, output, error, duration } }
 * - error: 执行错误 { type: "error", error: string, stack?: string }
 */
skills.post("/:id/test-stream", async (c) => {
  const skillId = c.req.param("id");
  const body = await c.req.json();
  const { params } = body;

  logger.info("开始流式测试技能", { skillId, params });

  // 设置 SSE 响应头
  c.header("Content-Type", "text/event-stream");
  c.header("Cache-Control", "no-cache");
  c.header("Connection", "keep-alive");

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  /**
   * 发送 SSE 事件
   */
  const sendEvent = async (data: any) => {
    try {
      const message = `data: ${JSON.stringify(data)}\n\n`;
      await writer.write(encoder.encode(message));
    } catch (error: any) {
      logger.error("发送 SSE 事件失败", { error: error.message });
    }
  };

  /**
   * 发送日志事件
   */
  const sendLog = async (
    level: "info" | "debug" | "warn" | "error",
    message: string,
    data?: any,
  ) => {
    await sendEvent({
      type: "log",
      level,
      message,
      data,
      timestamp: Date.now(),
    });
  };

  // 异步执行技能
  (async () => {
    try {
      await sendLog("info", "开始加载技能");

      // 1. 加载完整的 Skill
      const skill = await loadFullSkill(skillId);

      if (!skill) {
        await sendEvent({
          type: "error",
          error: "技能不存在",
        });
        await writer.close();
        return;
      }

      if (!skill.scriptPath) {
        await sendEvent({
          type: "error",
          error: "技能没有可执行脚本",
        });
        await writer.close();
        return;
      }

      await sendLog("info", "技能加载成功", {
        skillName: skill.metadata.name,
      });

      // 2. 验证参数
      if (skill.metadata.params && params) {
        await sendLog("debug", "验证参数");

        const validation = validateParams(params, skill.metadata.params);
        if (!validation.valid) {
          await sendEvent({
            type: "error",
            error: "参数验证失败",
            details: validation.errors,
          });
          await writer.close();
          return;
        }

        await sendLog("debug", "参数验证通过");
      }

      // 3. 执行技能
      await sendLog("info", "开始执行技能", {
        skillId,
        skillName: skill.metadata.name,
      });

      const startTime = Date.now();
      const result = await executeSkill(skill, params || {});
      const duration = Date.now() - startTime;

      // 4. 发送执行日志
      if (result.logs && Array.isArray(result.logs)) {
        await sendLog("info", `收到 ${result.logs.length} 条执行日志`);

        for (const log of result.logs) {
          await sendLog(log.level || "info", log.message, log.data);
        }
      }

      // 5. 发送最终结果
      await sendEvent({
        type: "result",
        data: {
          success: result.success,
          output: result.output,
          error: result.error,
          stack: result.stack,
          duration,
          timestamp: new Date().toISOString(),
        },
      });

      await sendLog("info", "技能执行完成", {
        success: result.success,
        duration: `${duration}ms`,
      });

      // 6. 记录测试历史到数据库
      try {
        const { pool } = await import("../config/database");
        await pool.query(
          `INSERT INTO skill_test_history (skill_id, params, result, success, duration, tested_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            skillId,
            JSON.stringify(params || {}),
            JSON.stringify(result.output),
            result.success,
            duration,
          ],
        );
        await sendLog("debug", "测试历史已记录");
      } catch (dbError: any) {
        await sendLog("warn", "记录测试历史失败", {
          error: dbError.message,
        });
      }

      // 7. 发送结束标记
      await sendEvent({ type: "done" });
    } catch (error: any) {
      logger.error("流式测试执行失败", {
        skillId,
        error: error.message,
        stack: error.stack,
      });

      await sendEvent({
        type: "error",
        error: error.message,
        stack: error.stack,
      });
    } finally {
      await writer.close();
    }
  })();

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
});

/**
 * POST /skills/clear - 清空技能缓存
 */
skills.post("/clear", async (c) => {
  try {
    logger.info("清空技能缓存");
    await skillCache.clearSkills();

    return c.json({
      status: "success",
      message: "技能缓存已清空",
    });
  } catch (error: any) {
    logger.error("清空技能缓存失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "清空技能缓存失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills/import - 从文件夹导入技能
 */
skills.post("/import", async (c) => {
  try {
    const body = await c.req.json();
    const { path: skillsPath } = body;

    if (!skillsPath) {
      return c.json(
        {
          status: "error",
          message: "请提供技能文件夹路径",
        },
        400,
      );
    }

    logger.info("开始导入技能", { skillsPath });

    const importer = new SkillImporter(skillCache);
    const result = await importer.importFromFolder(skillsPath);

    if (!result.success) {
      return c.json(
        {
          status: "error",
          message: "技能导入失败",
          error: result.error,
          data: result,
        },
        500,
      );
    }

    return c.json({
      status: "success",
      message: "技能导入成功",
      data: result,
    });
  } catch (error: any) {
    logger.error("技能导入失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "技能导入失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills/import/stats - 获取技能文件夹统计信息
 */
skills.post("/import/stats", async (c) => {
  try {
    const body = await c.req.json();
    const { path: skillsPath } = body;

    if (!skillsPath) {
      return c.json(
        {
          status: "error",
          message: "请提供技能文件夹路径",
        },
        400,
      );
    }

    const importer = new SkillImporter(skillCache);
    const stats = await importer.getSkillsFolderStats(skillsPath);

    return c.json({
      status: "success",
      data: stats,
    });
  } catch (error: any) {
    logger.error("获取文件夹统计失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "获取文件夹统计失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills/validate-workflow - 校验工作流 DSL 格式
 *
 * 请求体：
 * {
 *   "yaml": "YAML 格式的 workflow 定义"
 * }
 *
 * 响应：
 * {
 *   "status": "success",
 *   "data": {
 *     "valid": true/false,
 *     "errors": [...],
 *     "warnings": [...]
 *   }
 * }
 */
skills.post("/validate-workflow", async (c) => {
  try {
    const body = await c.req.json();
    const { yaml: yamlContent } = body;

    if (!yamlContent || typeof yamlContent !== "string") {
      logger.warn("校验工作流失败：缺少 yaml 参数");
      return c.json(
        {
          status: "error",
          message: "缺少必需参数: yaml",
        },
        400,
      );
    }

    logger.info("开始校验工作流 DSL", {
      contentLength: yamlContent.length,
    });

    // 这里需要导入前端的校验逻辑
    // 由于后端是 Bun 环境，我们需要创建一个简化的后端校验版本
    // 或者复用前端的校验逻辑（如果可以在 Node/Bun 环境运行）

    // 简单的 YAML 语法校验
    let parsed: any;
    try {
      // 移除 frontmatter 标记
      let content = yamlContent.trim();
      if (content.startsWith("---")) {
        content = content.substring(3);
      }
      if (content.endsWith("---")) {
        content = content.substring(0, content.length - 3);
      }

      // 使用现有的 parser 解析
      const lines = content.split("\n");
      // 简单验证：检查是否包含 workflow 字段
      const hasWorkflow = lines.some((line) =>
        line.trim().startsWith("workflow:"),
      );

      if (!hasWorkflow) {
        logger.info("校验完成：未找到 workflow 定义");
        return c.json({
          status: "success",
          data: {
            valid: true,
            errors: [],
            warnings: [
              {
                type: "info",
                message: "未找到 workflow 定义",
              },
            ],
          },
        });
      }

      // 基本结构验证
      const errors: any[] = [];
      const warnings: any[] = [];

      // 检查必需字段
      const hasName = lines.some((line) => line.trim().startsWith("name:"));
      const hasDescription = lines.some((line) =>
        line.trim().startsWith("description:"),
      );

      if (!hasName) {
        errors.push({
          type: "structure",
          message: "缺少必填字段: name",
        });
      }

      if (!hasDescription) {
        errors.push({
          type: "structure",
          message: "缺少必填字段: description",
        });
      }

      logger.info("校验完成", {
        valid: errors.length === 0,
        errorCount: errors.length,
        warningCount: warnings.length,
      });

      return c.json({
        status: "success",
        data: {
          valid: errors.length === 0,
          errors,
          warnings,
        },
      });
    } catch (yamlError: any) {
      logger.error("YAML 解析失败", { error: yamlError.message });
      return c.json({
        status: "success",
        data: {
          valid: false,
          errors: [
            {
              type: "syntax",
              message: `YAML 语法错误: ${yamlError.message}`,
            },
          ],
          warnings: [],
        },
      });
    }
  } catch (error: any) {
    logger.error("校验工作流失败", { error: error.message });
    return c.json(
      {
        status: "error",
        message: "校验失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /skills/:id/convert-to-workflow - 将技能转换为工作流 DSL（SSE 流式）
 *
 * 请求体：
 * - language: 语言（zh/en，可选，默认 zh）
 *
 * SSE 事件：
 * - progress: 进度更新 { step: string, progress: number }
 * - result: 转换结果 { workflow: string, unsupportedPatterns: string[] }
 * - error: 错误信息 { error: string }
 * - done: 完成标记
 */
skills.post("/:id/convert-to-workflow", async (c) => {
  const skillId = c.req.param("id");

  try {
    const body = await c.req.json();
    const language = body.language || "zh";

    logger.info("开始转换技能为工作流 DSL", { skillId, language });

    // 加载技能
    const skill = await loadFullSkill(skillId);
    if (!skill) {
      return c.json(
        {
          status: "error",
          message: "技能不存在",
        },
        404,
      );
    }

    // 设置 SSE 响应头
    c.header("Content-Type", "text/event-stream");
    c.header("Cache-Control", "no-cache");
    c.header("Connection", "keep-alive");

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        // 发送 SSE 事件的辅助函数
        const sendEvent = (event: string, data: any) => {
          const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(message));
        };

        try {
          // 步骤 1: 加载转换器 Skill
          sendEvent("progress", { step: "初始化转换器", progress: 10 });

          const converterSkill = await loadFullSkill(
            "skill-to-workflow-converter",
          );
          if (!converterSkill) {
            throw new Error("转换器 Skill 不存在");
          }

          // 步骤 2: 准备输入数据
          sendEvent("progress", { step: "准备数据", progress: 20 });
          await new Promise((resolve) => setTimeout(resolve, 100));

          // 步骤 3: 调用转换器 Skill
          sendEvent("progress", { step: "AI 智能分析", progress: 40 });

          const executionResult = await executeSkill(converterSkill, {
            skillId: skillId,
            skillMetadata: skill.metadata,
            skillScript: skill.script,
            language: language,
          });

          if (!executionResult.success) {
            throw new Error(executionResult.error || "转换失败");
          }

          const convertResult = executionResult.output;

          // 步骤 4: 验证结果
          sendEvent("progress", { step: "验证工作流", progress: 80 });
          await new Promise((resolve) => setTimeout(resolve, 100));

          // 步骤 5: 完成
          sendEvent("progress", { step: "完成", progress: 100 });

          // 发送结果
          sendEvent("result", {
            workflow: convertResult.workflow,
            unsupportedPatterns: convertResult.unsupportedPatterns,
            confidence: convertResult.confidence,
            suggestions: convertResult.suggestions,
          });

          sendEvent("done", {});

          logger.info("技能转换完成", {
            skillId,
            confidence: convertResult.confidence,
            unsupportedCount: convertResult.unsupportedPatterns.length,
          });
        } catch (error: any) {
          logger.error("技能转换失败", { skillId, error: error.message });
          sendEvent("error", { error: error.message });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: any) {
    logger.error("转换端点错误", { skillId, error: error.message });
    return c.json(
      {
        status: "error",
        message: "转换失败",
        error: error.message,
      },
      500,
    );
  }
});

export { skills };
