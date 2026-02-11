# 实现计划：文件服务集成

## 概述

本实现计划将文件服务集成到现有项目架构中。任务按照依赖关系组织，确保平滑集成和向后兼容性。

## 任务列表

- [x] 1. 更新启动脚本
  - [x] 1.1 修改 start-all.bat 脚本
    - 在知识库服务和主 API 服务之间添加文件服务启动命令
    - 添加端口 8914 占用检查（可选）
    - 设置 3 秒启动延迟
    - 在启动完成消息中添加文件服务访问地址
    - _需求: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 2. 更新端口清理脚本
  - [x] 2.1 更新 PowerShell 清理脚本
    - 在 `scripts/cleanup-ports.ps1` 中添加 FILE_SERVICE_PORT 变量
    - 添加从 .env 读取 FILE_SERVICE_PORT 的逻辑
    - 添加端口 8914 的清理逻辑
    - 添加清理状态消息输出
    - _需求: 2.1, 2.2, 2.3, 2.4, 2.5_
  
  - [x] 2.2 更新 Batch 清理脚本
    - 在 `scripts/cleanup-ports.bat` 中添加 FILE_SERVICE_PORT 变量
    - 添加从 .env 读取 FILE_SERVICE_PORT 的逻辑
    - 添加端口 8914 的清理逻辑
    - 添加清理状态消息输出
    - _需求: 2.1, 2.2, 2.3, 2.4, 2.5_
  
  - [x] 2.3 更新 Shell 清理脚本
    - 在 `scripts/cleanup-ports.sh` 中添加 FILE_SERVICE_PORT 变量
    - 添加从 .env 读取 FILE_SERVICE_PORT 的逻辑
    - 添加端口 8914 的清理逻辑
    - 添加清理状态消息输出
    - _需求: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 3. 集成健康检查系统
  - [x] 3.1 创建文件服务健康检查类
    - 在 `packages/api/src/health/` 创建 `file-service-health.ts`
    - 实现 FileServiceHealthCheck 类
    - 实现 check() 方法调用 `/health` 接口
    - 设置 5 秒超时
    - 解析响应数据（database、timestamp）
    - _需求: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_
  
  - [x] 3.2 注册文件服务健康检查
    - 在健康检查服务中注册 FileServiceHealthCheck
    - 更新健康检查 API 返回结果
    - _需求: 3.1_
  
  - [x] 3.3 更新前端健康检查页面
    - 在健康检查页面添加文件服务状态显示
    - 实现状态图标和颜色显示（绿色/红色）
    - 显示数据库连接状态和存储后端状态
    - 显示错误信息（如果有）
    - _需求: 3.1, 3.2, 3.3, 3.5_

- [x] 4. 数据库迁移脚本
  - [x] 4.1 创建迁移执行脚本
    - 创建 `scripts/migrate-file-service.ts`
    - 实现向上迁移（创建表）
    - 实现向下迁移（删除表）
    - 实现幂等性检查（CREATE TABLE IF NOT EXISTS）
    - 添加用户确认提示（向下迁移）
    - 添加成功/失败消息输出
    - _需求: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
  
  - [x] 4.2 创建迁移批处理脚本
    - 创建 `scripts/migrate-file-service.bat`
    - 调用 TypeScript 迁移脚本
    - 添加错误处理
    - _需求: 4.1_

- [x] 5. 完成文件服务前端界面
  - [x] 5.1 实现文件资源管理器页面
    - 创建 `packages/file-service/web/src/views/FileManager.vue`
    - 实现文件列表显示（表格视图）
    - 实现文件上传功能（拖拽上传、点击上传）
    - 实现文件下载功能
    - 实现文件删除功能（软删除/硬删除）
    - 实现文件搜索功能（文件名、类型、大小、日期）
    - 实现分页和排序
    - 实现文件详情查看（元数据、引用计数）
    - 使用 Element Plus 组件
    - _需求: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_
  
  - [x] 5.2 实现 PageIndex 管理页面
    - 创建 `packages/file-service/web/src/views/PageIndexViewer.vue`
    - 实现文档结构树显示（Tree 组件）
    - 实现节点展开/折叠
    - 实现节点详情显示（标题、内容、层级、路径）
    - 实现语义标签显示
    - 实现结构统计（节点数、层级数）
    - 实现结构导出功能（JSON）
    - 使用 Element Plus 组件
    - _需求: 5.1, 5.2_
  
  - [x] 5.3 配置文件服务前端路由
    - 在 `packages/file-service/web/src/router/index.ts` 配置路由
    - 添加 /files 路由（文件管理器）
    - 添加 /pageindex/:id 路由（PageIndex 查看器）
    - _需求: 5.2_
  
  - [x] 5.4 实现文件服务 API 客户端
    - 创建 `packages/file-service/web/src/api/file-service.ts`
    - 实现 uploadFiles() 方法
    - 实现 downloadFile() 方法
    - 实现 deleteFile() 方法
    - 实现 searchFiles() 方法
    - 实现 getMetadata() 方法
    - 实现 getStructure() 方法
    - 实现错误处理和重试逻辑
    - _需求: 5.3, 5.4, 5.5, 5.6_

- [x] 6. 集成文件服务前端到主前端
  - [x] 6.1 配置主前端路由
    - 在 `packages/web/src/router/index.ts` 添加文件管理路由
    - 路由路径：/file-management
    - 路由名称：FileManagement
    - 添加路由元信息（title: '文件管理'）
    - _需求: 5.1, 5.2_
  
  - [x] 6.2 添加导航菜单项
    - 在主前端导航菜单中添加"文件管理"选项
    - 配置图标和链接
    - _需求: 5.1, 5.2_
  
  - [x] 6.3 创建文件管理页面组件
    - 创建 `packages/web/src/views/FileManagement.vue`
    - 使用 Tab 组件切换文件管理器和 PageIndex 查看器
    - 复用文件服务前端的组件和 API 客户端
    - 保持 UI 风格一致（使用相同的 Element Plus 主题）
    - _需求: 5.1, 5.2, 5.7_
  
  - [x] 6.4 实现文件服务 API 客户端（主前端）
    - 创建 `packages/web/src/api/file-service.ts`
    - 复用文件服务前端的 API 客户端代码
    - 配置正确的 baseURL（http://localhost:8914）
    - _需求: 5.3, 5.4, 5.5, 5.6_

- [x] 7. 实现 PageIndex 适配器
  - [x] 7.1 创建文件服务适配器
    - 创建 `packages/knowledge-service/src/adapters/file-service-adapter.ts`
    - 实现 FileServiceAdapter 类
    - 实现 uploadFile() 方法
    - 实现 buildPageIndex() 方法
    - 实现 getStructure() 方法
    - 实现 searchPageIndex() 方法（如果需要）
    - 实现带重试的 fetchWithRetry() 方法
    - 配置超时（30秒）和重试次数（3次）
    - _需求: 6.1, 6.2, 6.3_
  
  - [x] 7.2 集成适配器到知识库服务
    - 在 DocumentService 中使用 FileServiceAdapter
    - 修改 uploadDocument() 方法调用文件服务
    - 修改 getDocumentStructure() 方法调用文件服务
    - 实现降级处理逻辑（FILE_SERVICE_FALLBACK 环境变量）
    - 记录详细的错误日志
    - _需求: 6.1, 6.2, 6.3, 6.4_
  
  - [x] 7.3 保持 API 向后兼容
    - 确保现有的文档上传接口不变
    - 确保现有的搜索接口不变
    - 确保现有的 PageIndex 查询接口不变
    - 验证响应格式一致性
    - _需求: 6.6, 10.1, 10.2_

- [x] 8. 配置管理
  - [x] 8.1 更新根目录 .env.example
    - 添加 FILE_SERVICE_PORT=8914
    - 添加 FILE_SERVICE_URL=http://localhost:8914
    - 添加 FILE_SERVICE_FALLBACK=false
    - 添加配置说明注释
    - _需求: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_
  
  - [x] 8.2 更新文件服务 .env.example
    - 确保包含所有必需的配置项
    - 添加配置说明注释
    - _需求: 7.6_
  
  - [x] 8.3 更新知识库服务配置
    - 添加文件服务相关配置读取
    - 实现配置默认值
    - _需求: 7.5_

- [x] 9. 错误处理和日志
  - [x] 9.1 统一日志格式
    - 确保文件服务使用与其他服务一致的日志格式
    - 验证日志输出到 `logs/file-service.log`
    - 验证日志包含时间戳、级别、消息
    - _需求: 8.4, 8.6_
  
  - [x] 9.2 实现 API 调用日志
    - 在文件服务中间件中记录所有 API 请求
    - 记录请求方法、路径、状态码、耗时
    - _需求: 8.5_
  
  - [x] 9.3 实现错误处理
    - 确保所有 API 错误返回友好的中文消息
    - 确保错误日志包含详细信息
    - 实现启动失败错误显示
    - 实现健康检查错误显示
    - _需求: 8.1, 8.2, 8.3_

- [x] 10. 集成测试
  - [x] 10.1 创建集成测试脚本
    - 创建 `scripts/test-file-service-integration.ts`
    - 测试文件上传流程
    - 测试 PageIndex 构建流程
    - 测试文件下载流程
    - 测试文件删除流程
    - 测试搜索功能
    - 测试健康检查
    - 显示每个测试步骤的结果
    - _需求: 9.4, 9.5, 9.6_
  
  - [x] 10.2 验证向后兼容性
    - 测试现有的文档上传接口
    - 测试现有的搜索接口
    - 测试现有的 PageIndex 查询接口
    - 验证响应格式一致性
    - _需求: 10.1, 10.2_
  
  - [x] 10.3 测试降级处理
    - 停止文件服务
    - 测试知识库服务降级运行
    - 验证错误日志记录
    - 验证健康检查显示异常
    - _需求: 6.4, 10.3_

- [x] 11. 文档更新
  - [x] 11.1 更新主 README
    - 添加文件服务说明
    - 更新服务列表和端口信息
    - 更新启动说明
    - _需求: 9.1, 9.2_
  
  - [x] 11.2 创建集成指南
    - 创建 `docs/FILE_SERVICE_INTEGRATION.md`
    - 说明集成架构
    - 说明配置方法
    - 说明使用方法
    - 说明故障排查
    - _需求: 9.1, 9.2, 9.3_
  
  - [x] 11.3 创建迁移指南
    - 创建 `docs/PAGEINDEX_MIGRATION.md`
    - 说明如何从旧 PageIndex 迁移到文件服务
    - 提供数据迁移脚本
    - 提供清理旧数据脚本
    - _需求: 10.4, 10.5, 10.6_

- [x] 12. 最终检查点
  - 运行所有集成测试
  - 验证所有服务正常启动
  - 验证健康检查显示正常
  - 验证前端文件管理功能
  - 验证 PageIndex 功能
  - 验证向后兼容性
  - 验证降级处理
  - 检查日志输出
  - 确认所有需求已实现
  - 如有问题，询问用户

## 注意事项

- 所有代码注释使用中文
- 日志输出使用中文
- 错误消息使用中文
- 遵循项目的 TypeScript 代码规范
- 使用 Bun 作为运行时
- 使用 async/await 而非 Promise.then()
- 所有异步操作设置超时（默认60秒）
- 保持向后兼容性，不破坏现有功能
- 优先完成核心集成功能，前端界面可以迭代优化
