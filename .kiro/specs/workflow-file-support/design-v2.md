# 工作流文件支持 - 设计文档 V2

## 1. 架构概述

### 1.1 设计目标

为 Skill 提供独立的工作流文件支持，通过源码编辑和可视化设计两种方式维护工作流定义。

### 1.2 核心原则

1. **文件独立**: 工作流定义使用独立的 .wf 文件
2. **双模式编辑**: 支持源码编辑和可视化设计
3. **简化实现**: 移除复杂的迁移和转换逻辑
4. **执行支持**: Agent 服务支持工作流节点执行

### 1.3 文件组织结构

```
skills/
  example-skill/
    SKILL.md              # 元数据和文档
    workflow.wf           # 工作流定义（YAML 格式）
    scripts/
      process.ts          # 脚本文件
    examples/
      example1.json       # 示例文件
```

## 2. 文件格式设计

### 2.1 工作流文件格式 (.wf)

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

  - id: transform_1
    type: transform
    label: 数据处理
    position:
      x: 100
      y: 250
    config:
      operation: custom
      expression: "{{input_1.out}}"

  - id: output_1
    type: output
    label: 输出
    position:
      x: 100
      y: 400
    config:
      returnType: string
      returnDescription: 处理结果

edges:
  - id: edge_1
    source: input_1
    target: transform_1
    sourceHandle: out
    targetHandle: in
    type: data

  - id: edge_2
    source: transform_1
    target: output_1
    sourceHandle: out
    targetHandle: in
    type: data
```

### 2.2 SKILL.md 引用格式

```yaml
---
name: example-skill
description: 示例技能
version: 1.0.0
author: Developer
workflowFile: workflow.wf
---

# 示例技能

这是一个使用工作流的示例技能。

## 工作流说明

工作流定义在 `workflow.wf` 文件中，包含以下节点：
- 输入节点：接收用户输入
- 数据处理节点：处理输入数据
- 输出节点：返回处理结果
```

## 3. 前端编辑器设计

### 3.1 编辑器布局

```
┌─────────────────────────────────────────────────────────────┐
│  Skill Editor - example-skill                    [测试][保存]│
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌─────────────┐  ┌─────────────────────────────────────┐  │
│  │ 文件列表    │  │  编辑区域                            │  │
│  │             │  │                                       │  │
│  │ SKILL.md    │  │  ┌─────────────────────────────┐    │  │
│  │ workflow.wf │  │  │ [源码] [可视化]              │    │  │
│  │ process.ts  │  │  └─────────────────────────────┘    │  │
│  │             │  │                                       │  │
│  │             │  │  [编辑器内容区域]                    │  │
│  │             │  │                                       │  │
│  │             │  │                                       │  │
│  │             │  │                                       │  │
│  └─────────────┘  └─────────────────────────────────────┘  │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 工作流编辑模式

#### 3.2.1 源码模式

- 使用 Monaco Editor 编辑 YAML
- 支持语法高亮
- 实时格式验证
- 错误提示和自动补全

#### 3.2.2 可视化模式

- 使用 Vue Flow 可视化设计器
- 拖拽添加节点
- 连线建立关系
- 属性面板配置节点
- 实时预览

### 3.3 模式切换

```typescript
// 编辑器状态
const workflowEditMode = ref<"source" | "visual">("source");

// 切换模式
async function switchWorkflowMode(mode: "source" | "visual") {
  if (mode === workflowEditMode.value) return;

  if (mode === "visual") {
    // 从源码切换到可视化
    const yamlContent = fileContents.value.get("workflow.wf")?.content;
    if (yamlContent) {
      const parseResult = parseWorkflowDSL(yamlContent);
      if (parseResult.success && parseResult.data) {
        workflowData.value = dslToWorkflowData(parseResult.data);
        workflowEditMode.value = "visual";
      } else {
        ElMessage.error("工作流格式错误，无法切换到可视化模式");
        return;
      }
    }
  } else {
    // 从可视化切换到源码
    if (workflowData.value) {
      const dsl = workflowDataToDSL(workflowData.value);
      const yamlContent = dslToYAML(dsl);

      const workflowFile = fileContents.value.get("workflow.wf");
      if (workflowFile) {
        workflowFile.content = yamlContent;
        workflowFile.modified = true;
      }

      workflowEditMode.value = "source";
    }
  }
}
```

### 3.4 文件列表增强

```vue
<div class="file-list">
  <!-- SKILL.md -->
  <div
    class="file-item"
    :class="{ active: currentFile === 'SKILL.md' }"
    @click="openFile('SKILL.md')"
  >
    <FileText :size="16" class="file-icon" />
    <span class="file-name">SKILL.md</span>
    <span v-if="isFileModified('SKILL.md')" class="modified">●</span>
    <span class="file-badge">文档</span>
  </div>

  <!-- workflow.wf -->
  <div
    v-if="hasWorkflowFile"
    class="file-item workflow-file"
    :class="{ active: currentFile === 'workflow.wf' }"
    @click="openFile('workflow.wf')"
  >
    <Workflow :size="16" class="file-icon" />
    <span class="file-name">workflow.wf</span>
    <span v-if="isFileModified('workflow.wf')" class="modified">●</span>
    <span class="file-badge">工作流</span>

    <!-- 模式切换按钮 -->
    <div class="file-actions" @click.stop>
      <button
        v-if="currentFile === 'workflow.wf'"
        @click="switchWorkflowMode(workflowEditMode === 'source' ? 'visual' : 'source')"
        class="btn-icon-small"
        :title="workflowEditMode === 'source' ? '切换到可视化' : '切换到源码'"
      >
        <component :is="workflowEditMode === 'source' ? Eye : Code" :size="14" />
      </button>
    </div>
  </div>

  <!-- 脚本文件 -->
  <div
    v-for="script in scriptFiles"
    :key="script.path"
    class="file-item"
    :class="{ active: currentFile === script.path }"
    @click="openFile(script.path)"
  >
    <Code :size="16" class="file-icon" />
    <span class="file-name">{{ script.name }}</span>
    <span v-if="isFileModified(script.path)" class="modified">●</span>
  </div>
</div>
```

## 4. Agent 服务工作流支持

### 4.1 工作流节点类型

#### 4.1.1 基础节点

- **input**: 输入节点，定义工作流参数
- **output**: 输出节点，定义返回结果
- **transform**: 数据转换节点
- **condition**: 条件判断节点
- **loop**: 循环节点
- **parallel**: 并行执行节点

#### 4.1.2 扩展节点

- **api**: API 调用节点
- **skill**: Skill 调用节点（新增）
- **script**: 脚本执行节点
- **database**: 数据库查询节点

### 4.2 Skill 节点设计

```yaml
# Skill 调用节点
- id: skill_1
  type: skill
  label: 调用其他 Skill
  position:
    x: 100
    y: 250
  config:
    skillId: "another-skill" # Skill ID
    parameters: # 参数映射
      input: "{{input_1.out.text}}"
    timeout: 30000 # 超时时间（毫秒）
    errorHandling: "continue" # 错误处理：continue | stop | retry
```

### 4.3 工作流执行引擎

```typescript
// packages/agent-service/src/workflow/executor.ts

interface WorkflowExecutor {
  /**
   * 执行工作流
   */
  execute(workflow: WorkflowDSL, input: any): Promise<WorkflowResult>;

  /**
   * 执行单个节点
   */
  executeNode(node: WorkflowNode, context: ExecutionContext): Promise<any>;
}

class WorkflowExecutorImpl implements WorkflowExecutor {
  async execute(workflow: WorkflowDSL, input: any): Promise<WorkflowResult> {
    const context: ExecutionContext = {
      variables: { ...workflow.variables },
      nodeOutputs: new Map(),
      input,
    };

    // 拓扑排序节点
    const sortedNodes = this.topologicalSort(workflow.nodes, workflow.edges);

    // 按顺序执行节点
    for (const node of sortedNodes) {
      try {
        const output = await this.executeNode(node, context);
        context.nodeOutputs.set(node.id, output);
      } catch (error) {
        logger.error("节点执行失败", { nodeId: node.id, error });
        throw error;
      }
    }

    // 获取输出节点的结果
    const outputNode = workflow.nodes.find((n) => n.type === "output");
    if (outputNode) {
      return {
        success: true,
        output: context.nodeOutputs.get(outputNode.id),
      };
    }

    return { success: true, output: null };
  }

  async executeNode(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<any> {
    switch (node.type) {
      case "input":
        return context.input;

      case "transform":
        return this.executeTransform(node, context);

      case "condition":
        return this.executeCondition(node, context);

      case "api":
        return this.executeAPI(node, context);

      case "skill":
        return this.executeSkill(node, context);

      case "output":
        return this.executeOutput(node, context);

      default:
        throw new Error(`不支持的节点类型: ${node.type}`);
    }
  }

  /**
   * 执行 Skill 节点
   */
  async executeSkill(
    node: WorkflowNode,
    context: ExecutionContext,
  ): Promise<any> {
    const { skillId, parameters, timeout, errorHandling } = node.config;

    logger.info("执行 Skill 节点", { nodeId: node.id, skillId });

    try {
      // 解析参数表达式
      const resolvedParams = this.resolveParameters(parameters, context);

      // 加载 Skill
      const skill = await loadFullSkill(skillId);
      if (!skill) {
        throw new Error(`Skill 不存在: ${skillId}`);
      }

      // 执行 Skill
      const result = await executeSkill(skill, resolvedParams, { timeout });

      return result.output;
    } catch (error) {
      logger.error("Skill 节点执行失败", { nodeId: node.id, error });

      if (errorHandling === "continue") {
        return { error: error.message };
      } else if (errorHandling === "retry") {
        // 实现重试逻辑
        return this.retrySkillExecution(node, context);
      } else {
        throw error;
      }
    }
  }

  /**
   * 解析参数表达式
   */
  private resolveParameters(parameters: any, context: ExecutionContext): any {
    if (typeof parameters === "string") {
      return this.evaluateExpression(parameters, context);
    }

    if (Array.isArray(parameters)) {
      return parameters.map((p) => this.resolveParameters(p, context));
    }

    if (typeof parameters === "object" && parameters !== null) {
      const resolved: any = {};
      for (const [key, value] of Object.entries(parameters)) {
        resolved[key] = this.resolveParameters(value, context);
      }
      return resolved;
    }

    return parameters;
  }

  /**
   * 计算表达式
   */
  private evaluateExpression(expr: string, context: ExecutionContext): any {
    // 支持 {{node_id.out.field}} 格式
    const match = expr.match(/\{\{(.+?)\}\}/);
    if (match) {
      const path = match[1].split(".");
      const nodeId = path[0];
      const output = context.nodeOutputs.get(nodeId);

      if (!output) {
        throw new Error(`节点输出不存在: ${nodeId}`);
      }

      // 遍历路径获取值
      let value = output;
      for (let i = 1; i < path.length; i++) {
        value = value[path[i]];
        if (value === undefined) {
          throw new Error(`路径不存在: ${match[1]}`);
        }
      }

      return value;
    }

    return expr;
  }
}
```

### 4.4 Skill 加载逻辑改造

```typescript
// packages/agent-service/src/skills/loader.ts

export async function loadFullSkill(
  skillId: string,
): Promise<FullSkill | null> {
  const skillPath = path.join(skillsDir, skillId);

  // 读取 SKILL.md
  const skillMdPath = path.join(skillPath, "SKILL.md");
  const skillMd = await fs.promises.readFile(skillMdPath, "utf-8");
  const { metadata, content } = parseSkillMd(skillMd);

  // 检查是否有工作流文件引用
  const workflowFileMatch = metadata.match(/workflowFile:\s*(.+)/);

  let workflowDSL: WorkflowDSL | null = null;

  if (workflowFileMatch) {
    // 读取工作流文件
    const workflowFileName = workflowFileMatch[1].trim();
    const workflowFilePath = path.join(skillPath, workflowFileName);

    if (fs.existsSync(workflowFilePath)) {
      const workflowContent = await fs.promises.readFile(
        workflowFilePath,
        "utf-8",
      );
      const parseResult = parseWorkflowDSL(workflowContent);

      if (parseResult.success && parseResult.data) {
        workflowDSL = parseResult.data;
        logger.info("工作流文件加载成功", {
          skillId,
          workflowFile: workflowFileName,
        });
      } else {
        logger.warn("工作流文件格式错误", {
          skillId,
          workflowFile: workflowFileName,
          errors: parseResult.errors,
        });
      }
    } else {
      logger.warn("工作流文件不存在", {
        skillId,
        workflowFile: workflowFileName,
      });
    }
  }

  // 读取脚本文件
  const scriptPath = path.join(skillPath, "scripts", "process.ts");
  let scriptContent: string | undefined;

  if (fs.existsSync(scriptPath)) {
    scriptContent = await fs.promises.readFile(scriptPath, "utf-8");
  }

  return {
    id: skillId,
    path: skillPath,
    metadata: parseMetadata(metadata),
    content,
    script: scriptContent,
    scriptPath: fs.existsSync(scriptPath) ? scriptPath : undefined,
    workflow: workflowDSL,
  };
}
```

### 4.5 Skill 执行逻辑改造

```typescript
// packages/agent-service/src/skills/executor.ts

export async function executeSkill(
  skill: FullSkill,
  params: any,
  options?: ExecutionOptions,
): Promise<ExecutionResult> {
  logger.info("开始执行 Skill", {
    skillId: skill.id,
    hasWorkflow: !!skill.workflow,
  });

  try {
    // 如果有工作流定义，使用工作流执行
    if (skill.workflow) {
      logger.info("使用工作流模式执行", { skillId: skill.id });

      const executor = new WorkflowExecutorImpl();
      const result = await executor.execute(skill.workflow, params);

      return {
        success: result.success,
        output: result.output,
        logs: [],
      };
    }

    // 否则使用脚本执行（原有逻辑）
    if (skill.scriptPath) {
      logger.info("使用脚本模式执行", { skillId: skill.id });

      // 动态导入脚本
      const module = await import(skill.scriptPath);

      if (typeof module.execute === "function") {
        const output = await module.execute(params);
        return {
          success: true,
          output,
          logs: [],
        };
      } else {
        throw new Error("脚本缺少 execute 函数");
      }
    }

    throw new Error("Skill 既没有工作流定义也没有脚本文件");
  } catch (error: any) {
    logger.error("Skill 执行失败", { skillId: skill.id, error: error.message });

    return {
      success: false,
      error: error.message,
      stack: error.stack,
      logs: [],
    };
  }
}
```

## 5. 规范文档

### 5.1 Skill 规范

创建 `standards/skill-specification.md`:

````markdown
# Skill 规范

## 1. 文件结构

每个 Skill 必须包含以下文件：

- `SKILL.md`: Skill 元数据和文档
- `scripts/process.ts`: 脚本文件（可选，如果使用工作流则不需要）
- `workflow.wf`: 工作流定义（可选，如果使用脚本则不需要）

## 2. SKILL.md 格式

### 2.1 Frontmatter

```yaml
---
name: skill-name
description: Skill 描述
version: 1.0.0
author: 作者名称
workflowFile: workflow.wf # 可选，引用工作流文件
---
```
````

### 2.2 必填字段

- `name`: Skill 名称（kebab-case 格式）
- `description`: Skill 描述
- `version`: 版本号（语义化版本）
- `author`: 作者名称

### 2.3 可选字段

- `workflowFile`: 工作流文件路径（相对于 Skill 目录）
- `tags`: 标签列表
- `parameters`: 参数定义
- `returnType`: 返回类型
- `returnDescription`: 返回值描述

## 3. 执行模式

### 3.1 脚本模式

如果 Skill 包含 `scripts/process.ts`，使用脚本模式执行。

脚本必须导出 `execute` 函数：

```typescript
export async function execute(params: any): Promise<any> {
  // 实现逻辑
  return result;
}
```

### 3.2 工作流模式

如果 Skill 包含 `workflowFile` 引用，使用工作流模式执行。

工作流文件格式见《工作流规范》。

### 3.3 优先级

如果同时存在脚本和工作流，优先使用工作流。

````

### 5.2 工作流规范

创建 `standards/workflow-specification.md`:

```markdown
# 工作流规范

## 1. 文件格式

工作流文件使用 YAML 格式，扩展名为 `.wf`。

## 2. 基本结构

```yaml
version: "1.0"
source: workflow
variables: {}
nodes: []
edges: []
````

## 3. 必填字段

- `version`: 工作流版本（当前为 "1.0"）
- `source`: 数据来源标记（固定为 "workflow"）
- `nodes`: 节点列表
- `edges`: 连接列表

## 4. 节点类型

### 4.1 输入节点 (input)

```yaml
- id: input_1
  type: input
  label: 输入
  position: { x: 100, y: 100 }
  config:
    parameters:
      - name: text
        type: string
        description: 输入文本
        required: true
```

### 4.2 输出节点 (output)

```yaml
- id: output_1
  type: output
  label: 输出
  position: { x: 100, y: 400 }
  config:
    returnType: string
    returnDescription: 处理结果
```

### 4.3 转换节点 (transform)

```yaml
- id: transform_1
  type: transform
  label: 数据处理
  position: { x: 100, y: 250 }
  config:
    operation: custom
    expression: "{{input_1.out}}"
```

### 4.4 Skill 节点 (skill)

```yaml
- id: skill_1
  type: skill
  label: 调用 Skill
  position: { x: 100, y: 250 }
  config:
    skillId: "another-skill"
    parameters:
      input: "{{input_1.out.text}}"
    timeout: 30000
    errorHandling: "continue"
```

## 5. 连接定义

```yaml
- id: edge_1
  source: input_1
  target: transform_1
  sourceHandle: out
  targetHandle: in
  type: data
```

## 6. 表达式语法

使用 `{{node_id.out.field}}` 格式引用节点输出：

- `{{input_1.out}}`: 引用 input_1 节点的输出
- `{{transform_1.out.result}}`: 引用 transform_1 节点输出的 result 字段

```

## 6. 实施计划

### 阶段 1: 基础支持（1-2 天）

- [ ] 后端 API 支持读取 .wf 文件
- [ ] 后端 API 支持保存 .wf 文件
- [ ] 前端文件列表显示 .wf 文件
- [ ] Monaco 编辑器支持 .wf 文件编辑

### 阶段 2: 编辑器优化（2-3 天）

- [ ] 优化文件列表 UI
- [ ] 添加工作流模式切换按钮
- [ ] 实现源码/可视化模式切换
- [ ] 工作流设计器集成

### 阶段 3: Agent 服务支持（2-3 天）

- [ ] 实现工作流执行引擎
- [ ] 实现 Skill 节点执行
- [ ] 改造 Skill 加载逻辑
- [ ] 改造 Skill 执行逻辑

### 阶段 4: 规范和文档（1 天）

- [ ] 编写 Skill 规范文档
- [ ] 编写工作流规范文档
- [ ] 输出到 standards 目录
- [ ] 编写使用指南

总预计时间: 6-9 天
```
