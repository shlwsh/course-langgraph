/**
 * 错误处理系统
 * 处理工作流节点执行错误
 */

import type { WorkflowNode } from "../types/workflow";

/**
 * 错误处理策略枚举
 */
export enum ErrorHandleTypeEnum {
  /** 终止整个工作流 */
  Terminated = "terminated",
  /** 继续执行，忽略错误 */
  ContinueOnError = "continue-on-error",
  /** 执行失败分支 */
  FailBranch = "fail-branch",
  /** 使用默认值 */
  DefaultValue = "default-value",
}

/**
 * 重试配置
 */
export interface RetryConfig {
  /** 是否启用重试 */
  enabled: boolean;
  /** 最大重试次数 */
  max_retries: number;
  /** 重试间隔（毫秒） */
  retry_interval: number;
  /** 仅在特定错误时重试（错误代码列表） */
  retry_on_errors?: string[];
}

/**
 * 错误处理配置
 */
export interface ErrorHandlingConfig {
  /** 错误处理策略 */
  strategy: ErrorHandleTypeEnum;
  /** 重试配置 */
  retryConfig?: RetryConfig;
  /** 默认值（当策略为 default-value 时使用） */
  defaultValue?: any;
  /** 失败分支节点 ID（当策略为 fail-branch 时使用） */
  failBranch?: string;
}

/**
 * 错误处理结果
 */
export interface ErrorHandlingResult {
  /** 处理动作 */
  action: "terminate" | "continue" | "branch" | "default";
  /** 输出值（continue 或 default 时） */
  output?: any;
  /** 分支节点 ID（branch 时） */
  branchNodeId?: string;
  /** 消息 */
  message: string;
}

/**
 * 错误处理器
 */
export class ErrorHandler {
  /**
   * 处理节点执行错误
   * @param node 节点
   * @param error 错误对象
   * @param config 错误处理配置
   * @returns 错误处理结果
   */
  static async handleNodeError(
    node: WorkflowNode,
    error: Error,
    config: ErrorHandlingConfig,
  ): Promise<ErrorHandlingResult> {
    console.error("[ErrorHandler] 节点执行失败", {
      nodeId: node.id,
      nodeType: node.type,
      nodeLabel: node.data.label,
      error: error.message,
      strategy: config.strategy,
    });

    switch (config.strategy) {
      case ErrorHandleTypeEnum.Terminated:
        return {
          action: "terminate",
          message: `节点 ${node.data.label} 执行失败: ${error.message}`,
        };

      case ErrorHandleTypeEnum.ContinueOnError:
        console.log("[ErrorHandler] 继续执行，忽略错误", {
          nodeId: node.id,
        });
        return {
          action: "continue",
          output: null,
          message: `节点 ${node.data.label} 执行失败，继续执行后续节点`,
        };

      case ErrorHandleTypeEnum.FailBranch:
        if (!config.failBranch) {
          console.error("[ErrorHandler] 失败分支未配置", {
            nodeId: node.id,
          });
          return {
            action: "terminate",
            message: `节点 ${node.data.label} 执行失败，但未配置失败分支`,
          };
        }

        console.log("[ErrorHandler] 转到失败分支", {
          nodeId: node.id,
          failBranch: config.failBranch,
        });
        return {
          action: "branch",
          branchNodeId: config.failBranch,
          message: `节点 ${node.data.label} 执行失败，转到失败分支`,
        };

      case ErrorHandleTypeEnum.DefaultValue:
        console.log("[ErrorHandler] 使用默认值", {
          nodeId: node.id,
          defaultValue: config.defaultValue,
        });
        return {
          action: "default",
          output: config.defaultValue,
          message: `节点 ${node.data.label} 执行失败，使用默认值`,
        };

      default:
        console.error("[ErrorHandler] 未知错误处理策略", {
          strategy: config.strategy,
        });
        return {
          action: "terminate",
          message: `未知错误处理策略: ${config.strategy}`,
        };
    }
  }

  /**
   * 重试执行
   * 使用指数退避策略
   * @param fn 要执行的函数
   * @param config 重试配置
   * @returns 执行结果
   */
  static async retryExecution<T>(
    fn: () => Promise<T>,
    config: RetryConfig,
  ): Promise<T> {
    if (!config.enabled) {
      console.log("[ErrorHandler] 重试未启用，直接执行");
      return await fn();
    }

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= config.max_retries; attempt++) {
      try {
        console.log("[ErrorHandler] 执行尝试", {
          attempt: attempt + 1,
          maxRetries: config.max_retries + 1,
        });

        return await fn();
      } catch (error: any) {
        lastError = error;

        console.error("[ErrorHandler] 执行失败", {
          attempt: attempt + 1,
          error: error.message,
          errorCode: error.code,
        });

        // 检查是否应该重试此错误
        if (config.retry_on_errors && config.retry_on_errors.length > 0) {
          const shouldRetry = config.retry_on_errors.includes(error.code);
          if (!shouldRetry) {
            console.log("[ErrorHandler] 错误不在重试列表中，停止重试", {
              errorCode: error.code,
              retryOnErrors: config.retry_on_errors,
            });
            throw error;
          }
        }

        // 如果还有重试次数，等待后重试
        if (attempt < config.max_retries) {
          // 指数退避：delay = base_interval * 2^attempt
          const delay = config.retry_interval * Math.pow(2, attempt);

          console.log("[ErrorHandler] 等待后重试", {
            attempt: attempt + 1,
            maxRetries: config.max_retries,
            delay: `${delay}ms`,
          });

          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    // 所有重试都失败了
    console.error("[ErrorHandler] 所有重试都失败", {
      totalAttempts: config.max_retries + 1,
      lastError: lastError?.message,
    });

    throw lastError;
  }

  /**
   * 包装函数以支持错误处理和重试
   * @param fn 要执行的函数
   * @param node 节点
   * @param config 错误处理配置
   * @returns 包装后的函数
   */
  static wrapWithErrorHandling<T>(
    fn: () => Promise<T>,
    node: WorkflowNode,
    config: ErrorHandlingConfig,
  ): () => Promise<T | ErrorHandlingResult> {
    return async () => {
      try {
        // 如果配置了重试，使用重试执行
        if (config.retryConfig?.enabled) {
          return await ErrorHandler.retryExecution(fn, config.retryConfig);
        } else {
          return await fn();
        }
      } catch (error: any) {
        // 处理错误
        const result = await ErrorHandler.handleNodeError(node, error, config);

        // 根据处理结果决定是否抛出错误
        if (result.action === "terminate") {
          throw error;
        }

        return result;
      }
    };
  }

  /**
   * 格式化错误消息
   * @param error 错误对象
   * @returns 格式化的错误消息
   */
  static formatError(error: Error): string {
    const errorInfo: any = {
      message: error.message,
      name: error.name,
    };

    // 如果有错误代码，添加到信息中
    if ((error as any).code) {
      errorInfo.code = (error as any).code;
    }

    // 如果有堆栈信息，添加到信息中（仅开发环境）
    if (import.meta.env.DEV && error.stack) {
      errorInfo.stack = error.stack;
    }

    return JSON.stringify(errorInfo, null, 2);
  }

  /**
   * 创建错误对象
   * @param message 错误消息
   * @param code 错误代码
   * @returns 错误对象
   */
  static createError(message: string, code?: string): Error {
    const error = new Error(message);
    if (code) {
      (error as any).code = code;
    }
    return error;
  }

  /**
   * 判断是否为可重试错误
   * @param error 错误对象
   * @returns 是否可重试
   */
  static isRetryableError(error: Error): boolean {
    const retryableErrorCodes = [
      "ETIMEDOUT",
      "ECONNRESET",
      "ECONNREFUSED",
      "ENOTFOUND",
      "NETWORK_ERROR",
      "TIMEOUT",
      "SERVICE_UNAVAILABLE",
    ];

    const errorCode = (error as any).code;
    return errorCode && retryableErrorCodes.includes(errorCode);
  }

  /**
   * 获取默认重试配置
   * @returns 默认重试配置
   */
  static getDefaultRetryConfig(): RetryConfig {
    return {
      enabled: true,
      max_retries: 3,
      retry_interval: 1000, // 1秒
      retry_on_errors: [
        "ETIMEDOUT",
        "ECONNRESET",
        "ECONNREFUSED",
        "NETWORK_ERROR",
        "TIMEOUT",
      ],
    };
  }

  /**
   * 获取默认错误处理配置
   * @returns 默认错误处理配置
   */
  static getDefaultErrorHandlingConfig(): ErrorHandlingConfig {
    return {
      strategy: ErrorHandleTypeEnum.Terminated,
      retryConfig: ErrorHandler.getDefaultRetryConfig(),
    };
  }
}
