import { StateGraph, START, END, MessagesAnnotation, Annotation } from "@langchain/langgraph";
import { llm } from "../config/model";
import { logger } from "../config/index";
import { readLogsTool } from "./tools";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { SystemMessage, HumanMessage, AIMessage } from "@langchain/core/messages";

// 1. 定义状态 (在标准消息基础上增加一个标记当前负责人的字段)
const AgentState = Annotation.Root({
    ...MessagesAnnotation.spec,
    next: Annotation<string>({
        reducer: (x, y) => y ?? x,
        default: () => "supervisor",
    }),
});

// 2. 定义工具节点
const tools = [readLogsTool];
const toolNode = new ToolNode(tools);

// 3. 定义 调度员 (Supervisor) 节点
async function supervisorNode(state: typeof AgentState.State) {
    const { messages } = state;

    logger.debug("--- 调度员 (Supervisor) 开始决策 ---");

    const systemPrompt = `你是一个项目管理调度员。
你的职责是分析用户的需求，并将其分配给最合适的专家：
- 如果用户询问系统日志、报错信息、运行状态、或需要读取本地文件，请务必回复 "FINISH:LogAnalyst"。
- 如果是普通聊天、问候、或者由于已经拿到了日志专家提供的分析结果需要你汇总给用户，请直接回复用户内容，并在最后加上 "FINISH:User"。
请保持决策果断。`;

    const response = await llm.invoke([
        new SystemMessage(systemPrompt),
        ...messages
    ]);

    const content = response.content.toString();

    if (content.includes("FINISH:LogAnalyst")) {
        logger.info("调度员决策：分发任务给 [日志专家]");
        return { next: "log_analyst" };
    }

    logger.info("调度员决策：直接回复用户");
    return {
        messages: [response],
        next: "end"
    };
}

// 4. 定义 日志专家 (LogAnalyst) 节点
async function logAnalystNode(state: typeof AgentState.State) {
    const { messages } = state;

    logger.debug("--- 日志专家 (LogAnalyst) 开始执行 ---");

    const systemPrompt = `你是一个资深运维监控专家。
你拥有读取项目日志的能力。请根据用户的需求，决定是否需要调用读取日志工具。
- 如果已经读取到了日志，请对日志内容进行专业、简练的总结和诊断。
- 如果还没读取，请调用工具。
分析完成后，你的目标是向调度员提交报告。`;

    const modelWithTools = llm.bindTools(tools);
    const response = await modelWithTools.invoke([
        new SystemMessage(systemPrompt),
        ...messages
    ]);

    return {
        messages: [response],
        next: response.tool_calls && response.tool_calls.length > 0 ? "tools" : "supervisor"
    };
}

// 5. 定义路由逻辑
function routeNext(state: typeof AgentState.State) {
    const { next } = state;
    if (next === "end") return END;
    return next;
}

// 6. 构建多智能体状态图
logger.debug("构建多智能体协同状态图 (Supervisor + LogAnalyst)");

export const graph = new StateGraph(AgentState)
    .addNode("supervisor", supervisorNode)
    .addNode("log_analyst", logAnalystNode)
    .addNode("tools", toolNode)

    .addEdge(START, "supervisor")

    // 调度员的条件路由
    .addConditionalEdges("supervisor", routeNext, {
        "log_analyst": "log_analyst",
        [END]: END
    })

    // 日志专家的条件路由
    .addConditionalEdges("log_analyst", routeNext, {
        "tools": "tools",
        "supervisor": "supervisor"
    })

    // 工具执行完后回到日志专家
    .addEdge("tools", "log_analyst")

    .compile();

logger.debug("多智能体状态图构建完成");
