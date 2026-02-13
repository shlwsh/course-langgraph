# WorkflowDesigner 组件集成指南

本文档提供 WorkflowDesigner 组件集成新功能的详细指南。

## 概述

WorkflowDesigner 组件需要集成以下新功能：

1. Pinia Stores（工作流状态、历史记录、变量管理）
2. DSL 解析器和序列化器
3. 连接验证系统
4. 辅助线对齐系统
5. 历史记录（撤销/重做）
6. 草稿自动保存
7. 视口状态持久化
8. 键盘快捷键

## 任务 17.1: 集成 Pinia Stores

### 导入 Stores

```typescript
import { useWorkflowStore } from "../stores/workflow";
import { useHistoryStore } from "../stores/history";
import { useVariableStore } from "../stores/variable";
```

### 在 setup 中初始化

```typescript
const workflowStore = useWorkflowStore();
const historyStore = useHistoryStore();
const variableStore = useVariableStore();
```

### 替换本地状态

移除以下本地 ref 状态：

- `nodes` → 使用 `workflowStore.nodes`
- `edges` → 使用 `workflowStore.edges`
- `viewport` → 使用 `workflowStore.viewport`
- `selectedNodeId` → 使用 `workflowStore.selectedNodeId`

### 更新状态访问

```typescript
// 之前
const nodes = ref([]);

// 之后
const nodes = computed(() => workflowStore.nodes);
```

### 更新状态修改

```typescript
// 之前
nodes.value.push(newNode);

// 之后
workflowStore.addNode(newNode);
```

## 任务 17.2: 集成 DSL 解析器和序列化器

### 导入工具

```typescript
import { WorkflowDSLParser } from "../utils/workflow-dsl-parser-enhanced";
import { WorkflowDSLSerializer } from "../utils/workflow-dsl-serializer-enhanced";
```

### 在 workflow prop watch 中使用解析器

```typescript
watch(
  () => props.workflow,
  (newWorkflow) => {
    if (newWorkflow) {
      try {
        const result = WorkflowDSLParser.parse(newWorkflow);

        if (result.success && result.nodes && result.edges) {
          workflowStore.setNodes(result.nodes);
          workflowStore.setEdges(result.edges);
        } else {
          console.error("解析工作流失败", result.errors);
          // 显示错误消息
        }
      } catch (error) {
        console.error("解析工作流异常", error);
      }
    }
  },
  { immediate: true },
);
```

### 在 saveWorkflow 方法中使用序列化器

```typescript
function saveWorkflow() {
  try {
    const dsl = WorkflowDSLSerializer.serialize(
      workflowStore.nodes,
      workflowStore.edges,
      variableStore.getAllVariables(),
    );

    emit("save", dsl);

    console.log("工作流已保存", {
      nodesCount: dsl.nodes.length,
      edgesCount: dsl.edges.length,
    });
  } catch (error) {
    console.error("序列化工作流失败", error);
    // 显示错误消息
  }
}
```

## 任务 17.3: 集成连接验证

### 导入验证器

```typescript
import { ConnectionValidator } from "../utils/connection-validator-enhanced";
```

### 在 onConnect 方法中使用

```typescript
function onConnect(connection: Connection) {
  const sourceNode = workflowStore.nodes.find(
    (n) => n.id === connection.source,
  );
  const targetNode = workflowStore.nodes.find(
    (n) => n.id === connection.target,
  );

  if (!sourceNode || !targetNode) {
    console.error("节点不存在");
    return;
  }

  const validation = ConnectionValidator.validate(
    sourceNode,
    targetNode,
    connection.sourceHandle,
    connection.targetHandle,
    workflowStore.edges,
    workflowStore.nodes,
  );

  if (!validation.valid) {
    // 显示错误消息
    const errorMessages = validation.errors.map((e) => e.message).join(", ");
    ElMessage.error(`连接无效: ${errorMessages}`);
    return;
  }

  // 添加边
  workflowStore.addEdge({
    id: `e${Date.now()}`,
    source: connection.source,
    target: connection.target,
    sourceHandle: connection.sourceHandle,
    targetHandle: connection.targetHandle,
  });
}
```

## 任务 17.4: 集成辅助线系统

### 导入辅助线管理器

```typescript
import { HelpLineManager } from "../utils/helpline-manager";
```

### 初始化管理器

```typescript
const helpLineManager = new HelpLineManager();
const helpLines = ref<any[]>([]);
```

### 在 handleNodeDrag 中使用

```typescript
function handleNodeDrag(event: NodeDragEvent) {
  const { node } = event;

  // 计算辅助线
  const lines = helpLineManager.calculateHelpLines(
    node,
    workflowStore.nodes,
    5, // 对齐容差
  );

  helpLines.value = lines;

  // 如果有对齐，自动吸附
  if (lines.length > 0) {
    const line = lines[0];
    if (line.type === "horizontal") {
      node.position.y = line.position;
    } else {
      node.position.x = line.position;
    }
  }
}

function handleNodeDragStop() {
  helpLines.value = [];
}
```

### 渲染辅助线

```vue
<template>
  <!-- 辅助线 -->
  <svg class="help-lines">
    <line
      v-for="line in helpLines"
      :key="line.id"
      :x1="line.type === 'vertical' ? line.position : 0"
      :y1="line.type === 'horizontal' ? line.position : 0"
      :x2="line.type === 'vertical' ? line.position : 10000"
      :y2="line.type === 'horizontal' ? line.position : 10000"
      stroke="#409EFF"
      stroke-width="1"
      stroke-dasharray="5,5"
    />
  </svg>
</template>
```

## 任务 17.5: 集成历史记录

### 在节点操作后保存快照

```typescript
function addNode(node: Node) {
  workflowStore.addNode(node);
  historyStore.saveSnapshot({
    nodes: workflowStore.nodes,
    edges: workflowStore.edges,
  });
}

function removeNode(nodeId: string) {
  workflowStore.removeNode(nodeId);
  historyStore.saveSnapshot({
    nodes: workflowStore.nodes,
    edges: workflowStore.edges,
  });
}
```

### 实现撤销/重做

```typescript
function undo() {
  const snapshot = historyStore.undo();
  if (snapshot) {
    workflowStore.setNodes(snapshot.nodes);
    workflowStore.setEdges(snapshot.edges);
  }
}

function redo() {
  const snapshot = historyStore.redo();
  if (snapshot) {
    workflowStore.setNodes(snapshot.nodes);
    workflowStore.setEdges(snapshot.edges);
  }
}
```

### 更新工具栏按钮状态

```vue
<template>
  <el-button :disabled="!historyStore.canUndo" @click="undo"> 撤销 </el-button>

  <el-button :disabled="!historyStore.canRedo" @click="redo"> 重做 </el-button>
</template>
```

## 任务 17.6: 集成草稿同步

### 导入草稿管理器

```typescript
import { DraftManager } from "../utils/draft-manager-enhanced";
```

### 初始化管理器

```typescript
const draftManager = new DraftManager(props.skillId);
```

### 在组件挂载时加载草稿

```typescript
onMounted(() => {
  const draft = draftManager.loadDraft();
  if (draft) {
    workflowStore.setNodes(draft.nodes);
    workflowStore.setEdges(draft.edges);
    console.log("草稿已加载");
  }
});
```

### 在节点变化时自动保存草稿

```typescript
watch(
  () => [workflowStore.nodes, workflowStore.edges],
  () => {
    draftManager.saveDraft({
      nodes: workflowStore.nodes,
      edges: workflowStore.edges,
    });
  },
  { deep: true },
);
```

### 在页面卸载前保存草稿

```typescript
onBeforeUnmount(() => {
  draftManager.saveDraft({
    nodes: workflowStore.nodes,
    edges: workflowStore.edges,
  });
});
```

## 视口状态持久化

### 导入视口持久化

```typescript
import { createViewportPersistence } from "../utils/viewport-persistence";
```

### 初始化

```typescript
const viewportPersistence = createViewportPersistence(props.skillId);
```

### 监听 viewport 变化

```typescript
watch(
  () => workflowStore.viewport,
  (newViewport) => {
    viewportPersistence.save(newViewport);
  },
  { deep: true },
);
```

### 在组件挂载时恢复视口

```typescript
onMounted(() => {
  const viewport = viewportPersistence.load();
  workflowStore.setViewport(viewport);
});
```

## 键盘快捷键

### 导入快捷键系统

```typescript
import {
  KeyboardShortcutManager,
  createWorkflowShortcuts,
} from "../utils/keyboard-shortcuts";
```

### 初始化管理器

```typescript
const shortcutManager = new KeyboardShortcutManager();
```

### 注册快捷键

```typescript
onMounted(() => {
  const shortcuts = createWorkflowShortcuts({
    onDelete: () => {
      if (workflowStore.selectedNodeId) {
        workflowStore.removeNode(workflowStore.selectedNodeId);
      }
    },
    onUndo: () => undo(),
    onRedo: () => redo(),
    onCopy: () => copySelectedNode(),
    onPaste: () => pasteNode(),
    onEscape: () => {
      workflowStore.setSelectedNodeId(null);
    },
    onSave: () => saveWorkflow(),
  });

  shortcuts.forEach((shortcut, index) => {
    shortcutManager.register(`shortcut-${index}`, shortcut);
  });

  // 添加事件监听
  window.addEventListener("keydown", handleKeyDown);
});

function handleKeyDown(event: KeyboardEvent) {
  shortcutManager.handleKeyDown(event);
}

onBeforeUnmount(() => {
  window.removeEventListener("keydown", handleKeyDown);
  shortcutManager.clear();
});
```

## 注意事项

1. 所有状态修改都应通过 Store 的 actions 进行
2. 使用 computed 而不是直接访问 Store 的 state
3. 错误处理要完善，显示友好的错误消息
4. 所有日志使用中文
5. 性能优化：使用防抖、节流等技术
6. 测试所有功能确保正常工作

## 测试清单

- [ ] 节点添加/删除/更新
- [ ] 边添加/删除
- [ ] 连接验证
- [ ] 辅助线对齐
- [ ] 撤销/重做
- [ ] 草稿自动保存
- [ ] 视口状态持久化
- [ ] 键盘快捷键
- [ ] DSL 解析和序列化
- [ ] 错误处理
