import { StateGraph, START, END, MessagesAnnotation, Annotation } from "@langchain/langgraph";
import { llm } from "../config/model";
import { logger } from "../config/index";
import { readLogsTool, loadSkillTools } from "./tools";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { SystemMessage, HumanMessage, AIMessage, ToolMessage } from "@langchain/core/messages";

// 1. 定义状态
const AgentState = Annotation.Root({
    ...MessagesAnnotation.spec,
    next: Annotation<string>({
        reducer: (x: string, y: string) => y ?? x,
        default: () => "supervisor",
    }),
    source: Annotation<string>({
        reducer: (x: string, y: string) => y ?? x,
        default: () => "",
    }),
});

// 2. 工具管理
let tools = [readLogsTool];
let toolsInitialized = false;

// 获取当前工具（确保已初始化）
function getTools() {
    return tools;
}

// 异步加载技能工具
async function initializeTools() {
    if (toolsInitialized) return;

    const skillTools = await loadSkillTools();
    tools = [readLogsTool, ...skillTools];
    toolsInitialized = true;

    logger.info("工具系统初始化完成", {
        totalTools: tools.length,
        skillToolsCount: skillTools.length,
        toolNames: tools.map(t => t.name)
    });
}

// 立即初始化
initializeTools().catch(err => {
    logger.error("工具系统初始化失败", { error: err.message });
});

// 3. 动态工具节点
async function dynamicToolNode(state: typeof AgentState.State) {
    const { messages } = state;

    // 确保工具已初始化
    if (!toolsInitialized) {
        await initializeTools();
    }

    // 创建新的 ToolNode 使用最新的工具列表
    const toolNode = new ToolNode(getTools());

    logger.debug("执行工具节点", {
        availableTools: getTools().map(t => t.name)
    });

    // 执行工具
    const result = await toolNode.invoke(state);

    logger.debug("工具执行结果", {
        resultMessages: result.messages?.length || 0
    });

    return result;
}

// 4. 调度员节点
async function supervisorNode(state: typeof AgentState.State) {
    const { messages } = state;
    logger.debug("--- 调度员 (Supervisor) 开始决策 ---");

    // 确保工具已初始化
    if (!toolsInitialized) {
        await initializeTools();
    }

    const skillNames = getTools().map(t => t.name).join(", ");

    const systemPrompt = `你是一个智能项目管理调度员。

可用工具: ${skillNames}

你的职责是分析用户需求并决定如何处理：

1. **日志相关**：系统日志、报错信息、运行状态 → 回复 "ROUTE:log_analyst"
2. **文件和目录操作**：查看目录结构、列出文件、读取文件、创建文件、删除文件 → 回复 "ROUTE:tool_executor"
3. **部门管理**：查询部门、新增部门、修改部门、删除部门 → 回复 "ROUTE:tool_executor"  
4. **系统监控**：系统状态、资源使用、进程监控 → 回复 "ROUTE:tool_executor"
5. **普通对话**：问候、闲聊、汇总信息给用户 → 直接回复用户内容，加上 "ROUTE:end"

请做出准确判断。`;

    const response = await llm.invoke([
        new SystemMessage(systemPrompt),
        ...messages
    ]);

    const content = response.content.toString();

    if (content.includes("ROUTE:log_analyst")) {
        logger.info("调度员决策：分发任务给 [日志专家]");
        return { next: "log_analyst", source: "supervisor" };
    }

    if (content.includes("ROUTE:tool_executor")) {
        logger.info("调度员决策：分发任务给 [工具执行器]");
        return { next: "tool_executor", source: "supervisor" };
    }

    logger.info("调度员决策：直接回复用户");
    const cleanContent = content.replace(/ROUTE:(log_analyst|tool_executor|end)/g, "").trim();
    return {
        messages: [{ ...response, content: cleanContent }],
        next: "end"
    };
}

// 5. 日志专家节点
async function logAnalystNode(state: typeof AgentState.State) {
    const { messages } = state;
    logger.debug("--- 日志专家 (LogAnalyst) 开始执行 ---");

    const modelWithTools = llm.bindTools(getTools());
    const response = await modelWithTools.invoke([
        new SystemMessage(`你是运维监控专家。请调用 read_project_logs 或 log_viewer 工具读取日志并分析。`),
        ...messages
    ]);

    const hasToolCalls = response.tool_calls && response.tool_calls.length > 0;

    return {
        messages: [response],
        next: hasToolCalls ? "tools" : "end",
        source: "log_analyst"
    };
}

// 6. 工具执行器节点
async function toolExecutorNode(state: typeof AgentState.State) {
    const { messages } = state;
    logger.debug("--- 工具执行器 (ToolExecutor) 开始执行 ---");

    // 检查最后一条消息是否是工具结果
    const lastMsg = messages[messages.length - 1];
    const isToolResult = lastMsg && (
        lastMsg._getType?.() === "tool" ||
        lastMsg.constructor?.name === "ToolMessage"
    );

    if (isToolResult) {
        // 已有工具结果，生成用户回复
        logger.debug("工具执行完成，生成用户回复");

        // 检查工具结果是否已经是格式化的内容（代码块、表格等）
        const toolResultContent = lastMsg.content?.toString() || '';
        const isAlreadyFormatted = toolResultContent.trim().startsWith('```') || 
                                   toolResultContent.includes('|---|') || // Markdown 表格
                                   toolResultContent.includes('共找到'); // 预格式化的列表

        if (isAlreadyFormatted) {
            // 如果已经格式化，直接返回，不需要 LLM 再处理
            logger.debug("工具结果已格式化，直接返回");
            return {
                messages: [new AIMessage(toolResultContent)],
                next: "end"
            };
        }

        // 对于未格式化的结果，让 LLM 简单包装一下
        const response = await llm.invoke([
            new SystemMessage(`根据工具执行结果，用简洁的中文回复用户。直接展示结果，不要重复或重新格式化已有的表格和列表。`),
            ...messages
        ]);

        return {
            messages: [response],
            next: "end"
        };
    }

    // 调用工具
    logger.debug("准备调用工具", {
        availableTools: getTools().map(t => t.name)
    });

    const modelWithTools = llm.bindTools(getTools());
    
    // 获取用户的最后一条消息
    const userMessage = messages.filter(m => m._getType?.() === 'human').slice(-1)[0];
    const userContent = userMessage?.content?.toString() || '';
    
    // 根据用户请求构建更具体的提示
    let specificPrompt = `你是工具执行专家。请根据用户需求调用合适的工具。

可用工具说明：
- file_manager: 文件和目录操作
  * action="tree", path="." → 查看项目目录树形结构
  * action="ls", path=".", detailed=true → 列出目录详细信息
  * action="read", path="文件路径" → 读取文件内容
- db_departments: 部门管理
  * action="list" → 查询所有部门
- system_monitor: 系统监控
  * metric="all" → 查看系统状态

用户请求: ${userContent}

请选择合适的工具并正确传递参数。`;

    const response = await modelWithTools.invoke([
        new SystemMessage(specificPrompt),
        ...messages
    ]);

    const hasToolCalls = response.tool_calls && response.tool_calls.length > 0;

    if (hasToolCalls) {
        logger.debug("工具执行器调用工具", {
            tools: response.tool_calls.map((t: any) => ({ name: t.name, args: t.args }))
        });
    } else {
        logger.warn("工具执行器未调用任何工具，直接回复");
    }

    return {
        messages: [response],
        next: hasToolCalls ? "tools" : "end",
        source: "tool_executor"
    };
}

// 7. 路由逻辑
function routeNext(state: typeof AgentState.State) {
    const { next } = state;
    if (next === "end") return END;
    return next;
}

function routeAfterTools(state: typeof AgentState.State) {
    const { source } = state;
    if (source === "log_analyst") return "log_analyst";
    if (source === "tool_executor") return "tool_executor";
    return "supervisor";
}

// 8. 构建状态图
logger.debug("构建多智能体协同状态图 (Supervisor + LogAnalyst + ToolExecutor)");

export const graph = new StateGraph(AgentState)
    .addNode("supervisor", supervisorNode)
    .addNode("log_analyst", logAnalystNode)
    .addNode("tool_executor", toolExecutorNode)
    .addNode("tools", dynamicToolNode)

    .addEdge(START, "supervisor")

    .addConditionalEdges("supervisor", routeNext, {
        "log_analyst": "log_analyst",
        "tool_executor": "tool_executor",
        [END]: END
    })

    .addConditionalEdges("log_analyst", routeNext, {
        "tools": "tools",
        [END]: END
    })

    .addConditionalEdges("tool_executor", routeNext, {
        "tools": "tools",
        [END]: END
    })

    .addConditionalEdges("tools", routeAfterTools, {
        "log_analyst": "log_analyst",
        "tool_executor": "tool_executor",
        "supervisor": "supervisor"
    })

    .compile();

logger.debug("多智能体状态图构建完成");

// === 带追踪的调用方法 ===
import { getTracer } from "../tracing";
import type { BaseMessage } from "@langchain/core/messages";

/**
 * 带追踪的 invoke 调用
 */
export async function invokeWithTracing(
    messages: BaseMessage[],
    options?: { sessionId?: string }
) {
    const tracer = await getTracer();

    return graph.invoke(
        { messages },
        {
            callbacks: [tracer],
            metadata: {
                sessionId: options?.sessionId,
                timestamp: new Date().toISOString(),
            },
        }
    );
}

/**
 * 带追踪的 stream 调用
 */
export async function streamWithTracing(
    messages: BaseMessage[],
    options?: { sessionId?: string }
) {
    const tracer = await getTracer();

    return graph.stream(
        { messages },
        {
            streamMode: "values" as const,
            callbacks: [tracer],
            metadata: {
                sessionId: options?.sessionId,
                timestamp: new Date().toISOString(),
            },
        }
    );
}
