<template>
  <div class="variable-selector">
    <el-input
      v-model="searchQuery"
      placeholder="搜索变量..."
      clearable
      class="search-input"
    >
      <template #prefix>
        <el-icon><Search /></el-icon>
      </template>
    </el-input>

    <el-tree
      ref="treeRef"
      :data="filteredTreeData"
      :props="treeProps"
      :filter-node-method="filterNode"
      :default-expand-all="false"
      :expand-on-click-node="false"
      node-key="id"
      class="variable-tree"
      @node-click="handleNodeClick"
    >
      <template #default="{ node, data }">
        <div class="tree-node">
          <el-icon :size="16" class="node-icon">
            <component :is="getNodeIcon(data.type)" />
          </el-icon>
          <span class="node-label">{{ node.label }}</span>
          <el-tag v-if="data.varType" size="small" class="type-tag">
            {{ data.varType }}
          </el-tag>
        </div>
      </template>
    </el-tree>

    <div v-if="selectedPath" class="selected-path">
      <span class="path-label">已选择:</span>
      <el-tag closable @close="handleClearSelection">
        {{ selectedPath }}
      </el-tag>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
    Connection,
    Document,
    Folder,
    Search,
    Setting,
    User,
} from "@element-plus/icons-vue";
import { ElIcon, ElInput, ElTag, ElTree } from "element-plus";
import { computed, ref, watch } from "vue";
import { useVariableStore } from "../stores/variable";

/**
 * Props
 */
interface Props {
  modelValue?: string | string[];
  multiple?: boolean;
  nodeId?: string;
}

const props = withDefaults(defineProps<Props>(), {
  multiple: false,
});

/**
 * Emits
 */
const emit = defineEmits<{
  (e: "update:modelValue", value: string | string[]): void;
  (e: "select", value: string | string[]): void;
}>();

/**
 * Store
 */
const variableStore = useVariableStore();

/**
 * 搜索查询
 */
const searchQuery = ref("");

/**
 * 树引用
 */
const treeRef = ref();

/**
 * 树配置
 */
const treeProps = {
  children: "children",
  label: "label",
};

/**
 * 已选择的路径
 */
const selectedPath = ref<string>("");

/**
 * 树数据
 */
const treeData = computed(() => {
  const data: any[] = [];

  // 环境变量
  if (variableStore.environmentVariables.length > 0) {
    data.push({
      id: "env",
      label: "环境变量",
      type: "folder",
      children: variableStore.environmentVariables.map((v) => ({
        id: `env.${v.name}`,
        label: v.name,
        type: "variable",
        varType: v.type,
        path: `env.${v.name}`,
      })),
    });
  }

  // 会话变量
  if (variableStore.conversationVariables.length > 0) {
    data.push({
      id: "conversation",
      label: "会话变量",
      type: "folder",
      children: variableStore.conversationVariables.map((v) => ({
        id: `conversation.${v.name}`,
        label: v.name,
        type: "variable",
        varType: v.type,
        path: `conversation.${v.name}`,
      })),
    });
  }

  // 系统变量
  if (variableStore.systemVariables.length > 0) {
    data.push({
      id: "system",
      label: "系统变量",
      type: "folder",
      children: variableStore.systemVariables.map((v) => ({
        id: `system.${v.name}`,
        label: v.name,
        type: "variable",
        varType: v.type,
        path: `system.${v.name}`,
      })),
    });
  }

  // 节点输出变量（如果指定了 nodeId，则排除当前节点）
  const nodeVariables = variableStore.getNodeVariables(props.nodeId);
  if (nodeVariables.length > 0) {
    data.push({
      id: "nodes",
      label: "节点输出",
      type: "folder",
      children: nodeVariables.map((v) => ({
        id: `node.${v.nodeId}.${v.name}`,
        label: `${v.nodeId}.${v.name}`,
        type: "variable",
        varType: v.type,
        path: `${v.nodeId}.${v.name}`,
      })),
    });
  }

  console.log("[VariableSelector] 构建树数据", {
    totalCategories: data.length,
    totalVariables: data.reduce(
      (sum, cat) => sum + (cat.children?.length || 0),
      0,
    ),
  });

  return data;
});

/**
 * 过滤后的树数据
 */
const filteredTreeData = computed(() => {
  if (!searchQuery.value) {
    return treeData.value;
  }

  const query = searchQuery.value.toLowerCase();

  return treeData.value
    .map((category) => {
      const filteredChildren = category.children?.filter((child: any) =>
        child.label.toLowerCase().includes(query),
      );

      if (filteredChildren && filteredChildren.length > 0) {
        return {
          ...category,
          children: filteredChildren,
        };
      }

      return null;
    })
    .filter(Boolean);
});

/**
 * 过滤节点
 */
function filterNode(value: string, data: any) {
  if (!value) return true;
  return data.label.toLowerCase().includes(value.toLowerCase());
}

/**
 * 获取节点图标
 */
function getNodeIcon(type: string) {
  const iconMap: Record<string, any> = {
    folder: Folder,
    variable: Document,
    connection: Connection,
    user: User,
    system: Setting,
  };

  return iconMap[type] || Document;
}

/**
 * 处理节点点击
 */
function handleNodeClick(data: any) {
  if (data.type === "variable" && data.path) {
    selectedPath.value = data.path;

    const reference = `{{#${data.path}#}}`;

    if (props.multiple) {
      const current = Array.isArray(props.modelValue)
        ? props.modelValue
        : props.modelValue
          ? [props.modelValue]
          : [];
      const updated = [...current, reference];
      emit("update:modelValue", updated);
      emit("select", updated);
    } else {
      emit("update:modelValue", reference);
      emit("select", reference);
    }

    console.log("[VariableSelector] 选择变量", {
      path: data.path,
      reference,
      multiple: props.multiple,
    });
  }
}

/**
 * 清除选择
 */
function handleClearSelection() {
  selectedPath.value = "";
  emit("update:modelValue", props.multiple ? [] : "");
  console.log("[VariableSelector] 清除选择");
}

/**
 * 监听搜索查询
 */
watch(searchQuery, (val) => {
  if (treeRef.value) {
    treeRef.value.filter(val);
  }
});

/**
 * 监听外部值变化
 */
watch(
  () => props.modelValue,
  (newValue) => {
    if (typeof newValue === "string" && newValue) {
      // 从引用格式提取路径
      const match = newValue.match(/\{\{#([^#]+)#\}\}/);
      if (match) {
        selectedPath.value = match[1];
      }
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.variable-selector {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 300px;
}

.search-input {
  margin-bottom: 12px;
}

.variable-tree {
  flex: 1;
  overflow-y: auto;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  padding: 8px;
}

.tree-node {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  padding: 4px 0;
}

.node-icon {
  color: #909399;
}

.node-label {
  flex: 1;
  font-size: 14px;
  color: #303133;
}

.type-tag {
  font-size: 12px;
}

.selected-path {
  margin-top: 12px;
  padding: 8px;
  background-color: #f5f7fa;
  border-radius: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.path-label {
  font-size: 12px;
  color: #606266;
  font-weight: 500;
}

:deep(.el-tree-node__content) {
  height: 32px;
}

:deep(.el-tree-node__content:hover) {
  background-color: #f5f7fa;
}
</style>
