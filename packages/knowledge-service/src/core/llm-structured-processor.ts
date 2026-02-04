/**
 * LLM 结构化处理器
 * 使用 LLM 将 OCR 原始文本转换为结构化的 Markdown 格式
 */

import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { getKnowledgeLogger } from "./utils/knowledge-logger";

export interface PageInfo {
  pageNumber: number;
  content: string;
  contentHash: string;
}

export interface StructurizeOptions {
  model?: string;
  timeout?: number;
  enableFallback?: boolean;
}

export interface StructurizedResult {
  markdown: string;
  metadata: {
    titleCount: number;
    paragraphCount: number;
    listCount: number;
    tableCount: number;
    pageReferences: Map<number, number[]>; // 页码 -> 行号列表
  };
  processingTime: number;
}

/**
 * LLM 结构化处理器类
 */
export class LLMStructuredProcessor {
  private llm: ChatOpenAI;
  private logger = getKnowledgeLogger();
  private timeout: number;
  private enableFallback: boolean;

  constructor(options: StructurizeOptions = {}) {
    // 从环境变量读取配置
    const apiKey = process.env.DASHSCOPE_API_KEY || process.env.OPENAI_API_KEY || "";
    const baseURL = process.env.DASHSCOPE_BASE_URL || "https://dashscope.aliyuncs.com/compatible-mode/v1";
    const model = options.model || process.env.DASHSCOPE_MODEL || "deepseek-v3";

    this.timeout = options.timeout || 90000; // 90 秒超时
    this.enableFallback = options.enableFallback !== false;

    this.llm = new ChatOpenAI({
      model,
      temperature: 0.3, // 较低的温度以获得更一致的结构化输出
      apiKey,
      configuration: {
        baseURL,
        timeout: this.timeout,
      },
    });

    this.logger.info("LLM 结构化处理器已初始化", {
      model,
      timeout: this.timeout,
      enableFallback: this.enableFallback,
    });
  }

  /**
   * 结构化处理文档
   */
  async structurize(
    rawText: string,
    pageInfo: PageInfo[],
    options?: StructurizeOptions,
  ): Promise<StructurizedResult> {
    const startTime = Date.now();
    this.logger.info("开始 LLM 结构化处理", {
      textLength: rawText.length,
      pageCount: pageInfo.length,
    });

    try {
      // 使用 AbortController 实现超时控制
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      try {
        const markdown = await this.callLLM(rawText, pageInfo, controller.signal);
        clearTimeout(timeoutId);

        // 提取元数据
        const metadata = this.extractMetadata(markdown);

        const processingTime = Date.now() - startTime;
        this.logger.info("LLM 结构化处理完成", {
          processingTime,
          markdownLength: markdown.length,
          ...metadata,
        });

        return {
          markdown,
          metadata,
          processingTime,
        };
      } catch (error: any) {
        clearTimeout(timeoutId);

        if (error.name === "AbortError" || error.message?.includes("timeout")) {
          this.logger.warn("LLM 结构化处理超时", {
            timeout: this.timeout,
            textLength: rawText.length,
          });

          if (this.enableFallback) {
            this.logger.info("降级为基础文本分段处理");
            return this.fallbackStructurize(rawText, pageInfo);
          }
        }

        throw error;
      }
    } catch (error: any) {
      this.logger.error("LLM 结构化处理失败", {
        error: error.message,
        stack: error.stack,
      });

      if (this.enableFallback) {
        this.logger.info("降级为基础文本分段处理");
        return this.fallbackStructurize(rawText, pageInfo);
      }

      throw error;
    }
  }

  /**
   * 调用 LLM 进行结构化处理
   */
  private async callLLM(
    rawText: string,
    pageInfo: PageInfo[],
    signal?: AbortSignal,
  ): Promise<string> {
    const systemPrompt = this.buildSystemPrompt();
    const userPrompt = this.buildUserPrompt(rawText, pageInfo);

    this.logger.debug("调用 LLM", {
      systemPromptLength: systemPrompt.length,
      userPromptLength: userPrompt.length,
    });

    const response = await this.llm.invoke(
      [new SystemMessage(systemPrompt), new HumanMessage(userPrompt)],
      { signal },
    );

    return response.content as string;
  }

  /**
   * 构建系统提示词
   */
  private buildSystemPrompt(): string {
    return `你是一个文档结构化专家。你的任务是将 OCR 提取的原始文本转换为结构化的 Markdown 格式。

要求：
1. 识别并标记标题层级（使用 # ## ### 等，最多到 H6）
2. 保留段落结构，段落之间用空行分隔
3. 识别列表（有序列表使用 1. 2. 3.，无序列表使用 - 或 *）
4. 识别表格并使用 Markdown 表格语法（| 列1 | 列2 | 列3 |）
5. 识别代码块并使用 \`\`\` 包裹
6. 在每个段落、列表项或表格末尾添加页面引用标记 [page:N]，其中 N 是页码
7. 保持原文语义不变，不要添加或删除内容
8. 如果无法确定结构，保持原文格式并添加页面引用

注意事项：
- 标题通常是较短的文本，可能加粗或字号较大
- 列表项通常以数字、字母或符号开头
- 表格通常有明显的行列结构
- 代码块通常有特殊的缩进或格式
- 页面引用标记应该放在内容的末尾，格式为 [page:N]

输出格式：
- 直接输出 Markdown 文本，不要添加任何解释或说明
- 不要使用 \`\`\`markdown 代码块包裹输出`;
  }

  /**
   * 构建用户提示词
   */
  private buildUserPrompt(rawText: string, pageInfo: PageInfo[]): string {
    // 构建页面信息摘要
    const pageInfoSummary = pageInfo
      .map((p) => `第 ${p.pageNumber} 页: ${p.content.substring(0, 100)}...`)
      .join("\n");

    return `请将以下 OCR 提取的原始文本转换为结构化的 Markdown 格式。

页面信息：
${pageInfoSummary}

原始文本：
${rawText}

请输出结构化的 Markdown 文本：`;
  }

  /**
   * 提取元数据
   */
  private extractMetadata(markdown: string): {
    titleCount: number;
    paragraphCount: number;
    listCount: number;
    tableCount: number;
    pageReferences: Map<number, number[]>;
  } {
    const lines = markdown.split("\n");
    let titleCount = 0;
    let paragraphCount = 0;
    let listCount = 0;
    let tableCount = 0;
    const pageReferences = new Map<number, number[]>();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // 统计标题
      if (line.match(/^#{1,6}\s+/)) {
        titleCount++;
      }

      // 统计列表
      if (line.match(/^[-*+]\s+/) || line.match(/^\d+\.\s+/)) {
        listCount++;
      }

      // 统计表格
      if (line.match(/^\|.*\|$/)) {
        tableCount++;
      }

      // 统计段落（非空行且不是特殊格式）
      if (
        line.length > 0 &&
        !line.match(/^#{1,6}\s+/) &&
        !line.match(/^[-*+]\s+/) &&
        !line.match(/^\d+\.\s+/) &&
        !line.match(/^\|.*\|$/) &&
        !line.match(/^```/)
      ) {
        paragraphCount++;
      }

      // 提取页面引用
      const pageRefMatch = line.match(/\[page:(\d+)\]/g);
      if (pageRefMatch) {
        pageRefMatch.forEach((ref) => {
          const pageNum = parseInt(ref.match(/\d+/)![0]);
          if (!pageReferences.has(pageNum)) {
            pageReferences.set(pageNum, []);
          }
          pageReferences.get(pageNum)!.push(i + 1);
        });
      }
    }

    return {
      titleCount,
      paragraphCount,
      listCount,
      tableCount: Math.floor(tableCount / 2), // 表格至少有两行（标题行和分隔行）
      pageReferences,
    };
  }

  /**
   * 降级策略：基础文本分段处理
   */
  private fallbackStructurize(
    rawText: string,
    pageInfo: PageInfo[],
  ): StructurizedResult {
    const startTime = Date.now();
    this.logger.info("使用降级策略进行基础文本分段");

    const lines = rawText.split("\n");
    const markdownLines: string[] = [];
    let currentPage = 1;

    // 简单的标题识别：短行（< 50 字符）且不以标点结尾
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      if (line.length === 0) {
        markdownLines.push("");
        continue;
      }

      // 简单的标题识别
      if (
        line.length < 50 &&
        !line.match(/[。！？,.!?]$/) &&
        line.length > 5
      ) {
        markdownLines.push(`## ${line} [page:${currentPage}]`);
      } else {
        // 普通段落
        markdownLines.push(`${line} [page:${currentPage}]`);
      }

      // 更新当前页码（简单估算）
      const pageIndex = Math.floor((i / lines.length) * pageInfo.length);
      if (pageIndex < pageInfo.length) {
        currentPage = pageInfo[pageIndex].pageNumber;
      }
    }

    const markdown = markdownLines.join("\n");
    const metadata = this.extractMetadata(markdown);
    const processingTime = Date.now() - startTime;

    this.logger.info("降级处理完成", {
      processingTime,
      markdownLength: markdown.length,
    });

    return {
      markdown,
      metadata,
      processingTime,
    };
  }
}

/**
 * 创建 LLM 结构化处理器实例
 */
export function createLLMStructuredProcessor(
  options?: StructurizeOptions,
): LLMStructuredProcessor {
  return new LLMStructuredProcessor(options);
}
