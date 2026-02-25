/**
 * AI 服务 API 路由
 * 提供 AI 相关的辅助功能
 */

import { Hono } from "hono";
import { logger } from "../config/index";
import { callLLM } from "../utils/llm";

const ai = new Hono();

/**
 * POST /ai/convert-to-json - 将自然语言转换为 JSON 参数
 * 请求体：
 * - naturalLanguage: 自然语言描述（字符串）
 * - skillId: 技能 ID（可选）
 * - paramSchema: 参数 Schema（可选）
 *
 * 返回：
 * - params: 转换后的 JSON 参数对象
 */
ai.post("/convert-to-json", async (c) => {
  try {
    const body = await c.req.json();
    const { naturalLanguage, skillId, paramSchema } = body;

    logger.info("开始自然语言转换", {
      skillId,
      hasSchema: !!paramSchema,
      inputLength: naturalLanguage?.length || 0,
    });

    // 验证输入
    if (!naturalLanguage || typeof naturalLanguage !== "string") {
      return c.json(
        {
          status: "error",
          message: "缺少必需字段: naturalLanguage",
        },
        400,
      );
    }

    // 构建提示词
    let systemPrompt = `你是一个参数转换助手。你的任务是将用户的自然语言描述转换为结构化的 JSON 参数。

规则：
1. 仔细理解用户的意图
2. 提取关键信息并映射到参数字段
3. 只返回 JSON 对象，不要包含任何解释
4. 如果信息不足，使用合理的默认值
5. 确保返回的 JSON 格式正确`;

    if (paramSchema) {
      systemPrompt += `\n\n参数 Schema：\n${JSON.stringify(paramSchema, null, 2)}`;
    }

    const userPrompt = `请将以下自然语言描述转换为 JSON 参数：

${naturalLanguage}

只返回 JSON 对象，不要包含任何其他内容。`;

    logger.debug("调用 LLM 进行转换", {
      systemPromptLength: systemPrompt.length,
      userPromptLength: userPrompt.length,
    });

    // 调用 LLM
    const response = await callLLM({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.3, // 使用较低的温度以获得更确定的结果
      maxTokens: 1000,
    });

    logger.debug("LLM 响应", {
      contentLength: response.content?.length || 0,
    });

    // 解析 JSON
    let params: any;
    try {
      // 尝试提取 JSON（可能包含在代码块中）
      let jsonStr = response.content.trim();

      // 移除可能的 markdown 代码块标记
      if (jsonStr.startsWith("```json")) {
        jsonStr = jsonStr.substring(7);
      } else if (jsonStr.startsWith("```")) {
        jsonStr = jsonStr.substring(3);
      }

      if (jsonStr.endsWith("```")) {
        jsonStr = jsonStr.substring(0, jsonStr.length - 3);
      }

      jsonStr = jsonStr.trim();

      params = JSON.parse(jsonStr);

      logger.info("自然语言转换成功", {
        skillId,
        paramsKeys: Object.keys(params),
      });
    } catch (parseError: any) {
      logger.error("解析 JSON 失败", {
        error: parseError.message,
        content: response.content,
      });
      throw new Error(`无法解析 LLM 返回的 JSON: ${parseError.message}`);
    }

    return c.json({
      status: "success",
      data: {
        params,
        rawResponse: response.content,
      },
    });
  } catch (error: any) {
    logger.error("自然语言转换失败", {
      error: error.message,
      stack: error.stack,
    });
    return c.json(
      {
        status: "error",
        message: "自然语言转换失败",
        error: error.message,
      },
      500,
    );
  }
});

/**
 * POST /ai/generate-code - 根据描述生成工作流节点代码
 * 请求体：
 * - nodeType: 节点类型（transform / script）
 * - description: 功能描述
 * - language: 代码语言（javascript / typescript，默认 javascript）
 * - inputSchema: 入参说明（可选）
 */
ai.post("/generate-code", async (c) => {
  try {
    const body = await c.req.json();
    const {
      nodeType,
      description,
      language = "javascript",
      inputSchema,
    } = body;

    if (!description || typeof description !== "string") {
      return c.json(
        { status: "error", message: "缺少必需字段: description" },
        400,
      );
    }

    logger.info("开始生成工作流节点代码", {
      nodeType,
      language,
      descriptionLength: description.length,
    });

    // 根据节点类型构造提示词
    let systemPrompt = `你是一个专业的 JavaScript/TypeScript 工作流节点代码生成助手。
你生成的代码将在工作流引擎中执行，上下文变量如下：
- input: 节点的输入数据（由上游节点传入）
- 使用 return 返回结果，结果将传递给下游节点

代码规范：
1. 只写函数体内的代码，不需要函数声明
2. 通过 input 访问入参字段（如 input.name, input.items）
3. 必须使用 return 返回处理结果对象
4. 使用简洁、可读的代码风格
5. 添加必要的注释说明关键步骤
6. 只返回纯代码，不要包含 markdown 代码块标记`;

    if (nodeType === "transform") {
      systemPrompt += `\n\n当前节点类型: 数据转换节点
该节点用于对数据进行映射、过滤、归约等转换操作。
示例代码结构:
// 对 input.items 数组进行映射
const result = (input.items || []).map(item => ({
  ...item,
  processed: true
}));
return { items: result, count: result.length };`;
    } else if (nodeType === "script") {
      systemPrompt += `\n\n当前节点类型: 脚本执行节点
该节点用于执行自定义业务逻辑脚本。
示例代码结构:
// 处理 input 入参
const { name, value } = input;
const processed = value * 2;
return { name, original: value, processed };`;
    }

    if (inputSchema) {
      systemPrompt += `\n\n入参字段说明:\n${inputSchema}`;
    }

    const userPrompt = `请根据以下需求生成 ${language === "typescript" ? "TypeScript" : "JavaScript"} 代码：\n\n${description}\n\n直接返回可执行的代码，不要包含任何解释或 markdown 标记。`;

    const response = await callLLM({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.4,
      maxTokens: 1500,
    });

    // 清理代码块标记
    let code = response.content.trim();
    const codeBlockMatch = code.match(
      /^```(?:javascript|typescript|js|ts)?\n?([\s\S]*?)\n?```$/,
    );
    if (codeBlockMatch) {
      code = codeBlockMatch[1].trim();
    }

    logger.info("代码生成成功", {
      nodeType,
      language,
      codeLength: code.length,
    });

    return c.json({
      status: "success",
      data: { code, model: response.model, usage: response.usage },
    });
  } catch (error: any) {
    logger.error("代码生成失败", { error: error.message, stack: error.stack });
    return c.json(
      { status: "error", message: "代码生成失败", error: error.message },
      500,
    );
  }
});

export { ai };
