/**
 * 知识库管理模块主入口
 */

// 导出服务
export { DatasetService } from './services/DatasetService.js';
export { DocumentService } from './services/DocumentService.js';
export { SearchService } from './services/SearchService.js';

// 导出 Repository
export * from './database/repositories/index.js';

// 导出类型
export * from './types/index.js';

// 导出路由
export { default as knowledgeBaseRoutes } from './routes/index.js';

// 导出解析器
export { DocumentParser, DocumentParserFactory } from './parser/DocumentParser.js';
export { ChunkingService } from './parser/ChunkingService.js';

// 导出数据库连接
export { db } from './database/connection.js';
