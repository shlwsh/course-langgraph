# LangGraph + Bun 示例项目

这是一个使用 Bun 和 LangGraph 构建的简单 AI 应用示例,展示如何使用阿里云 DashScope API 进行对话生成。

## 功能特性

- ✅ 模块化代码结构
- ✅ 环境变量配置管理
- ✅ 模型验证机制
- ✅ 执行时间统计
- ✅ 格式化输出
- ✅ 完善的错误处理
- ✅ 支持流式输出

## 项目结构

```
my-langgraph-app/
├── src/
│   ├── config.ts      # 配置管理和验证
│   ├── model.ts       # LLM 模型初始化
│   ├── graph.ts       # LangGraph 图定义
│   ├── utils.ts       # 工具函数
│   └── index.ts       # 主入口文件
├── .env               # 环境变量配置
├── package.json       # 项目依赖
└── tsconfig.json      # TypeScript 配置
```

## 快速开始

### 1. 安装依赖

```bash
bun install
```

### 2. 配置环境变量

编辑 `.env` 文件,设置您的 API 密钥:

```env
DASHSCOPE_API_KEY=your-api-key-here
DASHSCOPE_MODEL=deepseek-v3
```

### 3. 运行应用

```bash
bun run src/index.ts
```

## 可用模型

项目支持以下 DashScope 模型:

- `deepseek-v3` - DeepSeek V3 模型
- `qwen-vl-plus` - 通义千问视觉增强版
- `deepseek-r1` - DeepSeek R1 推理模型
- `deepseek-v3.2-exp` - DeepSeek V3.2 实验版

## 配置说明

### 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `DASHSCOPE_API_KEY` | DashScope API 密钥 | 必填 |
| `DASHSCOPE_BASE_URL` | API 基础 URL | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| `DASHSCOPE_MODEL` | 使用的模型 | `deepseek-v3` |
| `LLM_TEMPERATURE` | 温度参数 (0.0-1.0) | `0.7` |

## 代码模块说明

### config.ts
负责加载和验证环境变量配置,确保模型名称在可用列表中。

### model.ts
初始化 ChatOpenAI 实例,配置 API 连接参数。

### graph.ts
定义 LangGraph 状态图,包含 agent 节点的执行逻辑。

### utils.ts
提供工具函数:
- `formatMessage()` - 格式化输出消息
- `Timer` - 执行时间统计
- `isValidModel()` - 模型验证

### index.ts
主入口文件,展示如何使用图进行对话生成,包含普通调用和流式输出两种方式。

## 开发建议

- 代码文件保持在 300 行以内
- 使用模块化设计分离关注点
- 添加适当的错误处理
- 使用中文注释和文档

## 许可证

MIT
