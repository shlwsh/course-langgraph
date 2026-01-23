
import { ChatOpenAI } from "@langchain/openai";
import { config, logger } from "./config";

logger.info("初始化 LLM 模型", {
    model: config.DASHSCOPE_MODEL,
    temperature: config.LLM_TEMPERATURE,
    timeout: config.REQUEST_TIMEOUT,
});

export const llm = new ChatOpenAI({
    model: config.DASHSCOPE_MODEL,
    temperature: config.LLM_TEMPERATURE,
    apiKey: config.DASHSCOPE_API_KEY,
    configuration: {
        baseURL: config.DASHSCOPE_BASE_URL,
        timeout: config.REQUEST_TIMEOUT,
    },
});

logger.debug("LLM 模型初始化完成");
