import { AIMessage, HumanMessage } from "@langchain/core/messages";
import * as fs from "fs";
import { Hono, type Context } from "hono";
import { serveStatic } from "hono/bun";
import { cors } from "hono/cors";
import { stream } from "hono/streaming";
import * as path from "path";
import { graph, invokeWithTracing } from "./agents/graph";
import { runHealthCheck } from "./config/health-check";
import { config, logger } from "./config/index";
import { runMigrations } from "./config/migration";
import { initializeVersionConfig } from "./config/version";
import { monitor } from "./monitor";
import {
    generateSessionId,
    getSessionMessages,
    getSessionStats,
    setSessionMessages,
} from "./session";
import {
    distributedLock,
    startLockCleanupTask,
} from "./utils/distributed-lock-example";
import {
    getShutdownManager,
    initializeShutdownManager,
} from "./utils/graceful-shutdown";
import { getLocalISOTime } from "./utils/helpers";
import { validateAllTools } from "./utils/tool-validator";
import { versionApi } from "./version/version-api";

const app = new Hono();

// 1. 配置跨域
app.use("*", cors());

// 2. 静态资源托管
app.use("/assets/*", serveStatic({ root: "../../packages/web/dist" }));
app.get(
  "/favicon.ico",
  serveStatic({ path: "../../packages/web/dist/favicon.ico" }),
);

// 3. API 路由管理
const api = new Hono().basePath("/api");

// 聊天接口（非流式）
api.post("/chat", async (c: Context) => {
  const startTime = Date.now();
  const shutdownManager = getShutdownManager();

  // 检查是否正在停机
  if (shutdownManager.isShutdown()) {
    logger.warn("服务正在停机，拒绝新请求");
    return c.json(
      {
        status: "error",
        message: "服务正在停机，请稍后重试",
      },
      503,
    );
  }

  // 生成请求 ID
  const requestId = `chat_${Date.now()}_${Math.random().toString(36).substring(7)}`;

  let lockToken: string | null = null;
  let thread_id: string = "";
  let statusCode = 200;

  try {
    // 注册请求
    shutdownManager.registerRequest(requestId);

    const body = await c.req.json();
    let { message, sessionId, threadId } = body;

    // 使用 threadId 作为主要标识符，sessionId 作为备选
    thread_id = threadId || sessionId || generateSessionId();

    if (!message) {
      statusCode = 400;
      return c.json({ status: "error", message: "消息内容不能为空" }, 400);
    }

    logger.info("收到用户消息", { message, thread_id, requestId });

    // 1. 获取分布式锁（验证需求 7.1）
    lockToken = await distributedLock.acquire(thread_id, 5000);

    if (!lockToken) {
      // 锁获取失败，返回 503 状态码（验证需求 7.2）
      logger.warn("获取分布式锁失败，会话正在被其他节点处理", { thread_id });
      statusCode = 503;
      return c.json(
        {
          status: "error",
          message: "会话正在被其他节点处理，请稍后重试",
        },
        503,
      );
    }

    logger.debug("成功获取分布式锁", { thread_id, lockToken });

    // 2. 处理请求
    // 使用 LangGraph Checkpointer，不再需要手动管理历史消息
    const newMessage = new HumanMessage(message);

    const result = await invokeWithTracing([newMessage], {
      configurable: { thread_id },
    });

    const lastMessage = result.messages[result.messages.length - 1];
    const reply = lastMessage.content.toString();

    logger.info("Agent 回复完成", {
      replyLength: reply.length,
      thread_id,
      requestId,
    });
    statusCode = 200;
    return c.json({
      status: "success",
      data: {
        reply,
        sessionId: thread_id, // 保持向后兼容
        threadId: thread_id,
      },
    });
  } catch (error: any) {
    logger.error("API 处理出错", {
      error: error.message,
      thread_id,
      requestId,
    });
    statusCode = 500;
    return c.json({ status: "error", message: "服务器内部错误" }, 500);
  } finally {
    // 3. 释放锁（验证需求 7.3）
    if (lockToken && thread_id) {
      await distributedLock.release(thread_id, lockToken);
      logger.debug("已释放分布式锁", { thread_id, lockToken });
    }

    // 注销请求
    shutdownManager.unregisterRequest(requestId);

    // 4. 记录请求指标（验证需求 12.2）
    const durationSeconds = (Date.now() - startTime) / 1000;
    const { recordRequest } = await import("./utils/metrics");
    recordRequest("POST", "/api/chat", statusCode, durationSeconds);
  }
});

// 聊天接口（流式）
api.post("/chat/stream", async (c: Context) => {
  const startTime = Date.now();
  const shutdownManager = getShutdownManager();

  // 检查是否正在停机
  if (shutdownManager.isShutdown()) {
    logger.warn("服务正在停机，拒绝新请求");
    return c.json(
      {
        status: "error",
        message: "服务正在停机，请稍后重试",
      },
      503,
    );
  }

  // 生成请求 ID
  const requestId = `stream_${Date.now()}_${Math.random().toString(36).substring(7)}`;

  let lockToken: string | null = null;
  let thread_id: string = "";
  let statusCode = 200;

  try {
    // 注册请求
    shutdownManager.registerRequest(requestId);

    const body = await c.req.json();
    let { message, sessionId, threadId } = body;

    // 使用 threadId 作为主要标识符
    thread_id = threadId || sessionId || generateSessionId();

    if (!message) {
      statusCode = 400;
      return c.json({ status: "error", message: "消息内容不能为空" }, 400);
    }

    logger.info("收到用户消息（流式 - V2）", { message, thread_id, requestId });

    // 1. 获取分布式锁（验证需求 7.1）
    lockToken = await distributedLock.acquire(thread_id, 5000);

    if (!lockToken) {
      // 锁获取失败，返回 503 状态码（验证需求 7.2）
      logger.warn("获取分布式锁失败，会话正在被其他节点处理", { thread_id });
      statusCode = 503;
      return c.json(
        {
          status: "error",
          message: "会话正在被其他节点处理，请稍后重试",
        },
        503,
      );
    }

    logger.debug("成功获取分布式锁", { thread_id, lockToken });

    // 2. 处理请求
    // 使用 LangGraph Checkpointer，不再需要手动管理历史消息
    const newMessage = new HumanMessage(message);

    return stream(c, async (streamWriter: any) => {
      try {
        const startTime = Date.now();
        let finalReply = "";

        await streamWriter.writeln(
          `data: ${JSON.stringify({
            type: "session",
            sessionId: thread_id,
            threadId: thread_id,
          })}`,
        );

        const eventStream = await graph.streamEvents(
          { messages: [newMessage] },
          {
            version: "v2",
            configurable: { thread_id },
            metadata: { thread_id, timestamp: getLocalISOTime() },
          },
        );

        for await (const event of eventStream) {
          const eventType = event.event;
          const eventData = event.data;

          // 调试日志
          if (eventType.includes("chat_model")) {
            logger.debug("LLM Event", {
              eventType,
              name: event.name,
              metadata: event.metadata,
              data: eventData,
            });
          }

          if (eventType === "on_chat_model_start") {
            // LLM 调用开始
            const modelName =
              event.metadata?.ls_model_name ||
              eventData.input?.kwargs?.model ||
              "deepseek-v3";

            await streamWriter.writeln(
              `data: ${JSON.stringify({
                type: "llm_call",
                status: "running",
                model: modelName,
                input: eventData.input?.messages || eventData.input,
                timestamp: getLocalISOTime(),
              })}`,
            );
          } else if (eventType === "on_chat_model_stream") {
            if (eventData.chunk?.content) {
              let content = eventData.chunk.content;
              // 过滤掉内部路由标记
              const filtered = content.replace(
                /ROUTE:(log_analyst|tool_executor|end)\n?/g,
                "",
              );
              if (filtered) {
                finalReply += filtered;
                await streamWriter.writeln(
                  `data: ${JSON.stringify({
                    type: "message",
                    role: "assistant",
                    content: filtered,
                    timestamp: getLocalISOTime(),
                  })}`,
                );
              }
            }
          } else if (eventType === "on_chat_model_end") {
            // LLM 调用结束
            const output = eventData.output;
            const responseMetadata =
              output?.response_metadata || output?.additional_kwargs || {};

            const modelName =
              event.metadata?.ls_model_name ||
              responseMetadata.model_name ||
              responseMetadata.model ||
              "deepseek-v3";

            const tokenUsage =
              output?.usage_metadata || responseMetadata.token_usage || {};
            const totalTokens =
              tokenUsage.total_tokens ||
              tokenUsage.input_tokens + tokenUsage.output_tokens ||
              0;

            const promptTokens =
              tokenUsage.input_tokens || tokenUsage.prompt_tokens || 0;
            const completionTokens =
              tokenUsage.output_tokens || tokenUsage.completion_tokens || 0;

            await streamWriter.writeln(
              `data: ${JSON.stringify({
                type: "llm_call",
                status: "completed",
                model: modelName,
                tokens: totalTokens,
                promptTokens: promptTokens,
                completionTokens: completionTokens,
                output: output?.content || output,
                timestamp: getLocalISOTime(),
              })}`,
            );
          } else if (eventType === "on_tool_start") {
            await streamWriter.writeln(
              `data: ${JSON.stringify({
                type: "tool_start",
                name: event.name,
                input: eventData.input,
                timestamp: getLocalISOTime(),
              })}`,
            );
          } else if (eventType === "on_tool_end") {
            const toolDuration =
              Date.now() - (event.metadata?.start_time || Date.now());
            await streamWriter.writeln(
              `data: ${JSON.stringify({
                type: "tool_end",
                name: event.name,
                output: eventData.output,
                duration: toolDuration,
                timestamp: getLocalISOTime(),
              })}`,
            );
          } else if (eventType === "on_custom_event") {
            // Forward custom events (like SQL logs) to frontend
            await streamWriter.writeln(
              `data: ${JSON.stringify({
                type: "custom_event",
                name: event.name,
                data: eventData,
                timestamp: getLocalISOTime(),
              })}`,
            );
          } else if (eventType === "on_chain_end") {
            // 检查节点输出是否包含直接返回的消息（未经过 LLM 流式输出的）
            const output = eventData.output;
            if (output && output.messages && Array.isArray(output.messages)) {
              const lastMsg = output.messages[output.messages.length - 1];
              if (
                lastMsg &&
                (lastMsg._getType?.() === "ai" ||
                  lastMsg.constructor?.name === "AIMessage")
              ) {
                const content = lastMsg.content?.toString() || "";
                // 如果这条消息还没有被流式输出过，则输出它
                if (content && !finalReply.includes(content)) {
                  finalReply += content;
                  await streamWriter.writeln(
                    `data: ${JSON.stringify({
                      type: "message",
                      role: "assistant",
                      content: content,
                      timestamp: getLocalISOTime(),
                    })}`,
                  );
                }
              }
            }
          }
        }

        // 不再需要手动保存到会话，Checkpointer 会自动处理

        const totalDuration = Date.now() - startTime;
        await streamWriter.writeln(
          `data: ${JSON.stringify({
            type: "done",
            totalDuration,
            sessionId: thread_id,
            threadId: thread_id,
          })}`,
        );

        logger.info("流式响应完成 (V2)", {
          totalDuration,
          thread_id,
          requestId,
        });
      } catch (error: any) {
        logger.error("流式处理出错", { error: error.message, requestId });
        statusCode = 500;
        await streamWriter.writeln(
          `data: ${JSON.stringify({ type: "error", message: error.message })}`,
        );
      } finally {
        // 3. 释放锁（验证需求 7.3）
        if (lockToken && thread_id) {
          await distributedLock.release(thread_id, lockToken);
          logger.debug("已释放分布式锁", { thread_id, lockToken });
        }

        // 注销请求
        shutdownManager.unregisterRequest(requestId);

        // 4. 记录请求指标（验证需求 12.2）
        const durationSeconds = (Date.now() - startTime) / 1000;
        const { recordRequest } = await import("./utils/metrics");
        recordRequest("POST", "/api/chat/stream", statusCode, durationSeconds);
      }
    });
  } catch (error: any) {
    logger.error("API 处理出错", {
      error: error.message,
      thread_id,
      requestId,
    });
    statusCode = 500;
    // 如果在 stream 之前出错，也要释放锁和注销请求
    if (lockToken && thread_id) {
      await distributedLock.release(thread_id, lockToken);
      logger.debug("已释放分布式锁（异常情况）", { thread_id, lockToken });
    }
    shutdownManager.unregisterRequest(requestId);

    // 记录请求指标
    const durationSeconds = (Date.now() - startTime) / 1000;
    const { recordRequest } = await import("./utils/metrics");
    recordRequest("POST", "/api/chat/stream", statusCode, durationSeconds);

    return c.json({ status: "error", message: "服务器内部错误" }, 500);
  }
});

// 日志接口
api.get("/logs", async (c: Context) => {
  try {
    const logFilePath = path.join(process.cwd(), "logs", "app.log");
    if (!fs.existsSync(logFilePath))
      return c.json({ status: "error", message: "日志文件不存在" }, 404);
    const content = fs.readFileSync(logFilePath, "utf-8");
    const lines = content.trim().split("\n").slice(-10);
    return c.json({
      status: "success",
      data: { logs: lines, path: logFilePath },
    });
  } catch (error: any) {
    return c.json({ status: "error", message: error.message }, 500);
  }
});

// 会话统计接口
api.get("/sessions", async (c: Context) => {
  return c.json({ status: "success", data: getSessionStats() });
});

// 旧的健康检查接口已迁移到 routes/health.ts
// 新的健康检查接口支持 Kubernetes 探针：
// - GET /api/health/liveness - 存活探针
// - GET /api/health/readiness - 就绪探针
// - GET /api/health - 通用健康检查（向后兼容）

// 获取特定会话详情
api.get("/session/:id", async (c: Context) => {
  const id = c.req.param("id");
  const messages = getSessionMessages(id);
  return c.json({ status: "success", data: { id, messages } });
});

// 导入会话消息
api.post("/session/import", async (c: Context) => {
  try {
    const body = await c.req.json();
    const { sessionId, messages } = body;
    if (!sessionId || !messages) {
      return c.json(
        { status: "error", message: "sessionId 和 messages 不能为空" },
        400,
      );
    }

    // 将简单的消息格式转换为 BaseMessage
    const processedMessages = messages
      .map((m: any) => {
        if (m.type === "human") return new HumanMessage(m.content);
        if (m.type === "ai") return new AIMessage(m.content);
        return null;
      })
      .filter(Boolean);

    setSessionMessages(sessionId, processedMessages);
    return c.json({ status: "success", message: "会话导入成功" });
  } catch (error: any) {
    return c.json({ status: "error", message: error.message }, 500);
  }
});

// 挂载监控路由
api.route("/monitor", monitor);

// 挂载版本管理路由
api.route("/version", versionApi);

// 挂载健康检查路由
import health from "./routes/health";
api.route("/health", health);

// 挂载技能管理路由
import { skills } from "./routes/skills";
api.route("/skills", skills);

// 挂载 AI 服务路由
import { ai } from "./routes/ai";
api.route("/ai", ai);

// 挂载追踪日志路由
import logs from "./routes/logs";
api.route("/logs", logs);

// 挂载指标暴露路由
import metrics from "./routes/metrics";
api.route("/metrics", metrics);

// 挂载会话管理路由
import { sessions } from "./routes/sessions";
api.route("/sessions", sessions);

// 挂载工作流测试路由
import workflowTest from "./routes/workflow-test";
api.route("/workflows", workflowTest);

// 知识库服务代理 - 转发到独立的知识库服务
const KNOWLEDGE_SERVICE_URL =
  process.env.KNOWLEDGE_SERVICE_URL || "http://localhost:8912";

// 代理知识库相关请求到知识库服务
api.all("/datasets/*", async (c: Context) => {
  const path = c.req.path.replace("/api", "");
  const url = `${KNOWLEDGE_SERVICE_URL}/api${path}`;

  try {
    // 获取请求体 - 根据 Content-Type 选择正确的处理方式
    let body: BodyInit | undefined = undefined;
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      const contentType = c.req.header("content-type") || "";

      // 对于 multipart/form-data（文件上传），使用 blob() 保持二进制数据完整性
      if (contentType.includes("multipart/form-data")) {
        body = await c.req.raw.clone().blob();
        logger.debug("代理 FormData 请求", { path, contentType });
      } else {
        // 对于其他类型（JSON、文本等），使用 text()
        body = await c.req.raw.clone().text();
      }
    }

    const response = await fetch(url, {
      method: c.req.method,
      headers: c.req.header(),
      body,
    });

    // 对于 SSE 流式响应，直接返回流
    if (response.headers.get("content-type")?.includes("text/event-stream")) {
      return new Response(response.body, {
        status: response.status,
        headers: response.headers,
      });
    }

    const data = await response.text();
    return new Response(data, {
      status: response.status,
      headers: response.headers,
    });
  } catch (error: any) {
    logger.error("知识库服务代理失败", { error: error.message, url });
    return c.json(
      {
        success: false,
        error: "知识库服务不可用",
      },
      503,
    );
  }
});

api.all("/documents/*", async (c: Context) => {
  const path = c.req.path.replace("/api", "");
  const url = `${KNOWLEDGE_SERVICE_URL}/api${path}`;

  try {
    // 获取请求体 - 根据 Content-Type 选择正确的处理方式
    let body: BodyInit | undefined = undefined;
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      const contentType = c.req.header("content-type") || "";

      // 对于 multipart/form-data（文件上传），使用 blob() 保持二进制数据完整性
      if (contentType.includes("multipart/form-data")) {
        body = await c.req.raw.clone().blob();
        logger.debug("代理 FormData 请求", { path, contentType });
      } else {
        // 对于其他类型（JSON、文本等），使用 text()
        body = await c.req.raw.clone().text();
      }
    }

    const response = await fetch(url, {
      method: c.req.method,
      headers: c.req.header(),
      body,
    });

    const contentType = response.headers.get("content-type");

    // 对于 SSE 流式响应，直接返回流
    if (contentType?.includes("text/event-stream")) {
      return new Response(response.body, {
        status: response.status,
        headers: response.headers,
      });
    }

    // 对于二进制文件（如文件下载），直接返回原始响应
    if (
      contentType?.includes("application/octet-stream") ||
      contentType?.includes("application/pdf") ||
      response.headers.get("content-disposition")?.includes("attachment")
    ) {
      return new Response(response.body, {
        status: response.status,
        headers: response.headers,
      });
    }

    // 对于 JSON 或文本响应，读取为文本
    const data = await response.text();
    return new Response(data, {
      status: response.status,
      headers: response.headers,
    });
  } catch (error: any) {
    logger.error("知识库服务代理失败", { error: error.message, url });
    return c.json(
      {
        success: false,
        error: "知识库服务不可用",
      },
      503,
    );
  }
});

api.all("/search/*", async (c: Context) => {
  const path = c.req.path.replace("/api", "");
  const url = `${KNOWLEDGE_SERVICE_URL}/api${path}`;

  try {
    // 获取请求体 - 根据 Content-Type 选择正确的处理方式
    let body: BodyInit | undefined = undefined;
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      const contentType = c.req.header("content-type") || "";

      // 对于 multipart/form-data（文件上传），使用 blob() 保持二进制数据完整性
      if (contentType.includes("multipart/form-data")) {
        body = await c.req.raw.clone().blob();
        logger.debug("代理 FormData 请求", { path, contentType });
      } else {
        // 对于其他类型（JSON、文本等），使用 text()
        body = await c.req.raw.clone().text();
      }
    }

    const response = await fetch(url, {
      method: c.req.method,
      headers: c.req.header(),
      body,
    });

    // 对于 SSE 流式响应，直接返回
    if (response.headers.get("content-type")?.includes("text/event-stream")) {
      return new Response(response.body, {
        status: response.status,
        headers: response.headers,
      });
    }

    const data = await response.text();
    return new Response(data, {
      status: response.status,
      headers: response.headers,
    });
  } catch (error: any) {
    logger.error("知识库服务代理失败", { error: error.message, url });
    return c.json(
      {
        success: false,
        error: "知识库服务不可用",
      },
      503,
    );
  }
});

api.all("/datasources/*", async (c: Context) => {
  const path = c.req.path.replace("/api", "");
  const url = `${KNOWLEDGE_SERVICE_URL}/api${path}`;

  try {
    // 获取请求体 - 根据 Content-Type 选择正确的处理方式
    let body: BodyInit | undefined = undefined;
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      const contentType = c.req.header("content-type") || "";

      // 对于 multipart/form-data（文件上传），使用 blob() 保持二进制数据完整性
      if (contentType.includes("multipart/form-data")) {
        body = await c.req.raw.clone().blob();
        logger.debug("代理 FormData 请求", { path, contentType });
      } else {
        // 对于其他类型（JSON、文本等），使用 text()
        body = await c.req.raw.clone().text();
      }
    }

    const response = await fetch(url, {
      method: c.req.method,
      headers: c.req.header(),
      body,
    });

    // 对于 SSE 流式响应，直接返回流
    if (response.headers.get("content-type")?.includes("text/event-stream")) {
      return new Response(response.body, {
        status: response.status,
        headers: response.headers,
      });
    }

    const data = await response.text();
    return new Response(data, {
      status: response.status,
      headers: response.headers,
    });
  } catch (error: any) {
    logger.error("知识库服务代理失败", { error: error.message, url });
    return c.json(
      {
        success: false,
        error: "知识库服务不可用",
      },
      503,
    );
  }
});

// 挂载 API
app.route("/", api);

// 监控仪表盘页面 (后端直出)
app.get("/monitor", async (c: Context) => {
  const dashboardPath = path.join(
    import.meta.dir,
    "monitor",
    "views",
    "dashboard.html",
  );
  try {
    const html = fs.readFileSync(dashboardPath, "utf-8");
    return c.html(html);
  } catch {
    return c.text("监控仪表盘加载失败", 500);
  }
});

// 监控详情页面 (后端直出)
app.get("/monitor/trace/:id", async (c: Context) => {
  const detailPath = path.join(
    import.meta.dir,
    "monitor",
    "views",
    "trace-detail.html",
  );
  try {
    const html = fs.readFileSync(detailPath, "utf-8");
    return c.html(html);
  } catch {
    return c.text("监控详情页加载失败", 500);
  }
});

// 4. SPA 路由支持
app.get("*", serveStatic({ path: "../../packages/web/dist/index.html" }));

// ============================================
// 启动前准备工作
// ============================================

// 0. 验证配置
logger.info("验证系统配置...");
const { validateAndPrint } = await import("./config/validator");
if (!validateAndPrint()) {
  logger.error("配置验证失败，系统退出");
  process.exit(1);
}

// 1. 自动同步数据库结构
await runMigrations().catch((err) => {
  logger.error("数据库同步失败，系统将尝试继续启动", { error: err.message });
});

// 2. 初始化版本系统
await initializeVersionConfig().catch((err) => {
  logger.warn("版本系统初始化失败", { error: err.message });
});

// 启动前效验工具
await validateAllTools([
  {
    name: "db-tool",
    path: config.DB_TOOL_PATH,
    checkCommand: "check",
  },
  {
    name: "mcp-server-personnel",
    path: config.MCP_PERSONNEL_PATH,
    checkCommand: "--check",
    url: config.MCP_PERSONNEL_URL,
  },
]).catch((err) => {
  logger.error("启动效验未通过，进程退出", { error: err.message });
  logger.warn("临时忽略启动验证失败，继续运行");
  // process.exit(1);  // 临时禁用以测试 LanceDB
});

// 3. 执行系统健康检查（启动阶段跳过 Agent 服务、知识库服务和 MCP 服务自检）
await runHealthCheck({
  skipApiCheck: true,
  skipKnowledgeCheck: true,
  skipMcpCheck: true,
}).catch((err) => {
  logger.error("健康检查执行失败", { error: err.message });
  logger.warn("健康检查失败不影响系统启动");
});

// 4. 初始化优雅停机管理器（在健康检查之后）
logger.info("初始化优雅停机管理器...");
initializeShutdownManager();
logger.info("优雅停机管理器已初始化并注册信号处理器");

// 5. 启动分布式锁清理定时任务
startLockCleanupTask();
logger.info("分布式锁清理定时任务已启动");

// 5.5 执行技能数据一致性检查
logger.info("执行技能数据一致性检查...");
const { runStartupConsistencyCheck } =
  await import("./skills/consistency-checker");
const { skillCache } = await import("./skills/loader");
await runStartupConsistencyCheck(skillCache).catch((err) => {
  logger.error("技能数据一致性检查失败", { error: err.message });
  logger.warn("一致性检查失败不影响系统启动");
});

// 6. 启动会话清理定时任务
const { SessionCleanupService } = await import("./utils/session-cleanup");
const { checkpointerPool } = await import("./config/checkpointer");

const sessionCleanupService = new SessionCleanupService(checkpointerPool, {
  sessionTTL: parseInt(process.env.SESSION_TTL || "1800000"), // 默认 30 分钟
  cleanupInterval: parseInt(process.env.SESSION_CLEANUP_INTERVAL || "300000"), // 默认 5 分钟
  batchSize: parseInt(process.env.SESSION_CLEANUP_BATCH_SIZE || "100"),
});

sessionCleanupService.start();
logger.info("会话清理定时任务已启动", {
  sessionTTL: process.env.SESSION_TTL || "1800000",
  cleanupInterval: process.env.SESSION_CLEANUP_INTERVAL || "300000",
});

// 7. 启动活跃会话统计（验证需求 12.3）
async function updateActiveSessionsMetric() {
  try {
    const { updateActiveSessions } = await import("./utils/metrics");
    const { checkpointerPool } = await import("./config/checkpointer");

    // 查询活跃会话数（使用 v1.0 的 checkpoint_blobs 表）
    const result = await checkpointerPool.query(`
            SELECT COUNT(DISTINCT thread_id) as count
            FROM checkpoint_blobs
        `);

    const activeCount = parseInt(result.rows[0]?.count || "0");
    updateActiveSessions(activeCount);

    logger.debug("更新活跃会话数指标", { activeCount });
  } catch (error: any) {
    // 如果表不存在，忽略错误（服务刚启动时可能还未创建表）
    if (!error.message?.includes("does not exist")) {
      logger.error("更新活跃会话数指标失败", { error: error.message });
    }
  }
}

// 启动时执行一次，后续不再自动更新（改为手动刷新）
updateActiveSessionsMetric();
logger.info("活跃会话统计已初始化（手动刷新模式）");

// 注释掉定时任务，改为手动刷新
// setInterval(updateActiveSessionsMetric, 30000);
// logger.info('活跃会话统计定时任务已启动');

// 启动服务
const port = config.API_PORT;
logger.info("Agent Engine Service (Hono) 热加载模式已启动", { port });

export default {
  port,
  fetch: app.fetch,
};
