/**
 * 变量管理 Store
 *
 * 管理工作流的环境变量、会话变量和系统变量
 */

import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type {
    ValueSelector,
    Variable,
    VarType,
} from "../../types/workflow-dsl-enhanced";

/**
 * 变量管理 Store
 */
export const useVariableStore = defineStore("variable", () => {
  // ========== 状态 ==========

  /** 环境变量列表 */
  const environmentVariables = ref<Variable[]>([]);

  /** 会话变量列表 */
  const conversationVariables = ref<Variable[]>([]);

  /** 系统变量列表 */
  const systemVariables = ref<Variable[]>([
    {
      variable: "sys.query",
      value_type: "string" as VarType,
      description: "用户输入的查询文本",
    },
    {
      variable: "sys.files",
      value_type: "array[file]" as VarType,
      description: "用户上传的文件列表",
    },
    {
      variable: "sys.conversation_id",
      value_type: "string" as VarType,
      description: "当前会话 ID",
    },
    {
      variable: "sys.user_id",
      value_type: "string" as VarType,
      description: "当前用户 ID",
    },
    {
      variable: "sys.app_id",
      value_type: "string" as VarType,
      description: "当前应用 ID",
    },
    {
      variable: "sys.workflow_id",
      value_type: "string" as VarType,
      description: "当前工作流 ID",
    },
    {
      variable: "sys.workflow_run_id",
      value_type: "string" as VarType,
      description: "当前工作流运行 ID",
    },
  ]);

  // ========== 计算属性 ==========

  /** 所有变量列表 */
  const allVariables = computed(() => [
    ...systemVariables.value,
    ...environmentVariables.value,
    ...conversationVariables.value,
  ]);

  /** 环境变量数量 */
  const environmentVariablesCount = computed(
    () => environmentVariables.value.length,
  );

  /** 会话变量数量 */
  const conversationVariablesCount = computed(
    () => conversationVariables.value.length,
  );

  /** 系统变量数量 */
  const systemVariablesCount = computed(() => systemVariables.value.length);

  /** 总变量数量 */
  const totalVariablesCount = computed(() => allVariables.value.length);

  // ========== Actions - 环境变量操作 ==========

  /**
   * 添加环境变量
   * @param variable 变量对象
   */
  function addEnvironmentVariable(variable: Variable) {
    console.log("[VariableStore] 添加环境变量", {
      variable: variable.variable,
      type: variable.value_type,
    });

    // 检查是否已存在
    const exists = environmentVariables.value.some(
      (v) => v.variable === variable.variable,
    );

    if (exists) {
      console.warn("[VariableStore] 环境变量已存在", {
        variable: variable.variable,
      });
      return false;
    }

    environmentVariables.value.push(variable);
    return true;
  }

  /**
   * 移除环境变量
   * @param variableName 变量名
   */
  function removeEnvironmentVariable(variableName: string) {
    console.log("[VariableStore] 移除环境变量", { variable: variableName });

    const index = environmentVariables.value.findIndex(
      (v) => v.variable === variableName,
    );

    if (index !== -1) {
      environmentVariables.value.splice(index, 1);
      return true;
    }

    console.warn("[VariableStore] 环境变量不存在", {
      variable: variableName,
    });
    return false;
  }

  /**
   * 更新环境变量
   * @param variableName 变量名
   * @param updates 更新的属性
   */
  function updateEnvironmentVariable(
    variableName: string,
    updates: Partial<Variable>,
  ) {
    console.log("[VariableStore] 更新环境变量", {
      variable: variableName,
      updates: Object.keys(updates),
    });

    const variable = environmentVariables.value.find(
      (v) => v.variable === variableName,
    );

    if (variable) {
      Object.assign(variable, updates);
      return true;
    }

    console.warn("[VariableStore] 环境变量不存在", {
      variable: variableName,
    });
    return false;
  }

  /**
   * 设置环境变量列表
   * @param variables 变量列表
   */
  function setEnvironmentVariables(variables: Variable[]) {
    console.log("[VariableStore] 设置环境变量列表", {
      count: variables.length,
    });
    environmentVariables.value = variables;
  }

  /**
   * 清空环境变量
   */
  function clearEnvironmentVariables() {
    console.log("[VariableStore] 清空环境变量");
    environmentVariables.value = [];
  }

  // ========== Actions - 会话变量操作 ==========

  /**
   * 添加会话变量
   * @param variable 变量对象
   */
  function addConversationVariable(variable: Variable) {
    console.log("[VariableStore] 添加会话变量", {
      variable: variable.variable,
      type: variable.value_type,
    });

    // 检查是否已存在
    const exists = conversationVariables.value.some(
      (v) => v.variable === variable.variable,
    );

    if (exists) {
      console.warn("[VariableStore] 会话变量已存在", {
        variable: variable.variable,
      });
      return false;
    }

    conversationVariables.value.push(variable);
    return true;
  }

  /**
   * 移除会话变量
   * @param variableName 变量名
   */
  function removeConversationVariable(variableName: string) {
    console.log("[VariableStore] 移除会话变量", { variable: variableName });

    const index = conversationVariables.value.findIndex(
      (v) => v.variable === variableName,
    );

    if (index !== -1) {
      conversationVariables.value.splice(index, 1);
      return true;
    }

    console.warn("[VariableStore] 会话变量不存在", {
      variable: variableName,
    });
    return false;
  }

  /**
   * 更新会话变量
   * @param variableName 变量名
   * @param updates 更新的属性
   */
  function updateConversationVariable(
    variableName: string,
    updates: Partial<Variable>,
  ) {
    console.log("[VariableStore] 更新会话变量", {
      variable: variableName,
      updates: Object.keys(updates),
    });

    const variable = conversationVariables.value.find(
      (v) => v.variable === variableName,
    );

    if (variable) {
      Object.assign(variable, updates);
      return true;
    }

    console.warn("[VariableStore] 会话变量不存在", {
      variable: variableName,
    });
    return false;
  }

  /**
   * 设置会话变量列表
   * @param variables 变量列表
   */
  function setConversationVariables(variables: Variable[]) {
    console.log("[VariableStore] 设置会话变量列表", {
      count: variables.length,
    });
    conversationVariables.value = variables;
  }

  /**
   * 清空会话变量
   */
  function clearConversationVariables() {
    console.log("[VariableStore] 清空会话变量");
    conversationVariables.value = [];
  }

  // ========== Actions - 查询操作 ==========

  /**
   * 根据变量名获取变量
   * @param variableName 变量名（支持 "env.VAR_NAME" 或 "sys.VAR_NAME" 格式）
   * @returns 变量对象或 null
   */
  function getVariable(variableName: string): Variable | null {
    // 检查是否为环境变量
    if (variableName.startsWith("env.")) {
      const name = variableName.substring(4);
      return (
        environmentVariables.value.find((v) => v.variable === name) || null
      );
    }

    // 检查是否为系统变量
    if (variableName.startsWith("sys.")) {
      return (
        systemVariables.value.find((v) => v.variable === variableName) || null
      );
    }

    // 在所有变量中查找
    return allVariables.value.find((v) => v.variable === variableName) || null;
  }

  /**
   * 根据 ValueSelector 获取变量
   * @param selector 变量选择器
   * @returns 变量对象或 null
   */
  function getVariableBySelector(selector: ValueSelector): Variable | null {
    if (!selector || selector.length === 0) {
      return null;
    }

    // ValueSelector 格式: ['nodeId', 'variableName', ...path]
    // 这里我们只关心变量名部分
    const variableName = selector.join(".");
    return getVariable(variableName);
  }

  /**
   * 验证变量是否存在
   * @param variableName 变量名
   * @returns 是否存在
   */
  function hasVariable(variableName: string): boolean {
    return getVariable(variableName) !== null;
  }

  /**
   * 验证变量类型是否匹配
   * @param variableName 变量名
   * @param expectedType 期望的类型
   * @returns 是否匹配
   */
  function validateVariableType(
    variableName: string,
    expectedType: VarType,
  ): boolean {
    const variable = getVariable(variableName);
    if (!variable) {
      return false;
    }

    // any 类型可以匹配任何类型
    if (variable.value_type === "any" || expectedType === "any") {
      return true;
    }

    return variable.value_type === expectedType;
  }

  /**
   * 获取变量的类型
   * @param variableName 变量名
   * @returns 变量类型或 null
   */
  function getVariableType(variableName: string): VarType | null {
    const variable = getVariable(variableName);
    return variable ? variable.value_type : null;
  }

  /**
   * 搜索变量
   * @param query 搜索关键词
   * @returns 匹配的变量列表
   */
  function searchVariables(query: string): Variable[] {
    if (!query) {
      return allVariables.value;
    }

    const lowerQuery = query.toLowerCase();
    return allVariables.value.filter(
      (v) =>
        v.variable.toLowerCase().includes(lowerQuery) ||
        v.description?.toLowerCase().includes(lowerQuery),
    );
  }

  /**
   * 按类型过滤变量
   * @param type 变量类型
   * @returns 匹配的变量列表
   */
  function filterVariablesByType(type: VarType): Variable[] {
    return allVariables.value.filter((v) => v.value_type === type);
  }

  /**
   * 获取变量的分组列表（用于 UI 显示）
   * @returns 分组的变量列表
   */
  function getGroupedVariables(): Array<{
    group: string;
    variables: Variable[];
  }> {
    return [
      {
        group: "系统变量",
        variables: systemVariables.value,
      },
      {
        group: "环境变量",
        variables: environmentVariables.value,
      },
      {
        group: "会话变量",
        variables: conversationVariables.value,
      },
    ];
  }

  // ========== Actions - 批量操作 ==========

  /**
   * 清空所有变量（不包括系统变量）
   */
  function clearAll() {
    console.log("[VariableStore] 清空所有变量");
    environmentVariables.value = [];
    conversationVariables.value = [];
  }

  /**
   * 导出变量配置
   * @returns 变量配置对象
   */
  function exportVariables(): {
    environment: Variable[];
    conversation: Variable[];
  } {
    return {
      environment: JSON.parse(JSON.stringify(environmentVariables.value)),
      conversation: JSON.parse(JSON.stringify(conversationVariables.value)),
    };
  }

  /**
   * 导入变量配置
   * @param config 变量配置对象
   */
  function importVariables(config: {
    environment?: Variable[];
    conversation?: Variable[];
  }) {
    console.log("[VariableStore] 导入变量配置", {
      environmentCount: config.environment?.length || 0,
      conversationCount: config.conversation?.length || 0,
    });

    if (config.environment) {
      environmentVariables.value = config.environment;
    }

    if (config.conversation) {
      conversationVariables.value = config.conversation;
    }
  }

  return {
    // 状态
    environmentVariables,
    conversationVariables,
    systemVariables,

    // 计算属性
    allVariables,
    environmentVariablesCount,
    conversationVariablesCount,
    systemVariablesCount,
    totalVariablesCount,

    // Actions - 环境变量操作
    addEnvironmentVariable,
    removeEnvironmentVariable,
    updateEnvironmentVariable,
    setEnvironmentVariables,
    clearEnvironmentVariables,

    // Actions - 会话变量操作
    addConversationVariable,
    removeConversationVariable,
    updateConversationVariable,
    setConversationVariables,
    clearConversationVariables,

    // Actions - 查询操作
    getVariable,
    getVariableBySelector,
    hasVariable,
    validateVariableType,
    getVariableType,
    searchVariables,
    filterVariablesByType,
    getGroupedVariables,

    // Actions - 批量操作
    clearAll,
    exportVariables,
    importVariables,
  };
});
