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
let tools: any[] = [readLogsTool];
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

import { loadSkillsMetadata } from "../skills/loader";
import type { SkillBrief } from "../skills/loader";

// 4. 调度员节点
async function supervisorNode(state: typeof AgentState.State) {
    const { messages } = state;
    logger.debug("--- 调度员 (Supervisor) 开始决策 ---");

    // 确保工具已初始化
    if (!toolsInitialized) {
        await initializeTools();
    }

    // 获取技能简要列表（元数据）用于注入提示词
    const skillBriefs = await loadSkillsMetadata();
    const formattedSkills = skillBriefs
        .map(s => `- ${s.id}: ${s.description}`)
        .join("\n");

    const skillNames = getTools().map(t => t.name).join(", ");

    const systemPrompt = `你是一个智能项目管理调度员。你具备通过调用各种工具（Skills）来解决复杂任务的能力。

**重要：你可以访问完整的对话历史，能够记住之前的对话内容和用户信息。**

可用工具列表 (API Name): ${skillNames}

可加载技能手册列表 (ID: Description):
${formattedSkills}

你的职责是分析用户需求并决定如何处理。

路由规则：
1. 如果用户请求与上述某个技能相关，请回复 "ROUTE:tool_executor"。
2. 如果你不确定某个技能的具体用法（如参数格式），你可以先路由到工具执行器并建议调用 "get_skill_manual" 来查看手册。
3. 如果是普通对话（包括需要引用历史对话的情况），请回复 "ROUTE:end"。

你必须在回复的最开始使用以下格式之一指定路由（仅选其一）：
- ROUTE:tool_executor (用于所有涉及工具调用或技能执行的任务)
- ROUTE:end (用于直接回复用户，包括引用对话历史的回复)

重要规则：
1. 如果选择 ROUTE:tool_executor，则回复中**仅包含**该标签。
2. 如果选择 ROUTE:end，请在标签后的**下一行**提供给用户的自然语言回复，且回复正文中**严禁**再次出现任何 "ROUTE:" 标记。
3. **你可以看到并使用之前的所有对话消息，包括用户提供的个人信息。**

请做出准确判断。`;
    const response = await llm.invoke([
        new SystemMessage(systemPrompt),
        ...messages
    ]);

    const content = response.content.toString();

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

// 5. 工具执行器节点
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

可用的工具说明：
- read_project_logs / log_viewer: 读取和分析项目日志及系统状态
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

    if (hasToolCalls && response.tool_calls) {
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
    return "tool_executor";
}

// 8. 构建状态图
logger.debug("构建多智能体协同状态图 (Supervisor + ToolExecutor)");

// 初始化 Checkpointer
import { initializeCheckpointer } from "../config/checkpointer";
import type { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';

let checkpointer: PostgresSaver | null = null;
let compiledGraph: any = null;

/**
 * 初始化图（包含 Checkpointer）
 */
async function initializeGraph() {
    if (compiledGraph) {
        return compiledGraph;
    }

    try {
        // 初始化 Checkpointer
        checkpointer = await initializeCheckpointer();
        
        // 编译图时传入 checkpointer
        compiledGraph = new StateGraph(AgentState)
            .addNode("supervisor", supervisorNode)
            .addNode("tool_executor", toolExecutorNode)
            .addNode("tools", dynamicToolNode)

            .addEdge(START, "supervisor")

            .addConditionalEdges("supervisor", routeNext, {
                "tool_executor": "tool_executor",
                [END]: END
            })

            .addConditionalEdges("tool_executor", routeNext, {
                "tools": "tools",
                [END]: END
            })

            .addConditionalEdges("tools", routeAfterTools, {
                "tool_executor": "tool_executor"
            })

            .compile({ checkpointer });

        logger.info("多智能体状态图构建完成（已启用 Checkpointer）");
        return compiledGraph;
    } catch (error: any) {
        logger.error("图初始化失败", { error: error.message });
        // 如果 Checkpointer 初始化失败，使用无状态模式
        logger.warn("降级到无状态模式");
        compiledGraph = new StateGraph(AgentState)
            .addNode("supervisor", supervisorNode)
            .addNode("tool_executor", toolExecutorNode)
            .addNode("tools", dynamicToolNode)

            .addEdge(START, "supervisor")

            .addConditionalEdges("supervisor", routeNext, {
                "tool_executor": "tool_executor",
                [END]: END
            })

            .addConditionalEdges("tool_executor", routeNext, {
                "tools": "tools",
                [END]: END
            })

            .addConditionalEdges("tools", routeAfterTools, {
                "tool_executor": "tool_executor"
            })

            .compile();
        
        return compiledGraph;
    }
}

// 导出获取图的函数
export async function getGraph() {
    return await initializeGraph();
}

// 保持向后兼容
export const graph = {
    invoke: async (...args: any[]) => {
        const g = await initializeGraph();
        return g.invoke(...args);
    },
    stream: async (...args: any[]) => {
        const g = await initializeGraph();
        return g.stream(...args);
    },
    streamEvents: async (...args: any[]) => {
        const g = await initializeGraph();
        return g.streamEvents(...args);
    }
};

logger.debug("多智能体状态图构建完成");

// === 带追踪的调用方法 ===
import { getTracer } from "../tracing";
import type { BaseMessage } from "@langchain/core/messages";

/**
 * 带追踪的 invoke 调用
 */
export async function invokeWithTracing(
    messages: BaseMessage[],
    options?: { sessionId?: string; configurable?: Record<string, any> }
) {
    const tracer = await getTracer();
    const g = await getGraph();

    return g.invoke(
        { messages },
        {
            callbacks: [tracer],
            configurable: options?.configurable || {},
            metadata: {
                sessionId: options?.sessionId || options?.configurable?.thread_id,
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
    options?: { sessionId?: string; configurable?: Record<string, any> }
) {
    const tracer = await getTracer();
    const g = await getGraph();

    return g.stream(
        { messages },
        {
            streamMode: "values" as const,
            callbacks: [tracer],
            configurable: options?.configurable || {},
            metadata: {
                sessionId: options?.sessionId || options?.configurable?.thread_id,
                timestamp: new Date().toISOString(),
            },
        }
    );
}
