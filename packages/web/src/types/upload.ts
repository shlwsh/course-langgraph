/**
 * 文档上传相关类型定义
 */

export type ProgressStage =
    | 'connected'   // SSE 连接建立
    | 'upload'      // 文件上传
    | 'save'        // 保存文件
    | 'parse'       // 解析文档
    | 'chunk'       // 文档分块
    | 'embed'       // 生成嵌入
    | 'index'       // 创建索引
    | 'complete'    // 处理完成
    | 'error';      // 处理错误

export interface ProgressEvent {
    documentId: string;
    stage: ProgressStage;
    status: 'start' | 'progress' | 'complete' | 'error';
    message: string;
    progress?: number;  // 0-100
    timestamp: string;
    duration?: number;  // 毫秒
    metadata?: Record<string, any>;
}

export interface UploadProgress {
    documentId: string;
    filename: string;
    events: ProgressEvent[];
    currentStage: ProgressStage;
    isComplete: boolean;
    hasError: boolean;
}
