# 优雅停机管理器

## 概述

优雅停机管理器（GracefulShutdownManager）用于支持滚动更新时的平滑关闭，确保正在处理的请求不会被中断。

## 功能特性

- ✅ 请求注册和注销机制
- ✅ SIGTERM 和 SIGINT 信号处理
- ✅ 等待活跃请求完成（带超时）
- ✅ 健康检查状态管理
- ✅ 数据库连接池优雅关闭
- ✅ 完整的日志记录

## 快速开始

### 1. 初始化管理器

在应用启动时初始化优雅停机管理器：

```typescript
import { initializeShutdownManager } from './utils/graceful-shutdown';

// 在 main.ts 或应用入口文件中
const shutdownManager = initializeShutdownManager(30000); // 30秒超时
```

### 2. 在路由中使用

在请求处理器中注册和注销请求：

```typescript
import { getShutdownManager } from './utils/graceful-shutdown';

async function handleRequest(req, res) {
    const manager = getShutdownManager();
    
    // 检查服务状态
    if (manager.isShutdown()) {
        return res.status(503).json({ error: '服务正在关闭' });
    }
    
    const requestId = generateRequestId();
    
    try {
        // 注册请求
        manager.registerRequest(requestId);
        
        // 处理业务逻辑
        const result = await processRequest(req.body);
        
        res.json(result);
    } finally {
        // 确保请求被注销
        manager.unregisterRequest(requestId);
    }
}
```

### 3. 创建中间件

可以创建一个中间件来自动处理请求注册：

```typescript
function createShutdownMiddleware() {
    const manager = getShutdownManager();
    
    return async (req, res, next) => {
        if (manager.isShutdown()) {
            return res.status(503).json({ error: '服务正在关闭' });
        }
        
        const requestId = `req-${Date.now()}`;
        req.requestId = requestId;
        
        try {
            manager.registerRequest(requestId);
            await next();
        } finally {
            manager.unregisterRequest(requestId);
        }
    };
}

// 使用中间件
app.use(createShutdownMiddleware());
```

## API 文档

### `initializeShutdownManager(shutdownTimeout?: number)`

初始化优雅停机管理器并设置信号处理器。

**参数：**
- `shutdownTimeout` (可选): 停机超时时间（毫秒），默认 30000

**返回：** `GracefulShutdownManager` 实例

### `getShutdownManager()`

获取优雅停机管理器单例实例。

**返回：** `GracefulShutdownManager` 实例

### `GracefulShutdownManager` 类方法

#### `registerRequest(requestId: string): void`

注册一个活跃请求。

**参数：**
- `requestId`: 请求唯一标识符

**抛出：** 如果服务正在关闭，抛出错误

#### `unregisterRequest(requestId: string): void`

注销一个请求。

**参数：**
- `requestId`: 请求唯一标识符

#### `isShutdown(): boolean`

检查服务是否正在关闭。

**返回：** `true` 表示正在关闭，`false` 表示正常运行

#### `getActiveRequestCount(): number`

获取当前活跃请求数量。

**返回：** 活跃请求数量

#### `setupSignalHandlers(): void`

设置 SIGTERM 和 SIGINT 信号处理器。

## 停机流程

当收到 SIGTERM 或 SIGINT 信号时，管理器会执行以下步骤：

1. **标记为停机状态** - 拒绝新的请求
2. **等待活跃请求** - 等待所有正在处理的请求完成
3. **超时处理** - 如果超过配置的超时时间，强制关闭
4. **关闭连接** - 关闭数据库连接池等资源
5. **退出进程** - 正常退出（exit code 0）

## 环境变量

- `SHUTDOWN_TIMEOUT_MS`: 停机超时时间（毫秒），默认 30000

## 日志输出

管理器会输出详细的日志信息：

```
[INFO] 优雅停机管理器已初始化 { shutdownTimeout: "30000ms" }
[INFO] 信号处理器已注册 { signals: ["SIGTERM", "SIGINT"] }
[DEBUG] 请求已注册 { requestId: "req-123", activeCount: 1 }
[DEBUG] 请求已注销 { requestId: "req-123", activeCount: 0 }
[INFO] 收到 SIGTERM 信号
[INFO] 开始优雅停机流程 { signal: "SIGTERM" }
[INFO] 等待请求完成中... { activeRequests: 2, elapsed: "1000ms" }
[INFO] 所有请求已完成
[INFO] 关闭 PostgreSQL 连接池...
[INFO] 优雅停机完成
```

## 测试

运行单元测试：

```bash
bun test graceful-shutdown.test.ts
```

## 注意事项

1. **必须在应用启动时初始化** - 调用 `initializeShutdownManager()` 来设置信号处理器
2. **确保请求被注销** - 使用 `try-finally` 确保请求在任何情况下都会被注销
3. **合理设置超时** - 根据业务需求设置合适的超时时间
4. **监控活跃请求** - 可以通过 `getActiveRequestCount()` 监控系统负载

## 示例

完整的使用示例请参考 `graceful-shutdown-example.ts` 文件。

## 相关需求

- 需求 8.1: 收到 SIGTERM 信号时停止接受新请求
- 需求 8.2: 等待所有请求完成
- 需求 8.3: 等待超时时强制关闭
- 需求 8.4: 关闭前释放所有资源
- 需求 8.5: 设置健康检查状态为不健康
