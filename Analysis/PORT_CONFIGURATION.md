# 端口配置说明

## 端口分配

为避免端口冲突,项目使用 8910-8920 范围内的端口:

| 服务 | 端口 | 说明 |
|------|------|------|
| Agent 服务 | 8910 | Agent 服务,提供业务接口 |
| Web 前端 | 8911 | Vue 前端应用 |
| 知识库服务 | 8912 | 独立的知识库服务 |
| MCP Personnel 服务 | 8913 | 人事数据 MCP 服务 |
| 文件服务 | 8914 | 文件管理服务 |
| 向量存储服务 | 8915 | 统一向量存储服务 |

## 配置文件

### 主配置文件 (.env)

端口配置在项目根目录的 `.env` 文件中:

```bash
# 端口配置
API_PORT=8910
WEB_PORT=8911
KNOWLEDGE_PORT=8912
MCP_PERSONNEL_PORT=8913
FILE_SERVICE_PORT=8914
VECTOR_STORE_PORT=8915
```

### 前端配置文件 (packages/web/.env)

前端使用独立的环境变量配置:

```bash
# API 配置
VITE_API_PORT=8910
VITE_API_HOST=localhost
```

前端通过 `packages/web/src/config/api.ts` 统一管理 API 地址:

```typescript
// 从环境变量读取 API 端口
const API_PORT = import.meta.env.VITE_API_PORT || '8910';
const API_HOST = import.meta.env.VITE_API_HOST || 'localhost';

// API 基础地址
export const API_BASE = `http://${API_HOST}:${API_PORT}/api`;
```

所有 Vue 组件都从这个配置文件导入 `API_BASE`,确保端口配置统一。

### 服务 URL 配置

```bash
# 知识库服务 URL
KNOWLEDGE_SERVICE_URL=http://localhost:8912

# MCP Personnel 服务 URL
MCP_PERSONNEL_URL=http://localhost:8913
```

## 访问地址

启动所有服务后,可通过以下地址访问:

- **前端界面**: http://localhost:8911
- **Agent 服务**: http://localhost:8910
- **知识库服务**: http://localhost:8912
- **MCP Personnel**: http://localhost:8913
- **文件服务**: http://localhost:8914
- **向量存储服务**: http://localhost:8915

## 端口清理

如果端口被占用,可以使用以下脚本清理:

### Windows (PowerShell)
```powershell
.\scripts\cleanup-ports.ps1
```

### Windows (CMD)
```cmd
scripts\cleanup-ports.bat
```

### Linux/Mac
```bash
./scripts/cleanup-ports.sh
```

清理脚本会自动:
1. 从 `.env` 文件读取端口配置
2. 查找占用这些端口的进程
3. 强制终止这些进程
4. 显示清理结果

## 修改端口

如需修改端口,只需:

1. 编辑 `.env` 文件中的端口配置
2. 重启相关服务
3. 清理脚本会自动使用新的端口配置

## 注意事项

1. **端口范围**: 建议使用 8910-8920 范围,避免与常用服务冲突
2. **防火墙**: 确保防火墙允许这些端口的访问
3. **服务依赖**: 前端服务依赖 Agent 服务,Agent 服务依赖知识库服务
4. **启动顺序**: 建议按照 向量存储服务 → 文件服务 → 知识库服务 → MCP 服务 → Agent 服务 → 前端服务 的顺序启动

## 相关文件

端口配置涉及的文件:

### 配置文件
- `.env` - 主配置文件
- `.env.example` - 配置示例
- `packages/web/.env` - 前端配置文件
- `packages/web/.env.example` - 前端配置示例
- `packages/knowledge-service/.env.example` - 知识库服务配置示例

### 脚本文件
- `scripts/cleanup-ports.bat` - Windows CMD 清理脚本
- `scripts/cleanup-ports.ps1` - Windows PowerShell 清理脚本
- `scripts/cleanup-ports.sh` - Linux/Mac 清理脚本
- `start-all.bat` - 启动所有服务的脚本

### 代码文件
- `packages/web/src/config/api.ts` - 前端 API 配置(统一管理端口)
- `packages/agent-service/src/main.ts` - Agent 服务主文件
- `packages/agent-service/src/config/index.ts` - Agent 配置
- `packages/agent-service/src/config/health-check.ts` - 健康检查配置
- `packages/web/src/views/*.vue` - 前端视图文件(使用统一配置)
- `packages/knowledge-service/src/config/index.ts` - 知识库服务配置

## 故障排查

### 端口被占用
```bash
# 运行清理脚本
.\scripts\cleanup-ports.ps1

# 或手动查找进程
netstat -ano | findstr :8910
```

### 服务无法访问
1. 检查服务是否启动
2. 检查端口配置是否正确
3. 检查防火墙设置
4. 查看服务日志

### 前端无法连接后端
1. 确认 Agent 服务已启动 (http://localhost:8910)
2. 检查前端代码中的 API_BASE 配置
3. 查看浏览器控制台错误信息
