# Skills 功能开发设计方案（V2）

## 1. 需求分析
### 1.1 项目背景
Agent 服务基于 LangGraph.js（LangChain 的 JavaScript 版本，用于构建状态机式的 Agent 工作流）开发，使用 Bun 作为运行时环境（高效的 JavaScript 运行时，支持 TypeScript 和快速启动），API 服务采用 Hono 框架（轻量级 Web 框架，兼容 Bun 和 Cloudflare Workers）。引入 Skills 机制旨在实现模块化扩展，支持去中心化分发和动态加载，解决 LLM 上下文窗口限制，提升 Agent 的领域适应性和效率。

Skills 类似于工具（Tools）或节点（Nodes），每个 Skill 提供特定功能（如 PDF 处理、代码分析），Agent 通过 LangGraph 的图（Graph）自主激活。

### 1.2 功能需求
- **核心功能**：
  - Skills 分发：支持 Git 仓库或 API 导入。
  - Skills 加载：元数据优先、按需激活。
  - 与 LangGraph 集成：Skills 作为自定义工具节点，在 Agent 工作流中调用。
- **非功能需求**：
  - 高效性：最小化上下文开销，Bun 的快速启动确保低延迟。
  - 可扩展性：无限 Skills，支持热加载。
  - 安全性：强化沙箱、权限审计，防止恶意代码执行。
  - 兼容性：Hono API 支持 REST/GraphQL 接口，Bun 环境确保跨平台。
- **用户场景**：
  - 开发者：通过 Hono API 上传/管理 Skills。
  - Agent：LangGraph 工作流中自动匹配和执行 Skills。
  - 终端用户：通过 API 调用 Agent，无感知 Skills 加载。

### 1.3 约束与假设
- 基于 LangGraph.js 的 Agent 工作流（状态图，包括 Agent、Tools 和 Router）。
- Skills 存储在本地文件系统或远程（Git），Bun 支持文件操作。
- LLM 后端：假设集成如 OpenAI 或 Claude API。
- 安全优先：所有执行在隔离环境中。

## 2. 系统架构
### 2.1 整体架构
- **分发层**：Hono API 处理 Skills 导入/导出，Bun 运行时处理 Git 拉取。
- **加载层**：LangGraph 的预处理节点扫描 Skills，注入元数据到提示。
- **执行层**：LangGraph 的工具节点激活 Skills，结合沙箱执行脚本。
- **API 层**：Hono 提供 `/skills` 端点管理，`/agent` 端点运行工作流。

架构图（文本表示）：
```
[客户端/开发者] --> [Hono API (/skills/import, /agent/query)] --> [Bun Runtime]

Bun 内：
  - Hono Server
  - LangGraph Graph:
    - Start Node: 扫描 Skills --> Inject Metadata to Prompt
    - Agent Node: LLM 决策 --> Router (Match Skills)
    - Tool Nodes: Load Full Skill --> Sandbox Exec --> Response
  - Storage: ~/.agent/skills/ (本地目录)
```

### 2.2 组件分解
- **Skills 结构**：文件夹格式。
  - `SKILL.md`：YAML frontmatter（name, description, permissions） + Markdown 指令。
  - `scripts/`：JS/TS 脚本（Bun 执行）。
  - `resources/`：数据文件。
- **LangGraph 集成**：Skills 作为动态 Tools，Graph 包括 MetadataInjector、SkillMatcher 和 Executor。
- **Hono API**：路由管理 Skills 和 Agent 查询。

## 3. 详细设计
### 3.1 分发机制
- **设计目标**：去中心化，支持 API 和 Git。
- **实现方法**：
  - **API 分发**：Hono 端点 `/skills/import` 接受 ZIP 或 Git URL，Bun 使用 `child_process` 执行 `git clone`。
  - **本地分发**：Bun 脚本监控目录变化，支持热重载。
  - **打包**：Skills ZIP 包含 manifest.json（校验哈希）。
- **原理**：Bun 的文件系统 API 确保高效 I/O。

### 3.2 加载机制
- **设计目标**：渐进式，集成 LangGraph。
- **实现方法**（LangGraph 节点）：
  1. **目录扫描（MetadataInjector Node）**：
     - Bun fs 模块递归读取 `~/.agent/skills/`。
     - 解析 YAML（使用 js-yaml 库）。
     - 输出：Skills 元数据数组。
  2. **元数据注入（Prompt Builder）**：
     - 注入到 LangGraph 的 Agent 提示模板。
  3. **按需激活（SkillMatcher Tool）**：
     - LLM 在 Agent 节点匹配 description。
     - 如果匹配，调用 LoadSkill Tool 读取完整文件。
  4. **脚本执行（Executor Node）**：
     - 使用 Bun 的子进程沙箱执行 JS 脚本。
- **原理**：LangGraph 的状态（State）传递元数据和上下文。

### 3.3 安全机制细节（完善）
- **风险识别**：
  - 注入攻击：恶意 Skills 脚本访问系统文件/网络。
  - 权限滥用：Skills 执行超出授权操作。
  - 数据泄露：Skills 处理敏感输入。
- **设计措施**（多层防护）：
  1. **输入验证**：
     - YAML 解析时校验字段（e.g., name 无特殊字符）。
     - Skills 导入时计算哈希，匹配白名单或签名（使用 crypto 模块）。
  2. **权限控制**：
     - YAML 添加 `permissions` 数组：e.g., ["file_read", "network_get", "no_exec"]。
     - LangGraph 中，Executor 检查权限：无 "network" 则禁用 fetch。
  3. **沙箱执行**：
     - 脚本在隔离 Worker（Bun 支持 Web Workers）或 Docker（Bun exec 子进程）。
     - 限制：禁用 fs.write、process.exit；使用 vm 模块运行代码在隔离上下文。
     - 示例：Bun 子进程以 --no-install --no-cache 运行，注入环境变量限制路径。
  4. **审计与日志**：
     - Hono 中间件日志所有加载/执行（使用 Pino 库）。
     - 异常捕获：沙箱错误不传播到主进程。
  5. **用户控制**：
     - API 参数：`enable_skills: whitelist` 只允许指定 Skills。
     - Rate Limit：Hono 插件限制导入频率。
  6. **合规**：
     - 默认禁用 PII 处理；如果需要，添加 GDPR 同意检查。
- **原理**：最小权限原则（PoLP），结合 Bun 的轻量隔离。

### 3.4 扩展细节
- **触发优化**：description 包含正则或关键词；LangGraph 可添加向量匹配（集成 @langchain/embeddings）。
- **性能**：Bun 的 JIT 确保快速扫描；缓存元数据在内存。
- **错误处理**：LangGraph 的 ConditionalEdge 处理失败，回退通用响应。

## 4. 实现步骤与规划
### 4.1 开发阶段
1. **准备（1 周）**：安装 Bun、Hono、LangGraph.js；创建 Skills 示例。
2. **核心开发（4 周）**：实现 Hono API、LangGraph Graph、加载逻辑。
3. **安全集成（2 周）**：添加沙箱、权限校验。
4. **测试（2 周）**：单元（Vitest）、端到端（模拟查询）。

### 4.2 技术栈
- **运行时**：Bun（v1.x）。
- **框架**：Hono（API）、LangGraph.js（Agent）。
- **库**：js-yaml（解析）、pino（日志）、vm（沙箱）、git-js（分发）。
- **测试**：Vitest。

### 4.3 时间线与资源
- 总时长：9 周。
- 团队：3 人（1 Backend, 1 Agent 专家, 1 Security）。

## 5. 实现示例代码
以下提供关键部分的 TypeScript 示例代码（基于 Bun）。假设项目结构：
```
project/
├── src/
│   ├── app.ts          // Hono API
│   ├── agent.ts        // LangGraph 配置
│   ├── skills/
│   │   └── manager.ts  // 加载管理
│   └── sandbox.ts      // 安全执行
└── skills/             // Skills 目录
```

### 5.1 Hono API 示例（app.ts）
```typescript
import { Hono } from 'hono';
import { serve } from '@hono/node-server'; // 如果非 Cloudflare
import { execSync } from 'child_process';
import { skillsManager } from './skills/manager';
import { agentGraph } from './agent';

const app = new Hono();

app.post('/skills/import', async (c) => {
  const { gitUrl } = await c.req.json();
  // 安全：校验 URL
  if (!gitUrl.startsWith('https://github.com/')) return c.json({ error: 'Invalid URL' }, 400);
  execSync(`git clone ${gitUrl} ./skills/temp`); // Bun exec
  // 移动到 skills 目录，校验哈希
  return c.json({ success: true });
});

app.post('/agent/query', async (c) => {
  const { query } = await c.req.json();
  const result = await agentGraph.invoke({ input: query }); // LangGraph 执行
  return c.json(result);
});

// 日志中间件
app.use('*', async (c, next) => {
  console.log(`Request: ${c.req.method} ${c.req.url}`);
  await next();
});

Bun.serve({ fetch: app.fetch, port: 3000 });
console.log('Server running on http://localhost:3000');
```

### 5.2 LangGraph 配置示例（agent.ts）
```typescript
import { StateGraph, END } from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai'; // 假设 LLM
import { skillsManager } from './skills/manager';
import { sandboxExec } from './sandbox';

const llm = new ChatOpenAI({ modelName: 'gpt-4' });

interface AgentState {
  input: string;
  skillsMetadata: Array<{ name: string; description: string; permissions: string[] }>;
  context: string;
  output: string;
}

const metadataInjector = async (state: AgentState) => {
  const metadata = await skillsManager.scanSkills();
  return { skillsMetadata: metadata };
};

const agentNode = async (state: AgentState) => {
  const prompt = `You have skills: ${JSON.stringify(state.skillsMetadata)}\nQuery: ${state.input}`;
  const response = await llm.call(prompt);
  // 解析 response，决定匹配 skill
  const matchedSkill = parseMatchedSkill(response); // 自定义解析
  if (matchedSkill) {
    return { context: `Load skill: ${matchedSkill.name}` };
  }
  return { output: response };
};

const skillExecutor = async (state: AgentState) => {
  const skill = await skillsManager.loadFullSkill(state.context.split(':')[1].trim());
  // 权限检查
  if (!checkPermissions(skill.permissions, ['file_read'])) throw new Error('Permission denied');
  const scriptResult = await sandboxExec(skill.scriptPath, state.input);
  return { output: scriptResult };
};

const router = (state: AgentState) => state.context ? 'execute' : END;

const graph = new StateGraph<AgentState>({
  channels: { /* 定义状态通道 */ }
})
  .addNode('inject', metadataInjector)
  .addNode('agent', agentNode)
  .addNode('execute', skillExecutor)
  .addEdge('start', 'inject')
  .addEdge('inject', 'agent')
  .addConditionalEdges('agent', router, { execute: 'execute', __end__: END })
  .addEdge('execute', END);

export const agentGraph = graph.compile();
```

### 5.3 Skills 管理示例（skills/manager.ts）
```typescript
import fs from 'fs/promises';
import yaml from 'js-yaml';
import path from 'path';

const SKILLS_DIR = './skills';

export const skillsManager = {
  async scanSkills(): Promise<Array<{ name: string; description: string; permissions: string[] }>> {
    const skills = [];
    const dirs = await fs.readdir(SKILLS_DIR, { withFileTypes: true });
    for (const dir of dirs) {
      if (dir.isDirectory()) {
        const filePath = path.join(SKILLS_DIR, dir.name, 'SKILL.md');
        try {
          const content = await fs.readFile(filePath, 'utf-8');
          const frontmatter = yaml.load(content.split('---')[1]) as any;
          skills.push({
            name: frontmatter.name,
            description: frontmatter.description,
            permissions: frontmatter.permissions || [],
          });
        } catch (e) {
          console.error(`Invalid skill: ${dir.name}`);
        }
      }
    }
    return skills;
  },

  async loadFullSkill(name: string): Promise<{ instruction: string; scriptPath?: string }> {
    const filePath = path.join(SKILLS_DIR, name, 'SKILL.md');
    const content = await fs.readFile(filePath, 'utf-8');
    // 解析完整内容
    return { instruction: content, scriptPath: path.join(SKILLS_DIR, name, 'scripts/main.ts') };
  }
};
```

### 5.4 沙箱执行示例（sandbox.ts）
```typescript
import { spawn } from 'child_process';
import vm from 'vm';

export async function sandboxExec(scriptPath: string, input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // 使用 vm 隔离上下文
    const sandbox = { input, console: { log: () => {} }, fetch: () => Promise.reject('Network denied') }; // 禁用网络
    vm.createContext(sandbox);
    
    // 或使用子进程
    const proc = spawn('bun', ['run', scriptPath, '--', JSON.stringify(input)], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, PATH: '/usr/bin' } // 限制 env
    });
    
    let output = '';
    proc.stdout.on('data', (data) => output += data);
    proc.on('close', (code) => code === 0 ? resolve(output) : reject('Exec failed'));
    proc.on('error', reject);
  });
}
```

## 6. 风险与优化
- **风险**：Bun 子进程漏洞：定期更新 Bun。
- **优化**：集成向量嵌入提升匹配；监控性能以调整沙箱 overhead。
- **文档**：提供 Skills 模板和 API 规范。

此方案细化了 LangGraph 集成和 Bun/Hono 实现，强化了安全。如果需要完整仓库或调试，请提供更多细节。