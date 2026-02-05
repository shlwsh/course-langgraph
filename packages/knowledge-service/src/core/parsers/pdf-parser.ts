/**
 * PDF 文档解析器
 * 优先使用 pdf-parse 提取文本，如果文本不足则使用 Tesseract OCR
 * 适用于所有类型的 PDF（包括扫描版）
 */

import * as fs from 'fs';
import * as path from 'path';
import pdfParse from 'pdf-parse';
import { getTesseractOCR } from '../tesseract-ocr';
import type { DocumentParser, DocumentSection, ParsedDocument } from '../types';
import { getKnowledgeLogger } from '../utils/knowledge-logger';

export class PDFParser implements DocumentParser {
    readonly supportedTypes = ['pdf'];

    supportedExtensions(): string[] {
        return ['pdf'];
    }

    async parse(content: string | Buffer, filename?: string): Promise<ParsedDocument> {
        const logger = getKnowledgeLogger();
        logger.setContext({ operation: 'parse_pdf_hybrid' });

        // 记录解析开始
        logger.logParsing('pdf', filename, 0, {
            size: Buffer.isBuffer(content) ? content.length : 0
        });
        logger.startTimer('pdf_parse');

        try {
            // 确保 content 是文件路径或 Buffer
            let filePath: string;
            let pdfBuffer: Buffer;
            let actualFilename = filename;
            let isTemporaryFile = false;

            if (Buffer.isBuffer(content)) {
                pdfBuffer = content;
                // 如果是 Buffer，保存为临时文件（用于 OCR 备用）
                const tmpDir = path.join(process.cwd(), 'temp');
                if (!fs.existsSync(tmpDir)) {
                    fs.mkdirSync(tmpDir, { recursive: true });
                }
                filePath = path.join(tmpDir, `temp_${Date.now()}.pdf`);
                fs.writeFileSync(filePath, content);
                isTemporaryFile = true;
                if (!actualFilename) {
                    actualFilename = 'document.pdf';
                }
            } else if (typeof content === 'string') {
                if (fs.existsSync(content)) {
                    filePath = content;
                    pdfBuffer = fs.readFileSync(content);
                    if (!actualFilename) {
                        actualFilename = path.basename(content);
                    }
                } else {
                    throw new Error('提供的文件路径不存在');
                }
            } else {
                throw new Error('Invalid content type for PDF parser');
            }

            logger.info('开始解析 PDF（混合模式：pdf-parse + OCR）', {
                filename: actualFilename,
                filePath,
                isTemporaryFile
            });

            // 步骤 1: 尝试使用 pdf-parse 提取文本
            logger.info('步骤 1: 使用 pdf-parse 提取文本');
            let fullText = '';
            let pageCount = 0;
            let useOCR = false;

            try {
                const pdfData = await pdfParse(pdfBuffer);
                fullText = pdfData.text;
                pageCount = pdfData.numpages;

                logger.info('pdf-parse 提取完成', {
                    pageCount,
                    textLength: fullText.length,
                    wordCount: fullText.split(/\s+/).filter(w => w.length > 0).length
                });

                // 检查提取的文本是否足够（每页平均至少 50 个字符）
                const avgCharsPerPage = fullText.length / pageCount;
                if (avgCharsPerPage < 50) {
                    logger.warn('pdf-parse 提取的文本不足，将使用 OCR', {
                        avgCharsPerPage,
                        threshold: 50
                    });
                    useOCR = true;
                }
            } catch (parseError: any) {
                logger.warn('pdf-parse 提取失败，将使用 OCR', {
                    error: parseError.message
                });
                useOCR = true;
            }

            // 步骤 2: 如果需要，使用 Tesseract OCR
            if (useOCR) {
                logger.info('步骤 2: 使用 Tesseract OCR 处理 PDF');

                const tesseractOCR = getTesseractOCR({
                    language: process.env.OCR_LANGUAGE || 'eng+chi_sim',
                    dpi: parseInt(process.env.OCR_DPI || '300'),
                    psm: 3
                });

                const ocrResult = await tesseractOCR.ocrPDF(filePath);

                if (!ocrResult.success) {
                    // OCR 失败，但如果 pdf-parse 有提取到一些文本，就使用它
                    if (fullText.trim().length > 0) {
                        logger.warn('OCR 失败，使用 pdf-parse 提取的文本', {
                            error: ocrResult.error,
                            textLength: fullText.length
                        });
                    } else {
                        throw new Error(`OCR 处理失败: ${ocrResult.error}`);
                    }
                } else {
                    fullText = ocrResult.text;
                    logger.info('OCR 处理成功', {
                        textLength: fullText.length
                    });
                }
            }

            // 清理临时文件
            if (isTemporaryFile && fs.existsSync(filePath)) {
                try {
                    fs.unlinkSync(filePath);
                } catch (e) {
                    logger.warn('清理临时文件失败', { filePath });
                }
            }

            // 检查是否提取到足够的文本
            if (fullText.trim().length < 10) {
                const errorMsg = fullText.trim().length === 0 
                    ? 'PDF 文件可能损坏、为空白页或格式不支持。请检查：\n1. PDF 文件是否完整\n2. 是否为扫描版但图片质量太差\n3. 是否包含特殊加密或保护'
                    : '提取的文本内容过少，请检查 PDF 文件质量';
                    
                logger.warn(errorMsg, {
                    textLength: fullText.length,
                    useOCR,
                    suggestion: '建议使用其他 PDF 工具检查文件完整性'
                });
            }

            // 按页分割文本
            const sections: DocumentSection[] = [];
            let currentOffset = 0;

            if (useOCR) {
                // OCR 模式：基于 "--- 第 X 页 ---" 标记分割
                const pageRegex = /--- 第 (\d+) 页 ---\n([\s\S]*?)(?=\n--- 第 \d+ 页 ---|$)/g;
                let match;

                while ((match = pageRegex.exec(fullText)) !== null) {
                    const pageNum = parseInt(match[1]);
                    const pageContent = match[2].trim();

                    if (pageContent && pageContent !== '[OCR 失败或无内容]' && !pageContent.startsWith('[OCR 异常:')) {
                        sections.push({
                            level: 1,
                            title: `第 ${pageNum} 页`,
                            content: pageContent,
                            startOffset: currentOffset,
                            endOffset: currentOffset + pageContent.length,
                            subsections: [],
                        });
                        currentOffset += pageContent.length + 1;
                    }
                }
            } else {
                // pdf-parse 模式：简单按页数分割（假设文本均匀分布）
                const avgCharsPerPage = Math.ceil(fullText.length / pageCount);
                for (let i = 0; i < pageCount; i++) {
                    const start = i * avgCharsPerPage;
                    const end = Math.min((i + 1) * avgCharsPerPage, fullText.length);
                    const pageContent = fullText.substring(start, end).trim();

                    if (pageContent) {
                        sections.push({
                            level: 1,
                            title: `第 ${i + 1} 页`,
                            content: pageContent,
                            startOffset: currentOffset,
                            endOffset: currentOffset + pageContent.length,
                            subsections: [],
                        });
                        currentOffset += pageContent.length + 1;
                    }
                }
            }

            const totalMetrics = logger.endTimer('pdf_parse');
            const wordCount = fullText.split(/\s+/).filter(w => w.length > 0).length;

            logger.logParsing('pdf', filename, 100, {
                pages: sections.length || pageCount,
                sections: sections.length,
                textLength: fullText.length,
                wordCount,
                method: useOCR ? 'ocr' : 'pdf-parse',
                ...totalMetrics,
            });

            logger.info('PDF 解析完成', {
                filename: actualFilename,
                pages: sections.length || pageCount,
                sections: sections.length,
                wordCount,
                textLength: fullText.length,
                method: useOCR ? 'ocr' : 'pdf-parse',
                ...totalMetrics,
            });

            return {
                content: fullText.trim(),
                metadata: {
                    title: path.basename(actualFilename || 'document.pdf', '.pdf'),
                    pageCount: sections.length || pageCount,
                    wordCount,
                    language: 'zh',
                    extractedAt: new Date().toISOString(),
                    ocrMethod: useOCR ? 'tesseract' : 'pdf-parse',
                },
                structure: {
                    type: 'document',
                    title: path.basename(actualFilename || 'document.pdf', '.pdf'),
                    sections,
                },
                chunks: [],
            };
        } catch (error: any) {
            logger.endTimer('pdf_parse');
            logger.error('PDF 解析失败', {
                filename: filename || 'unknown',
                error: error.message,
                stack: error.stack,
            });
            throw new Error(`PDF 解析失败: ${error.message}`);
        }
    }
}
