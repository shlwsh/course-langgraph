import { HumanMessage } from "@langchain/core/messages";
import { graph } from "./graph";
import { formatMessage, Timer } from "./utils";
import { logger } from "./config";

async function main() {
  logger.info("=".repeat(60));
  logger.info("程序启动");
  logger.info("=".repeat(60));

  const inputs = {
    messages: [new HumanMessage("用 Bun + LangGraph 写一个笑话")],
  };

  logger.debug("输入消息", { content: inputs.messages[0].content });

  try {
    // 执行图并统计时间
    logger.info("开始执行 LangGraph...");
    const timer = new Timer();
    const result = await graph.invoke(inputs);
    const invokeTime = timer.elapsedSeconds();

    logger.info("LangGraph 执行完成", { elapsedSeconds: invokeTime });

    console.log(formatMessage(
      result.messages.at(-1)?.content || "无响应",
      "📝 结果: "
    ));
    console.log(`⏱️  执行时间: ${invokeTime}秒\n`);

    // 流式输出
    logger.info("开始流式输出...");
    console.log("🔄 流式输出:");
    console.log("─".repeat(50));

    const streamTimer = new Timer();
    let chunkCount = 0;
    for await (const chunk of await graph.stream(inputs, { streamMode: "values" })) {
      if (chunk.messages && chunk.messages.length > 0) {
        const content = chunk.messages.at(-1)?.content;
        if (content) {
          chunkCount++;
          logger.debug(`收到流式块 #${chunkCount}`);
          console.log(`  ${content}`);
        }
      }
    }
    const streamTime = streamTimer.elapsedSeconds();
    console.log("─".repeat(50));
    console.log(`⏱️  流式执行时间: ${streamTime}秒\n`);

    logger.info("流式输出完成", {
      chunkCount,
      elapsedSeconds: streamTime
    });

    logger.info("=".repeat(60));
    logger.info("程序执行成功");
    logger.info("=".repeat(60));

  } catch (error) {
    logger.error("执行图时出错", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    console.error("❌ 执行图时出错:", error);
    if (error instanceof Error) {
      console.error("错误详情:", error.message);
    }

    process.exit(1);
  }
}

main();