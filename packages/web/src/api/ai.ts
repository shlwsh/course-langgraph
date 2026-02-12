/**
 * AI 服务 API 客户端
 */

import type {
    AIServiceStatus,
    GenerateSkillRequest,
    GenerateSkillResponse,
    ImproveSkillRequest,
    ImproveSkillResponse,
} from "../types/ai";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8910";

/**
 * 生成 Skill
 */
export async function generateSkill(
  request: GenerateSkillRequest,
): Promise<GenerateSkillResponse> {
  const response = await fetch(`${API_BASE_URL}/api/ai/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Skill 生成失败");
  }

  const result = await response.json();
  return result.data;
}

/**
 * 改进 Skill
 */
export async function improveSkill(
  request: ImproveSkillRequest,
): Promise<ImproveSkillResponse> {
  const response = await fetch(`${API_BASE_URL}/api/ai/improve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Skill 分析失败");
  }

  const result = await response.json();
  return result.data;
}

/**
 * 检查 AI 服务状态
 */
export async function checkAIServiceStatus(): Promise<AIServiceStatus> {
  const response = await fetch(`${API_BASE_URL}/api/ai/status`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    throw new Error("无法获取 AI 服务状态");
  }

  const result = await response.json();
  return result.data;
}

/**
 * 将 Skill 转换为工作流 DSL
 * @param skillId Skill ID
 * @param language 语言（zh/en）
 * @param onProgress 进度回调
 * @returns 工作流 YAML 字符串
 */
export async function convertSkillToWorkflow(
  skillId: string,
  language: "zh" | "en" = "zh",
  onProgress?: (step: string, progress: number) => void,
): Promise<{ workflow: string; unsupportedPatterns: string[] }> {
  console.log("[convertSkillToWorkflow] 开始转换", { skillId, language });

  const response = await fetch(
    `${API_BASE_URL}/api/skills/${skillId}/convert-to-workflow`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ language }),
    },
  );

  console.log("[convertSkillToWorkflow] 响应状态", {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
  });

  if (!response.ok) {
    throw new Error("工作流转换请求失败");
  }

  if (!response.body) {
    throw new Error("响应体为空");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result: { workflow: string; unsupportedPatterns: string[] } | null = null;
  let buffer = "";
  let messageCount = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        console.log("[convertSkillToWorkflow] 流读取完成", {
          messageCount,
          hasResult: !!result,
        });
        break;
      }

      // 将新数据添加到缓冲区
      buffer += decoder.decode(value, { stream: true });

      // 按行分割
      const lines = buffer.split("\n");

      // 保留最后一个不完整的行
      buffer = lines.pop() || "";

      let currentEvent = "";
      let currentData = "";

      for (const line of lines) {
        // 空行表示一个消息的结束
        if (line.trim() === "") {
          if (currentEvent && currentData) {
            messageCount++;
            try {
              const data = JSON.parse(currentData);
              console.log("[convertSkillToWorkflow] 收到消息", {
                event: currentEvent,
                data,
              });

              if (currentEvent === "progress" && onProgress) {
                onProgress(data.step, data.progress);
              } else if (currentEvent === "result") {
                result = data;
              } else if (currentEvent === "error") {
                throw new Error(data.error);
              } else if (currentEvent === "done") {
                // 完成标记
                console.log("[convertSkillToWorkflow] 收到完成标记");
                break;
              }
            } catch (e) {
              console.error("[convertSkillToWorkflow] 解析 SSE 数据失败:", {
                event: currentEvent,
                data: currentData,
                error: e,
              });
            }
          }
          currentEvent = "";
          currentData = "";
          continue;
        }

        // 解析事件类型
        if (line.startsWith("event:")) {
          currentEvent = line.substring(6).trim();
          continue;
        }

        // 解析数据
        if (line.startsWith("data:")) {
          currentData = line.substring(5).trim();
          continue;
        }
      }
    }
  } catch (error: any) {
    console.error("[convertSkillToWorkflow] SSE 流读取错误:", error);
    throw new Error(`网络错误: ${error.message}`);
  } finally {
    reader.releaseLock();
  }

  if (!result) {
    console.error("[convertSkillToWorkflow] 未收到转换结果", {
      messageCount,
      bufferRemaining: buffer,
    });
    throw new Error("未收到转换结果");
  }

  console.log("[convertSkillToWorkflow] 转换成功", {
    hasWorkflow: !!result.workflow,
    unsupportedCount: result.unsupportedPatterns?.length || 0,
  });

  return result;
}
