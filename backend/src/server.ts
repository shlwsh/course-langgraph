import { Elysia, t } from "elysia";
import { cors } from "@elysiajs/cors";
import { graph } from "./graph";
import { HumanMessage } from "@langchain/core/messages";
import { logger } from "./config";

const app = new Elysia()
    .use(cors())
    .post("/chat", async ({ body }) => {
        const { message } = body;

        logger.info(`收到请求: ${message}`);

        try {
            const inputs = {
                messages: [new HumanMessage(message)],
            };

            const result = await graph.invoke(inputs);
            const response = result.messages.at(-1)?.content || "无响应";

            logger.info(`响应成功: ${response.toString().substring(0, 50)}...`);

            return {
                status: "success",
                data: {
                    reply: response
                }
            };
        } catch (error) {
            logger.error("API 执行出错", { error: error instanceof Error ? error.message : String(error) });
            return {
                status: "error",
                message: error instanceof Error ? error.message : "内部服务器错误"
            };
        }
    }, {
        body: t.Object({
            message: t.String()
        })
    })
    .get("/health", () => ({ status: "ok" }))
    .listen(3000);

console.log(`🦊 Agent Engine Service 运行在 ${app.server?.hostname}:${app.server?.port}`);
logger.info("Agent Engine Service 已启动", { port: 3000 });
