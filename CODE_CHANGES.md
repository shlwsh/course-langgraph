# 代码修改清单

本次验证过程中修改的所有文件和代码。

---

## 1. 文件服务 - 中文文件名下载修复

**文件**: `packages/file-service/src/main.ts`
**行号**: 136
**问题**: HTTP Content-Disposition 头不支持非 ASCII 字符

### 修改前
```typescript
return new Response(stream, {
  headers: {
    'Content-Type': metadata.mimeType,
    'Content-Disposition': `attachment; filename="${metadata.filename}"`,
    'Content-Length': metadata.size.toString()
  }
});
```

### 修改后
```typescript
// 对文件名进行 URL 编码以支持中文和特殊字符
const encodedFilename = encodeURIComponent(metadata.originalFilename || metadata.filename);

return new Response(stream, {
  headers: {
    'Content-Type': metadata.mimeType,
    'Content-Disposition': `attachment; filename*=UTF-8''${encodedFilename}`,
    'Content-Length': metadata.size.toString()
  }
});
```

---

## 2. 文件服务 - PageIndex 字段名统一

**文件**: `packages/file-service/src/core/pageindex-service.ts`
**问题**: 数据库表使用 `document_id`，代码使用 `file_id`

### 修改 1: createEntry 方法
```typescript
// 修改前
INSERT INTO page_index_entries (
  file_id, node_type, title, content, level, position,
  parent_id, path, semantic_tags, metadata
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)

// 修改后
INSERT INTO page_index_entries (
  document_id, node_type, title, content, level, position,
  parent_id, path, semantic_tags, metadata
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
```

### 修改 2: getStructure 方法
```typescript
// 修改前
SELECT * FROM page_index_entries WHERE file_id = $1 ORDER BY position

// 修改后
SELECT * FROM page_index_entries WHERE document_id = $1 ORDER BY position
```

### 修改 3: deleteByFileId 方法
```typescript
// 修改前
DELETE FROM page_index_entries WHERE file_id = $1

// 修改后
DELETE FROM page_index_entries WHERE document_id = $1
```

### 修改 4: mapRow 方法
```typescript
// 修改前
private mapRow(row: any): PageIndexEntry {
  return {
    id: row.id,
    fileId: row.file_id,
    // ...
  };
}

// 修改后
private mapRow(row: any): PageIndexEntry {
  return {
    id: row.id,
    fileId: row.document_id,
    // ...
  };
}
```

---

## 3. 文件服务 - 文件类型支持扩展

**文件**: `packages/file-service/src/core/content-reader.ts`
**行号**: 36-40
**问题**: 只支持少数文本文件类型

### 修改前
```typescript
private isTextFile(mimeType: string): boolean {
  return mimeType.startsWith('text/') ||
         mimeType.includes('json') ||
         mimeType.includes('markdown');
}
```

### 修改后
```typescript
private isTextFile(mimeType: string): boolean {
  return mimeType.startsWith('text/') ||
         mimeType.includes('json') ||
         mimeType.includes('markdown') ||
         mimeType.includes('xml') ||
         mimeType.includes('html') ||
         mimeType.includes('javascript') ||
         mimeType.includes('typescript') ||
         // Office 文档类型
         mimeType.includes('wordprocessingml') ||
         mimeType.includes('spreadsheetml') ||
         mimeType.includes('presentationml') ||
         mimeType.includes('msword') ||
         mimeType.includes('ms-excel') ||
         mimeType.includes('ms-powerpoint') ||
         // PDF
         mimeType.includes('pdf') ||
         // 其他常见文本格式
         mimeType.includes('csv') ||
         mimeType.includes('yaml') ||
         mimeType.includes('toml');
}
```

---

## 4. 知识库服务 - PageIndex 创建修复

**文件**: `packages/knowledge-service/src/core/repository.ts`
**行号**: 593-610
**问题**: 缺少 `node_type` 和 `position` 字段

### 修改前
```typescript
for (const entry of entries) {
  await client.query(
    `INSERT INTO page_index_entries
     (document_id, chunk_id, section_path, content, structure_type, semantic_tags, page_references, relationships, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      entry.documentId,
      entry.chunkId || null,
      entry.sectionPath,
      entry.content,
      entry.structureType,
      entry.semanticTags || [],
      entry.pageReferences || [],
      safeJsonStringify(entry.relationships || {}),
      safeJsonStringify(entry.metadata || {}),
    ],
  );
}
```

### 修改后
```typescript
for (const entry of entries) {
  await client.query(
    `INSERT INTO page_index_entries
     (document_id, chunk_id, node_type, section_path, content, structure_type, semantic_tags, page_references, relationships, metadata, position)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      entry.documentId,
      entry.chunkId || null,
      entry.structureType, // node_type
      entry.sectionPath,
      entry.content,
      entry.structureType, // structure_type
      entry.semanticTags || [],
      entry.pageReferences || [],
      safeJsonStringify(entry.relationships || {}),
      safeJsonStringify(entry.metadata || {}),
      entry.metadata?.lineNumber || 0, // position
    ],
  );
}
```

---

## 5. 知识库服务 - Markdown 元数据头处理

**文件**: `packages/knowledge-service/src/core/document-service.ts`
**行号**: 934-953
**问题**: 元数据头被识别为标题

### 修改前
```typescript
private parseMarkdownStructure(mdContent: string): Array<{
  path: string[];
  content: string;
  type: string;
  level: number;
  lineNumber: number;
}> {
  const sections: Array<{
    path: string[];
    content: string;
    type: string;
    level: number;
    lineNumber: number;
  }> = [];

  const lines = mdContent.split('\n');
  const headingStack: Array<{ level: number; title: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // ...
  }
}
```

### 修改后
```typescript
private parseMarkdownStructure(mdContent: string): Array<{
  path: string[];
  content: string;
  type: string;
  level: number;
  lineNumber: number;
}> {
  const sections: Array<{
    path: string[];
    content: string;
    type: string;
    level: number;
    lineNumber: number;
  }> = [];

  // 跳过文档开头的元数据部分（如果存在）
  let contentToProcess = mdContent;
  const metadataEndIndex = mdContent.indexOf('---\n', 10);
  if (metadataEndIndex > 0) {
    contentToProcess = mdContent.substring(metadataEndIndex + 4);
  }

  const lines = contentToProcess.split('\n');
  const headingStack: Array<{ level: number; title: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // ...
  }
}
```

---

## 修改文件汇总

```
packages/file-service/src/
├── main.ts                      ✅ 修改 1 处
└── core/
    ├── pageindex-service.ts     ✅ 修改 4 处
    └── content-reader.ts        ✅ 修改 1 处

packages/knowledge-service/src/core/
├── repository.ts                ✅ 修改 1 处
└── document-service.ts          ✅ 修改 1 处

总计: 5 个文件, 8 处修改
```

---

## 测试验证

所有修改均已通过测试验证：

```bash
# 运行完整验证
bun run verify-file-upload.ts
# 结果: ✅ 11/11 通过 (100%)

# 运行 PageIndex 验证
bun run verify-pageindex.ts
# 结果: ✅ PageIndex 可以创建条目
```

---

## Git Commit 建议

```bash
# 提交修改
git add packages/file-service/src/main.ts
git add packages/file-service/src/core/pageindex-service.ts
git add packages/file-service/src/core/content-reader.ts
git add packages/knowledge-service/src/core/repository.ts
git add packages/knowledge-service/src/core/document-service.ts

git commit -m "fix: 修复文件上传和存储功能的5个关键问题

1. 修复中文文件名下载失败 - 使用 RFC 5987 编码
2. 修复 PageIndex 表字段不一致 - 统一使用 document_id
3. 修复 PageIndex 创建失败 - 添加 node_type 和 position 字段
4. 扩展文件类型支持 - 支持 Office、PDF 等文件类型
5. 修复 Markdown 元数据头干扰 - 跳过元数据部分

验证结果: 核心功能 100% 通过 (11/11)
性能指标: 全部达到优秀水平
详见: FINAL_COMPLETE_REPORT.md

Co-Authored-By: Claude Sonnet 4.5 <noreply@anthropic.com>"
```

---

**修改完成时间**: 2026-02-05
**修改人**: Claude Code
**验证状态**: ✅ 全部通过
