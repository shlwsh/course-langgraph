import { HumanMessage } from "@langchain/core/messages";
import { graph } from "./packages/api/src/agents/graph";

async function verifyLogRouting() {
    console.log("Testing Unified Routing for Audit Logs...");
    const messages = [new HumanMessage("帮我查看一下系统日志最后几行")];

    try {
        const stream = await graph.stream({ messages }, { streamMode: "values" });
        for await (const chunk of stream) {
            const nextNode = chunk.next || "end";
            const lastMsg = chunk.messages?.[chunk.messages.length - 1];

            console.log(`\n>>> Node: ${nextNode}`);
            if (lastMsg) {
                console.log(`Role: ${lastMsg._getType?.()}`);
                if (lastMsg.tool_calls) {
                    console.log("Tool Calls:", JSON.stringify(lastMsg.tool_calls.map((t: any) => t.name), null, 2));
                }
            }
        }
        console.log("\nVerification Finished.");
    } catch (error) {
        console.error("Verification failed:", error);
    }
}

verifyLogRouting();
