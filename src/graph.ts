
import { StateGraph, START, END, MessagesAnnotation } from "@langchain/langgraph";
import { llm } from "./model";
import { logger } from "./config";

const State = MessagesAnnotation;

async function agent(state: typeof State.State) {
    const messages = state.messages;
    const userMessage = messages[messages.length - 1];

    logger.debug("Agent 节点开始执行", {
        messageCount: messages.length,
        lastMessage: userMessage.content,
    });

    const startTime = Date.now();

    try {
        logger.info("正在调用 LLM API...");
        const response = await llm.invoke(messages);
        const elapsed = Date.now() - startTime;

        logger.info("LLM API 调用成功", {
            elapsedMs: elapsed,
            responseLength: response.content.toString().length,
        });

        logger.debug("Agent 节点执行完成");
        return { messages: [response] };
    } catch (error) {
        const elapsed = Date.now() - startTime;
        logger.error("LLM API 调用失败", {
            elapsedMs: elapsed,
            error: error instanceof Error ? error.message : String(error),
        });
        throw error;
    }
}

logger.debug("创建 LangGraph 状态图");

export const graph = new StateGraph(State)
    .addNode("agent", agent)
    .addEdge(START, "agent")
    .addEdge("agent", END)
    .compile();

logger.debug("LangGraph 状态图创建完成");
