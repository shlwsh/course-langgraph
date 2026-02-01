# 知识库高级功能设计方案

**文档版本**: v1.0  
**创建时间**: 2026-01-31  
**状态**: 设计阶段

---

## 📋 目录

1. [用户认证和授权系统](#1-用户认证和授权系统)
2. [数据源同步系统](#2-数据源同步系统)
3. [OCR 和 STT 系统](#3-ocr-和-stt-系统)

---

## 1. 用户认证和授权系统

### 1.1 概述

实现完整的用户认证和授权系统，支持多租户、角色权限管理和细粒度的资源访问控制。

### 1.2 核心功能

#### 1.2.1 用户认证
- **注册和登录**
  - 邮箱 + 密码
  - OAuth 2.0（Google, GitHub, Microsoft）
  - SSO（单点登录）
  - 多因素认证（MFA）

- **会话管理**
  - JWT Token
  - Refresh Token
  - Token 过期和刷新
  - 设备管理

#### 1.2.2 用户授权
- **角色系统**
  - 超级管理员（Super Admin）
  - 组织管理员（Org Admin）
  - 知识库管理员（KB Admin）
  - 编辑者（Editor）
  - 查看者（Viewer）

- **权限系统**
  - 知识库级别权限
  - 文档级别权限
  - 操作级别权限（CRUD）
  - 搜索权限

#### 1.2.3 多租户支持
- **组织管理**
  - 组织创建和配置
  - 成员管理
  - 团队管理
  - 配额管理

- **资源隔离**
  - 数据隔离
  - 存储隔离
  - 计算资源隔离

### 1.3 数据库设计


```sql
-- 用户表
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    display_name VARCHAR(100),
    avatar_url TEXT,
    email_verified BOOLEAN DEFAULT FALSE,
    mfa_enabled BOOLEAN DEFAULT FALSE,
    mfa_secret VARCHAR(255),
    status VARCHAR(20) DEFAULT 'active', -- active, suspended, deleted
    last_login_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 组织表
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    logo_url TEXT,
    plan VARCHAR(50) DEFAULT 'free', -- free, pro, enterprise
    max_members INTEGER DEFAULT 5,
    max_storage_gb INTEGER DEFAULT 10,
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 组织成员表
CREATE TABLE organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL, -- owner, admin, member, viewer
    invited_by UUID REFERENCES users(id),
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(organization_id, user_id)
);

-- 角色表
CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    permissions JSONB NOT NULL, -- {"datasets": ["read", "write"], "documents": ["read"]}
    is_system BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(organization_id, name)
);

-- 知识库权限表
CREATE TABLE dataset_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id UUID REFERENCES datasets(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL, -- owner, editor, viewer
    granted_by UUID REFERENCES users(id),
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(dataset_id, user_id)
);

-- OAuth 连接表
CREATE TABLE oauth_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL, -- google, github, microsoft
    provider_user_id VARCHAR(255) NOT NULL,
    access_token TEXT,
    refresh_token TEXT,
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(provider, provider_user_id)
);

-- 会话表
CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    refresh_token_hash VARCHAR(255),
    device_info JSONB,
    ip_address INET,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 审计日志表
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    organization_id UUID REFERENCES organizations(id),
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50),
    resource_id UUID,
    details JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_org_members_org ON organization_members(organization_id);
CREATE INDEX idx_org_members_user ON organization_members(user_id);
CREATE INDEX idx_dataset_perms_dataset ON dataset_permissions(dataset_id);
CREATE INDEX idx_dataset_perms_user ON dataset_permissions(user_id);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_token ON sessions(token_hash);
CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_org ON audit_logs(organization_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at);
```

### 1.4 API 设计


#### 认证 API

```typescript
// 注册
POST /api/auth/register
{
  "email": "user@example.com",
  "password": "password123",
  "displayName": "John Doe"
}

// 登录
POST /api/auth/login
{
  "email": "user@example.com",
  "password": "password123"
}

// OAuth 登录
GET /api/auth/oauth/:provider/authorize
GET /api/auth/oauth/:provider/callback

// 刷新 Token
POST /api/auth/refresh
{
  "refreshToken": "..."
}

// 登出
POST /api/auth/logout

// 启用 MFA
POST /api/auth/mfa/enable
GET /api/auth/mfa/qrcode

// 验证 MFA
POST /api/auth/mfa/verify
{
  "code": "123456"
}
```

#### 用户管理 API

```typescript
// 获取当前用户信息
GET /api/users/me

// 更新用户信息
PATCH /api/users/me
{
  "displayName": "New Name",
  "avatarUrl": "https://..."
}

// 修改密码
POST /api/users/me/password
{
  "currentPassword": "old",
  "newPassword": "new"
}

// 获取用户会话列表
GET /api/users/me/sessions

// 撤销会话
DELETE /api/users/me/sessions/:sessionId
```

#### 组织管理 API

```typescript
// 创建组织
POST /api/organizations
{
  "name": "My Organization",
  "slug": "my-org"
}

// 获取组织列表
GET /api/organizations

// 获取组织详情
GET /api/organizations/:orgId

// 更新组织
PATCH /api/organizations/:orgId

// 邀请成员
POST /api/organizations/:orgId/members
{
  "email": "user@example.com",
  "role": "member"
}

// 移除成员
DELETE /api/organizations/:orgId/members/:userId

// 更新成员角色
PATCH /api/organizations/:orgId/members/:userId
{
  "role": "admin"
}
```

#### 权限管理 API

```typescript
// 授予知识库权限
POST /api/datasets/:datasetId/permissions
{
  "userId": "uuid",
  "role": "editor"
}

// 撤销知识库权限
DELETE /api/datasets/:datasetId/permissions/:userId

// 获取知识库权限列表
GET /api/datasets/:datasetId/permissions

// 检查用户权限
GET /api/datasets/:datasetId/permissions/check
```

### 1.5 中间件实现


```typescript
// 认证中间件
export const authenticate = async (c: Context, next: Next) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  
  if (!token) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  
  try {
    const payload = await verifyJWT(token);
    const user = await getUserById(payload.userId);
    
    if (!user || user.status !== 'active') {
      return c.json({ error: 'Invalid user' }, 401);
    }
    
    c.set('user', user);
    await next();
  } catch (error) {
    return c.json({ error: 'Invalid token' }, 401);
  }
};

// 权限检查中间件
export const authorize = (resource: string, action: string) => {
  return async (c: Context, next: Next) => {
    const user = c.get('user');
    const resourceId = c.req.param('id');
    
    const hasPermission = await checkPermission(
      user.id,
      resource,
      resourceId,
      action
    );
    
    if (!hasPermission) {
      return c.json({ error: 'Forbidden' }, 403);
    }
    
    await next();
  };
};

// 组织上下文中间件
export const organizationContext = async (c: Context, next: Next) => {
  const user = c.get('user');
  const orgId = c.req.header('X-Organization-Id');
  
  if (orgId) {
    const membership = await getOrganizationMembership(user.id, orgId);
    if (!membership) {
      return c.json({ error: 'Not a member of this organization' }, 403);
    }
    c.set('organization', membership.organization);
    c.set('organizationRole', membership.role);
  }
  
  await next();
};

// 使用示例
app.get('/api/datasets/:id',
  authenticate,
  authorize('dataset', 'read'),
  async (c) => {
    // 处理请求
  }
);
```

### 1.6 安全考虑

#### 密码安全
- 使用 bcrypt 或 argon2 加密密码
- 最小密码强度要求
- 密码历史记录（防止重用）
- 密码重置流程

#### Token 安全
- JWT 使用 RS256 签名
- Token 短期有效（15分钟）
- Refresh Token 长期有效（30天）
- Token 轮换机制

#### API 安全
- Rate Limiting（限流）
- CORS 配置
- CSRF 保护
- SQL 注入防护
- XSS 防护

#### 审计和监控
- 所有敏感操作记录审计日志
- 异常登录检测
- 权限变更通知
- 定期安全审计

### 1.7 实现优先级

**P0 - 必须实现**
- ✅ 基础认证（注册、登录、登出）
- ✅ JWT Token 管理
- ✅ 基础权限检查

**P1 - 高优先级**
- ⏳ 组织和多租户
- ⏳ 角色和权限系统
- ⏳ OAuth 登录

**P2 - 中优先级**
- ⏳ MFA 多因素认证
- ⏳ 审计日志
- ⏳ 会话管理

**P3 - 低优先级**
- ⏳ SSO 单点登录
- ⏳ 高级权限策略
- ⏳ 安全监控和告警

---

## 2. 数据源同步系统

### 2.1 概述

实现自动化的数据源同步系统，支持从多种外部数据源（Notion、Web、云存储等）自动同步内容到知识库。

### 2.2 支持的数据源

#### 2.2.1 Notion
- **同步内容**
  - Notion 页面
  - Notion 数据库
  - 嵌套页面结构
  - 附件和图片

- **同步模式**
  - 全量同步
  - 增量同步
  - 实时同步（Webhook）

#### 2.2.2 Web 爬虫
- **爬取目标**
  - 单个网页
  - 整站爬取
  - Sitemap 爬取
  - RSS/Atom 订阅

- **爬取策略**
  - 深度限制
  - URL 过滤
  - 内容提取规则
  - 去重和更新检测

#### 2.2.3 云存储
- **支持平台**
  - Google Drive
  - Dropbox
  - OneDrive
  - S3 兼容存储

- **同步内容**
  - 文档文件
  - 文件夹结构
  - 文件元数据
  - 版本历史

#### 2.2.4 其他数据源
- **API 集成**
  - Confluence
  - GitHub Wiki
  - GitBook
  - Slack 消息

- **数据库**
  - MySQL
  - PostgreSQL
  - MongoDB

### 2.3 数据库设计


```sql
-- 数据源配置表
CREATE TABLE data_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id UUID REFERENCES datasets(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL, -- notion, web, gdrive, dropbox, etc.
    config JSONB NOT NULL, -- 数据源特定配置
    credentials JSONB, -- 加密的凭证信息
    sync_mode VARCHAR(50) DEFAULT 'manual', -- manual, scheduled, realtime
    sync_schedule VARCHAR(100), -- cron 表达式
    last_sync_at TIMESTAMP,
    last_sync_status VARCHAR(50), -- success, failed, running
    last_sync_error TEXT,
    sync_stats JSONB, -- 同步统计信息
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 同步任务表
CREATE TABLE sync_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source_id UUID REFERENCES data_sources(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL, -- pending, running, completed, failed
    sync_type VARCHAR(50) NOT NULL, -- full, incremental
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    items_total INTEGER DEFAULT 0,
    items_processed INTEGER DEFAULT 0,
    items_added INTEGER DEFAULT 0,
    items_updated INTEGER DEFAULT 0,
    items_deleted INTEGER DEFAULT 0,
    items_failed INTEGER DEFAULT 0,
    error_message TEXT,
    logs JSONB[], -- 同步日志
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 同步项目表（跟踪每个同步的项目）
CREATE TABLE sync_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source_id UUID REFERENCES data_sources(id) ON DELETE CASCADE,
    document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
    external_id VARCHAR(500) NOT NULL, -- 外部系统的 ID
    external_url TEXT,
    title VARCHAR(500),
    content_hash VARCHAR(64), -- 用于检测内容变化
    last_synced_at TIMESTAMP,
    sync_status VARCHAR(50), -- synced, modified, deleted
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(data_source_id, external_id)
);

-- Webhook 配置表
CREATE TABLE webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_source_id UUID REFERENCES data_sources(id) ON DELETE CASCADE,
    webhook_url TEXT NOT NULL,
    secret VARCHAR(255),
    events TEXT[] NOT NULL, -- ['page.created', 'page.updated', 'page.deleted']
    enabled BOOLEAN DEFAULT TRUE,
    last_triggered_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX idx_data_sources_dataset ON data_sources(dataset_id);
CREATE INDEX idx_data_sources_type ON data_sources(type);
CREATE INDEX idx_sync_jobs_source ON sync_jobs(data_source_id);
CREATE INDEX idx_sync_jobs_status ON sync_jobs(status);
CREATE INDEX idx_sync_items_source ON sync_items(data_source_id);
CREATE INDEX idx_sync_items_document ON sync_items(document_id);
CREATE INDEX idx_sync_items_external ON sync_items(data_source_id, external_id);
```

### 2.4 Notion 同步实现


```typescript
// Notion 同步服务
export class NotionSyncService {
  private notionClient: Client;
  
  constructor(private dataSource: DataSource) {
    this.notionClient = new Client({
      auth: dataSource.credentials.apiKey
    });
  }
  
  /**
   * 全量同步
   */
  async fullSync(): Promise<SyncResult> {
    const job = await this.createSyncJob('full');
    
    try {
      // 1. 获取所有页面
      const pages = await this.getAllPages();
      job.items_total = pages.length;
      
      // 2. 处理每个页面
      for (const page of pages) {
        try {
          await this.syncPage(page);
          job.items_processed++;
          job.items_added++;
        } catch (error) {
          job.items_failed++;
          this.logError(job, page.id, error);
        }
      }
      
      // 3. 完成同步
      await this.completeSyncJob(job, 'completed');
      return { success: true, job };
      
    } catch (error) {
      await this.completeSyncJob(job, 'failed', error.message);
      throw error;
    }
  }
  
  /**
   * 增量同步
   */
  async incrementalSync(): Promise<SyncResult> {
    const job = await this.createSyncJob('incremental');
    const lastSyncAt = this.dataSource.last_sync_at;
    
    try {
      // 1. 获取变更的页面
      const changes = await this.getChangedPages(lastSyncAt);
      job.items_total = changes.length;
      
      // 2. 处理变更
      for (const change of changes) {
        try {
          if (change.type === 'created' || change.type === 'updated') {
            await this.syncPage(change.page);
            job.items_updated++;
          } else if (change.type === 'deleted') {
            await this.deletePage(change.pageId);
            job.items_deleted++;
          }
          job.items_processed++;
        } catch (error) {
          job.items_failed++;
          this.logError(job, change.pageId, error);
        }
      }
      
      await this.completeSyncJob(job, 'completed');
      return { success: true, job };
      
    } catch (error) {
      await this.completeSyncJob(job, 'failed', error.message);
      throw error;
    }
  }
  
  /**
   * 同步单个页面
   */
  private async syncPage(page: NotionPage): Promise<void> {
    // 1. 获取页面内容
    const blocks = await this.getPageBlocks(page.id);
    const content = this.blocksToMarkdown(blocks);
    
    // 2. 计算内容哈希
    const contentHash = this.calculateHash(content);
    
    // 3. 检查是否需要更新
    const syncItem = await this.getSyncItem(page.id);
    if (syncItem && syncItem.content_hash === contentHash) {
      return; // 内容未变化，跳过
    }
    
    // 4. 创建或更新文档
    const document = await this.createOrUpdateDocument({
      datasetId: this.dataSource.dataset_id,
      title: this.getPageTitle(page),
      content,
      metadata: {
        notionPageId: page.id,
        notionUrl: page.url,
        lastEditedTime: page.last_edited_time,
        createdTime: page.created_time
      }
    });
    
    // 5. 更新同步项目
    await this.updateSyncItem({
      data_source_id: this.dataSource.id,
      document_id: document.id,
      external_id: page.id,
      external_url: page.url,
      title: this.getPageTitle(page),
      content_hash: contentHash,
      last_synced_at: new Date(),
      sync_status: 'synced'
    });
  }
  
  /**
   * 将 Notion blocks 转换为 Markdown
   */
  private blocksToMarkdown(blocks: Block[]): string {
    let markdown = '';
    
    for (const block of blocks) {
      switch (block.type) {
        case 'paragraph':
          markdown += this.richTextToMarkdown(block.paragraph.rich_text) + '\n\n';
          break;
        case 'heading_1':
          markdown += '# ' + this.richTextToMarkdown(block.heading_1.rich_text) + '\n\n';
          break;
        case 'heading_2':
          markdown += '## ' + this.richTextToMarkdown(block.heading_2.rich_text) + '\n\n';
          break;
        case 'heading_3':
          markdown += '### ' + this.richTextToMarkdown(block.heading_3.rich_text) + '\n\n';
          break;
        case 'bulleted_list_item':
          markdown += '- ' + this.richTextToMarkdown(block.bulleted_list_item.rich_text) + '\n';
          break;
        case 'numbered_list_item':
          markdown += '1. ' + this.richTextToMarkdown(block.numbered_list_item.rich_text) + '\n';
          break;
        case 'code':
          markdown += '```' + block.code.language + '\n';
          markdown += this.richTextToMarkdown(block.code.rich_text);
          markdown += '\n```\n\n';
          break;
        // ... 更多 block 类型
      }
    }
    
    return markdown;
  }
  
  /**
   * Webhook 处理
   */
  async handleWebhook(event: NotionWebhookEvent): Promise<void> {
    switch (event.type) {
      case 'page.created':
      case 'page.updated':
        await this.syncPage(event.page);
        break;
      case 'page.deleted':
        await this.deletePage(event.pageId);
        break;
    }
  }
}
```

### 2.5 Web 爬虫实现


```typescript
// Web 爬虫服务
export class WebCrawlerService {
  private crawler: Crawler;
  
  constructor(private dataSource: DataSource) {
    this.crawler = new Crawler({
      maxDepth: dataSource.config.maxDepth || 3,
      maxPages: dataSource.config.maxPages || 100,
      respectRobotsTxt: true,
      userAgent: 'KnowledgeBase-Bot/1.0'
    });
  }
  
  /**
   * 爬取网站
   */
  async crawl(): Promise<SyncResult> {
    const job = await this.createSyncJob('full');
    const startUrl = this.dataSource.config.startUrl;
    
    try {
      // 1. 配置爬虫
      this.crawler.on('page', async (page) => {
        try {
          await this.processPage(page);
          job.items_processed++;
          job.items_added++;
        } catch (error) {
          job.items_failed++;
          this.logError(job, page.url, error);
        }
      });
      
      // 2. 开始爬取
      await this.crawler.crawl(startUrl);
      
      // 3. 完成同步
      await this.completeSyncJob(job, 'completed');
      return { success: true, job };
      
    } catch (error) {
      await this.completeSyncJob(job, 'failed', error.message);
      throw error;
    }
  }
  
  /**
   * 处理单个页面
   */
  private async processPage(page: CrawledPage): Promise<void> {
    // 1. 提取内容
    const content = this.extractContent(page.html);
    const title = this.extractTitle(page.html);
    
    // 2. 清理内容
    const cleanContent = this.cleanContent(content);
    
    // 3. 计算哈希
    const contentHash = this.calculateHash(cleanContent);
    
    // 4. 检查是否需要更新
    const syncItem = await this.getSyncItem(page.url);
    if (syncItem && syncItem.content_hash === contentHash) {
      return;
    }
    
    // 5. 创建或更新文档
    const document = await this.createOrUpdateDocument({
      datasetId: this.dataSource.dataset_id,
      title,
      content: cleanContent,
      metadata: {
        sourceUrl: page.url,
        crawledAt: new Date(),
        contentType: page.contentType
      }
    });
    
    // 6. 更新同步项目
    await this.updateSyncItem({
      data_source_id: this.dataSource.id,
      document_id: document.id,
      external_id: page.url,
      external_url: page.url,
      title,
      content_hash: contentHash,
      last_synced_at: new Date(),
      sync_status: 'synced'
    });
  }
  
  /**
   * 提取主要内容
   */
  private extractContent(html: string): string {
    const $ = cheerio.load(html);
    
    // 移除不需要的元素
    $('script, style, nav, header, footer, aside').remove();
    
    // 提取主要内容区域
    const mainContent = $('main, article, .content, #content').first();
    
    if (mainContent.length > 0) {
      return mainContent.text();
    }
    
    return $('body').text();
  }
  
  /**
   * 清理内容
   */
  private cleanContent(content: string): string {
    return content
      .replace(/\s+/g, ' ') // 合并空白
      .replace(/\n{3,}/g, '\n\n') // 合并换行
      .trim();
  }
}
```

### 2.6 调度系统

```typescript
// 同步调度器
export class SyncScheduler {
  private scheduler: NodeSchedule;
  
  /**
   * 启动调度器
   */
  async start(): Promise<void> {
    // 1. 加载所有启用的数据源
    const dataSources = await this.getEnabledDataSources();
    
    // 2. 为每个数据源创建调度任务
    for (const dataSource of dataSources) {
      if (dataSource.sync_mode === 'scheduled' && dataSource.sync_schedule) {
        this.scheduleSync(dataSource);
      }
    }
  }
  
  /**
   * 调度同步任务
   */
  private scheduleSync(dataSource: DataSource): void {
    const job = schedule.scheduleJob(dataSource.sync_schedule, async () => {
      try {
        await this.runSync(dataSource);
      } catch (error) {
        logger.error('Sync failed', {
          dataSourceId: dataSource.id,
          error: error.message
        });
      }
    });
    
    logger.info('Scheduled sync job', {
      dataSourceId: dataSource.id,
      schedule: dataSource.sync_schedule
    });
  }
  
  /**
   * 执行同步
   */
  private async runSync(dataSource: DataSource): Promise<void> {
    const service = this.getSyncService(dataSource);
    
    // 根据同步模式选择同步方法
    if (dataSource.last_sync_at) {
      await service.incrementalSync();
    } else {
      await service.fullSync();
    }
  }
  
  /**
   * 获取同步服务
   */
  private getSyncService(dataSource: DataSource): SyncService {
    switch (dataSource.type) {
      case 'notion':
        return new NotionSyncService(dataSource);
      case 'web':
        return new WebCrawlerService(dataSource);
      case 'gdrive':
        return new GoogleDriveSyncService(dataSource);
      // ... 更多数据源
      default:
        throw new Error(`Unsupported data source type: ${dataSource.type}`);
    }
  }
}
```

### 2.7 API 设计


```typescript
// 数据源管理 API

// 创建数据源
POST /api/datasets/:datasetId/data-sources
{
  "name": "My Notion Workspace",
  "type": "notion",
  "config": {
    "workspaceId": "xxx",
    "rootPageId": "xxx"
  },
  "credentials": {
    "apiKey": "secret_xxx"
  },
  "syncMode": "scheduled",
  "syncSchedule": "0 */6 * * *" // 每6小时
}

// 获取数据源列表
GET /api/datasets/:datasetId/data-sources

// 获取数据源详情
GET /api/data-sources/:sourceId

// 更新数据源
PATCH /api/data-sources/:sourceId

// 删除数据源
DELETE /api/data-sources/:sourceId

// 手动触发同步
POST /api/data-sources/:sourceId/sync
{
  "syncType": "incremental" // full | incremental
}

// 获取同步历史
GET /api/data-sources/:sourceId/sync-jobs

// 获取同步任务详情
GET /api/sync-jobs/:jobId

// 取消同步任务
POST /api/sync-jobs/:jobId/cancel

// Webhook 端点
POST /api/webhooks/:webhookId/events
```

### 2.8 实现优先级

**P0 - 必须实现**
- ✅ 基础同步框架
- ✅ 手动同步触发
- ✅ 同步状态跟踪

**P1 - 高优先级**
- ⏳ Notion 同步
- ⏳ Web 爬虫
- ⏳ 调度系统

**P2 - 中优先级**
- ⏳ Google Drive 同步
- ⏳ Webhook 支持
- ⏳ 增量同步优化

**P3 - 低优先级**
- ⏳ 其他数据源
- ⏳ 高级爬取策略
- ⏳ 同步冲突解决

---

## 3. OCR 和 STT 系统

### 3.1 概述

实现光学字符识别（OCR）和语音转文本（STT）功能，支持从图片、PDF、音频和视频中提取文本内容。

### 3.2 核心功能

#### 3.2.1 OCR（光学字符识别）
- **支持格式**
  - 图片：JPG, PNG, GIF, BMP, TIFF
  - PDF：扫描版 PDF
  - 截图和手写文本

- **识别能力**
  - 多语言识别（中文、英文等）
  - 表格识别
  - 公式识别
  - 手写文字识别
  - 版面分析

#### 3.2.2 STT（语音转文本）
- **支持格式**
  - 音频：MP3, WAV, M4A, FLAC
  - 视频：MP4, AVI, MOV（提取音频）

- **识别能力**
  - 多语言识别
  - 说话人分离
  - 时间戳标注
  - 标点符号自动添加
  - 噪音过滤

### 3.3 数据库设计

```sql
-- OCR/STT 任务表
CREATE TABLE media_processing_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    file_type VARCHAR(50) NOT NULL, -- image, pdf, audio, video
    processing_type VARCHAR(50) NOT NULL, -- ocr, stt
    status VARCHAR(50) NOT NULL, -- pending, processing, completed, failed
    provider VARCHAR(50), -- tesseract, google_vision, whisper, etc.
    language VARCHAR(10), -- zh, en, etc.
    options JSONB, -- 处理选项
    result JSONB, -- 处理结果
    extracted_text TEXT,
    confidence FLOAT, -- 识别置信度
    processing_time INTEGER, -- 处理时间（毫秒）
    error_message TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 媒体文件元数据表
CREATE TABLE media_metadata (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    file_type VARCHAR(50) NOT NULL,
    file_size BIGINT,
    duration INTEGER, -- 音视频时长（秒）
    width INTEGER, -- 图片/视频宽度
    height INTEGER, -- 图片/视频高度
    format VARCHAR(50),
    codec VARCHAR(50),
    bitrate INTEGER,
    sample_rate INTEGER,
    channels INTEGER,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- OCR 结果详情表（用于存储结构化的 OCR 结果）
CREATE TABLE ocr_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID REFERENCES media_processing_jobs(id) ON DELETE CASCADE,
    page_number INTEGER,
    block_type VARCHAR(50), -- paragraph, table, image, etc.
    text TEXT,
    confidence FLOAT,
    bounding_box JSONB, -- {x, y, width, height}
    language VARCHAR(10),
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- STT 结果详情表（用于存储带时间戳的转录结果）
CREATE TABLE stt_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID REFERENCES media_processing_jobs(id) ON DELETE CASCADE,
    segment_index INTEGER,
    start_time FLOAT, -- 开始时间（秒）
    end_time FLOAT, -- 结束时间（秒）
    text TEXT,
    confidence FLOAT,
    speaker_id VARCHAR(50), -- 说话人 ID
    language VARCHAR(10),
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX idx_media_jobs_document ON media_processing_jobs(document_id);
CREATE INDEX idx_media_jobs_status ON media_processing_jobs(status);
CREATE INDEX idx_media_jobs_type ON media_processing_jobs(processing_type);
CREATE INDEX idx_ocr_results_job ON ocr_results(job_id);
CREATE INDEX idx_stt_results_job ON stt_results(job_id);
```

### 3.4 OCR 实现


```typescript
// OCR 服务
export class OCRService {
  private providers: Map<string, OCRProvider>;
  
  constructor() {
    this.providers = new Map([
      ['tesseract', new TesseractProvider()],
      ['google_vision', new GoogleVisionProvider()],
      ['azure_cv', new AzureComputerVisionProvider()],
      ['paddleocr', new PaddleOCRProvider()]
    ]);
  }
  
  /**
   * 处理图片 OCR
   */
  async processImage(
    filePath: string,
    options: OCROptions = {}
  ): Promise<OCRResult> {
    const job = await this.createJob({
      file_path: filePath,
      file_type: 'image',
      processing_type: 'ocr',
      provider: options.provider || 'tesseract',
      language: options.language || 'zh+en',
      options
    });
    
    try {
      // 1. 获取 OCR 提供商
      const provider = this.providers.get(job.provider);
      if (!provider) {
        throw new Error(`Unknown OCR provider: ${job.provider}`);
      }
      
      // 2. 执行 OCR
      const startTime = Date.now();
      const result = await provider.recognize(filePath, {
        language: job.language,
        ...options
      });
      const processingTime = Date.now() - startTime;
      
      // 3. 保存结果
      await this.saveOCRResults(job.id, result);
      
      // 4. 更新任务状态
      await this.completeJob(job.id, {
        status: 'completed',
        result,
        extracted_text: result.text,
        confidence: result.confidence,
        processing_time: processingTime
      });
      
      return result;
      
    } catch (error) {
      await this.failJob(job.id, error.message);
      throw error;
    }
  }
  
  /**
   * 处理 PDF OCR
   */
  async processPDF(
    filePath: string,
    options: OCROptions = {}
  ): Promise<OCRResult> {
    const job = await this.createJob({
      file_path: filePath,
      file_type: 'pdf',
      processing_type: 'ocr',
      provider: options.provider || 'tesseract',
      language: options.language || 'zh+en',
      options
    });
    
    try {
      // 1. 将 PDF 转换为图片
      const images = await this.pdfToImages(filePath);
      
      // 2. 对每一页进行 OCR
      const results: OCRResult[] = [];
      for (let i = 0; i < images.length; i++) {
        const pageResult = await this.processImage(images[i], {
          ...options,
          pageNumber: i + 1
        });
        results.push(pageResult);
      }
      
      // 3. 合并结果
      const combinedResult = this.combineOCRResults(results);
      
      // 4. 更新任务状态
      await this.completeJob(job.id, {
        status: 'completed',
        result: combinedResult,
        extracted_text: combinedResult.text,
        confidence: combinedResult.confidence
      });
      
      return combinedResult;
      
    } catch (error) {
      await this.failJob(job.id, error.message);
      throw error;
    }
  }
  
  /**
   * 表格识别
   */
  async recognizeTable(
    filePath: string,
    options: OCROptions = {}
  ): Promise<TableResult> {
    const provider = this.providers.get('paddleocr'); // PaddleOCR 擅长表格识别
    
    const result = await provider.recognizeTable(filePath, options);
    
    // 转换为结构化数据
    return {
      rows: result.rows,
      columns: result.columns,
      cells: result.cells,
      html: this.tableToHTML(result),
      markdown: this.tableToMarkdown(result)
    };
  }
}

// Tesseract 提供商实现
export class TesseractProvider implements OCRProvider {
  async recognize(
    filePath: string,
    options: OCROptions
  ): Promise<OCRResult> {
    const { data } = await Tesseract.recognize(filePath, options.language, {
      logger: (m) => console.log(m)
    });
    
    return {
      text: data.text,
      confidence: data.confidence,
      blocks: data.blocks.map(block => ({
        type: 'paragraph',
        text: block.text,
        confidence: block.confidence,
        boundingBox: {
          x: block.bbox.x0,
          y: block.bbox.y0,
          width: block.bbox.x1 - block.bbox.x0,
          height: block.bbox.y1 - block.bbox.y0
        }
      }))
    };
  }
}

// Google Vision API 提供商实现
export class GoogleVisionProvider implements OCRProvider {
  private client: ImageAnnotatorClient;
  
  constructor() {
    this.client = new ImageAnnotatorClient({
      keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS
    });
  }
  
  async recognize(
    filePath: string,
    options: OCROptions
  ): Promise<OCRResult> {
    const [result] = await this.client.textDetection(filePath);
    const detections = result.textAnnotations;
    
    if (!detections || detections.length === 0) {
      return { text: '', confidence: 0, blocks: [] };
    }
    
    // 第一个元素是完整文本
    const fullText = detections[0];
    
    return {
      text: fullText.description,
      confidence: 0.95, // Google Vision 不提供置信度
      blocks: detections.slice(1).map(detection => ({
        type: 'word',
        text: detection.description,
        confidence: 0.95,
        boundingBox: this.convertBoundingBox(detection.boundingPoly)
      }))
    };
  }
}
```

### 3.5 STT 实现


```typescript
// STT 服务
export class STTService {
  private providers: Map<string, STTProvider>;
  
  constructor() {
    this.providers = new Map([
      ['whisper', new WhisperProvider()],
      ['google_speech', new GoogleSpeechProvider()],
      ['azure_speech', new AzureSpeechProvider()]
    ]);
  }
  
  /**
   * 处理音频转文本
   */
  async processAudio(
    filePath: string,
    options: STTOptions = {}
  ): Promise<STTResult> {
    const job = await this.createJob({
      file_path: filePath,
      file_type: 'audio',
      processing_type: 'stt',
      provider: options.provider || 'whisper',
      language: options.language || 'zh',
      options
    });
    
    try {
      // 1. 获取音频元数据
      const metadata = await this.getAudioMetadata(filePath);
      await this.saveMediaMetadata(job.document_id, metadata);
      
      // 2. 预处理音频（如果需要）
      const processedPath = await this.preprocessAudio(filePath, options);
      
      // 3. 获取 STT 提供商
      const provider = this.providers.get(job.provider);
      if (!provider) {
        throw new Error(`Unknown STT provider: ${job.provider}`);
      }
      
      // 4. 执行转录
      const startTime = Date.now();
      const result = await provider.transcribe(processedPath, {
        language: job.language,
        enableTimestamps: true,
        enableSpeakerDiarization: options.enableSpeakerDiarization,
        ...options
      });
      const processingTime = Date.now() - startTime;
      
      // 5. 保存结果
      await this.saveSTTResults(job.id, result);
      
      // 6. 更新任务状态
      await this.completeJob(job.id, {
        status: 'completed',
        result,
        extracted_text: result.text,
        confidence: result.confidence,
        processing_time: processingTime
      });
      
      return result;
      
    } catch (error) {
      await this.failJob(job.id, error.message);
      throw error;
    }
  }
  
  /**
   * 处理视频转文本（提取音频后转录）
   */
  async processVideo(
    filePath: string,
    options: STTOptions = {}
  ): Promise<STTResult> {
    // 1. 提取音频
    const audioPath = await this.extractAudio(filePath);
    
    // 2. 转录音频
    return this.processAudio(audioPath, options);
  }
  
  /**
   * 提取音频
   */
  private async extractAudio(videoPath: string): Promise<string> {
    const audioPath = videoPath.replace(/\.[^.]+$/, '.wav');
    
    await new Promise((resolve, reject) => {
      ffmpeg(videoPath)
        .output(audioPath)
        .audioCodec('pcm_s16le')
        .audioFrequency(16000)
        .audioChannels(1)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
    
    return audioPath;
  }
  
  /**
   * 预处理音频
   */
  private async preprocessAudio(
    filePath: string,
    options: STTOptions
  ): Promise<string> {
    // 如果已经是正确格式，直接返回
    if (this.isCorrectFormat(filePath)) {
      return filePath;
    }
    
    // 转换为 WAV 格式，16kHz，单声道
    const outputPath = filePath.replace(/\.[^.]+$/, '_processed.wav');
    
    await new Promise((resolve, reject) => {
      ffmpeg(filePath)
        .output(outputPath)
        .audioCodec('pcm_s16le')
        .audioFrequency(16000)
        .audioChannels(1)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
    
    return outputPath;
  }
}

// Whisper 提供商实现
export class WhisperProvider implements STTProvider {
  private model: WhisperModel;
  
  constructor() {
    // 加载 Whisper 模型
    this.model = new WhisperModel({
      modelPath: process.env.WHISPER_MODEL_PATH || './models/whisper-base'
    });
  }
  
  async transcribe(
    filePath: string,
    options: STTOptions
  ): Promise<STTResult> {
    const result = await this.model.transcribe(filePath, {
      language: options.language,
      task: 'transcribe',
      word_timestamps: options.enableTimestamps,
      initial_prompt: options.prompt
    });
    
    // 转换结果格式
    const segments = result.segments.map((seg, index) => ({
      index,
      startTime: seg.start,
      endTime: seg.end,
      text: seg.text.trim(),
      confidence: seg.confidence || 0.9
    }));
    
    return {
      text: segments.map(s => s.text).join(' '),
      confidence: this.calculateAverageConfidence(segments),
      segments,
      language: result.language,
      duration: result.duration
    };
  }
  
  private calculateAverageConfidence(segments: any[]): number {
    if (segments.length === 0) return 0;
    const sum = segments.reduce((acc, seg) => acc + seg.confidence, 0);
    return sum / segments.length;
  }
}

// Google Speech-to-Text 提供商实现
export class GoogleSpeechProvider implements STTProvider {
  private client: SpeechClient;
  
  constructor() {
    this.client = new SpeechClient({
      keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS
    });
  }
  
  async transcribe(
    filePath: string,
    options: STTOptions
  ): Promise<STTResult> {
    // 读取音频文件
    const audioBytes = fs.readFileSync(filePath).toString('base64');
    
    const audio = {
      content: audioBytes
    };
    
    const config = {
      encoding: 'LINEAR16',
      sampleRateHertz: 16000,
      languageCode: options.language === 'zh' ? 'zh-CN' : 'en-US',
      enableWordTimeOffsets: options.enableTimestamps,
      enableAutomaticPunctuation: true,
      model: 'default'
    };
    
    const request = {
      audio,
      config
    };
    
    // 执行转录
    const [response] = await this.client.recognize(request);
    const transcription = response.results
      .map(result => result.alternatives[0])
      .filter(alt => alt);
    
    // 转换结果格式
    const segments = transcription.map((alt, index) => ({
      index,
      startTime: alt.words?.[0]?.startTime?.seconds || 0,
      endTime: alt.words?.[alt.words.length - 1]?.endTime?.seconds || 0,
      text: alt.transcript,
      confidence: alt.confidence || 0.9
    }));
    
    return {
      text: segments.map(s => s.text).join(' '),
      confidence: this.calculateAverageConfidence(segments),
      segments,
      language: options.language
    };
  }
}
```

### 3.6 API 设计

```typescript
// OCR API

// 上传图片并进行 OCR
POST /api/ocr/image
Content-Type: multipart/form-data
{
  "file": <image file>,
  "language": "zh+en",
  "provider": "tesseract"
}

// 上传 PDF 并进行 OCR
POST /api/ocr/pdf
Content-Type: multipart/form-data
{
  "file": <pdf file>,
  "language": "zh+en",
  "provider": "tesseract"
}

// 表格识别
POST /api/ocr/table
Content-Type: multipart/form-data
{
  "file": <image file>,
  "outputFormat": "markdown" // markdown | html | json
}

// STT API

// 上传音频并转录
POST /api/stt/audio
Content-Type: multipart/form-data
{
  "file": <audio file>,
  "language": "zh",
  "provider": "whisper",
  "enableTimestamps": true,
  "enableSpeakerDiarization": false
}

// 上传视频并转录
POST /api/stt/video
Content-Type: multipart/form-data
{
  "file": <video file>,
  "language": "zh",
  "provider": "whisper"
}

// 获取处理任务状态
GET /api/media-processing/jobs/:jobId

// 获取 OCR 结果
GET /api/ocr/results/:jobId

// 获取 STT 结果
GET /api/stt/results/:jobId
{
  "format": "text" // text | srt | vtt | json
}
```

### 3.7 集成到文档处理流程

```typescript
// 在文档上传时自动触发 OCR/STT
export class DocumentService {
  async uploadDocument(file: File): Promise<Document> {
    // 1. 保存文件
    const document = await this.saveDocument(file);
    
    // 2. 检查文件类型
    const fileType = this.getFileType(file);
    
    // 3. 根据文件类型触发相应处理
    if (this.isImageFile(fileType)) {
      // 触发 OCR
      await this.ocrService.processImage(document.filePath, {
        documentId: document.id
      });
    } else if (this.isPDFFile(fileType)) {
      // 检查是否是扫描版 PDF
      if (await this.isScannedPDF(document.filePath)) {
        await this.ocrService.processPDF(document.filePath, {
          documentId: document.id
        });
      }
    } else if (this.isAudioFile(fileType)) {
      // 触发 STT
      await this.sttService.processAudio(document.filePath, {
        documentId: document.id
      });
    } else if (this.isVideoFile(fileType)) {
      // 触发 STT
      await this.sttService.processVideo(document.filePath, {
        documentId: document.id
      });
    }
    
    return document;
  }
}
```

### 3.8 实现优先级

**P0 - 必须实现**
- ✅ 基础 OCR（Tesseract）
- ✅ 基础 STT（Whisper）
- ✅ 任务队列和状态管理

**P1 - 高优先级**
- ⏳ 多语言支持
- ⏳ 时间戳标注
- ⏳ 结果格式化

**P2 - 中优先级**
- ⏳ 云服务集成（Google, Azure）
- ⏳ 表格识别
- ⏳ 说话人分离

**P3 - 低优先级**
- ⏳ 手写文字识别
- ⏳ 公式识别
- ⏳ 实时转录

---

## 4. 技术栈选择

### 4.1 用户认证和授权
- **认证**: JWT + bcrypt/argon2
- **OAuth**: Passport.js
- **MFA**: speakeasy + qrcode
- **会话**: Redis

### 4.2 数据源同步
- **Notion**: @notionhq/client
- **Web 爬虫**: Puppeteer + Cheerio
- **调度**: node-schedule
- **队列**: Bull (Redis)

### 4.3 OCR 和 STT
- **OCR**: 
  - Tesseract.js (开源)
  - Google Vision API (云服务)
  - PaddleOCR (中文优化)
- **STT**:
  - Whisper (OpenAI, 开源)
  - Google Speech-to-Text (云服务)
- **音视频处理**: FFmpeg

---

## 5. 部署建议

### 5.1 基础设施
- **应用服务器**: Docker + Kubernetes
- **数据库**: PostgreSQL (主) + Redis (缓存/队列)
- **向量库**: LanceDB
- **对象存储**: S3 / MinIO
- **消息队列**: Redis / RabbitMQ

### 5.2 扩展性
- **水平扩展**: 多实例部署
- **任务队列**: 异步处理 OCR/STT
- **缓存策略**: Redis 缓存热点数据
- **CDN**: 静态资源加速

### 5.3 监控和日志
- **应用监控**: Prometheus + Grafana
- **日志收集**: ELK Stack
- **错误追踪**: Sentry
- **性能分析**: New Relic / DataDog

---

## 6. 成本估算

### 6.1 开发成本
| 功能模块       | 开发时间 | 复杂度 |
| -------------- | -------- | ------ |
| 用户认证授权   | 2-3 周   | 中     |
| 数据源同步     | 3-4 周   | 高     |
| OCR 和 STT     | 2-3 周   | 中     |
| **总计**       | **7-10 周** | **-** |

### 6.2 运营成本（月）
| 项目           | 成本估算     |
| -------------- | ------------ |
| 服务器         | $100-500     |
| 数据库         | $50-200      |
| 对象存储       | $20-100      |
| API 调用       | $50-500      |
| **总计**       | **$220-1300** |

---

## 7. 总结

本文档详细设计了知识库系统的三个高级功能：

1. **用户认证和授权系统** - 提供完整的多租户、角色权限管理
2. **数据源同步系统** - 支持 Notion、Web、云存储等多种数据源
3. **OCR 和 STT 系统** - 从图片、PDF、音视频中提取文本

这些功能将显著提升知识库系统的实用性和用户体验。建议按照优先级逐步实现，先完成核心功能，再扩展高级特性。

---

**文档版本**: v1.0  
**最后更新**: 2026-01-31  
**状态**: 设计完成，待实现

