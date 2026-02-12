# 工作流文件支持 - 设计文档

## 1. 架构概述

### 1.1 设计目标

将工作流定义从 SKILL.md 的 YAML frontmatter 中分离出来,作为独立的 `.wf` 文件存储,通过文件引用的方式关联。

### 1.2 核心原则

1. **统一管理**: 所有工作流定义使用 .wf 文件
2. **自动迁移**: 自动检测并迁移内联定义
3. **透明性**: 文件引用关系清晰可见
4. **容错性**: 文件不存在时提供友好提示和修复选项
5. **简化实现**: 单一的工作流加载和保存逻辑

### 1.3 文件组织结构

```
skills/
  example-skill/
    SKILL.md              # 元数据和文档
    workflow.wf           # 工作流定义（新增）
    scripts/
      process.ts          # 脚本文件
    examples/
      example1.json       # 示例文件
```

## 2. 文件格式设计

### 2.1 工作流文件格式 (.wf)

工作流文件使用 YAML 格式,包含完整的工作流 DSL 定义:

```yaml
# workflow.wf
version: "1.0"
source: workflow
variables: {}

nodes:
  - id: input_1
    type: input
    label: 输入
    position:
      x: 100
      y: 100
    config:
      parameters:
        - name: text
          type: string
          description: 输入文本
          required: true

  - id: output_1
    type: output
    label: 输出
    position:
      x: 100
      y: 300
    config:
      returnType: string
      returnDescription: 处理结果

edges:
  - id: edge_1
    source: input_1
    target: output_1
    sourceHandle: out
    targetHandle: in
    type: data
```

### 2.2 SKILL.md 引用格式

在 SKILL.md 的 frontmatter 中添加 `workflowFile` 字段:

```yaml
---
name: example-skill
description: 示例技能
version: 1.0.0
author: Developer
workflowFile: workflow.wf
---
```

### 2.3 迁移策略

#### 2.3.1 自动迁移

系统启动时自动检测并迁移内联定义：

```typescript
// 检测内联定义
if (metadata.includes("workflow:") && !metadata.includes("workflowFile:")) {
  // 提取 workflow 内容
  const workflowContent = extractInlineWorkflow(metadata);

  // 创建 workflow.wf 文件
  await createWorkflowFile(skillPath, workflowContent);

  // 更新 SKILL.md
  const updatedMetadata = removeInlineWorkflow(metadata);
  updatedMetadata += "\nworkflowFile: workflow.wf";

  // 备份原文件
  await backupFile(skillMdPath);

  // 保存更新
  await saveSkillMd(skillMdPath, updatedMetadata, content);

  logger.info("自动迁移完成", { skillId });
}
```

#### 2.3.2 加载规则

简化的加载逻辑：

```
用户打开 Skill
    ↓
读取 SKILL.md
    ↓
解析 frontmatter
    ↓
检查 workflowFile 字段
    ├─ 存在 → 读取 .wf 文件 → 解析 YAML → 返回 WorkflowDSL
    └─ 不存在 → 检查是否有内联定义
        ├─ 有 → 自动迁移 → 读取 .wf 文件 → 返回 WorkflowDSL
        └─ 无 → 返回 null（提示创建工作流）
```

## 3. 数据流设计

### 3.1 加载流程

```
用户打开 Skill
    ↓
读取 SKILL.md
    ↓
解析 frontmatter
    ↓
检查 workflowFile 字段
    ├─ 存在 → 读取 .wf 文件 → 解析 YAML → 返回 WorkflowDSL
    └─ 不存在 → 检查内联定义
        ├─ 有 → 触发自动迁移
        │   ↓
        │   提取 workflow 内容
        │   ↓
        │   创建 workflow.wf
        │   ↓
        │   更新 SKILL.md（添加 workflowFile 引用，移除 workflow 字段）
        │   ↓
        │   读取 .wf 文件 → 返回 WorkflowDSL
        │
        └─ 无 → 返回 null
```

### 3.2 保存流程

```
用户保存工作流
    ↓
检查 workflowFile 字段
    ├─ 存在 → 更新 .wf 文件
    └─ 不存在 → 创建 workflow.wf + 添加 workflowFile 引用
```

### 3.3 智能转换流程

```
智能转换完成
    ↓
创建 workflow.wf
    ↓
在 SKILL.md 中添加 workflowFile: workflow.wf
    ↓
打开 workflow.wf 供用户查看
```

## 4. API 设计

### 4.1 后端 API 改造

#### 4.1.1 GET /skills/:id

返回数据增加工作流文件信息和迁移状态:

```typescript
{
  id: string;
  metadata: object;
  content: string;
  script: string;
  scriptFiles: Array<{name, path, content}>;
  exampleFiles: Array<{name, path, content}>;
  workflowFile?: {           // 新增
    name: string;            // 文件名
    path: string;            // 相对路径
    content: string;         // 文件内容
    exists: boolean;         // 文件是否存在
  };
  migrated?: boolean;        // 是否刚完成自动迁移
}
```

#### 4.1.2 PUT /skills/:id

请求体增加工作流文件操作:

```typescript
{
  metadata: string;
  content: string;
  script: string;
  files: Array<{path, content, action}>;
  workflowFile?: {           // 新增
    action: 'create' | 'update' | 'delete';
    content?: string;        // create/update 时必需
    filename?: string;       // 自定义文件名（可选）
  };
}
```

### 4.2 前端 API 改造

#### 4.2.1 getSkillDetail

返回类型增加 workflowFile 字段:

```typescript
interface SkillDetail {
  id: string;
  metadata: SkillMetadata;
  content: string;
  script?: string;
  scriptFiles: ScriptFile[];
  exampleFiles: ExampleFile[];
  workflowFile?: WorkflowFile; // 新增
}

interface WorkflowFile {
  name: string;
  path: string;
  content: string;
  exists: boolean;
}
```

#### 4.2.2 updateSkill

参数增加 workflowFile 选项:

```typescript
async function updateSkill(
  skillId: string,
  data: {
    metadata: string;
    content: string;
    script?: string;
    files?: FileUpdate[];
    workflowFile?: {
      // 新增
      action: "create" | "update" | "delete";
      content?: string;
      filename?: string;
    };
  },
): Promise<void>;
```

## 5. 前端组件设计

### 5.1 SkillEditor.vue 改造

#### 5.1.1 状态管理

新增状态:

```typescript
// 工作流文件状态
const workflowFileContent = ref<string>("");
const workflowFileModified = ref(false);
const workflowFileExists = ref(false);
const workflowFileName = ref("workflow.wf");
```

#### 5.1.2 文件列表显示

在文件侧边栏中显示 .wf 文件:

```vue
<div class="file-list">
  <!-- SKILL.md -->
  <div class="file-item">...</div>

  <!-- workflow.wf（如果存在）-->
  <div
    v-if="workflowFileExists"
    class="file-item workflow-file"
    @click="openFile('workflow.wf')"
  >
    <Workflow :size="16" class="file-icon" />
    <span class="file-name">{{ workflowFileName }}</span>
    <span v-if="workflowFileModified" class="file-modified-indicator">●</span>
    <span class="file-badge">工作流</span>
  </div>

  <!-- 脚本文件 -->
  <div class="file-item">...</div>
</div>
```

#### 5.1.3 加载逻辑改造

```typescript
async function loadSkillDetail() {
  const skill = await getSkillDetail(skillId.value);

  // 加载工作流文件
  if (skill.workflowFile) {
    workflowFileName.value = skill.workflowFile.name;
    workflowFileExists.value = skill.workflowFile.exists;

    if (skill.workflowFile.exists) {
      workflowFileContent.value = skill.workflowFile.content;

      // 添加到文件列表
      fileContents.value.set("workflow.wf", {
        path: "workflow.wf",
        content: skill.workflowFile.content,
        modified: false,
      });
    }
  }
}
```

#### 5.1.4 保存逻辑改造

```typescript
async function saveSkill() {
  const workflowFile = fileContents.value.get("workflow.wf");

  await updateSkill(skillId.value, {
    metadata,
    content,
    script,
    files,
    workflowFile: workflowFile
      ? {
          action: workflowFileExists.value ? "update" : "create",
          content: workflowFile.content,
          filename: workflowFileName.value,
        }
      : undefined,
  });
}
```

### 5.2 工作流解析器改造

#### 5.2.1 parseWorkflowDSL 增强

支持从文件内容直接解析:

```typescript
export function parseWorkflowDSL(
  yamlContent: string,
  source: "frontmatter" | "file" = "frontmatter",
): ParseResult {
  if (source === "file") {
    // 直接解析文件内容,不需要提取 workflow 字段
    return parseWorkflowYAML(yamlContent);
  } else {
    // 从 frontmatter 中提取 workflow 字段
    return parseFromFrontmatter(yamlContent);
  }
}
```

#### 5.2.2 loadWorkflowFromSkill 新增

统一的工作流加载函数:

```typescript
export function loadWorkflowFromSkill(
  metadata: string,
  workflowFileContent?: string,
): ParseResult {
  // 1. 优先使用工作流文件
  if (workflowFileContent) {
    return parseWorkflowDSL(workflowFileContent, "file");
  }

  // 2. 回退到内联定义
  return parseWorkflowDSL(metadata, "frontmatter");
}
```

### 5.3 智能转换功能增强

#### 5.3.1 转换完成后的选择对话框

```typescript
async function convertToWorkflow() {
  // ... 执行转换 ...

  // 询问保存方式
  const saveMode = await showSaveModeDialog();

  if (saveMode === "file") {
    // 创建 workflow.wf 文件
    fileContents.value.set("workflow.wf", {
      path: "workflow.wf",
      content: result.workflow,
      modified: true,
    });

    // 在 SKILL.md 中添加引用
    const skillMd = fileContents.value.get("SKILL.md");
    const { metadata, content } = parseSkillMd(skillMd.content);
    const updatedMetadata = `${metadata}\nworkflowFile: workflow.wf`;
    skillMd.content = `---\n${updatedMetadata}\n---\n\n${content}`;
    skillMd.modified = true;

    // 打开 workflow.wf
    openFile("workflow.wf");

    ElMessage.success("工作流文件已创建");
  } else {
    // 内联定义（原有逻辑）
    // ...
  }
}
```

#### 5.3.2 保存方式选择对话框

```typescript
function showSaveModeDialog(): Promise<"file" | "inline" | "cancel"> {
  return new Promise((resolve) => {
    ElMessageBox({
      title: "选择工作流保存方式",
      message: h("div", { class: "save-mode-dialog" }, [
        h("p", "工作流转换完成！请选择保存方式："),
        h("div", { class: "options" }, [
          h(
            "div",
            {
              class: "option recommended",
              onClick: () => {
                ElMessageBox.close();
                resolve("file");
              },
            },
            [
              h("div", { class: "title" }, "独立文件（推荐）"),
              h("div", { class: "desc" }, "保存为 workflow.wf 文件"),
              h("ul", [
                h("li", "更清晰的文件结构"),
                h("li", "更方便的版本管理"),
                h("li", "更好的编辑体验"),
              ]),
            ],
          ),
          h(
            "div",
            {
              class: "option",
              onClick: () => {
                ElMessageBox.close();
                resolve("inline");
              },
            },
            [
              h("div", { class: "title" }, "内联定义"),
              h("div", { class: "desc" }, "保存在 SKILL.md 的 metadata 中"),
            ],
          ),
        ]),
      ]),
      showConfirmButton: false,
      showCancelButton: false,
    }).catch(() => resolve("cancel"));
  });
}
```

## 6. 自动迁移设计

### 6.1 迁移时机

- 系统启动时检测所有 Skill
- 用户打开 Skill 时检测
- 批量迁移工具（可选）

### 6.2 迁移逻辑

```typescript
async function migrateInlineWorkflow(
  skillId: string,
  skillPath: string,
  metadata: string,
): Promise<void> {
  logger.info("开始自动迁移", { skillId });

  try {
    // 1. 提取内联 workflow 内容
    const workflowMatch = metadata.match(
      /workflow:\s*\|\s*\n([\s\S]*?)(?=\n\w+:|$)/,
    );
    if (!workflowMatch) {
      throw new Error("无法提取 workflow 内容");
    }

    const workflowContent = workflowMatch[1]
      .split("\n")
      .map((line) => line.replace(/^  /, "")) // 移除缩进
      .join("\n")
      .trim();

    // 2. 验证 workflow 内容
    const parseResult = parseWorkflowDSL(workflowContent);
    if (!parseResult.success) {
      throw new Error(
        `工作流格式无效: ${parseResult.errors.map((e) => e.message).join(", ")}`,
      );
    }

    // 3. 备份原文件
    const skillMdPath = path.join(skillPath, "SKILL.md");
    const backupPath = path.join(skillPath, `SKILL.md.bak.${Date.now()}`);
    await fs.promises.copyFile(skillMdPath, backupPath);
    logger.info("原文件已备份", { backupPath });

    // 4. 创建 workflow.wf 文件
    const workflowFilePath = path.join(skillPath, "workflow.wf");
    await fs.promises.writeFile(workflowFilePath, workflowContent, "utf-8");
    logger.info("workflow.wf 已创建");

    // 5. 更新 SKILL.md
    const updatedMetadata =
      metadata
        .replace(/workflow:\s*\|\s*\n[\s\S]*?(?=\n\w+:|$)/, "") // 移除 workflow 字段
        .trim() + "\nworkflowFile: workflow.wf";

    const skillMd = await fs.promises.readFile(skillMdPath, "utf-8");
    const { content } = parseSkillMd(skillMd);
    const updatedSkillMd = `---\n${updatedMetadata}\n---\n\n${content}`;

    await fs.promises.writeFile(skillMdPath, updatedSkillMd, "utf-8");
    logger.info("SKILL.md 已更新");

    // 6. 记录迁移日志
    await logMigration(skillId, {
      timestamp: new Date().toISOString(),
      backupPath,
      success: true,
    });

    logger.info("自动迁移完成", { skillId });
  } catch (error) {
    logger.error("自动迁移失败", { skillId, error: error.message });
    throw error;
  }
}
```

### 6.3 迁移验证

```typescript
async function verifyMigration(skillPath: string): Promise<boolean> {
  try {
    // 1. 检查 workflow.wf 是否存在
    const workflowFilePath = path.join(skillPath, "workflow.wf");
    if (!fs.existsSync(workflowFilePath)) {
      return false;
    }

    // 2. 检查 SKILL.md 是否有 workflowFile 引用
    const skillMd = await fs.promises.readFile(
      path.join(skillPath, "SKILL.md"),
      "utf-8",
    );
    const { metadata } = parseSkillMd(skillMd);
    if (!metadata.includes("workflowFile:")) {
      return false;
    }

    // 3. 检查是否还有内联定义
    if (metadata.includes("workflow:")) {
      return false;
    }

    // 4. 验证 workflow.wf 格式
    const workflowContent = await fs.promises.readFile(
      workflowFilePath,
      "utf-8",
    );
    const parseResult = parseWorkflowDSL(workflowContent);

    return parseResult.success;
  } catch (error) {
    logger.error("迁移验证失败", { error: error.message });
    return false;
  }
}
```

### 6.4 批量迁移工具

```typescript
async function batchMigrate(skillsDir: string): Promise<MigrationReport> {
  const report: MigrationReport = {
    total: 0,
    success: 0,
    failed: 0,
    skipped: 0,
    details: [],
  };

  const skillDirs = await fs.promises.readdir(skillsDir);

  for (const skillId of skillDirs) {
    const skillPath = path.join(skillsDir, skillId);
    const stats = await fs.promises.stat(skillPath);

    if (!stats.isDirectory()) continue;

    report.total++;

    try {
      const skillMdPath = path.join(skillPath, "SKILL.md");
      if (!fs.existsSync(skillMdPath)) {
        report.skipped++;
        continue;
      }

      const skillMd = await fs.promises.readFile(skillMdPath, "utf-8");
      const { metadata } = parseSkillMd(skillMd);

      // 检查是否需要迁移
      if (metadata.includes("workflowFile:")) {
        report.skipped++;
        report.details.push({
          skillId,
          status: "skipped",
          reason: "已使用 .wf 文件",
        });
        continue;
      }

      if (!metadata.includes("workflow:")) {
        report.skipped++;
        report.details.push({
          skillId,
          status: "skipped",
          reason: "无工作流定义",
        });
        continue;
      }

      // 执行迁移
      await migrateInlineWorkflow(skillId, skillPath, metadata);

      // 验证迁移
      const verified = await verifyMigration(skillPath);

      if (verified) {
        report.success++;
        report.details.push({
          skillId,
          status: "success",
        });
      } else {
        report.failed++;
        report.details.push({
          skillId,
          status: "failed",
          reason: "迁移验证失败",
        });
      }
    } catch (error) {
      report.failed++;
      report.details.push({
        skillId,
        status: "failed",
        reason: error.message,
      });
    }
  }

  return report;
}
```

## 7. 错误处理设计

### 6.1 文件不存在

当 workflowFile 指定的文件不存在时:

```typescript
if (skill.workflowFile && !skill.workflowFile.exists) {
  ElMessageBox.confirm(
    `工作流文件 "${skill.workflowFile.name}" 不存在。\n\n` +
      `可能的原因：\n` +
      `- 文件被删除\n` +
      `- 文件路径错误\n\n` +
      `请选择操作：`,
    "工作流文件缺失",
    {
      confirmButtonText: "创建文件",
      cancelButtonText: "移除引用",
      type: "warning",
    },
  )
    .then(() => {
      // 创建空白工作流文件
      createBlankWorkflowFile();
    })
    .catch(() => {
      // 从 SKILL.md 中移除 workflowFile 引用
      removeWorkflowFileReference();
    });
}
```

### 6.2 文件格式错误

当 .wf 文件格式无效时:

```typescript
const parseResult = parseWorkflowDSL(workflowFileContent, "file");

if (!parseResult.success) {
  ElMessageBox.alert(
    `工作流文件格式错误：\n\n` +
      parseResult.errors.map((e) => `- ${e.message}`).join("\n") +
      `\n\n请修复这些错误后重试。`,
    "格式验证失败",
    {
      type: "error",
      confirmButtonText: "在编辑器中修复",
    },
  ).then(() => {
    openFile("workflow.wf");
  });
}
```

### 6.3 引用不一致

当删除 .wf 文件时提示更新引用:

```typescript
async function deleteFile(filePath: string) {
  if (filePath === "workflow.wf") {
    await ElMessageBox.confirm(
      "删除工作流文件后，SKILL.md 中的 workflowFile 引用也将被移除。\n\n" +
        "确定要删除吗？",
      "确认删除",
      {
        type: "warning",
      },
    );

    // 删除文件
    fileContents.value.delete(filePath);

    // 移除引用
    removeWorkflowFileReference();

    ElMessage.success("工作流文件已删除，引用已移除");
  }
}
```

## 7. 测试策略

### 7.1 单元测试

- parseWorkflowDSL 支持 file 模式
- loadWorkflowFromSkill 优先级逻辑
- 文件引用解析
- 格式验证

### 7.2 集成测试

- 创建独立工作流文件
- 加载和保存 .wf 文件
- 智能转换生成 .wf 文件
- 文件不存在时的错误处理

### 7.3 E2E 测试

- 用户创建 Skill 并选择独立文件
- 编辑 .wf 文件并保存
- 在工作流设计器中编辑并保存
- 从内联定义迁移到独立文件
- 删除 .wf 文件的完整流程

## 8. 性能优化

### 8.1 文件缓存

- 加载的 .wf 文件内容缓存在内存中
- 只在保存时写入磁盘
- 避免重复读取文件

### 8.2 懒加载

- 只在切换到工作流模式时加载 .wf 文件
- 文本模式下不解析工作流内容

### 8.3 增量更新

- 只更新修改过的文件
- 使用文件 hash 检测变更

## 9. 安全考虑

### 9.1 路径验证

- 限制 workflowFile 只能引用 Skill 目录内的文件
- 禁止使用 `../` 等路径遍历
- 文件名必须符合规范（小写字母、数字、连字符、下划线）

### 9.2 文件大小限制

- .wf 文件大小限制为 1MB
- 超过限制时拒绝保存并提示用户

### 9.3 权限检查

- 确保用户有权限读写 Skill 目录
- 文件操作失败时提供清晰的错误信息

## 10. 迁移方案

### 10.1 现有 Skill 迁移

提供"提取为独立文件"功能:

```typescript
async function extractWorkflowToFile() {
  const skillMd = fileContents.value.get("SKILL.md");
  const { metadata } = parseSkillMd(skillMd.content);

  // 解析现有的内联 workflow
  const parseResult = parseWorkflowDSL(metadata, "frontmatter");

  if (!parseResult.success || !parseResult.data) {
    ElMessage.error("当前 Skill 没有有效的工作流定义");
    return;
  }

  // 将 DSL 转换为 YAML 字符串
  const workflowYaml = dslToYAML(parseResult.data);

  // 创建 workflow.wf 文件
  fileContents.value.set("workflow.wf", {
    path: "workflow.wf",
    content: workflowYaml,
    modified: true,
  });

  // 从 SKILL.md 中移除 workflow 字段,添加 workflowFile 引用
  const updatedMetadata =
    metadata.replace(/workflow:\s*\|[\s\S]*?(?=\n\w+:|$)/, "").trim() +
    "\nworkflowFile: workflow.wf";

  // 更新 SKILL.md
  const { content } = parseSkillMd(skillMd.content);
  skillMd.content = `---\n${updatedMetadata}\n---\n\n${content}`;
  skillMd.modified = true;

  ElMessage.success("工作流已提取为独立文件");
  openFile("workflow.wf");
}
```

### 10.2 回退方案

提供"内联工作流"功能:

```typescript
async function inlineWorkflow() {
  const workflowFile = fileContents.value.get("workflow.wf");

  if (!workflowFile) {
    ElMessage.error("没有找到工作流文件");
    return;
  }

  // 将 .wf 文件内容添加到 SKILL.md
  const skillMd = fileContents.value.get("SKILL.md");
  const { metadata, content } = parseSkillMd(skillMd.content);

  // 移除 workflowFile 引用,添加 workflow 字段
  const updatedMetadata =
    metadata.replace(/workflowFile:.*\n?/, "").trim() +
    "\nworkflow: |\n" +
    workflowFile.content
      .split("\n")
      .map((line) => "  " + line)
      .join("\n");

  skillMd.content = `---\n${updatedMetadata}\n---\n\n${content}`;
  skillMd.modified = true;

  // 删除 workflow.wf 文件
  fileContents.value.delete("workflow.wf");

  ElMessage.success("工作流已内联到 SKILL.md");
}
```

## 11. 文档和帮助

### 11.1 用户文档

- 工作流文件使用指南
- 内联定义 vs 独立文件的对比
- 迁移指南
- 常见问题解答

### 11.2 开发文档

- 工作流文件格式规范
- API 接口文档
- 组件使用说明
- 测试指南

### 11.3 内置帮助

在编辑器中提供上下文帮助:

- 鼠标悬停在 workflowFile 字段上显示说明
- 文件列表中的 .wf 文件显示工具提示
- 错误提示中包含解决方案链接

## 12. 实施计划

### 阶段 1: 基础支持（1-2 天）

- [ ] 后端 API 支持读取 .wf 文件
- [ ] 后端 API 支持保存 .wf 文件
- [ ] 前端文件列表显示 .wf 文件
- [ ] 前端 Monaco 编辑器支持 .wf 文件

### 阶段 2: 编辑器集成（1-2 天）

- [ ] 工作流设计器支持从 .wf 文件加载
- [ ] 工作流设计器保存时更新 .wf 文件
- [ ] 文件格式验证
- [ ] 错误处理和提示

### 阶段 3: 自动迁移功能（1 天）

- [ ] 实现自动迁移逻辑
- [ ] 检测内联定义
- [ ] 提取为 .wf 文件
- [ ] 更新 SKILL.md 引用
- [ ] 迁移验证
- [ ] 批量迁移工具

### 阶段 4: 完善和优化（1 天）

- [ ] 错误处理和提示
- [ ] 迁移测试
- [ ] 性能优化
- [ ] 文档编写
- [ ] E2E 测试

## 13. 验收标准

### 13.1 功能完整性

- ✅ 支持创建、读取、更新、删除 .wf 文件
- ✅ 文件列表正确显示 .wf 文件
- ✅ Monaco 编辑器支持 .wf 文件编辑
- ✅ 工作流设计器支持 .wf 文件
- ✅ 智能转换支持生成 .wf 文件
- ✅ 完整的错误处理和提示

### 13.2 迁移完整性

- ✅ 自动检测内联定义
- ✅ 自动迁移为 .wf 文件
- ✅ 迁移验证通过
- ✅ 批量迁移工具正常工作
- ✅ 迁移失败时正确回滚

### 13.3 用户体验

- ✅ 操作流程简单直观
- ✅ 错误提示清晰友好
- ✅ 提供足够的帮助信息
- ✅ 性能满足要求（加载 < 100ms, 保存 < 200ms）

### 13.4 代码质量

- ✅ 单元测试覆盖率 > 80%
- ✅ 集成测试覆盖核心流程
- ✅ E2E 测试覆盖用户场景
- ✅ 代码符合项目规范
- ✅ 文档完整清晰
