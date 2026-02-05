/**
 * LLM 结果处理器
 * 使用 LLM 对搜索结果进行二次加工，生成更人性化的输出
 */

import { ChatOpenAI } from "@langchain/openai";
import { config, logger } from "../config";

// 初始化 LLM
const llm = new ChatOpenAI({
  model: config.DASHSCOPE_MODEL,
  temperature: 0.7,
  apiKey: config.DASHSCOPE_API_KEY,
  configuration: {
    baseURL: config.DASHSCOPE_BASE_URL,
    timeout: 60000,
  },
});

export interface SearchResult {
  chunkId: string;
  documentId: string;
  content: string;
  score: number;
  metadata?: {
    filename?: string;
    chunkIndex?: number;
    [key: string]: any;
  };
}

export interface ProcessedResult {
  summary: string;
  keyPoints: string[];
  sources: Array<{
    filename: string;
    relevance: string;
  }>;
  answer: string;
}

/**
 * 使用 LLM 处理搜索结果
 * @param query 用户查询
 * @param results 搜索结果列表
 * @returns 处理后的结果
 */
export async function processSearchResults(
  query: string,
  results: SearchResult[]
): Promise<ProcessedResult> {
  try {
    logger.info("开始 LLM 处理搜索结果", {
      query,
      resultCount: results.length,
    });

    // 构建上下文
    const context = results
      .map((result, index) => {
        const filename = result.metadata?.filename || "未知文件";
        return `[文档${index + 1}: ${filename}]\n${result.content}\n`;
      })
      .join("\n---\n\n");

    // 构建提示词
    const prompt = `你是一个专业的知识助手。用户提出了以下问题：

"${query}"

我已经从知识库中检索到以下相关内容：

${context}

请基于以上内容，完成以下任务：

1. 用简洁的语言总结这些内容（2-3句话）
2. 提取3-5个关键要点
3. 列出主要信息来源及其相关性
4. 用通俗易懂的方式回答用户的问题

请以 JSON 格式返回结果，格式如下：
{
  "summary": "简洁的总结",
  "keyPoints": ["要点1", "要点2", "要点3"],
  "sources": [
    {"filename": "文件名", "relevance": "相关性描述"}
  ],
  "answer": "详细的回答"
}

注意：
- 回答要准确、客观，基于检索到的内容
- 如果内容不足以回答问题，请明确说明
- 使用中文回答
- 保持专业但友好的语气`;

    const startTime = Date.now();
    const response = await llm.invoke(prompt);
    const duration = Date.now() - startTime;

    logger.info("LLM 处理完成", { duration });

    // 解析响应
    const content = response.content as string;
    
    // 尝试提取 JSON
    let jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      // 如果没有找到 JSON，尝试构建基本结构
      return {
        summary: "已为您整理相关信息",
        keyPoints: results.slice(0, 3).map((r) => r.content.slice(0, 100)),
        sources: results.map((r) => ({
          filename: r.metadata?.filename || "未知文件",
          relevance: `相似度 ${(r.score * 100).toFixed(1)}%`,
        })),
        answer: content,
      };
    }

    const parsed = JSON.parse(jsonMatch[0]);
    return parsed as ProcessedResult;
  } catch (error: any) {
    logger.error("LLM 处理失败", { error: error.message });
    
    // 返回降级结果
    return {
      summary: "搜索完成，为您找到相关内容",
      keyPoints: results.slice(0, 3).map((r) => r.content.slice(0, 100) + "..."),
      sources: results.map((r) => ({
        filename: r.metadata?.filename || "未知文件",
        relevance: `相似度 ${(r.score * 100).toFixed(1)}%`,
      })),
      answer: `找到 ${results.length} 条相关结果。由于处理出错，请查看下方的原始搜索结果。`,
    };
  }
}

/**
 * 流式处理搜索结果
 * @param query 用户查询
 * @param results 搜索结果列表
 * @yields 处理进度事件
 */
export async function* streamProcessSearchResults(
  query: string,
  results: SearchResult[]
): AsyncGenerator<{ type: string; data: any }> {
  try {
    yield {
      type: "llm-start",
      data: {
        message: "开始 LLM 处理",
        timestamp: new Date().toISOString(),
      },
    };

    const processed = await processSearchResults(query, results);

    yield {
      type: "llm-complete",
      data: {
        processed,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (error: any) {
    yield {
      type: "llm-error",
      data: {
        error: error.message,
        timestamp: new Date().toISOString(),
      },
    };
  }
}
