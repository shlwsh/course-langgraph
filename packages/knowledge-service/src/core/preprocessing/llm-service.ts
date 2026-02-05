/**
 * LLM 服务
 * 用于查询扩展和改写
 * 复用主系统的 LLM 配置（DashScope）
 */

import { ChatOpenAI } from "@langchain/openai";
import { config } from "../../config";

/**
 * LLM 服务类
 */
export class LLMService {
  private model: ChatOpenAI | null = null;
  private initialized: boolean = false;
  private available: boolean = false;

  constructor() {
    // 检查是否配置了 API 密钥
    const apiKey = process.env.DASHSCOPE_API_KEY || config.DASHSCOPE_API_KEY;

    console.log("[LLM服务] 初始化检查:", {
      hasEnvKey: !!process.env.DASHSCOPE_API_KEY,
      hasConfigKey: !!config.DASHSCOPE_API_KEY,
      keyPreview: apiKey ? `${apiKey.substring(0, 10)}...` : "未配置",
    });

    if (!apiKey || apiKey === "your_api_key_here") {
      console.warn("[LLM服务] 未配置 DASHSCOPE_API_KEY，查询扩展功能将被禁用");
      this.available = false;
      return;
    }

    try {
      // 复用主系统的 DashScope 配置
      this.model = new ChatOpenAI({
        openAIApiKey: apiKey,
        configuration: {
          baseURL:
            process.env.DASHSCOPE_BASE_URL ||
            config.DASHSCOPE_BASE_URL ||
            "https://dashscope.aliyuncs.com/compatible-mode/v1",
        },
        modelName:
          process.env.DASHSCOPE_MODEL ||
          config.DASHSCOPE_MODEL ||
          "deepseek-v3",
        temperature: 0.3,
        maxTokens: 200,
      });
      this.available = true;
      console.log("[LLM服务] 初始化成功，查询扩展功能已启用");
    } catch (error: any) {
      console.error("[LLM服务] 初始化失败:", error.message);
      this.available = false;
    }
  }

  /**
   * 初始化
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
  }

  /**
   * 调用 LLM
   */
  async call(prompt: string, maxTokens: number = 200): Promise<string> {
    if (!this.available || !this.model) {
      throw new Error("LLM 服务不可用：未配置 API 密钥");
    }

    try {
      const response = await this.model.invoke(prompt, {
        maxTokens: maxTokens,
      });

      return typeof response.content === "string"
        ? response.content.trim()
        : String(response.content).trim();
    } catch (error: any) {
      console.error("[LLM服务] 调用失败:", error.message);
      throw new Error(`LLM 调用失败: ${error.message}`);
    }
  }

  /**
   * 生成查询扩展
   */
  async generateExpansions(
    query: string,
    count: number = 3,
  ): Promise<string[]> {
    if (!this.available) {
      console.warn("[LLM服务] 服务不可用，跳过查询扩展");
      return [];
    }

    const prompt = `请为以下查询生成 ${count} 个语义相关的变体查询。
要求：
1. 保持原查询的核心意图
2. 使用同义词或相关表达
3. 包含更正式和更口语化的表达
4. 每个变体一行，不要编号

原查询：${query}

变体查询：`;

    try {
      const response = await this.call(prompt, 150);
      return this.parseExpansions(response, count);
    } catch (error) {
      console.error("[LLM服务] 生成扩展失败:", error);
      return [];
    }
  }

  /**
   * 改写查询
   */
  async rewriteQuery(
    query: string,
    intent: string = "general",
  ): Promise<string> {
    if (!this.available) {
      console.warn("[LLM服务] 服务不可用，返回原查询");
      return query;
    }

    const prompt = `请将以下用户查询改写为更精确、更适合搜索的表达。

查询意图：${intent}
原查询：${query}

要求：
1. 保持原查询的核心意图
2. 使用更正式、更精确的表达
3. 优化关键词选择
4. 只返回改写后的查询，不要解释

改写后的查询：`;

    try {
      const response = await this.call(prompt, 100);
      // 提取第一行作为改写结果
      const lines = response.split("\n").filter((line) => line.trim());
      return lines[0] || query;
    } catch (error) {
      console.error("[LLM服务] 改写查询失败:", error);
      return query;
    }
  }

  /**
   * 识别查询意图
   */
  async identifyIntent(query: string): Promise<string> {
    if (!this.available) {
      return "other";
    }

    const prompt = `请识别以下查询的意图类型。

查询：${query}

意图类型（只返回一个）：
- factual: 事实查询
- definition: 定义查询
- howto: 操作查询
- comparison: 比较查询
- opinion: 观点查询
- other: 其他

意图类型：`;

    try {
      const response = await this.call(prompt, 50);
      const intent = response.toLowerCase().trim();

      const validIntents = [
        "factual",
        "definition",
        "howto",
        "comparison",
        "opinion",
        "other",
      ];
      return validIntents.includes(intent) ? intent : "other";
    } catch (error) {
      console.error("[LLM服务] 识别意图失败:", error);
      return "other";
    }
  }

  /**
   * 解析扩展结果
   */
  private parseExpansions(response: string, maxCount: number): string[] {
    const lines = response
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .filter((line) => !line.startsWith("#") && !line.startsWith("//"))
      .map((line) => line.replace(/^\d+[\.\)]\s*/, "")) // 移除编号
      .map((line) => line.replace(/^[-*]\s*/, "")) // 移除列表符号
      .filter((line) => line.length > 2);

    return lines.slice(0, maxCount);
  }

  /**
   * 批量调用（用于优化性能）
   */
  async batchCall(prompts: string[]): Promise<string[]> {
    // 简单实现：串行调用
    // 可以优化为真正的批量调用
    const results: string[] = [];

    for (const prompt of prompts) {
      try {
        const result = await this.call(prompt);
        results.push(result);
      } catch (error) {
        results.push("");
      }
    }

    return results;
  }

  /**
   * 检查 LLM 是否可用
   */
  async isAvailable(): Promise<boolean> {
    try {
      await this.call("test", 10);
      return true;
    } catch (error) {
      return false;
    }
  }
}

// 导出单例
let llmServiceInstance: LLMService | null = null;

export function getLLMService(): LLMService {
  if (!llmServiceInstance) {
    llmServiceInstance = new LLMService();
  }
  return llmServiceInstance;
}
