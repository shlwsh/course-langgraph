/**
 * LLM 调用工具函数
 * 提供统一的大语言模型调用接口
 */

import { config, logger } from "../config/index";

/**
 * LLM 消息接口
 */
export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * LLM 调用选项
 */
export interface LLMCallOptions {
  messages: LLMMessage[];
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

/**
 * LLM 响应接口
 */
export interface LLMResponse {
  content: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/**
 * 调用 LLM
 * @param options 调用选项
 * @returns LLM 响应
 */
export async function callLLM(options: LLMCallOptions): Promise<LLMResponse> {
  const {
    messages,
    temperature = config.LLM_TEMPERATURE,
    maxTokens = 2000,
    model = config.DASHSCOPE_MODEL,
  } = options;

  logger.debug("调用 LLM", {
    model,
    temperature,
    maxTokens,
    messagesCount: messages.length,
  });

  try {
    const response = await fetch(
      `${config.DASHSCOPE_BASE_URL}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.DASHSCOPE_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
        }),
        signal: AbortSignal.timeout(config.REQUEST_TIMEOUT),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("LLM 调用失败", {
        status: response.status,
        error: errorText,
      });
      throw new Error(`LLM 调用失败: ${response.status} ${errorText}`);
    }

    const data = await response.json();

    logger.debug("LLM 响应成功", {
      model: data.model,
      usage: data.usage,
    });

    return {
      content: data.choices[0]?.message?.content || "",
      model: data.model,
      usage: data.usage
        ? {
            promptTokens: data.usage.prompt_tokens,
            completionTokens: data.usage.completion_tokens,
            totalTokens: data.usage.total_tokens,
          }
        : undefined,
    };
  } catch (error: any) {
    logger.error("LLM 调用异常", {
      error: error.message,
      model,
    });
    throw new Error(`LLM 调用异常: ${error.message}`);
  }
}
