# Skills 安全机制设计

## 1. 安全威胁模型

### 1.1 潜在威胁

#### 1.1.1 代码注入攻击
- **威胁**：恶意技能脚本执行任意代码
- **影响**：系统完整性破坏、数据泄露
- **场景**：用户导入未验证的第三方技能

#### 1.1.2 路径遍历攻击
- **威胁**：技能访问项目目录外的文件
- **影响**：敏感文件读取或修改
- **场景**：文件操作技能使用 `../../` 等路径

#### 1.1.3 命令注入
- **威胁**：通过参数注入 shell 命令
- **影响**：执行未授权的系统命令
- **场景**：技能使用 `${}` 执行用户输入

#### 1.1.4 资源耗尽
- **威胁**：技能消耗过多 CPU/内存/磁盘
- **影响**：服务拒绝（DoS）
- **场景**：无限循环、大文件处理、递归爆炸

#### 1.1.5 数据泄露
- **威胁**：技能访问或泄露敏感数据
- **影响**：隐私泄露、合规违规
- **场景**：技能读取环境变量、数据库凭证

### 1.2 风险评估矩阵

| 威胁类型 | 可能性 | 影响 | 风险等级 | 优先级 |
|---------|--------|------|---------|--------|
| 代码注入 | 中 | 高 | 高 | P0 |
| 路径遍历 | 高 | 中 | 高 | P0 |
| 命令注入 | 中 | 高 | 高 | P0 |
| 资源耗尽 | 中 | 中 | 中 | P1 |
| 数据泄露 | 低 | 高 | 中 | P1 |

## 2. 安全架构

### 2.1 多层防护模型

```
┌─────────────────────────────────────────────────────────┐
│                    用户输入层                            │
│  - 输入验证                                              │
│  - 参数清理                                              │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│                    技能加载层                            │
│  - 签名验证（未来）                                       │
│  - 元数据校验                                            │
│  - 白名单检查                                            │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│                    权限控制层                            │
│  - 权限声明（未来）                                       │
│  - 权限检查                                              │
│  - 操作审计                                              │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│                    执行隔离层                            │
│  - 路径限制                                              │
│  - 资源限制（未来）                                       │
│  - 超时控制                                              │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│                    监控审计层                            │
│  - 执行日志                                              │
│  - 异常追踪                                              │
│  - 性能监控                                              │
└─────────────────────────────────────────────────────────┘
```

### 2.2 安全边界

```
┌──────────────────────────────────────────┐
│          信任边界外（不可信）              │
│  - 用户输入                               │
│  - 第三方技能（未来）                      │
│  - 外部 API 响应                          │
└────────────────┬─────────────────────────┘
                 │
        [输入验证 & 清理]
                 │
                 ▼
┌──────────────────────────────────────────┐
│          信任边界内（可信）                │
│  - 内置技能                               │
│  - 已验证技能                             │
│  - 核心系统代码                           │
└──────────────────────────────────────────┘
```

## 3. 当前安全措施

### 3.1 路径安全

#### 实现：路径解析和验证

```typescript
// skills/file-manager/scripts/process.ts

function resolvePath(userPath: string): string {
    // 1. 确定项目根目录
    const projectRoot = path.resolve(process.cwd(), '../..');
    
    // 2. 解析用户路径（处理 ../ 等）
    const resolved = path.resolve(projectRoot, userPath);
    
    // 3. 验证路径在项目目录内
    if (!resolved.startsWith(projectRoot)) {
        throw new Error("Security: Path outside project directory");
    }
    
    return resolved;
}
```

**防护效果**：
- ✅ 阻止 `../../etc/passwd` 等路径遍历
- ✅ 限制文件操作在项目目录内
- ✅ 防止访问系统敏感文件

#### 测试用例

```typescript
// 合法路径
resolvePath("src/index.ts")          // ✅ 允许
resolvePath("./package.json")        // ✅ 允许
resolvePath("logs/app.log")          // ✅ 允许

// 非法路径
resolvePath("../../etc/passwd")      // ❌ 抛出异常
resolvePath("/etc/hosts")            // ❌ 抛出异常
resolvePath("../../../root/.ssh")    // ❌ 抛出异常
```

### 3.2 目录过滤

#### 实现：跳过敏感目录

```typescript
// skills/file-manager/scripts/process.ts

function listDirectoryRecursive(dirPath: string, maxDepth: number) {
    const items = fs.readdirSync(dirPath);
    
    for (const item of items) {
        // 跳过敏感和大型目录
        if ([
            '.git',           // Git 仓库数据
            'node_modules',   // 依赖包
            '.DS_Store',      // macOS 系统文件
            'dist',           // 构建输出
            'build',          // 构建输出
            '.next',          // Next.js 缓存
            'target'          // Rust 构建输出
        ].includes(item)) {
            continue;
        }
        
        // 处理其他文件...
    }
}
```

**防护效果**：
- ✅ 避免泄露 `.git` 中的敏感信息
- ✅ 减少输出噪音
- ✅ 提升性能

### 3.3 错误处理

#### 实现：安全的错误信息

```typescript
export async function execute(params: any) {
    try {
        // 业务逻辑
        const result = await processLogic(params);
        return { success: true, data: result };
        
    } catch (error: any) {
        // ❌ 不要直接暴露系统错误
        // return { success: false, error: error.stack };
        
        // ✅ 返回安全的错误信息
        console.error("[skill-name] Error:", error);  // 记录完整错误
        return {
            success: false,
            error: "Operation failed"  // 返回通用错误
        };
    }
}
```

**防护效果**：
- ✅ 避免泄露系统路径
- ✅ 避免泄露内部实现细节
- ✅ 保持日志完整性

### 3.4 输入验证

#### 实现：参数类型和值验证

```typescript
export async function execute(params: FileManagerParams) {
    // 1. 类型验证
    if (typeof params.path !== 'string') {
        return { success: false, error: "Invalid parameter type: path" };
    }
    
    // 2. 值验证
    const validActions = ['ls', 'read', 'create', 'delete', 'mkdir', 'find', 'tree'];
    if (!validActions.includes(params.action)) {
        return { success: false, error: `Invalid action: ${params.action}` };
    }
    
    // 3. 范围验证
    if (params.maxDepth && (params.maxDepth < 1 || params.maxDepth > 10)) {
        return { success: false, error: "maxDepth must be between 1 and 10" };
    }
    
    // 继续执行...
}
```

**防护效果**：
- ✅ 防止类型混淆攻击
- ✅ 限制参数值范围
- ✅ 提供清晰的错误反馈

## 4. 未来安全增强

### 4.1 权限系统（计划中）

#### 设计：SKILL.md 权限声明

```yaml
---
name: "文件管理器"
description: "文件和目录操作"
version: "2.0.0"
permissions:
  - file_read        # 读取文件
  - file_write       # 写入文件
  - file_delete      # 删除文件
  - network_none     # 禁止网络访问
  - process_none     # 禁止创建子进程
---
```

#### 实现：权限检查

```typescript
// packages/agent-service/src/skills/executor.ts

export async function executeSkill(skill: Skill, params: any) {
    // 1. 检查权限声明
    const permissions = skill.metadata.permissions || [];
    
    // 2. 验证操作权限
    if (params.action === 'delete' && !permissions.includes('file_delete')) {
        return {
            success: false,
            error: "Permission denied: file_delete"
        };
    }
    
    // 3. 执行技能
    const result = await import(skill.scriptPath);
    return result.execute(params);
}
```

#### 权限类型定义

```typescript
type Permission =
    // 文件系统
    | 'file_read'       // 读取文件
    | 'file_write'      // 写入文件
    | 'file_delete'     // 删除文件
    | 'file_execute'    // 执行文件
    
    // 网络
    | 'network_http'    // HTTP 请求
    | 'network_https'   // HTTPS 请求
    | 'network_none'    // 禁止网络
    
    // 进程
    | 'process_spawn'   // 创建子进程
    | 'process_exec'    // 执行命令
    | 'process_none'    // 禁止进程操作
    
    // 数据库
    | 'db_read'         // 读取数据库
    | 'db_write'        // 写入数据库
    
    // 环境
    | 'env_read'        // 读取环境变量
    | 'env_write';      // 修改环境变量
```

### 4.2 沙箱执行（计划中）

#### 方案 1：Bun Worker 隔离

```typescript
// packages/agent-service/src/skills/sandbox.ts

import { Worker } from 'worker_threads';

export async function executeSandboxed(
    scriptPath: string,
    params: any,
    permissions: string[]
): Promise<any> {
    return new Promise((resolve, reject) => {
        const worker = new Worker('./sandbox-worker.ts', {
            workerData: {
                scriptPath,
                params,
                permissions
            }
        });
        
        // 超时控制
        const timeout = setTimeout(() => {
            worker.terminate();
            reject(new Error("Execution timeout"));
        }, 30000);  // 30 秒超时
        
        worker.on('message', (result) => {
            clearTimeout(timeout);
            resolve(result);
        });
        
        worker.on('error', (error) => {
            clearTimeout(timeout);
            reject(error);
        });
    });
}
```

#### 方案 2：Docker 容器隔离

```typescript
// packages/agent-service/src/skills/docker-sandbox.ts

import { $ } from 'bun';

export async function executeInDocker(
    scriptPath: string,
    params: any
): Promise<any> {
    // 1. 准备输入文件
    const inputFile = `/tmp/skill-input-${Date.now()}.json`;
    await Bun.write(inputFile, JSON.stringify(params));
    
    // 2. 在 Docker 中执行
    const result = await $`
        docker run --rm \
            --network none \
            --memory 512m \
            --cpus 1 \
            -v ${scriptPath}:/skill/script.ts:ro \
            -v ${inputFile}:/skill/input.json:ro \
            bun-runtime:latest \
            bun run /skill/script.ts /skill/input.json
    `.json();
    
    // 3. 清理
    await $`rm ${inputFile}`;
    
    return result;
}
```

**隔离效果**：
- ✅ 完全隔离的执行环境
- ✅ 资源限制（CPU、内存）
- ✅ 网络隔离
- ✅ 文件系统隔离

### 4.3 签名验证（计划中）

#### 技能签名流程

```
开发者
  │
  ├─→ 编写技能
  │
  ├─→ 使用私钥签名
  │    └─→ 生成 SKILL.sig
  │
  └─→ 发布技能包
       │
       ▼
用户/系统
  │
  ├─→ 下载技能包
  │
  ├─→ 使用公钥验证签名
  │    ├─→ 验证通过 → 加载技能
  │    └─→ 验证失败 → 拒绝加载
  │
  └─→ 执行技能
```

#### 实现示例

```typescript
// packages/agent-service/src/skills/signature.ts

import crypto from 'crypto';
import fs from 'fs';

export function verifySkillSignature(
    skillPath: string,
    publicKey: string
): boolean {
    // 1. 读取技能内容
    const skillContent = fs.readFileSync(
        `${skillPath}/SKILL.md`,
        'utf-8'
    );
    
    // 2. 读取签名
    const signaturePath = `${skillPath}/SKILL.sig`;
    if (!fs.existsSync(signaturePath)) {
        return false;
    }
    const signature = fs.readFileSync(signaturePath);
    
    // 3. 验证签名
    const verify = crypto.createVerify('SHA256');
    verify.update(skillContent);
    verify.end();
    
    return verify.verify(publicKey, signature);
}
```

### 4.4 审计日志（增强）

#### 实现：详细的操作审计

```typescript
// packages/agent-service/src/skills/audit.ts

export interface AuditLog {
    timestamp: string;
    skillId: string;
    skillName: string;
    action: string;
    params: any;
    userId?: string;
    sessionId?: string;
    result: 'success' | 'failure';
    error?: string;
    duration: number;
}

export async function logSkillExecution(log: AuditLog) {
    // 1. 记录到文件
    const logFile = path.join(process.cwd(), 'logs/skills-audit.log');
    await fs.appendFile(logFile, JSON.stringify(log) + '\n');
    
    // 2. 发送到监控系统（可选）
    if (process.env.AUDIT_WEBHOOK) {
        await fetch(process.env.AUDIT_WEBHOOK, {
            method: 'POST',
            body: JSON.stringify(log)
        });
    }
}
```

#### 使用示例

```typescript
// packages/agent-service/src/skills/executor.ts

export async function executeSkill(skill: Skill, params: any) {
    const startTime = Date.now();
    
    try {
        const result = await import(skill.scriptPath);
        const output = await result.execute(params);
        
        // 记录成功执行
        await logSkillExecution({
            timestamp: new Date().toISOString(),
            skillId: skill.id,
            skillName: skill.metadata.name,
            action: params.action || 'execute',
            params,
            result: 'success',
            duration: Date.now() - startTime
        });
        
        return output;
    } catch (error: any) {
        // 记录失败执行
        await logSkillExecution({
            timestamp: new Date().toISOString(),
            skillId: skill.id,
            skillName: skill.metadata.name,
            action: params.action || 'execute',
            params,
            result: 'failure',
            error: error.message,
            duration: Date.now() - startTime
        });
        
        throw error;
    }
}
```

## 5. 安全最佳实践

### 5.1 开发者指南

#### ✅ 推荐做法

```typescript
// 1. 始终验证输入
if (!params.path || typeof params.path !== 'string') {
    return { success: false, error: "Invalid path" };
}

// 2. 使用路径解析
const safePath = resolvePath(params.path);

// 3. 限制操作范围
if (params.maxDepth > 10) {
    params.maxDepth = 10;
}

// 4. 捕获并记录错误
try {
    // 操作
} catch (error) {
    console.error("[skill] Error:", error);
    return { success: false, error: "Operation failed" };
}

// 5. 避免直接执行用户输入
// ❌ const result = eval(params.code);
// ✅ const result = safeExecute(params.code);
```

#### ❌ 避免的做法

```typescript
// 1. 不要直接使用用户输入构建路径
// ❌ const filePath = `/data/${params.filename}`;
// ✅ const filePath = resolvePath(params.filename);

// 2. 不要暴露系统错误
// ❌ return { error: error.stack };
// ✅ return { error: "Operation failed" };

// 3. 不要执行未验证的命令
// ❌ await $`rm -rf ${params.path}`;
// ✅ await $`rm -rf ${resolvePath(params.path)}`;

// 4. 不要忽略权限检查
// ❌ fs.writeFileSync(params.path, params.content);
// ✅ if (hasPermission('file_write')) { ... }
```

### 5.2 运维指南

#### 环境配置

```bash
# .env

# 启用技能系统
SKILLS_ENABLED=true

# 技能目录（使用绝对路径更安全）
SKILLS_DIR=/opt/agent/skills

# 审计日志
AUDIT_ENABLED=true
AUDIT_WEBHOOK=https://monitoring.example.com/audit

# 资源限制（未来）
SKILL_TIMEOUT=30000
SKILL_MAX_MEMORY=512
```

#### 监控告警

```typescript
// 监控指标
- 技能执行失败率
- 技能执行时间
- 异常技能调用
- 权限拒绝次数

// 告警规则
- 失败率 > 10% → 发送告警
- 执行时间 > 30s → 记录慢查询
- 权限拒绝 > 5次/分钟 → 可能的攻击
```

### 5.3 安全审查清单

#### 技能审查

- [ ] SKILL.md 格式正确
- [ ] 权限声明合理
- [ ] 输入验证完整
- [ ] 路径操作安全
- [ ] 错误处理适当
- [ ] 无硬编码凭证
- [ ] 无敏感信息泄露
- [ ] 资源使用合理

#### 代码审查

- [ ] 无 `eval()` 或 `Function()` 使用
- [ ] 无直接的 shell 命令执行
- [ ] 路径使用 `resolvePath()`
- [ ] 参数使用类型验证
- [ ] 错误不暴露系统信息
- [ ] 日志记录适当
- [ ] 无无限循环风险

## 6. 应急响应

### 6.1 安全事件处理流程

```
发现安全问题
  │
  ├─→ 1. 立即禁用相关技能
  │    └─→ 设置 SKILLS_ENABLED=false
  │
  ├─→ 2. 隔离受影响系统
  │    └─→ 停止服务或限制访问
  │
  ├─→ 3. 分析审计日志
  │    └─→ 确定影响范围
  │
  ├─→ 4. 修复漏洞
  │    └─→ 更新代码或配置
  │
  ├─→ 5. 测试验证
  │    └─→ 确保问题已解决
  │
  └─→ 6. 恢复服务
       └─→ 重新启用技能系统
```

### 6.2 常见安全问题及解决方案

| 问题 | 症状 | 解决方案 |
|------|------|----------|
| 路径遍历 | 访问项目外文件 | 使用 `resolvePath()` |
| 命令注入 | 执行未授权命令 | 验证输入，避免直接执行 |
| 资源耗尽 | 服务响应缓慢 | 添加超时和资源限制 |
| 信息泄露 | 错误暴露系统信息 | 返回通用错误信息 |

## 7. 合规性

### 7.1 数据保护

- **GDPR 合规**：不处理个人身份信息（PII）
- **数据最小化**：仅收集必要的执行数据
- **数据保留**：审计日志定期清理

### 7.2 访问控制

- **最小权限原则**：技能仅获得必需权限
- **职责分离**：开发、审核、部署分离
- **审计追踪**：所有操作可追溯

## 8. 相关文档

- [架构设计](./01-architecture.md)
- [开发指南](./02-development-guide.md)
- [最佳实践](./04-best-practices.md)

---

**维护者**: TraeWork Team  
**最后更新**: 2026-01-26
