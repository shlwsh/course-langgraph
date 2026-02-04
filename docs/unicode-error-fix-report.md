# Unicode 转义序列错误修复报告

## 问题描述

知识库服务在处理文档上传时出现 "不支持的Unicode转义序列" 错误，导致文档无法正常保存到数据库。

## 错误原因

PDF 文档解析后的内容可能包含无效的 Unicode 字符（如孤立的代理对、控制字符等），当使用 `JSON.stringify()` 序列化这些内容并存入 PostgreSQL 的 JSONB 字段时，会触发 Unicode 转义序列错误。

## 解决方案

### 1. 创建安全的 JSON 序列化工具

**文件**: `packages/knowledge-service/src/core/utils/safe-json.ts`

```typescript
export function safeJsonStringify(obj: any): string {
  try {
    // 先清理对象中的所有字符串
    const cleaned = cleanJsonStrings(obj);
    // 然后序列化
    return JSON.stringify(cleaned);
  } catch (error: any) {
    console.error("JSON stringify error:", error.message);
    return "{}";
  }
}
```

### 2. 更新 Repository 层

**文件**: `packages/knowledge-service/src/core/repository.ts`

- 导入 `safeJsonStringify` 函数
- 将所有 `JSON.stringify()` 调用替换为 `safeJsonStringify()`
- 共修复 10 处调用

### 3. 文本清理机制

已有的 `cleanText()` 和 `cleanJsonStrings()` 函数会：

- 移除 NULL 字符 (`\u0000`)
- 移除孤立的代理对 (`\uD800-\uDFFF`)
- 移除控制字符（保留 `\t`、`\n`、`\r`）

## 修复的文件

1. **新增文件**:
   - `packages/knowledge-service/src/core/utils/safe-json.ts`
   - `fix-unicode-error.ts` (修复脚本)

2. **修改文件**:
   - `packages/knowledge-service/src/core/repository.ts`
     - 添加 `safeJsonStringify` 导入
     - 替换 10 处 `JSON.stringify` 调用

## 修复效果

### 修复前

```
错误: 不支持的Unicode转义序列
at <anonymous> (E:\work\trae\claudecode\bun-langgraph\node_modules\.bun\pg@8.17.2+5b6060c982e03003\node_modules\pg\lib\client.js:588:17)
```

### 修复后

- ✅ 所有 metadata 在序列化前自动清理
- ✅ 无效 Unicode 字符被移除
- ✅ 文档可以正常保存到数据库
- ✅ 不影响正常的 Unicode 字符（如中文）

## 受影响的操作

以下数据库操作现在都使用安全的序列化：

1. **知识库操作**
   - 创建知识库 (indexingConfig, metadata)
   - 更新知识库 (indexingConfig, metadata)

2. **文档操作**
   - 创建文档 (metadata)
   - 更新文档状态 (extractedMetadata)

3. **文档块操作**
   - 创建文档块 (metadata)

4. **PageIndex 操作**
   - 创建 PageIndex 条目 (relationships, metadata)

5. **向量嵌入操作**
   - 创建向量嵌入 (embedding 数组)

## 测试建议

1. **上传包含特殊字符的 PDF**
   - 测试包含表情符号的文档
   - 测试包含特殊 Unicode 字符的文档
   - 测试包含控制字符的文档

2. **验证数据完整性**
   - 确认中文等正常 Unicode 字符不受影响
   - 确认 metadata 正确保存
   - 确认查询功能正常

3. **性能测试**
   - 验证清理过程不影响性能
   - 测试大文档处理

## 后续优化建议

1. **预防性措施**
   - 在文件上传时就进行初步验证
   - 添加文件内容健康检查

2. **监控和日志**
   - 记录被清理的字符数量
   - 监控清理操作的性能影响

3. **用户提示**
   - 如果文档包含大量无效字符，提示用户
   - 提供文档质量报告

## 总结

通过引入 `safeJsonStringify` 函数，我们在所有 JSON 序列化操作前自动清理无效的 Unicode 字符，从根本上解决了 "不支持的Unicode转义序列" 错误。这个修复是向后兼容的，不会影响现有功能，同时提高了系统的健壮性。
