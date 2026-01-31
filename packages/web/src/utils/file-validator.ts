/**
 * 文件验证工具
 * 提供文件类型、大小、内容的安全验证
 */

// 支持的文件类型配置
export const ALLOWED_FILE_TYPES = {
    // 文本文件
    'text/plain': ['.txt'],
    'text/markdown': ['.md'],
    'application/json': ['.json'],

    // 文档文件
    'application/pdf': ['.pdf'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    'application/msword': ['.doc'],
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
    'application/vnd.ms-powerpoint': ['.ppt'],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
    'application/vnd.ms-excel': ['.xls'],

    // 富文本
    'text/html': ['.html', '.htm'],
    'application/rtf': ['.rtf'],
};

// 文件大小限制（字节）
export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
export const MAX_TOTAL_SIZE = 200 * 1024 * 1024; // 200MB（批量上传总大小）

// 危险文件扩展名黑名单
const DANGEROUS_EXTENSIONS = [
    '.exe', '.bat', '.cmd', '.com', '.pif', '.scr', '.vbs', '.js',
    '.jar', '.msi', '.app', '.deb', '.rpm', '.dmg', '.pkg',
    '.sh', '.bash', '.zsh', '.ps1', '.psm1',
];

// 危险 MIME 类型黑名单
const DANGEROUS_MIME_TYPES = [
    'application/x-msdownload',
    'application/x-executable',
    'application/x-sharedlib',
    'application/x-sh',
    'application/javascript',
    'text/javascript',
];

/**
 * 验证结果接口
 */
export interface ValidationResult {
    valid: boolean;
    error?: string;
    warnings?: string[];
}

/**
 * 验证单个文件
 */
export function validateFile(file: File): ValidationResult {
    const warnings: string[] = [];

    // 1. 检查文件名
    if (!file.name || file.name.trim() === '') {
        return { valid: false, error: '文件名不能为空' };
    }

    // 2. 检查文件扩展名
    const extension = getFileExtension(file.name);
    if (DANGEROUS_EXTENSIONS.includes(extension.toLowerCase())) {
        return { valid: false, error: `不允许上传 ${extension} 类型的文件（安全限制）` };
    }

    // 3. 检查 MIME 类型
    if (DANGEROUS_MIME_TYPES.includes(file.type)) {
        return { valid: false, error: '不允许上传可执行文件（安全限制）' };
    }

    // 4. 检查是否为支持的文件类型
    const isSupported = isSupportedFileType(file);
    if (!isSupported) {
        return {
            valid: false,
            error: `不支持的文件类型: ${file.type || extension}。支持的格式: .txt, .md, .json, .pdf, .docx, .doc, .pptx, .ppt, .xlsx, .xls, .html, .rtf`
        };
    }

    // 5. 检查文件大小
    if (file.size === 0) {
        return { valid: false, error: '文件为空，无法上传' };
    }

    if (file.size > MAX_FILE_SIZE) {
        return {
            valid: false,
            error: `文件大小超过限制（${formatSize(file.size)} > ${formatSize(MAX_FILE_SIZE)}）`
        };
    }

    // 6. 大文件警告
    if (file.size > 10 * 1024 * 1024) {
        warnings.push(`文件较大（${formatSize(file.size)}），处理可能需要较长时间`);
    }

    return { valid: true, warnings: warnings.length > 0 ? warnings : undefined };
}

/**
 * 验证多个文件
 */
export function validateFiles(files: File[]): ValidationResult {
    if (files.length === 0) {
        return { valid: false, error: '请选择至少一个文件' };
    }

    // 检查总大小
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);
    if (totalSize > MAX_TOTAL_SIZE) {
        return {
            valid: false,
            error: `批量上传总大小超过限制（${formatSize(totalSize)} > ${formatSize(MAX_TOTAL_SIZE)}）`
        };
    }

    // 逐个验证文件
    const errors: string[] = [];
    const warnings: string[] = [];

    for (const file of files) {
        const result = validateFile(file);
        if (!result.valid) {
            errors.push(`${file.name}: ${result.error}`);
        }
        if (result.warnings) {
            warnings.push(...result.warnings.map(w => `${file.name}: ${w}`));
        }
    }

    if (errors.length > 0) {
        return {
            valid: false,
            error: `以下文件验证失败:\n${errors.join('\n')}`
        };
    }

    return {
        valid: true,
        warnings: warnings.length > 0 ? warnings : undefined
    };
}

/**
 * 检查文件类型是否支持
 */
function isSupportedFileType(file: File): boolean {
    const extension = getFileExtension(file.name).toLowerCase();

    // 检查 MIME 类型
    for (const [mimeType, extensions] of Object.entries(ALLOWED_FILE_TYPES)) {
        if (file.type === mimeType || extensions.includes(extension)) {
            return true;
        }
    }

    return false;
}

/**
 * 获取文件扩展名
 */
function getFileExtension(filename: string): string {
    const lastDot = filename.lastIndexOf('.');
    return lastDot > 0 ? filename.substring(lastDot) : '';
}

/**
 * 格式化文件大小
 */
function formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

/**
 * 基础内容扫描（检测常见恶意模式）
 */
export async function scanFileContent(file: File): Promise<ValidationResult> {
    // 只扫描文本文件
    if (!file.type.startsWith('text/') && file.type !== 'application/json') {
        return { valid: true };
    }

    try {
        const content = await readFileAsText(file);

        // 检测常见恶意脚本模式
        const maliciousPatterns = [
            /<script[^>]*>[\s\S]*?<\/script>/gi,  // Script 标签
            /javascript:/gi,                       // JavaScript 协议
            /on\w+\s*=\s*["'][^"']*["']/gi,       // 事件处理器
            /eval\s*\(/gi,                         // eval 函数
            /document\.cookie/gi,                  // Cookie 访问
            /window\.location/gi,                  // 位置重定向
        ];

        for (const pattern of maliciousPatterns) {
            if (pattern.test(content)) {
                return {
                    valid: false,
                    error: '文件内容包含潜在的恶意代码，已被阻止上传'
                };
            }
        }

        return { valid: true };
    } catch (error) {
        // 读取失败，跳过内容扫描
        return { valid: true };
    }
}

/**
 * 读取文件为文本
 */
function readFileAsText(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
    });
}
