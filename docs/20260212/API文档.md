# 工作流设计器 API 文档

## 核心类

### WorkflowDSLParser

DSL 解析器，将 DSL JSON 转换为 VueFlow 节点和边。

```typescript
class WorkflowDSLParser {
  static parse(dsl: WorkflowDSL): ParseResult;
}
```

### WorkflowDSLSerializer

DSL 序列化器，将 VueFlow 节点和边转换为 DSL JSON。

```typescript
class WorkflowDSLSerializer {
  static serialize(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
    variables?: Record<string, any>,
  ): WorkflowDSL;
}
```

### ConnectionValidator

连接验证器，验证节点连接的合法性。

```typescript
class ConnectionValidator {
  static validate(
    sourceNode: WorkflowNode,
    targetNode: WorkflowNode,
    sourceHandle?: string | null,
    targetHandle?: string | null,
    existingEdges?: WorkflowEdge[],
    allNodes?: WorkflowNode[],
  ): ValidationResult;

  static validateAll(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): ValidationResult;
}
```

### CycleDetector

循环检测器，检测工作流中的循环依赖。

```typescript
class CycleDetector {
  static detect(nodes: WorkflowNode[], edges: WorkflowEdge[]): string[][];

  static getCycleEdges(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): WorkflowEdge[];

  static removeCycleEdges(
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ): WorkflowEdge[];
}
```

### VariableReferenceParser

变量引用解析器，处理变量引用的解析和替换。

```typescript
class VariableReferenceParser {
  static parse(text: string): VariableReference[];
  static replace(text: string, values: Map<string, any>): string;
  static selectorToReference(selector: ValueSelector): string;
  static referenceToSelector(reference: string): ValueSelector;
  static isValidReference(reference: string): boolean;
  static isValidSelector(selector: ValueSelector): boolean;
  static extractVariablePaths(text: string): string[];
  static hasVariableReferences(text: string): boolean;
}
```

## Pinia Stores

### useWorkflowStore

工作流主状态管理。

```typescript
const workflowStore = useWorkflowStore();

// State
workflowStore.nodes;
workflowStore.edges;
workflowStore.viewport;
workflowStore.selectedNodeId;
workflowStore.isRunning;

// Actions
workflowStore.addNode(node);
workflowStore.removeNode(nodeId);
workflowStore.updateNode(nodeId, updates);
workflowStore.addEdge(edge);
workflowStore.removeEdge(edgeId);
workflowStore.setViewport(viewport);
workflowStore.setSelectedNodeId(nodeId);

// Getters
workflowStore.selectedNode;
workflowStore.canSave;
```

### useHistoryStore

历史记录管理。

```typescript
const historyStore = useHistoryStore();

// State
historyStore.canUndo;
historyStore.canRedo;

// Actions
historyStore.saveSnapshot(snapshot);
historyStore.undo();
historyStore.redo();
historyStore.clear();
```

### useVariableStore

变量管理。

```typescript
const variableStore = useVariableStore();

// State
variableStore.environmentVariables;
variableStore.conversationVariables;
variableStore.systemVariables;

// Actions
variableStore.addVariable(variable);
variableStore.removeVariable(name);
variableStore.updateVariable(name, updates);
variableStore.getVariable(name);
variableStore.getAllVariables();
```

## 工具函数

### 节点类型配置

```typescript
import {
  getNodeTypeConfig,
  getNodeTypeLabel,
  getNodeTypeColor,
  getNodeTypeIcon,
  isNodeConfigurable,
  getAddableNodeTypes,
  searchNodeTypes,
} from "@/config/workflow-node-types";
```

### 节点端口配置

```typescript
import {
  getDefaultInputs,
  getDefaultOutputs,
  getNodePorts,
  arePortTypesCompatible,
  getPortDisplayName,
  getPortTooltip,
} from "@/config/workflow-node-ports";
```

### 键盘快捷键

```typescript
import {
  KeyboardShortcutManager,
  createWorkflowShortcuts,
  formatShortcut,
  getGlobalShortcutManager,
} from "@/utils/keyboard-shortcuts";
```

### 视口持久化

```typescript
import {
  ViewportPersistence,
  createViewportPersistence,
  cleanupViewportStates,
  getAllViewportStates,
} from "@/utils/viewport-persistence";
```

## 组件

### VariableSelector

变量选择器组件。

```vue
<VariableSelector
  v-model="selectedVariable"
  :multiple="false"
  :node-id="currentNodeId"
  @select="handleSelect"
/>
```

### ErrorBoundary

错误边界组件。

```vue
<ErrorBoundary
  :on-error="handleError"
  :on-retry="handleRetry"
  :on-reset="handleReset"
>
  <YourComponent />
</ErrorBoundary>
```

## 类型定义

完整的类型定义请参考：

- `packages/web/src/types/workflow-dsl-enhanced.ts`
- `packages/web/src/types/workflow.ts`

## 相关文档

- [工作流设计器使用指南](./工作流设计器使用指南.md)
- [DSL 规范文档](./DSL规范文档.md)
- [节点类型参考](./节点类型参考文档.md)
- [集成指南](../../packages/web/docs/workflow-designer-integration-guide.md)
