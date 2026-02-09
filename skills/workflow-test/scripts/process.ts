/**
 * 工作流测试技能
 * 用于测试工作流创建技能功能的示例技能
 */

export interface SkillParams {
  action?: string;
  input?: any; // 兼容技能系统的通用输入
  message?: string;
  // 在此添加其他参数定义
}

export interface SkillResult {
  success: boolean;
  data?: any;
  error?: string;
  timestamp?: string;
}

/**
 * 执行技能
 */
export async function execute(params: SkillParams): Promise<SkillResult> {
  const timestamp = new Date().toISOString();

  try {
    // 解析 input 参数（兼容技能系统）
    if (params.input && typeof params.input === "object") {
      params = { ...params, ...params.input };
    }

    const action = params.action || "test";
    console.log(`[workflow-test] 执行操作: ${action}`, {
      params,
      timestamp,
    });

    // 根据操作类型执行相应逻辑
    switch (action) {
      case "test":
        // 实现测试操作
        console.log(`[workflow-test] 执行测试操作`);
        return {
          success: true,
          data: {
            message: "测试操作成功",
            input: params.input,
            status: "passed",
          },
          timestamp,
        };

      case "echo":
        // 实现回显操作
        console.log(`[workflow-test] 执行回显操作: ${params.message}`);
        return {
          success: true,
          data: {
            echo: params.message || params.input,
            receivedAt: timestamp,
          },
          timestamp,
        };

      case "validate":
        // 实现验证操作
        console.log(`[workflow-test] 执行验证操作`);

        if (!params.input) {
          throw new Error("验证操作需要提供 input 参数");
        }

        const validationResult = {
          isValid: true,
          data: params.input,
          rules: params.input.rules || [],
          checkedAt: timestamp,
        };

        return {
          success: true,
          data: validationResult,
          timestamp,
        };

      default:
        throw new Error(`不支持的操作类型: ${action}`);
    }
  } catch (error: any) {
    console.error("[workflow-test] 执行失败:", error);
    return {
      success: false,
      error: `执行失败: ${error.message}`,
      timestamp,
    };
  }
}
