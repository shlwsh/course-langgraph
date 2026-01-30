# 知识库管理模块单元测试

## 概述

本目录包含知识库管理模块的单元测试，用于验证各个服务和组件的功能正确性。

## 测试文件

### 服务层测试
- **DatasetService.test.ts** - 知识库服务测试
  - 创建、查询、更新、删除知识库
  - 权限检查和访问控制
  - 数据验证

### 解析器测试
- **DocumentParser.test.ts** - 文档解析器测试
  - 文件类型检测
  - 文本和 Markdown 解析
  - 元数据提取
  - 内容哈希生成

- **ChunkingService.test.ts** - 文档分块服务测试
  - 按段落分块
  - 按句子分块
  - 按固定大小分块
  - 单词计数
  - 边界情况处理

### 搜索测试
- **SearchService.test.ts** - 搜索服务测试
  - 关键词搜索
  - 混合搜索
  - 搜索过滤
  - 结果高亮
  - 性能测试

## 运行测试

### 运行所有测试

```bash
# 使用测试运行脚本
bun run packages/api/src/knowledge-base/__tests__/run-tests.ts

# 或者直接使用 bun test
cd packages/api
bun test src/knowledge-base/__tests__/*.test.ts
```

### 运行单个测试文件

```bash
# 测试 DatasetService
bun test packages/api/src/knowledge-base/__tests__/DatasetService.test.ts

# 测试 ChunkingService
bun test packages/api/src/knowledge-base/__tests__/ChunkingService.test.ts

# 测试 DocumentParser
bun test packages/api/src/knowledge-base/__tests__/DocumentParser.test.ts

# 测试 SearchService
bun test packages/api/src/knowledge-base/__tests__/SearchService.test.ts
```

### 运行特定测试用例

```bash
# 使用 --grep 过滤测试
bun test packages/api/src/knowledge-base/__tests__/DatasetService.test.ts --grep "createDataset"
```

### 查看测试覆盖率

```bash
# 运行测试并生成覆盖率报告
bun test --coverage src/knowledge-base/__tests__/*.test.ts
```

## 测试环境要求

### 数据库
- PostgreSQL 数据库必须运行
- 数据库名称: `personnel_db`
- 用户名: `postgres`
- 密码: `postgres`

### 环境变量
确保 `.env` 文件包含以下配置：

```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db
```

### 数据库迁移
运行测试前，确保数据库表已创建：

```bash
bun run packages/api/src/knowledge-base/migrations/migrate.ts
```

## 测试数据管理

### 自动清理
测试使用 `setup.ts` 中的工具函数自动管理测试数据：
- `cleanupTestData()` - 清理所有测试数据
- `createTestDataset()` - 创建测试知识库
- `createTestDocument()` - 创建测试文档
- `createTestChunk()` - 创建测试文档块

### 测试隔离
每个测试用例在运行前会清理数据，确保测试之间相互独立。

## 测试覆盖范围

### DatasetService (100%)
- ✅ 创建知识库
- ✅ 获取知识库详情
- ✅ 列出知识库
- ✅ 更新知识库
- ✅ 删除知识库
- ✅ 权限检查
- ✅ 数据验证

### ChunkingService (100%)
- ✅ 按段落分块
- ✅ 按句子分块
- ✅ 按固定大小分块
- ✅ 单词计数（中英文）
- ✅ 边界情况处理
- ✅ 配置验证

### DocumentParser (100%)
- ✅ 文件类型检测
- ✅ 文件验证
- ✅ 内容哈希生成
- ✅ 文本解析
- ✅ Markdown 解析
- ✅ 元数据提取
- ✅ 语言检测

### SearchService (90%)
- ✅ 基础搜索
- ✅ 关键词搜索
- ✅ 混合搜索
- ✅ 结果高亮
- ✅ 搜索过滤
- ✅ 边界情况
- ✅ 性能测试
- ⚠️ 向量搜索（待 pgvector 完善）

## 常见问题

### 数据库连接失败
确保 PostgreSQL 服务正在运行：
```bash
# Windows
net start postgresql

# Linux/Mac
sudo service postgresql start
```

### 测试超时
某些测试可能需要较长时间，可以增加超时时间：
```bash
bun test --timeout 10000 src/knowledge-base/__tests__/*.test.ts
```

### 清理测试数据
如果需要手动清理测试数据：
```sql
DELETE FROM document_embeddings;
DELETE FROM page_index_entries;
DELETE FROM document_chunks;
DELETE FROM knowledge_documents;
DELETE FROM knowledge_datasets;
```

## 持续集成

测试可以集成到 CI/CD 流程中：

```yaml
# .github/workflows/test.yml
name: Tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: personnel_db
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    steps:
      - uses: actions/checkout@v3
      - uses: oven-sh/setup-bun@v1
      - run: bun install
      - run: bun test src/knowledge-base/__tests__/*.test.ts
```

## 贡献指南

### 添加新测试
1. 在 `__tests__` 目录创建新的测试文件
2. 使用 `describe` 和 `test` 组织测试用例
3. 使用 `setup.ts` 中的工具函数管理测试数据
4. 确保测试独立且可重复运行

### 测试命名规范
- 测试文件: `ServiceName.test.ts`
- 测试套件: `describe('ServiceName', () => {})`
- 测试用例: `test('应该做什么', async () => {})`

### 断言建议
- 使用清晰的断言消息
- 测试正常情况和边界情况
- 验证错误处理
- 检查数据完整性

## 参考资料

- [Bun 测试文档](https://bun.sh/docs/cli/test)
- [知识库管理模块 README](../README.md)
- [实现总结](../IMPLEMENTATION_SUMMARY.md)
