/**
 * 知识库模块服务实例
 * 统一导出所有服务和类型
 */

import pool from '../config/database';
import { KnowledgeRepository } from './repository';
import { DocumentService } from './document-service';
import { SearchService } from './search-service';

// 创建服务实例
export const repository = new KnowledgeRepository(pool);
export const documentService = new DocumentService(pool);
export const searchService = new SearchService(pool);

// 导出所有类型
export * from './types';

// 导出类
export { KnowledgeRepository } from './repository';
export { DocumentService } from './document-service';
export { SearchService } from './search-service';
export { DocumentChunker, createDefaultChunker } from './chunker';
export { DocumentParserFactory, createParserFactory } from './parser';
