/**
 * 技能管理路由 - 增强日志补丁
 * 这个文件包含需要添加到 skills.ts 的增强日志代码片段
 */

// ============ POST /skills 创建技能 - 增强日志 ============

// 在创建技能开始处添加：
logger.info("开始创建新技能", {
  skillId,
  name,
  description,
  template,
  hasScript: !!script,
  metadata: extraMetadata,
});

// 在验证必需字段失败时添加：
logger.warn("创建技能失败：缺少必需字段", { skillId, name, description });

// 在验证 ID 格式失败时添加：
logger.warn("创建技能失败：ID 格式不正确", { skillId });

// 在检查 ID 唯一性时添加：
logger.debug("检查技能 ID 唯一性", { skillId });
// 如果 ID 已存在：
logger.warn("创建技能失败：ID 已存在", { skillId });

// 在创建目录结构前添加：
logger.debug("准备创建技能目录", { skillsDir, skillPath });

// 如果目录已存在：
logger.warn("创建技能失败：目录已存在", { skillPath });

// 创建目录后添加：
logger.debug("技能目录结构创建成功");

// 在写入文件前添加：
logger.debug("开始写入技能文件", { skillPath });
const skillMdPath = path.join(skillPath, "SKILL.md");
const scriptFilePath = path.join(skillPath, "scripts", "process.ts");

fs.writeFileSync(skillMdPath, skillMdContent, "utf-8");
logger.debug("SKILL.md 写入成功", { path: skillMdPath });

fs.writeFileSync(scriptFilePath, scriptContent, "utf-8");
logger.debug("process.ts 写入成功", { path: scriptFilePath });

logger.info("技能文件创建成功", { skillPath });

// 在更新缓存前添加：
logger.debug("开始更新技能缓存", { skillId });
// 更新缓存后：
logger.debug("技能缓存更新成功", { skillId });

// 在最终成功时：
logger.info("技能创建完成", {
  skillId,
  name,
  path: skillPath,
  hasScript: !!script,
  template,
});

// 在 catch 错误时：
logger.error("创建技能失败", {
  error: error.message,
  stack: error.stack,
});

// ============ GET /skills/:id 获取技能详情 - 增强日志 ============

// 在开始处添加：
logger.info("开始获取技能详情", { skillId });

// 加载技能前：
logger.debug("从文件系统加载技能", { skillId });

// 加载成功后：
logger.debug("技能加载成功", {
  skillId,
  name: skill.metadata.name,
  hasScript: !!skill.scriptPath,
});

// 如果技能不存在：
logger.warn("技能不存在", { skillId });

// 读取脚本文件：
logger.debug("读取脚本文件", { scriptPath: skill.scriptPath });
logger.debug("脚本文件读取成功", { size: scriptContent.length });

// 如果脚本不存在：
logger.debug("脚本文件不存在", { scriptPath: skill.scriptPath });

// 检查示例文件：
logger.debug("找到示例文件", { count: examples.length, examples });

// 最终成功：
logger.info("技能详情获取成功", {
  skillId,
  name: skill.metadata.name,
  hasScript: !!scriptContent,
  examplesCount: examples.length,
});

// 错误处理：
logger.error("获取技能详情失败", {
  skillId: c.req.param("id"),
  error: error.message,
  stack: error.stack,
});

// ============ PUT /skills/:id 更新技能 - 增强日志 ============

// 在开始处添加：
logger.info("开始更新技能信息", {
  skillId,
  hasMetadata: !!metadataStr,
  hasContent: !!content,
  hasScript: !!script,
});

// 验证技能存在：
logger.debug("检查技能是否存在", { skillId });
logger.debug("技能存在，继续更新", { skillId, name: existingSkill.name });

// 如果不存在：
logger.warn("更新失败：技能不存在", { skillId });

// 更新 SKILL.md：
logger.debug("开始更新 SKILL.md", { skillMdPath });
logger.info("SKILL.md 更新成功", { skillId, size: newSkillMd.length });

// 更新 process.ts：
logger.debug("开始更新 process.ts", { scriptPath });
logger.info("process.ts 更新成功", { skillId, size: script.length });

// 更新数据库缓存：
logger.debug("开始更新数据库缓存", { skillId });
logger.debug("数据库缓存更新成功", { skillId });

// 最终成功：
logger.info("技能更新完成", {
  skillId,
  name: parsedMetadata.name || existingSkill.name,
  updatedMetadata: !!metadataStr,
  updatedScript: !!script,
});

// 回滚时：
logger.error("更新失败，开始回滚", {
  skillId,
  error: error.message,
  stack: error.stack,
});
logger.debug("SKILL.md 回滚成功");
logger.debug("process.ts 回滚成功");
logger.info("文件回滚成功", { skillId });

// 回滚失败：
logger.error("文件回滚失败", {
  skillId,
  error: rollbackError.message,
});

// 最终错误：
logger.error("更新技能失败", {
  skillId: c.req.param("id"),
  error: error.message,
  stack: error.stack,
});
