# 多智能体 (Multi-Agent) 协同架构方案

## 1. 核心理念
为了进一步提升系统在处理复杂任务（如日志深度动态分析）时的精确度，我们将传统的“单智能体+工具”模式升级为“多智能体协作”模式。

---

## 2. 角色定义

### A. 调度员 (Supervisor Agent)
- **定位**：首席路由与意图分发器。
- **职责**：
  - 维护用户对话上下文。
  - 识别用户是否需要技术支撑。
  - 汇总各专家 Agent 的反馈并给用户最终结论。

### B. 日志专家 (Log Specialist Agent)
- **定位**：运维与诊断专家。
- **能力**：
  - 独占 `read_project_logs` 工具。
  - 能够识别特定的系统异常模式。
  - 负责将原始 JSON/文本日志转化为易懂的故障报告。

---

## 3. 状态流转 (LangGraph Path)

1. **入口**：所有消息首选进入 `Supervisor`。
2. **分发**：`Supervisor` 根据语义决定跳转至 `LogSpecialist`。
3. **执行**：`LogSpecialist` 执行工具调用，并在其节点内完成初步分析。
4. **汇聚**：`LogSpecialist` 完成后，控制权交回 `Supervisor`。
5. **输出**：`Supervisor` 完成人性化包装后回复前端。

---

## 4. 前端交互优势
- **更精准的反馈**：多 Agent 讨论后给出的回答通常比单 Agent 盲目调用工具更具逻辑性。
- **渐进式响应**：未来可支持在前端显示“正在由日志专家处理中...”等更细粒度的中间状态。

---

## 5. 实施路线图 (Next Steps)
1. **Node 拆分**：在 `packages/agent-service/src/agents/graph.ts` 中拆分出专家函数。
2. **Prompt 调优**：为不同 Agent 编写专注度更高的 System Messages。
3. **状态增强**：在全局状态中引入 `current_assignee`（当前负责人）字段。
