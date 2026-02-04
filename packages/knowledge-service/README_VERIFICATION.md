# 文档处理验证功能

## 概述

文档处理验证功能会在文档处理完成后自动验证所有处理步骤，确保文档被正确处理。

## 验证项目

文档处理完成后会自动进行以下 6 项验证：

1. **文件存储验证** - 验证原始文件是否正确保存
2. **Markdown 文件验证** - 验证 MD 文件是否生成
3. **数据库文档记录验证** - 验证文档记录状态是否为 completed
4. **文档分块验证** - 验证是否生成分块记录
5. **PageIndex 验证** - 验证是否生成索引记录
6. **向量嵌入验证** - 验证向量数据库文件是否存在

## 验证结果

验证结果会自动输出到日志文件：`packages/knowledge-service/logs/knowledge-service.log`

### 查看验证日志

```bash
# 查看最近的验证结果
tail -100 packages/knowledge-service/logs/knowledge-service.log | grep -A 30 "文档处理验证结果"
```

### 验证成功示例

```json
{
  "message": "✅ 文档处理验证成功！所有检查项均通过",
  "checks": {
    "fileStorage": true,
    "markdownFile": true,
    "databaseDocument": true,
    "documentChunks": true,
    "pageIndex": true,
    "vectorEmbedding": true
  }
}
```

### 验证失败示例

```json
{
  "message": "⚠️ 文档处理验证未完全通过",
  "passedChecks": 5,
  "totalChecks": 6,
  "errors": ["向量数据库文件不存在"]
}
```

## 测试脚本

项目根目录提供了验证测试脚本：`verify-document-processing.ts`

### 使用方法

```bash
# 测试指定文件
bun verify-document-processing.ts "/path/to/your/file.docx"

# 使用默认测试文件
bun verify-document-processing.ts
```

### 测试输出

脚本会显示：
- 文件信息（文件名、大小、路径）
- 知识库创建结果
- 文档上传结果
- 处理进度和耗时
- 文档处理结果摘要
- 验证日志查看提示

## 实现细节

### DocumentVerification 类

位置：`packages/knowledge-service/src/core/document-verification.ts`

主要方法：
- `verify(documentId)` - 执行完整验证流程
- `verifyFileStorage()` - 验证文件存储
- `verifyMarkdownFile()` - 验证 MD 文件
- `verifyDatabaseDocument()` - 验证数据库记录
- `verifyDocumentChunks()` - 验证文档分块
- `verifyPageIndex()` - 验证 PageIndex
- `verifyVectorEmbedding()` - 验证向量嵌入

### 集成位置

验证功能已集成到 `DocumentService.processDocument()` 方法中，在文档处理完成后自动执行。

## 注意事项

1. 验证是异步执行的，不会阻塞文档处理流程
2. 验证失败不会影响文档状态，仅记录日志
3. 向量嵌入验证只检查文件存在性，不统计具体向量数量
4. PageIndex 可能为空（如果文档无结构），这不算验证失败
