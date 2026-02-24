# 设计文档 - 工作流设计器运行时错误修复

## 概述

本设计旨在修复工作流设计器中的三个关键运行时错误：

1. **边类型缺失错误** - Vue Flow 要求所有边对象必须包含 `type` 属性
2. **组件响应式错误** - Vue 3 的响应式系统错误地将组件对象转换为 Proxy，导致性能警告
3. **Immer Proxy 兼容性错误** - Immer 无法处理 Vue 的只读 Proxy 对象，抛出 "read-only and non-configurable data property" 错误

修复策略采用三层防御：

- **创建时修复**: 在对象创建时确保正确的数据结构
- **转换时修复**: 在数据流转时进行必要的转换
- **验证时修复**: 在关键节点进行验证和自动修复

## 架构

### 系统层次

```
┌─────────────────────────────────────────────────────────┐
│                  WorkflowDesigner.vue                    │
│  ┌─────────────────────────────────────────────────┐   │
│  │  Vue Flow 集成层                                 │   │
│  │  - 边对象创建和验证                              │   │
│  │  - 组件注册（使用 markRaw）                      │   │
│  │  - 连接事件处理                                  │   │
│  └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│              Pinia Workflow Store                        │
│  ┌─────────────────────────────────────────────────┐   │
│  │  状态管理层                                      │   │
│  │  - Proxy 对象检测和转换                          │   │
│  │  - Immer 集成（带 Proxy 处理）                   │   │
│  │  - 状态更新和验证                                │   │
│  └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────┐
│              DSL Parser                                  │
│  ┌─────────────────────────────────────────────────┐   │
│  │  解析层                                          │   │
│  │  - DSL 到 Vue Flow 格式转换                      │   │
│  │  - 边对象规范化                                  │   │
│  │  - 数据结构验证                                  │   │
│  └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

### 数据流

```
用户操作（添加节点/连接）
    │
    ▼
WorkflowDesigner 创建边对象
    │ (添加 type 属性)
    ▼
验证边对象结构
    │ (检查必需字段)
    ▼
Pinia Store 接收更新
    │ (检测 Vue Proxy)
    ▼
转换 Proxy 为普通对象
    │ (递归转换)
    ▼
Immer 执行不可变更新
    │ (安全处理)
    ▼
更新 Vue Flow 状态
    │
    ▼
渲染工作流图
```

## 组件和接口

### 1. Edge 对象接口

```typescript
/**
 * Vue Flow 边对象接口
 */
interface Edge {
  id: string; // 边的唯一标识
  source: string; // 源节点 ID
  target: string; // 目标节点 ID
  type: string; // 边类型（必需，默认 "default"）
  label?: string; // 边标签（可选）
  data?: any; // 自定义数据（可选）
}

/**
 * 创建边对象的工厂函数
 */
function createEdge(
  source: string,
  target: string,
  options?: Partial<Edge>,
): Edge {
  return {
    id: options?.id || `edge-${source}-${target}`,
    source,
    target,
    type: options?.type || "default", // 确保 type 存在
    ...options,
  };
}
```

### 2. Proxy 转换工具

```typescript
/**
 * 检测对象是否为 Vue Proxy
 */
function isVueProxy(obj: any): boolean {
  return obj !== null && typeof obj === "object" && obj.__v_isProxy === true;
}

/**
 * 将 Vue Proxy 转换为普通对象
 * 递归处理嵌套对象和数组
 */
function toRaw<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }

  // 如果是 Vue Proxy，使用 Vue 的 toRaw
  if (isVueProxy(obj)) {
    return Vue.toRaw(obj);
  }

  // 处理数组
  if (Array.isArray(obj)) {
    return obj.map((item) => toRaw(item)) as any;
  }

  // 处理普通对象
  const result: any = {};
  for (const key in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      result[key] = toRaw(obj[key]);
    }
  }
  return result;
}

/**
 * 深度转换对象，移除所有 Proxy
 */
function deepToRaw<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }

  // 先转换当前层级
  let current = toRaw(obj);

  // 递归转换嵌套对象
  if (Array.isArray(current)) {
    return current.map((item) => deepToRaw(item)) as any;
  }

  if (typeof current === "object") {
    const result: any = {};
    for (const key in current) {
      if (Object.prototype.hasOwnProperty.call(current, key)) {
        result[key] = deepToRaw(current[key]);
      }
    }
    return result;
  }

  return current;
}
```

### 3. 边对象验证器

```typescript
/**
 * 边对象验证结果
 */
interface EdgeValidationResult {
  valid: boolean;
  errors: string[];
  fixed?: Edge; // 自动修复后的边对象
}

/**
 * 验证边对象的完整性
 */
function validateEdge(edge: any): EdgeValidationResult {
  const errors: string[] = [];
  let fixed: Edge | undefined;

  // 检查必需字段
  if (!edge.id) {
    errors.push("边对象缺少 id 字段");
  }
  if (!edge.source) {
    errors.push("边对象缺少 source 字段");
  }
  if (!edge.target) {
    errors.push("边对象缺少 target 字段");
  }
  if (!edge.type) {
    errors.push("边对象缺少 type 字段");
    // 自动修复：添加默认 type
    fixed = { ...edge, type: "default" };
  }

  return {
    valid: errors.length === 0,
    errors,
    fixed,
  };
}

/**
 * 规范化边对象数组
 * 自动修复缺少 type 的边
 */
function normalizeEdges(edges: any[]): Edge[] {
  return edges.map((edge) => {
    const validation = validateEdge(edge);
    if (!validation.valid) {
      console.warn("边对象验证失败:", validation.errors);
      if (validation.fixed) {
        console.info("已自动修复边对象:", validation.fixed);
        return validation.fixed;
      }
    }
    return edge;
  });
}
```

### 4. Pinia Store 增强

```typescript
import { defineStore } from "pinia";
import { produce } from "immer";
import { toRaw, deepToRaw } from "@/utils/proxy-utils";

export const useWorkflowStore = defineStore("workflow", {
  state: () => ({
    nodes: [] as Node[],
    edges: [] as Edge[],
    // ... 其他状态
  }),

  actions: {
    /**
     * 添加边（带 Proxy 处理）
     */
    addEdge(edge: Edge) {
      // 转换 Proxy 为普通对象
      const rawEdge = deepToRaw(edge);

      // 验证和规范化
      const validation = validateEdge(rawEdge);
      const normalizedEdge = validation.fixed || rawEdge;

      // 使用 Immer 更新状态
      this.edges = produce(this.edges, (draft) => {
        draft.push(normalizedEdge);
      });
    },

    /**
     * 批量更新边（带 Proxy 处理）
     */
    updateEdges(edges: Edge[]) {
      // 深度转换所有 Proxy
      const rawEdges = edges.map((edge) => deepToRaw(edge));

      // 规范化所有边
      const normalizedEdges = normalizeEdges(rawEdges);

      // 使用 Immer 更新状态
      this.edges = produce(this.edges, (draft) => {
        return normalizedEdges;
      });
    },

    /**
     * 通用状态更新方法（带 Proxy 处理）
     */
    updateState<K extends keyof WorkflowState>(
      key: K,
      updater: (draft: WorkflowState[K]) => void,
    ) {
      // 获取当前状态的原始值
      const currentState = deepToRaw(this[key]);

      // 使用 Immer 更新
      const newState = produce(currentState, updater);

      // 更新状态
      this[key] = newState;
    },
  },
});
```

### 5. WorkflowDesigner 组件修复

```typescript
<script setup lang="ts">
import { ref, markRaw } from 'vue';
import { VueFlow, useVueFlow } from '@vue-flow/core';
import CustomNode from './CustomNode.vue';

// 使用 markRaw 标记组件为非响应式
const nodeTypes = {
  custom: markRaw(CustomNode)
};

const { addEdges, addNodes } = useVueFlow();

/**
 * 处理连接事件
 */
function onConnect(params: Connection) {
  // 创建带 type 的边对象
  const edge = createEdge(params.source, params.target, {
    type: 'default',
    label: params.label
  });

  // 验证边对象
  const validation = validateEdge(edge);
  if (!validation.valid) {
    console.error('边对象验证失败:', validation.errors);
    return;
  }

  // 添加到 store（会自动处理 Proxy）
  workflowStore.addEdge(edge);

  // 添加到 Vue Flow
  addEdges([edge]);
}

/**
 * 添加节点
 */
function addNode(nodeData: any) {
  const node = {
    id: nodeData.id,
    type: 'custom',
    position: nodeData.position,
    data: nodeData.data
  };

  // 添加到 store
  workflowStore.addNode(node);

  // 添加到 Vue Flow
  addNodes([node]);
}
</script>
```

### 6. DSL Parser 修复

```typescript
/**
 * 解析工作流 DSL 为 Vue Flow 格式
 */
export function parseWorkflowDSL(dsl: WorkflowDSL): VueFlowData {
  const nodes: Node[] = dsl.steps.map((step) => ({
    id: step.id,
    type: step.type || "default",
    position: step.position || { x: 0, y: 0 },
    data: step.data,
  }));

  // 解析边，确保包含 type 属性
  const edges: Edge[] = [];

  dsl.steps.forEach((step) => {
    if (step.next) {
      const nextSteps = Array.isArray(step.next) ? step.next : [step.next];
      nextSteps.forEach((nextId) => {
        edges.push(
          createEdge(step.id, nextId, {
            type: "default", // 确保 type 存在
            label: step.condition?.[nextId],
          }),
        );
      });
    }
  });

  // 规范化所有边
  const normalizedEdges = normalizeEdges(edges);

  return {
    nodes,
    edges: normalizedEdges,
  };
}
```

## 数据模型

### Edge 数据模型

```typescript
/**
 * 边对象的完整数据模型
 */
interface Edge {
  // 必需字段
  id: string; // 唯一标识，格式: "edge-{source}-{target}"
  source: string; // 源节点 ID
  target: string; // 目标节点 ID
  type: string; // 边类型，默认 "default"

  // 可选字段
  label?: string; // 显示标签
  animated?: boolean; // 是否动画
  style?: CSSProperties; // 自定义样式
  markerEnd?: string; // 箭头标记
  data?: {
    // 自定义数据
    condition?: string; // 条件表达式
    priority?: number; // 优先级
    [key: string]: any;
  };
}
```

### Proxy 转换配置

```typescript
/**
 * Proxy 转换配置
 */
interface ProxyConversionConfig {
  // 是否递归转换嵌套对象
  deep: boolean;

  // 是否记录转换日志
  logging: boolean;

  // 需要跳过的属性名
  skipProperties?: string[];

  // 自定义转换函数
  customConverter?: (obj: any) => any;
}

/**
 * 默认配置
 */
const defaultConfig: ProxyConversionConfig = {
  deep: true,
  logging: true,
  skipProperties: ["__v_skip", "__v_isRef"],
};
```

### 验证错误模型

```typescript
/**
 * 验证错误类型
 */
enum ValidationErrorType {
  MISSING_FIELD = "MISSING_FIELD",
  INVALID_TYPE = "INVALID_TYPE",
  INVALID_VALUE = "INVALID_VALUE",
}

/**
 * 验证错误详情
 */
interface ValidationError {
  type: ValidationErrorType;
  field: string;
  message: string;
  value?: any;
  suggestion?: string; // 修复建议
}

/**
 * 验证结果
 */
interface ValidationResult<T> {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
  fixed?: T; // 自动修复后的对象
}
```

## 正确性属性

_属性是一个特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的形式化陈述。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。_

### 属性 1: 边对象 type 属性完整性

*对于任意*边对象，无论通过何种方式创建（直接创建、DSL 解析、用户连接操作），该边对象都必须包含 `type` 属性且值为有效的边类型字符串（默认为 "default"）。

**验证**: 需求 1.1, 1.2, 1.3, 1.4, 6.2

### 属性 2: Proxy 到普通对象的转换

*对于任意*包含 Vue Proxy 对象的状态更新，在传递给 Immer 之前，所有顶层的 Vue Proxy 对象都必须被转换为普通 JavaScript 对象，且转换后的对象不包含 `__v_isProxy` 标记。

**验证**: 需求 3.1, 3.3, 3.4, 5.1

### 属性 3: 深度 Proxy 转换

*对于任意*包含嵌套 Vue Proxy 对象的状态（无论嵌套深度），递归转换函数必须将所有层级的 Proxy 对象转换为普通对象，且转换后的整个对象树不包含任何 Proxy 对象。

**验证**: 需求 3.2, 5.3

### 属性 4: 边对象验证和自动修复

*对于任意*边对象，验证函数必须检测所有缺失的必需字段（id、source、target、type），并在检测到缺失字段时返回包含默认值的修复对象，其中 type 字段的默认值为 "default"。

**验证**: 需求 4.1, 4.2

### 属性 5: 状态更新的不可变性

*对于任意*通过 Immer 执行的状态更新操作，更新后返回的对象必须是新的对象引用（与原对象引用不同），且原对象保持不变。

**验证**: 需求 5.4

## 错误处理

### 错误类型和处理策略

#### 1. 边类型缺失错误

**错误场景**: 边对象缺少 `type` 属性

**处理策略**:

- **检测**: 在边对象创建、解析、添加的所有环节进行验证
- **修复**: 自动添加默认 type 值 "default"
- **日志**: 记录警告日志，说明自动修复的边对象
- **用户反馈**: 不中断用户操作，静默修复

```typescript
function handleMissingEdgeType(edge: any): Edge {
  console.warn('边对象缺少 type 属性，已自动设置为 "default"', {
    edgeId: edge.id,
    source: edge.source,
    target: edge.target,
  });

  return {
    ...edge,
    type: "default",
  };
}
```

#### 2. Immer Proxy 错误

**错误场景**: Immer 尝试读取 Vue Proxy 的只读属性

**错误信息**: `'get' on proxy: property 'data' is a read-only and non-configurable data property`

**处理策略**:

- **预防**: 在传递给 Immer 之前转换所有 Proxy 对象
- **检测**: 使用 `isVueProxy` 函数检测 Proxy 对象
- **转换**: 使用 `deepToRaw` 递归转换所有层级
- **日志**: 记录调试日志，说明转换过程
- **降级**: 如果转换失败，使用 JSON 序列化/反序列化作为后备方案

```typescript
function safeImmerUpdate<T>(state: T, updater: (draft: T) => void): T {
  try {
    // 尝试转换 Proxy
    const rawState = deepToRaw(state);
    return produce(rawState, updater);
  } catch (error) {
    console.error("Immer 更新失败，使用降级方案", error);

    // 降级方案：JSON 序列化
    try {
      const serialized = JSON.parse(JSON.stringify(state));
      return produce(serialized, updater);
    } catch (fallbackError) {
      console.error("降级方案也失败", fallbackError);
      throw new Error("状态更新失败: 无法处理 Proxy 对象");
    }
  }
}
```

#### 3. 组件响应式错误

**错误场景**: Vue 将组件对象转换为响应式 Proxy

**错误信息**: `Component made reactive`

**处理策略**:

- **预防**: 使用 `markRaw` 标记所有组件对象
- **检测**: 在开发模式下检查组件对象的 `__v_skip` 标记
- **日志**: 记录警告，提示开发者使用 markRaw
- **文档**: 在代码注释中说明必须使用 markRaw

```typescript
function registerNodeType(name: string, component: Component) {
  // 检查是否已标记为非响应式
  if (import.meta.env.DEV && !component.__v_skip) {
    console.warn(
      `组件 "${name}" 未使用 markRaw 标记，可能导致性能问题`,
      "请使用: markRaw(component)",
    );
  }

  // 确保组件不被响应式包装
  const rawComponent = markRaw(component);

  return {
    [name]: rawComponent,
  };
}
```

#### 4. 边对象验证失败

**错误场景**: 边对象缺少必需字段（id、source、target）

**处理策略**:

- **检测**: 验证所有必需字段
- **修复**: 尝试自动生成缺失字段（如 id）
- **阻止**: 如果无法修复（如缺少 source 或 target），阻止添加
- **用户反馈**: 显示错误提示，说明缺少的字段

```typescript
function handleInvalidEdge(edge: any, errors: ValidationError[]): Edge | null {
  // 尝试自动修复
  if (errors.every((e) => e.field === "id")) {
    // 只缺少 id，可以自动生成
    return {
      ...edge,
      id: `edge-${edge.source}-${edge.target}-${Date.now()}`,
    };
  }

  if (errors.every((e) => e.field === "type")) {
    // 只缺少 type，可以自动添加
    return {
      ...edge,
      type: "default",
    };
  }

  // 缺少关键字段，无法修复
  console.error("边对象验证失败，无法自动修复", {
    edge,
    errors: errors.map((e) => e.message),
  });

  // 显示用户错误提示
  ElMessage.error({
    message: `无法添加连接: ${errors.map((e) => e.message).join(", ")}`,
    duration: 5000,
  });

  return null;
}
```

### 错误恢复机制

#### 1. 重试机制

对于临时性错误（如网络请求失败），实现自动重试：

```typescript
async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000,
): Promise<T> {
  let lastError: Error;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;
      console.warn(`操作失败，重试 ${i + 1}/${maxRetries}`, error);

      if (i < maxRetries - 1) {
        await new Promise((resolve) => setTimeout(resolve, delay * (i + 1)));
      }
    }
  }

  throw lastError!;
}
```

#### 2. 状态回滚

如果状态更新失败，回滚到之前的状态：

```typescript
function updateWithRollback<T>(
  currentState: T,
  updater: (draft: T) => void,
): T {
  const backup = JSON.parse(JSON.stringify(currentState));

  try {
    return safeImmerUpdate(currentState, updater);
  } catch (error) {
    console.error("状态更新失败，回滚到之前的状态", error);
    return backup;
  }
}
```

#### 3. 降级方案

如果主要方案失败，使用降级方案：

```typescript
function addEdgeWithFallback(edge: Edge) {
  try {
    // 主要方案：使用 Immer
    workflowStore.addEdge(edge);
  } catch (error) {
    console.warn("Immer 方案失败，使用直接赋值", error);

    // 降级方案：直接赋值（失去不可变性保证）
    workflowStore.edges = [...workflowStore.edges, edge];
  }
}
```

## 测试策略

### 测试方法

本项目采用**双重测试方法**：

1. **单元测试**: 验证特定示例、边缘情况和错误条件
2. **属性测试**: 验证跨所有输入的通用属性

两者是互补的，对于全面覆盖都是必需的。

### 单元测试策略

单元测试专注于：

- 特定示例，展示正确行为
- 组件之间的集成点
- 边缘情况和错误条件

**避免编写过多单元测试** - 属性测试已经处理了大量输入的覆盖。

#### 单元测试示例

```typescript
import { describe, it, expect } from "vitest";
import { createEdge, validateEdge, toRaw, deepToRaw } from "@/utils/workflow";

describe("边对象创建", () => {
  it("应该创建包含 type 属性的边对象", () => {
    const edge = createEdge("node1", "node2");

    expect(edge).toHaveProperty("type");
    expect(edge.type).toBe("default");
  });

  it("应该使用自定义 type 创建边对象", () => {
    const edge = createEdge("node1", "node2", { type: "custom" });

    expect(edge.type).toBe("custom");
  });
});

describe("边对象验证", () => {
  it("应该检测缺少 type 的边对象", () => {
    const invalidEdge = {
      id: "edge1",
      source: "node1",
      target: "node2",
      // 缺少 type
    };

    const result = validateEdge(invalidEdge);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("边对象缺少 type 字段");
  });

  it("应该自动修复缺少 type 的边对象", () => {
    const invalidEdge = {
      id: "edge1",
      source: "node1",
      target: "node2",
    };

    const result = validateEdge(invalidEdge);

    expect(result.fixed).toBeDefined();
    expect(result.fixed?.type).toBe("default");
  });
});

describe("Proxy 转换", () => {
  it("应该将 Vue Proxy 转换为普通对象", () => {
    const proxy = reactive({ name: "test", value: 123 });
    const raw = toRaw(proxy);

    expect(isVueProxy(raw)).toBe(false);
    expect(raw).toEqual({ name: "test", value: 123 });
  });

  it("应该处理嵌套的 Proxy 对象", () => {
    const nested = reactive({
      level1: reactive({
        level2: reactive({
          value: "deep",
        }),
      }),
    });

    const raw = deepToRaw(nested);

    expect(isVueProxy(raw)).toBe(false);
    expect(isVueProxy(raw.level1)).toBe(false);
    expect(isVueProxy(raw.level1.level2)).toBe(false);
  });

  it("应该处理循环引用（边缘情况）", () => {
    const obj: any = { name: "test" };
    obj.self = obj;

    const proxy = reactive(obj);

    // 应该不抛出错误
    expect(() => deepToRaw(proxy)).not.toThrow();
  });
});
```

### 属性测试策略

属性测试专注于：

- 跨所有输入验证的通用属性
- 通过随机化实现全面的输入覆盖

#### 属性测试配置

- **测试库**: fast-check (TypeScript 的属性测试库)
- **最小迭代次数**: 100 次（由于随机化）
- **标签格式**: `Feature: workflow-designer-runtime-fixes, Property {number}: {property_text}`

#### 属性测试示例

```typescript
import { describe, it } from "vitest";
import fc from "fast-check";
import { createEdge, validateEdge, deepToRaw } from "@/utils/workflow";

describe("属性测试: 边对象", () => {
  it("属性 1: 边对象 type 属性完整性", () => {
    // Feature: workflow-designer-runtime-fixes, Property 1: 所有边对象必须包含 type 属性

    fc.assert(
      fc.property(
        fc.string(), // source
        fc.string(), // target
        fc.option(
          fc.record({
            type: fc.string(),
            label: fc.string(),
          }),
        ),
        (source, target, options) => {
          const edge = createEdge(source, target, options);

          // 验证: 边对象必须有 type 属性
          expect(edge).toHaveProperty("type");
          expect(typeof edge.type).toBe("string");
          expect(edge.type.length).toBeGreaterThan(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("属性 4: 边对象验证和自动修复", () => {
    // Feature: workflow-designer-runtime-fixes, Property 4: 验证必须检测缺失字段并提供修复

    fc.assert(
      fc.property(
        fc.record({
          id: fc.option(fc.string()),
          source: fc.option(fc.string()),
          target: fc.option(fc.string()),
          type: fc.option(fc.string()),
        }),
        (edgeData) => {
          const result = validateEdge(edgeData);

          // 如果缺少 type，必须提供修复
          if (!edgeData.type) {
            expect(result.valid).toBe(false);
            expect(result.fixed).toBeDefined();
            expect(result.fixed?.type).toBe("default");
          }

          // 如果所有必需字段都存在，应该验证通过
          if (
            edgeData.id &&
            edgeData.source &&
            edgeData.target &&
            edgeData.type
          ) {
            expect(result.valid).toBe(true);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("属性测试: Proxy 转换", () => {
  it("属性 2: Proxy 到普通对象的转换", () => {
    // Feature: workflow-designer-runtime-fixes, Property 2: 所有 Proxy 必须被转换

    fc.assert(
      fc.property(
        fc.object(), // 随机对象
        (obj) => {
          const proxy = reactive(obj);
          const raw = toRaw(proxy);

          // 验证: 转换后不是 Proxy
          expect(isVueProxy(raw)).toBe(false);

          // 验证: 数据内容相同
          expect(raw).toEqual(obj);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("属性 3: 深度 Proxy 转换", () => {
    // Feature: workflow-designer-runtime-fixes, Property 3: 递归转换所有层级

    fc.assert(
      fc.property(
        fc.object({ maxDepth: 5 }), // 随机嵌套对象
        (obj) => {
          // 创建深度嵌套的 Proxy
          const deepProxy = reactive(obj);
          const raw = deepToRaw(deepProxy);

          // 验证: 递归检查所有层级都不是 Proxy
          function checkNoProxy(value: any): boolean {
            if (value === null || typeof value !== "object") {
              return true;
            }

            if (isVueProxy(value)) {
              return false;
            }

            if (Array.isArray(value)) {
              return value.every(checkNoProxy);
            }

            return Object.values(value).every(checkNoProxy);
          }

          expect(checkNoProxy(raw)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("属性测试: 不可变性", () => {
  it("属性 5: 状态更新的不可变性", () => {
    // Feature: workflow-designer-runtime-fixes, Property 5: Immer 更新保持不可变性

    fc.assert(
      fc.property(
        fc.array(fc.object()), // 随机对象数组
        (initialState) => {
          const state = [...initialState];
          const originalRef = state;

          // 使用 Immer 更新
          const newState = produce(state, (draft) => {
            draft.push({ new: "item" });
          });

          // 验证: 返回新引用
          expect(newState).not.toBe(originalRef);

          // 验证: 原状态不变
          expect(originalRef).toEqual(initialState);

          // 验证: 新状态包含更新
          expect(newState.length).toBe(initialState.length + 1);
        },
      ),
      { numRuns: 100 },
    );
  });
});
```

### 集成测试

测试组件之间的交互：

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import WorkflowDesigner from "@/components/WorkflowDesigner.vue";
import { useWorkflowStore } from "@/stores/workflow";

describe("WorkflowDesigner 集成测试", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("应该在连接节点时创建包含 type 的边", async () => {
    const wrapper = mount(WorkflowDesigner);
    const store = useWorkflowStore();

    // 模拟连接事件
    await wrapper.vm.onConnect({
      source: "node1",
      target: "node2",
    });

    // 验证: store 中的边包含 type
    expect(store.edges).toHaveLength(1);
    expect(store.edges[0]).toHaveProperty("type");
    expect(store.edges[0].type).toBe("default");
  });

  it("应该处理包含 Proxy 的状态更新", async () => {
    const store = useWorkflowStore();

    // 创建 Proxy 对象
    const proxyEdge = reactive({
      id: "edge1",
      source: "node1",
      target: "node2",
      type: "default",
    });

    // 应该不抛出错误
    expect(() => {
      store.addEdge(proxyEdge);
    }).not.toThrow();

    // 验证: 边被正确添加
    expect(store.edges).toHaveLength(1);
    expect(store.edges[0].id).toBe("edge1");
  });
});
```

### E2E 测试

根据项目的 E2E 测试规则，使用 Playwright 进行端到端测试：

```typescript
import { test, expect } from "@playwright/test";

test.describe("工作流设计器运行时修复", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/workflow-editor");
    await expect(
      page.getByRole("heading", { name: "工作流编辑器" }),
    ).toBeVisible();
  });

  test("应该能够添加节点并创建连接", async ({ page }) => {
    // 添加第一个节点
    await page.getByRole("button", { name: "添加节点" }).click();
    await expect(page.locator('[data-testid="workflow-node"]')).toHaveCount(1);

    // 添加第二个节点
    await page.getByRole("button", { name: "添加节点" }).click();
    await expect(page.locator('[data-testid="workflow-node"]')).toHaveCount(2);

    // 创建连接（模拟拖拽）
    const sourceHandle = page
      .locator('[data-testid="node-handle-source"]')
      .first();
    const targetHandle = page
      .locator('[data-testid="node-handle-target"]')
      .last();

    await sourceHandle.dragTo(targetHandle);

    // 验证: 连接被创建
    await expect(page.locator('[data-testid="workflow-edge"]')).toHaveCount(1);

    // 验证: 没有控制台错误
    const errors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.push(msg.text());
      }
    });

    expect(errors).toHaveLength(0);
  });

  test("应该能够加载包含多个连接的工作流", async ({ page }) => {
    // Mock API 响应
    await page.route("/api/workflows/*", async (route) => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({
          nodes: [
            { id: "node1", type: "start", position: { x: 100, y: 100 } },
            { id: "node2", type: "process", position: { x: 300, y: 100 } },
            { id: "node3", type: "end", position: { x: 500, y: 100 } },
          ],
          edges: [
            { id: "edge1", source: "node1", target: "node2" },
            { id: "edge2", source: "node2", target: "node3" },
          ],
        }),
      });
    });

    // 加载工作流
    await page.getByRole("button", { name: "加载工作流" }).click();

    // 验证: 节点和边被正确渲染
    await expect(page.locator('[data-testid="workflow-node"]')).toHaveCount(3);
    await expect(page.locator('[data-testid="workflow-edge"]')).toHaveCount(2);

    // 验证: 没有运行时错误
    const errors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.push(msg.text());
      }
    });

    expect(errors).toHaveLength(0);
  });
});
```

### 测试执行

根据项目规则，AI 代理执行测试时应该：

1. **静默执行**: 使用 `--reporter=list` 避免 HTML 报告
2. **快速失败**: 使用 `-x` 参数，错误时立即退出
3. **步骤验证**: 每个测试步骤都要验证结果

```bash
# 运行单元测试
bun test src/utils/workflow.test.ts --reporter=list -x

# 运行属性测试
bun test src/utils/workflow.property.test.ts --reporter=list -x

# 运行 E2E 测试
bun run test:e2e tests/e2e/workflow-designer.spec.ts -x --reporter=list
```

### 测试覆盖率目标

- **单元测试**: 覆盖所有工具函数和边缘情况
- **属性测试**: 覆盖所有 5 个核心属性
- **集成测试**: 覆盖组件交互和 store 集成
- **E2E 测试**: 覆盖关键用户流程

最低覆盖率要求：

- 语句覆盖率: 80%
- 分支覆盖率: 75%
- 函数覆盖率: 85%
- 行覆盖率: 80%
