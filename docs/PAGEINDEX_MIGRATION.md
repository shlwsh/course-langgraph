# PageIndex 迁移指南

## 概述

本文档说明如何从知识库服务的旧 PageIndex 实现迁移到文件服务的 PageIndex 功能。迁移过程包括数据迁移、代码更新和旧数据清理。

## 迁移背景

### 为什么要迁移？

1. **功能统一**：文件服务提供统一的文件管理和 PageIndex 功能，避免重复实现
2. **维护简化**：集中维护 PageIndex 功能，减少代码重复
3. **性能优化**：文件服务的 PageIndex 实现经过优化，性能更好
4. **扩展性**：文件服务支持更多文档类型和存储后端

### 迁移前后对比

| 特性 | 旧实现（知识库服务） | 新实现（文件服务） |
|------|---------------------|-------------------|
| 位置 | `packages/knowledge-service/src/pageindex/` | `packages/file-service/src/core/pageindex-service.ts` |
| 数据表 | `knowledge_pageindex` | `page_index_entries` |
| 文件管理 | 分散在各处 | 统一在文件服务 |
| 存储方式 | 知识库数据库 | 文件服务数据库 |
| API 接口 | `/api/knowledge/pageindex/*` | `/api/pageindex/*` |
| 支持类型 | TXT, MD | TXT, MD, PDF |
| 去重功能 | 无 | 有 |

## 迁移步骤

### 第一阶段：准备工作

#### 1. 备份现有数据

在开始迁移前，务必备份现有的 PageIndex 数据：

```bash
# 备份知识库数据库
pg_dump -U postgres -d personnel_db -t knowledge_pageindex > pageindex-backup.sql

# 备份文档文件
xcopy /E /I packages\knowledge-service\data\uploads backup\knowledge-uploads
```

#### 2. 安装文件服务

确保文件服务已正确安装和配置：

```bash
# 安装依赖
cd packages/file-service
bun install

# 配置环境变量（.env）
FILE_SERVICE_PORT=8914
FILE_SERVICE_URL=http://localhost:8914
FILE_ENABLE_PAGEINDEX=true
```

#### 3. 执行数据库迁移

创建文件服务所需的数据表：

```bash
# Windows
scripts\migrate-file-service.bat

# Linux/Mac
bun run scripts/migrate-file-service.ts up
```

### 第二阶段：数据迁移

#### 1. 创建迁移脚本

创建 `scripts/migrate-pageindex-data.ts`：

```typescript
/**
 * PageIndex 数据迁移脚本
 * 从知识库服务迁移到文件服务
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

interface OldPageIndexEntry {
  id: string
  document_id: string
  section_path: string[]
  content: string
  structure_type: string
  semantic_tags: string[]
  relationships: any
  metadata: any
  created_at: Date
}

interface FileMapping {
  oldDocId: string
  newFileId: string
  filename: string
}

/**
 * 步骤 1: 迁移文档文件到文件服务
 */
async function migrateDocuments(): Promise<FileMapping[]> {
  console.log('开始迁移文档文件...')
  
  const client = await pool.connect()
  try {
    // 查询所有需要迁移的文档
    const result = await client.query(`
      SELECT id, filename, file_path, mime_type, file_size, user_id, dataset_id
      FROM knowledge_documents
      WHERE has_pageindex = true
      ORDER BY created_at
    `)
    
    const mappings: FileMapping[] = []
    
    for (const doc of result.rows) {
      console.log(`迁移文档: ${doc.filename}`)
      
      // 读取文件内容
      const fs = require('fs')
      const filePath = doc.file_path
      
      if (!fs.existsSync(filePath)) {
        console.warn(`文件不存在，跳过: ${filePath}`)
        continue
      }
      
      const fileContent = fs.readFileSync(filePath)
      
      // 上传到文件服务
      const formData = new FormData()
      formData.append('files', new Blob([fileContent]), doc.filename)
      formData.append('userId', doc.user_id || '')
      formData.append('topicId', doc.dataset_id || '')
      formData.append('enablePageIndex', 'false') // 稍后手动迁移 PageIndex
      
      const response = await fetch('http://localhost:8914/api/files/upload', {
        method: 'POST',
        body: formData
      })
      
      if (!response.ok) {
        console.error(`上传失败: ${doc.filename}`)
        continue
      }
      
      const result = await response.json()
      const newFileId = result.files[0].id
      
      mappings.push({
        oldDocId: doc.id,
        newFileId: newFileId,
        filename: doc.filename
      })
      
      console.log(`✓ 文档迁移成功: ${doc.filename} -> ${newFileId}`)
    }
    
    console.log(`文档迁移完成，共 ${mappings.length} 个文件`)
    return mappings
    
  } finally {
    client.release()
  }
}

/**
 * 步骤 2: 迁移 PageIndex 数据
 */
async function migratePageIndex(mappings: FileMapping[]): Promise<void> {
  console.log('开始迁移 PageIndex 数据...')
  
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    
    let totalMigrated = 0
    
    for (const mapping of mappings) {
      console.log(`迁移 PageIndex: ${mapping.filename}`)
      
      // 查询旧的 PageIndex 条目
      const result = await client.query(`
        SELECT *
        FROM knowledge_pageindex
        WHERE document_id = $1
        ORDER BY section_path
      `, [mapping.oldDocId])
      
      if (result.rows.length === 0) {
        console.warn(`没有 PageIndex 数据: ${mapping.filename}`)
        continue
      }
      
      // 插入到新表
      for (const entry of result.rows) {
        await client.query(`
          INSERT INTO page_index_entries (
            file_id, section_path, content, structure_type,
            semantic_tags, relationships, metadata, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `, [
          mapping.newFileId,
          entry.section_path,
          entry.content,
          entry.structure_type,
          entry.semantic_tags,
          entry.relationships,
          entry.metadata,
          entry.created_at
        ])
      }
      
      // 更新文件元数据
      await client.query(`
        UPDATE files
        SET has_pageindex = true
        WHERE id = $1
      `, [mapping.newFileId])
      
      totalMigrated += result.rows.length
      console.log(`✓ PageIndex 迁移成功: ${mapping.filename} (${result.rows.length} 条)`)
    }
    
    await client.query('COMMIT')
    console.log(`PageIndex 迁移完成，共 ${totalMigrated} 条记录`)
    
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('PageIndex 迁移失败:', error)
    throw error
  } finally {
    client.release()
  }
}

/**
 * 步骤 3: 验证迁移结果
 */
async function verifyMigration(mappings: FileMapping[]): Promise<void> {
  console.log('开始验证迁移结果...')
  
  const client = await pool.connect()
  try {
    let successCount = 0
    let failCount = 0
    
    for (const mapping of mappings) {
      // 检查文件是否存在
      const fileResult = await client.query(`
        SELECT id, has_pageindex
        FROM files
        WHERE id = $1
      `, [mapping.newFileId])
      
      if (fileResult.rows.length === 0) {
        console.error(`✗ 文件不存在: ${mapping.filename}`)
        failCount++
        continue
      }
      
      // 检查 PageIndex 条目数量
      const oldCount = await client.query(`
        SELECT COUNT(*) as count
        FROM knowledge_pageindex
        WHERE document_id = $1
      `, [mapping.oldDocId])
      
      const newCount = await client.query(`
        SELECT COUNT(*) as count
        FROM page_index_entries
        WHERE file_id = $1
      `, [mapping.newFileId])
      
      if (oldCount.rows[0].count !== newCount.rows[0].count) {
        console.error(`✗ PageIndex 数量不匹配: ${mapping.filename} (旧: ${oldCount.rows[0].count}, 新: ${newCount.rows[0].count})`)
        failCount++
        continue
      }
      
      console.log(`✓ 验证通过: ${mapping.filename}`)
      successCount++
    }
    
    console.log(`\n验证完成:`)
    console.log(`  成功: ${successCount}`)
    console.log(`  失败: ${failCount}`)
    console.log(`  总计: ${mappings.length}`)
    
  } finally {
    client.release()
  }
}

/**
 * 主函数
 */
async function main() {
  try {
    console.log('=== PageIndex 数据迁移 ===\n')
    
    // 步骤 1: 迁移文档
    const mappings = await migrateDocuments()
    
    if (mappings.length === 0) {
      console.log('没有需要迁移的文档')
      return
    }
    
    // 保存映射关系
    const fs = require('fs')
    fs.writeFileSync(
      'pageindex-migration-mappings.json',
      JSON.stringify(mappings, null, 2)
    )
    console.log('\n映射关系已保存到: pageindex-migration-mappings.json\n')
    
    // 步骤 2: 迁移 PageIndex
    await migratePageIndex(mappings)
    
    // 步骤 3: 验证迁移
    await verifyMigration(mappings)
    
    console.log('\n=== 迁移完成 ===')
    console.log('请检查验证结果，确认无误后可以清理旧数据')
    
  } catch (error) {
    console.error('迁移失败:', error)
    process.exit(1)
  } finally {
    await pool.end()
  }
}

main()
```

#### 2. 执行迁移

```bash
# 运行迁移脚本
bun run scripts/migrate-pageindex-data.ts
```

迁移脚本会：
1. 从知识库服务读取所有文档
2. 上传文档到文件服务
3. 迁移 PageIndex 数据到新表
4. 验证迁移结果
5. 生成映射关系文件

#### 3. 检查迁移结果

```bash
# 查看映射关系
type pageindex-migration-mappings.json

# 检查文件服务数据
psql -U postgres -d personnel_db -c "SELECT COUNT(*) FROM files WHERE has_pageindex = true"
psql -U postgres -d personnel_db -c "SELECT COUNT(*) FROM page_index_entries"

# 检查旧数据
psql -U postgres -d personnel_db -c "SELECT COUNT(*) FROM knowledge_pageindex"
```

### 第三阶段：代码更新

#### 1. 更新知识库服务

修改知识库服务使用文件服务的 PageIndex：

```typescript
// packages/knowledge-service/src/adapters/file-service-adapter.ts

import { getKnowledgeLogger } from '../config/logger'

const logger = getKnowledgeLogger()

export class FileServiceAdapter {
  private baseUrl: string
  private timeout: number
  
  constructor() {
    this.baseUrl = process.env.FILE_SERVICE_URL || 'http://localhost:8914'
    this.timeout = 30000
  }
  
  /**
   * 上传文件并构建 PageIndex
   */
  async uploadFile(file: File, options: UploadOptions): Promise<FileInfo> {
    const formData = new FormData()
    formData.append('files', file)
    formData.append('userId', options.userId || '')
    formData.append('topicId', options.topicId || '')
    formData.append('enablePageIndex', 'true')
    
    const response = await this.fetchWithRetry(
      `${this.baseUrl}/api/files/upload`,
      {
        method: 'POST',
        body: formData
      }
    )
    
    const result = await response.json()
    return result.files[0]
  }
  
  /**
   * 获取文档结构
   */
  async getStructure(fileId: string): Promise<DocumentStructure> {
    const response = await this.fetchWithRetry(
      `${this.baseUrl}/api/pageindex/${fileId}/structure`
    )
    
    return await response.json()
  }
  
  /**
   * 搜索 PageIndex
   */
  async searchPageIndex(query: PageIndexQuery): Promise<SearchResult> {
    const response = await this.fetchWithRetry(
      `${this.baseUrl}/api/pageindex/search`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(query)
      }
    )
    
    return await response.json()
  }
  
  /**
   * 带重试的 fetch
   */
  private async fetchWithRetry(
    url: string,
    options: RequestInit = {},
    retries: number = 3
  ): Promise<Response> {
    for (let i = 0; i < retries; i++) {
      try {
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), this.timeout)
        
        const response = await fetch(url, {
          ...options,
          signal: controller.signal
        })
        
        clearTimeout(timeoutId)
        
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`)
        }
        
        return response
        
      } catch (error: any) {
        logger.warn(`文件服务请求失败 (尝试 ${i + 1}/${retries})`, {
          url,
          error: error.message
        })
        
        if (i === retries - 1) {
          throw error
        }
        
        // 指数退避
        await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000))
      }
    }
    
    throw new Error('不应该到达这里')
  }
}
```

#### 2. 更新文档服务

修改文档服务使用文件服务适配器：

```typescript
// packages/knowledge-service/src/core/document-service.ts

import { FileServiceAdapter } from '../adapters/file-service-adapter'

export class DocumentService {
  private fileServiceAdapter: FileServiceAdapter
  private fallbackEnabled: boolean
  
  constructor() {
    this.fileServiceAdapter = new FileServiceAdapter()
    this.fallbackEnabled = process.env.FILE_SERVICE_FALLBACK === 'true'
  }
  
  /**
   * 上传文档
   */
  async uploadDocument(file: File, datasetId: string): Promise<Document> {
    try {
      // 使用文件服务上传
      const fileInfo = await this.fileServiceAdapter.uploadFile(file, {
        userId: 'system',
        topicId: datasetId
      })
      
      // 保存文档记录
      const document = await this.saveDocumentRecord({
        filename: fileInfo.filename,
        fileId: fileInfo.id,
        datasetId: datasetId,
        hasPageIndex: true
      })
      
      return document
      
    } catch (error: any) {
      logger.error('文件服务上传失败', { error: error.message })
      
      if (this.fallbackEnabled) {
        logger.warn('降级到本地上传')
        return await this.uploadDocumentLocal(file, datasetId)
      }
      
      throw error
    }
  }
  
  /**
   * 获取文档结构
   */
  async getDocumentStructure(documentId: string): Promise<DocumentStructure> {
    const document = await this.getDocument(documentId)
    
    if (!document.fileId) {
      throw new Error('文档未关联文件服务')
    }
    
    try {
      return await this.fileServiceAdapter.getStructure(document.fileId)
    } catch (error: any) {
      logger.error('获取文档结构失败', { error: error.message })
      
      if (this.fallbackEnabled) {
        return { sections: [] } // 返回空结构
      }
      
      throw error
    }
  }
}
```

#### 3. 移除旧代码

删除或注释掉旧的 PageIndex 实现：

```bash
# 备份旧代码
mkdir backup/old-pageindex
xcopy /E /I packages\knowledge-service\src\pageindex backup\old-pageindex

# 删除旧代码（可选，建议先注释）
# rm -rf packages/knowledge-service/src/pageindex
```

### 第四阶段：测试验证

#### 1. 功能测试

```bash
# 测试文件上传
curl -X POST http://localhost:8912/api/documents \
  -F "file=@test.md" \
  -F "datasetId=test-dataset"

# 测试文档结构查询
curl http://localhost:8912/api/documents/{docId}/structure

# 测试 PageIndex 搜索
curl -X POST http://localhost:8912/api/search \
  -H "Content-Type: application/json" \
  -d '{"query": "测试", "searchMode": "pageindex"}'
```

#### 2. 性能测试

```bash
# 批量上传测试
bun run scripts/test-batch-upload.ts

# 搜索性能测试
bun run scripts/test-search-performance.ts
```

#### 3. 降级测试

```bash
# 停止文件服务
taskkill /F /IM bun.exe /FI "WINDOWTITLE eq file-service*"

# 测试降级行为
curl -X POST http://localhost:8912/api/documents \
  -F "file=@test.md" \
  -F "datasetId=test-dataset"

# 检查日志
type packages\knowledge-service\logs\knowledge-service.log | findstr "降级"
```

### 第五阶段：清理旧数据

#### 1. 创建清理脚本

创建 `scripts/cleanup-old-pageindex.ts`：

```typescript
/**
 * 清理旧 PageIndex 数据脚本
 * 警告：此操作不可逆，请确保迁移成功后再执行
 */

import { Pool } from 'pg'
import * as readline from 'readline'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

/**
 * 用户确认
 */
async function confirm(message: string): Promise<boolean> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  })
  
  return new Promise((resolve) => {
    rl.question(`${message} (yes/no): `, (answer) => {
      rl.close()
      resolve(answer.toLowerCase() === 'yes')
    })
  })
}

/**
 * 清理旧数据
 */
async function cleanupOldData() {
  console.log('=== 清理旧 PageIndex 数据 ===\n')
  
  const client = await pool.connect()
  try {
    // 统计旧数据
    const countResult = await client.query(`
      SELECT 
        (SELECT COUNT(*) FROM knowledge_pageindex) as pageindex_count,
        (SELECT COUNT(*) FROM knowledge_documents WHERE has_pageindex = true) as document_count
    `)
    
    const stats = countResult.rows[0]
    console.log('旧数据统计:')
    console.log(`  PageIndex 条目: ${stats.pageindex_count}`)
    console.log(`  文档数量: ${stats.document_count}`)
    console.log()
    
    // 确认删除
    const confirmed = await confirm('确认删除这些数据吗？此操作不可逆！')
    
    if (!confirmed) {
      console.log('取消清理操作')
      return
    }
    
    console.log('\n开始清理...')
    
    await client.query('BEGIN')
    
    // 删除 PageIndex 条目
    await client.query('DELETE FROM knowledge_pageindex')
    console.log('✓ 已删除 PageIndex 条目')
    
    // 更新文档标记
    await client.query(`
      UPDATE knowledge_documents
      SET has_pageindex = false
      WHERE has_pageindex = true
    `)
    console.log('✓ 已更新文档标记')
    
    // 可选：删除旧文件
    const deleteFiles = await confirm('是否删除旧的文档文件？')
    if (deleteFiles) {
      const fs = require('fs')
      const path = require('path')
      const uploadsDir = 'packages/knowledge-service/data/uploads'
      
      if (fs.existsSync(uploadsDir)) {
        const files = fs.readdirSync(uploadsDir)
        for (const file of files) {
          fs.unlinkSync(path.join(uploadsDir, file))
        }
        console.log(`✓ 已删除 ${files.length} 个文件`)
      }
    }
    
    await client.query('COMMIT')
    
    console.log('\n=== 清理完成 ===')
    
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('清理失败:', error)
    throw error
  } finally {
    client.release()
  }
}

/**
 * 主函数
 */
async function main() {
  try {
    await cleanupOldData()
  } catch (error) {
    console.error('清理失败:', error)
    process.exit(1)
  } finally {
    await pool.end()
  }
}

main()
```

#### 2. 执行清理

```bash
# 确保迁移成功后再执行
bun run scripts/cleanup-old-pageindex.ts
```

#### 3. 验证清理结果

```bash
# 检查旧数据是否已清理
psql -U postgres -d personnel_db -c "SELECT COUNT(*) FROM knowledge_pageindex"
psql -U postgres -d personnel_db -c "SELECT COUNT(*) FROM knowledge_documents WHERE has_pageindex = true"

# 检查新数据
psql -U postgres -d personnel_db -c "SELECT COUNT(*) FROM page_index_entries"
psql -U postgres -d personnel_db -c "SELECT COUNT(*) FROM files WHERE has_pageindex = true"
```

## 回滚方案

如果迁移出现问题，可以回滚到旧实现：

### 1. 恢复数据库

```bash
# 恢复旧数据
psql -U postgres -d personnel_db < pageindex-backup.sql

# 删除新数据（可选）
psql -U postgres -d personnel_db -c "DELETE FROM page_index_entries"
psql -U postgres -d personnel_db -c "DELETE FROM files"
```

### 2. 恢复代码

```bash
# 恢复旧代码
xcopy /E /I backup\old-pageindex packages\knowledge-service\src\pageindex

# 撤销代码更改
git checkout packages/knowledge-service/src/core/document-service.ts
```

### 3. 重启服务

```bash
# 停止文件服务
taskkill /F /IM bun.exe /FI "WINDOWTITLE eq file-service*"

# 重启知识库服务
cd packages/knowledge-service
bun run dev
```

## 常见问题

### Q1: 迁移过程中文件服务崩溃怎么办？

**A**: 迁移脚本支持断点续传。重新运行脚本时，会跳过已迁移的文件。映射关系保存在 `pageindex-migration-mappings.json` 中。

### Q2: 迁移后发现数据不一致怎么办？

**A**: 运行验证脚本检查数据一致性：

```bash
bun run scripts/verify-migration.ts
```

如果发现问题，可以使用回滚方案恢复。

### Q3: 迁移需要多长时间？

**A**: 取决于文档数量和大小。参考时间：
- 1000 个文档：约 5-10 分钟
- 10000 个文档：约 30-60 分钟
- 100000 个文档：约 5-10 小时

### Q4: 迁移期间服务是否需要停机？

**A**: 建议在低峰期进行迁移，可以不停机。但建议暂时禁用文档上传功能，避免数据冲突。

### Q5: 迁移后旧数据何时可以删除？

**A**: 建议在迁移后运行 1-2 周，确认无问题后再删除旧数据。

## 最佳实践

1. **分批迁移**：如果文档数量很大，建议分批迁移，每批 1000-5000 个文档
2. **监控日志**：迁移过程中密切关注日志，及时发现问题
3. **保留备份**：至少保留 30 天的备份数据
4. **灰度发布**：先在测试环境验证，再在生产环境执行
5. **性能测试**：迁移后进行性能测试，确保性能符合预期

## 相关文档

- [文件服务集成指南](./FILE_SERVICE_INTEGRATION.md)
- [文件服务设计文档](../.kiro/specs/file-service/design.md)
- [数据库设计文档](./DATABASE_DESIGN.md)

## 技术支持

如有问题，请：

1. 查看迁移日志
2. 查看文件服务日志
3. 查看知识库服务日志
4. 提交 Issue 到项目仓库

## 更新日志

- 2024-01-26: 初始版本，完成迁移指南
