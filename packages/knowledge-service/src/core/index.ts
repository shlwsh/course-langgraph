/**
 * 知识库模块服务实例
 * 统一导出所有服务和类型
 */

import { config } from '../config';
import pool from '../config/database';
import { DocumentService } from './document-service';
import { KnowledgeRepository } from './repository';
import { SearchService } from './search-service';

// 创建服务实例
export const repository = new KnowledgeRepository(pool);
export const documentService = new DocumentService(pool, config.UPLOAD_DIR);
export const searchService = new SearchService(pool);

// 导出所有类型
export * from './types';

// 导出类
export { AnswerGenerator, createAnswerGenerator } from './answer-generator';
export type { AnswerChunk, GeneratedAnswer, GenerateOptions, Reference } from './answer-generator';
export { createDefaultChunker, DocumentChunker } from './chunker';
export { DocumentService } from './document-service';
export { createParserFactory, DocumentParserFactory } from './parser';
export { KnowledgeRepository } from './repository';
export { SearchService } from './search-service';

