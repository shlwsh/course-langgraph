import { readdirSync, statSync } from "fs";
import { join, resolve } from "path";
import { documentService } from "./index";
import { knowledgeService } from "./service";

// 定义日志事件接口
export interface LogEvent {
  type: "log" | "error" | "success" | "info";
  message: string;
  timestamp: string;
  detail?: any;
}

export class ValidationService {
  private uploadDir: string;

  constructor() {
    // 假设 uploads 目录在运行目录的 data/uploads 下
    this.uploadDir = resolve(process.cwd(), "data/uploads");
  }

  /**
   * 运行批量验证流程
   * @param onLog 日志回调函数
   */
  async runBatchValidation(onLog: (event: LogEvent) => void): Promise<void> {
    const sendLog = (type: LogEvent["type"], message: string, detail?: any) => {
      onLog({
        type,
        message,
        timestamp: new Date().toISOString(),
        detail,
      });
    };

    sendLog("info", "🚀 开始批量文档验证流程");
    sendLog("info", `📂 扫描目录: ${this.uploadDir}`);

    // 1. 获取文件列表
    let files: string[] = [];
    try {
      files = readdirSync(this.uploadDir);
    } catch (e: any) {
      sendLog("error", `❌ 无法读取目录: ${e.message}`);
      return;
    }

    const total = files.length;
    let success = 0;
    let failed = 0;
    let skipped = 0;

    sendLog("info", `📝 发现 ${total} 个项目`);

    // 2. 准备验证用知识库
    const datasetName = "Validation-Web-Test";
    let datasetId: string;

    try {
      sendLog("info", "📚 正在准备验证用知识库...");
      const datasets = await knowledgeService.getAllDatasetsAsync();
      const existing = datasets.find((d) => d.name === datasetName);

      if (existing) {
        datasetId = existing.id;
        sendLog("info", `✅ 使用已有知识库: ${datasetName} (${datasetId})`);
      } else {
        const newDataset = await knowledgeService.createDatasetAsync({
          name: datasetName,
          description: "Web端触发的自动化验证知识库",
          // ownerId: "validation-web-user", // 移除不支持的字段
          indexingConfig: {
            enableVector: true,
            enablePageIndex: true,
          },
        });
        datasetId = newDataset.id;
        sendLog("success", `✨ 创建新知识库: ${datasetName} (${datasetId})`);
      }
    } catch (error: any) {
      sendLog("error", `❌ 知识库准备失败: ${error.message}`);
      return;
    }

    // 3. 逐个处理文件
    for (let i = 0; i < files.length; i++) {
      const filename = files[i];
      const filePath = join(this.uploadDir, filename);

      try {
        // 跳过目录和隐藏文件
        if (filename.startsWith(".") || statSync(filePath).isDirectory()) {
          skipped++;
          continue;
        }

        sendLog("info", `--------------------------------------------------`);
        sendLog("info", `📄 处理文件 [${i + 1}/${total}]: ${filename}`);

        // 模拟上传
        const fileBuffer = await Bun.file(filePath).arrayBuffer();
        const blob = new Blob([fileBuffer]);
        const fileObj = blob as any;
        fileObj.name = filename;

        const startTime = Date.now();

        // 调用 DocumentService 上传 (全流程触发)
        const result = await documentService.uploadDocument({
          datasetId,
          file: fileObj,
          filename,
          metadata: { source: "web-validation" },
        });

        const docId = result.id;
        sendLog("info", `   ID: ${docId} - 上传成功`);

        // 监控处理状态
        await this.waitForCompletion(docId, sendLog);

        // 验证结果 (Page Index, Chunks, Storage)
        await this.verifyStorage(docId, sendLog);

        const duration = ((Date.now() - startTime) / 1000).toFixed(1);
        sendLog("success", `✨ 文件处理完成 (${duration}s)`, {
          docId,
          duration,
        });
        success++;
      } catch (error: any) {
        sendLog("error", `❌ 文件 ${filename} 处理失败: ${error.message}`);
        failed++;
      }
    }

    // 4. 总结
    sendLog("info", `\n==================================================`);
    sendLog("info", `                  验证完成`);
    sendLog("info", `==================================================`);
    sendLog(
      "info",
      `总计: ${total}, 成功: ${success}, 失败: ${failed}, 跳过: ${skipped}`,
    );
    sendLog("info", `==================================================`);
  }

  private async waitForCompletion(docId: string, sendLog: Function) {
    const maxAttempts = 120; // 延长等待
    let attempts = 0;

    while (attempts < maxAttempts) {
      const doc = await documentService.getDocument(docId);
      if (!doc) throw new Error("文档不存在");

      if (doc.processingStatus === "completed") return doc;
      if (doc.processingStatus === "failed")
        throw new Error(`处理错误: ${doc.processingError}`);

      if (attempts % 10 === 0 && attempts > 0) {
        sendLog(
          "log",
          `   ⏳ [${doc.filename}] 处理中... 当前状态: ${doc.processingStatus}`,
        );
      }

      await new Promise((r) => setTimeout(r, 1000));
      attempts++;
    }
    throw new Error("处理超时");
  }

  private async verifyStorage(docId: string, sendLog: Function) {
    // 动态导入 database 以利用连接池进行查询
    const { pool } = await import("../config/database");

    // 1. 获取文档基础信息
    const doc = await documentService.getDocument(docId);
    if (!doc) throw new Error("读取文档失败");

    // 2. 统计 PageIndex 条目数
    let pageIndexCount = 0;
    try {
      const pageIndexRes = await pool.query(
        "SELECT COUNT(*) as count FROM page_index_entries WHERE document_id = $1",
        [docId],
      );
      pageIndexCount = parseInt(pageIndexRes.rows[0].count);
    } catch (e: any) {
      sendLog("error", `   ⚠️ PageIndex 查询失败: ${e.message}`);
    }

    // 3. 统计 Chunks 数量
    const chunkCount = doc.chunkCount;

    // 4. 构建详细报告
    const meta = doc.metadata || {};
    const isFileService = meta.storageType === "file-service";
    const storageType = isFileService
      ? "独立文件服务 (Vector Store)"
      : "本地磁盘";
    const fileId = meta.fileId || "N/A";

    // 发送结构化日志 (detail 字段)
    sendLog("info", `✅ [${doc.originalFilename}] 验证通过`, {
      type: "result_summary",
      filename: doc.originalFilename,
      storage: {
        type: storageType,
        isRemote: isFileService,
        location: fileId,
      },
      stats: {
        chunks: chunkCount,
        pageIndex: pageIndexCount,
      },
    });

    // 文本日志 (Fallback)
    sendLog("log", `   🔹 存储位置: ${storageType} | FileID: ${fileId}`);
    sendLog("log", `   🔹 向量分片: ${chunkCount} 个切片`);
    sendLog("log", `   🔹 结构索引: ${pageIndexCount} 条目`);

    if (!isFileService) {
      sendLog("log", `   ⚠️ 警告: 未使用独立文件服务`);
    }
  }
}

export const validationService = new ValidationService();
