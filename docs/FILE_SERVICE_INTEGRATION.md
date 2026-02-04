# 文件服务集成指南

## 概述

本文档说明如何将文件服务集成到现有项目中，包括集成架构、配置方法、使用方法和故障排查。

文件服务是一个独立的微服务，提供统一的文件管理、存储和 PageIndex 功能。通过集成文件服务，知识库服务可以使用其 PageIndex 功能，避免功能重复和维护成本。

## 集成架构

### 服务关系图

```mermaid
graph TB
    subgraph "前端层"
        WebUI[Web 前端<br/>8911]
    end
    
    subgraph "服务层"
        API[Agent 服务<br/>8910]
        Knowledge[知识库服务<br/>8912]
        FileService[文件服务<br/>8914]
        MCP[MCP 服务<br/>8913]
    end
    
    subgraph "存储层"
        PG[(PostgreSQL)]
        LocalFS[本地文件系统]
    end
    
    WebUI --> API
    WebUI --> FileService
    API --> Knowledge
    API --> FileService
    Knowledge --> FileService
    Knowledge --> PG
    FileService --> PG
    FileService --> LocalFS
    API --> MCP
    MCP --> PG
```

### 集成点

1. **启动脚本集成**
   - `start-all.bat` 自动启动文件服务
   - 端口检查和启动延迟
   - 启动状态显示

2. **健康检查集成**
   - 文件服务健康检查类
   - 前端健康检查页面显示
   - 数据库和存储状态监控

3. **知识库服务集成**
   - 文件服务适配器
   - PageIndex 功能调用
   - 降级处理机制

4. **前端界面集成**
   - 文件管理页面
   - 导航菜单项
   - API 客户端

## 配置方法

### 1. 环境变量配置

在根目录的 `.env` 文件中添加以下配置：

```bash
# 文件服务配置
FILE_SERVICE_PORT=8914
FILE_SERVICE_URL=http://localhost:8914
FILE_SERVICE_FALLBACK=false

# 文件存储配置
FILE_STORAGE_TYPE=local
FILE_STORAGE_BASE_PATH=./packages/file-service/data/uploads
FILE_STORAGE_MAX_SIZE=104857600  # 100MB

# PageIndex 配置
FILE_ENABLE_PAGEINDEX=true
FILE_PAGEINDEX_SUPPORTED_TYPES=text/plain,text/markdown,application/pdf
```

### 2. 数据库迁移

执行文件服务的数据库迁移脚本：

```bash
# Windows
scripts\migrate-file-service.bat

# Linux/Mac
bun run scripts/migrate-file-service.ts up
```

这将创建以下数据表：
- `files` - 文件元数据表
- `page_index_entries` - PageIndex 条目表
- `file_references` - 文件引用计数表

### 3. 启动服务

使用一键启动脚本：

```bash
# Windows
start-all.bat

# Linux/Mac
bun run dev
```

或手动启动文件服务：

```bash
cd packages/file-service
bun run dev
```

### 4. 验证集成

访问健康检查页面验证文件服务状态：

```
http://localhost:8911/health
```

文件服务应该显示为绿色（正常）状态。

## 使用方法

### 1. 文件上传

通过知识库服务上传文档时，会自动调用文件服务：

```typescript
// 知识库服务会自动使用文件服务
const response = await fetch('http://localhost:8912/api/documents', {
  method: 'POST',
  body: formData
})
```

### 2. PageIndex 查询

查询文档结构时，知识库服务会调用文件服务的 PageIndex API：

```typescript
// 获取文档结构
const response = await fetch(`http://localhost:8912/api/documents/${docId}/structure`)
const structure = await response.json()
```

### 3. 直接使用文件服务 API

也可以直接调用文件服务的 API：

```typescript
// 上传文件
const formData = new FormData()
formData.append('files', file)
formData.append('userId', 'user123')
formData.append('topicId', 'topic456')

const response = await fetch('http://localhost:8914/api/files/upload', {
  method: 'POST',
  body: formData
})

// 下载文件
const response = await fetch(`http://localhost:8914/api/files/${fileId}/download`)
const blob = await response.blob()

// 搜索文件
const response = await fetch('http://localhost:8914/api/search', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    keywords: '搜索关键词',
    mode: 'filename'
  })
})
```

### 4. 前端文件管理

访问前端文件管理页面：

```
http://localhost:8911/file-management
```

功能包括：
- 文件列表查看
- 文件上传（拖拽上传）
- 文件下载
- 文件删除
- 文件搜索
- PageIndex 查看器

## API 参考

### 文件管理 API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/files/upload` | POST | 上传文件 |
| `/api/files/:id/download` | GET | 下载文件 |
| `/api/files/:id` | DELETE | 删除文件 |
| `/api/files/:id/metadata` | GET | 获取文件元数据 |
| `/api/files/batch` | POST | 批量上传文件 |

### 搜索 API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/search` | POST | 搜索文件 |
| `/api/search/filename` | POST | 按文件名搜索 |
| `/api/search/content` | POST | 全文搜索 |

### PageIndex API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/pageindex/:fileId/build` | POST | 构建 PageIndex |
| `/api/pageindex/:fileId/structure` | GET | 获取文档结构 |
| `/api/pageindex/search` | POST | 搜索 PageIndex |

### 健康检查 API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/health` | GET | 健康检查 |

## 降级处理

当文件服务不可用时，知识库服务会自动降级运行：

### 降级配置

在 `.env` 文件中设置：

```bash
FILE_SERVICE_FALLBACK=true
```

### 降级行为

1. **文档上传**：继续工作，但不构建 PageIndex
2. **文档搜索**：使用向量搜索和关键词搜索，跳过 PageIndex 搜索
3. **结构查询**：返回空结构或错误提示
4. **健康检查**：显示文件服务异常状态

### 降级日志

降级时会记录详细的错误日志：

```
[知识库服务] 文件服务不可用，降级运行
[知识库服务] PageIndex 功能已禁用
[知识库服务] 错误详情: Connection refused
```

## 故障排查

### 1. 文件服务无法启动

**症状**：启动脚本显示文件服务启动失败

**可能原因**：
- 端口 8914 被占用
- 数据库连接失败
- 存储路径不存在或无权限

**解决方法**：

```bash
# 检查端口占用
netstat -ano | findstr 8914

# 清理端口
scripts\cleanup-ports.bat

# 检查数据库连接
psql -U postgres -d personnel_db -c "SELECT 1"

# 检查存储路径
dir packages\file-service\data\uploads

# 创建存储路径
mkdir packages\file-service\data\uploads
```

### 2. 健康检查显示异常

**症状**：健康检查页面显示文件服务为红色

**可能原因**：
- 文件服务未启动
- 数据库连接失败
- 存储后端不可用

**解决方法**：

```bash
# 检查文件服务进程
tasklist | findstr bun

# 查看文件服务日志
type packages\file-service\logs\file-service.log

# 重启文件服务
cd packages\file-service
bun run dev
```

### 3. 文件上传失败

**症状**：上传文件时返回错误

**可能原因**：
- 文件大小超过限制
- 存储空间不足
- 文件类型不支持
- 网络超时

**解决方法**：

```bash
# 检查文件大小限制
echo %FILE_STORAGE_MAX_SIZE%

# 检查磁盘空间
wmic logicaldisk get size,freespace,caption

# 查看错误日志
type packages\file-service\logs\file-service.log

# 增加文件大小限制（.env）
FILE_STORAGE_MAX_SIZE=209715200  # 200MB
```

### 4. PageIndex 构建失败

**症状**：文档上传成功但 PageIndex 未构建

**可能原因**：
- 文件类型不支持 PageIndex
- 文档内容解析失败
- 数据库写入失败

**解决方法**：

```bash
# 检查支持的文件类型
echo %FILE_PAGEINDEX_SUPPORTED_TYPES%

# 查看 PageIndex 日志
type packages\file-service\logs\file-service.log | findstr PageIndex

# 手动触发 PageIndex 构建
curl -X POST http://localhost:8914/api/pageindex/{fileId}/build
```

### 5. 知识库服务无法连接文件服务

**症状**：知识库服务日志显示文件服务连接失败

**可能原因**：
- 文件服务 URL 配置错误
- 网络连接问题
- 超时设置过短

**解决方法**：

```bash
# 检查文件服务 URL 配置
echo %FILE_SERVICE_URL%

# 测试连接
curl http://localhost:8914/health

# 增加超时时间（知识库服务配置）
FILE_SERVICE_TIMEOUT=60000  # 60秒

# 启用降级模式
FILE_SERVICE_FALLBACK=true
```

### 6. 前端文件管理页面无法访问

**症状**：访问 `/file-management` 返回 404

**可能原因**：
- 路由未配置
- 前端服务未重启
- 组件加载失败

**解决方法**：

```bash
# 重启前端服务
cd packages\web
bun run dev

# 检查路由配置
type packages\web\src\router\index.ts | findstr file-management

# 检查浏览器控制台错误
# 打开浏览器开发者工具查看错误信息
```

## 性能优化

### 1. 文件上传优化

```bash
# 启用并发上传
FILE_UPLOAD_CONCURRENCY=5

# 增加缓冲区大小
FILE_UPLOAD_BUFFER_SIZE=65536
```

### 2. PageIndex 优化

```bash
# 异步构建 PageIndex
FILE_PAGEINDEX_ASYNC=true

# 批量处理
FILE_PAGEINDEX_BATCH_SIZE=10
```

### 3. 搜索优化

```bash
# 启用搜索缓存
FILE_SEARCH_CACHE_ENABLED=true
FILE_SEARCH_CACHE_TTL=300  # 5分钟

# 限制搜索结果数量
FILE_SEARCH_MAX_RESULTS=100
```

## 安全考虑

### 1. 文件访问控制

```bash
# 启用访问控制
FILE_ACCESS_CONTROL=true

# 配置允许的文件类型
FILE_ALLOWED_TYPES=text/plain,text/markdown,application/pdf,application/json

# 配置禁止的文件类型
FILE_BLOCKED_TYPES=application/x-msdownload,application/x-executable
```

### 2. 文件大小限制

```bash
# 单个文件大小限制
FILE_STORAGE_MAX_SIZE=104857600  # 100MB

# 总存储空间限制
FILE_STORAGE_QUOTA=10737418240  # 10GB
```

### 3. 文件扫描

```bash
# 启用病毒扫描（需要安装 ClamAV）
FILE_VIRUS_SCAN_ENABLED=false
FILE_VIRUS_SCAN_COMMAND=clamscan
```

## 监控和日志

### 1. 日志配置

```bash
# 日志级别
FILE_LOG_LEVEL=info

# 日志文件路径
FILE_LOG_PATH=./packages/file-service/logs/file-service.log

# 日志格式
FILE_LOG_FORMAT=json
```

### 2. 监控指标

文件服务提供以下监控指标：

- 文件总数
- 存储空间使用率
- PageIndex 条目数
- 上传成功率
- 下载成功率
- 平均响应时间
- 错误率

### 3. 日志查看

```bash
# 查看最新日志
tail -f packages/file-service/logs/file-service.log

# 搜索错误日志
grep ERROR packages/file-service/logs/file-service.log

# 查看特定时间段的日志
grep "2024-01-15" packages/file-service/logs/file-service.log
```

## 备份和恢复

### 1. 数据库备份

```bash
# 备份文件服务数据表
pg_dump -U postgres -d personnel_db -t files -t page_index_entries -t file_references > file-service-backup.sql

# 恢复数据库
psql -U postgres -d personnel_db < file-service-backup.sql
```

### 2. 文件备份

```bash
# 备份文件存储
xcopy /E /I packages\file-service\data\uploads backup\uploads

# 恢复文件
xcopy /E /I backup\uploads packages\file-service\data\uploads
```

### 3. 自动备份

创建定时任务自动备份：

```bash
# Windows 任务计划程序
schtasks /create /tn "FileServiceBackup" /tr "backup-file-service.bat" /sc daily /st 02:00

# Linux cron
0 2 * * * /path/to/backup-file-service.sh
```

## 扩展和定制

### 1. 添加新的存储后端

实现 `StorageBackend` 接口：

```typescript
import { StorageBackend } from './core/storage-backend'

class S3Storage implements StorageBackend {
  async store(path: string, content: Buffer | ReadableStream): Promise<string> {
    // 实现 S3 存储逻辑
  }
  
  async retrieve(path: string): Promise<ReadableStream> {
    // 实现 S3 读取逻辑
  }
  
  // ... 其他方法
}
```

### 2. 添加新的文档解析器

实现文档解析器：

```typescript
import { DocumentParser } from './parsers/base-parser'

class CustomParser implements DocumentParser {
  async parse(content: Buffer): Promise<string> {
    // 实现解析逻辑
  }
}
```

### 3. 自定义 PageIndex 提取

扩展结构提取器：

```typescript
import { StructureExtractor } from './parsers/structure-extractor'

class CustomExtractor extends StructureExtractor {
  protected extractCustomStructure(content: string): PageIndexEntry[] {
    // 实现自定义结构提取逻辑
  }
}
```

## 相关文档

- [文件服务设计文档](../.kiro/specs/file-service/design.md)
- [PageIndex 迁移指南](./PAGEINDEX_MIGRATION.md)
- [文件服务 API 文档](../packages/file-service/docs/API.md)
- [数据库设计文档](./DATABASE_DESIGN.md)

## 技术支持

如有问题，请：

1. 查看本文档的故障排查章节
2. 查看文件服务日志
3. 查看健康检查页面
4. 提交 Issue 到项目仓库

## 更新日志

- 2024-01-26: 初始版本，完成文件服务集成
