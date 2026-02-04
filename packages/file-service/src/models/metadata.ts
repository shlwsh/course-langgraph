/**
 * 文件引用模型
 */

export interface FileReference {
  id: string;
  fileId: string;
  referenceType: string;
  referenceId: string;
  createdAt: Date;
}

export interface CreateFileReferenceInput {
  fileId: string;
  referenceType: string;
  referenceId: string;
}
