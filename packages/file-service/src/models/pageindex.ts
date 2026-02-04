/**
 * PageIndex 模型
 */

export interface PageIndexEntry {
  id: string;
  fileId: string;
  nodeType: string;
  title?: string;
  content?: string;
  level?: number;
  position: number;
  parentId?: string;
  path?: string;
  semanticTags?: string[];
  metadata?: Record<string, any>;
  createdAt: Date;
}

export interface CreatePageIndexInput {
  fileId: string;
  nodeType: string;
  title?: string;
  content?: string;
  level?: number;
  position: number;
  parentId?: string;
  path?: string;
  semanticTags?: string[];
  metadata?: Record<string, any>;
}
