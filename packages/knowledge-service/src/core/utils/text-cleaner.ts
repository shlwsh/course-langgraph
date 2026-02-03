/**
 * 文本清理工具
 * 用于清理文本中的无效字符，确保数据库兼容性
 */

/**
 * 清理文本中的无效 Unicode 字符
 * @param text 原始文本
 * @returns 清理后的文本
 */
export function cleanText(text: string): string {
    if (!text) return text;
    
    return text
        .replace(/\u0000/g, '') // 移除 NULL 字符
        .replace(/[\uD800-\uDFFF]/g, '') // 移除孤立的代理对
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ''); // 移除控制字符，但保留 \t \n \r
}

/**
 * 清理 JSON 对象中的所有字符串值
 * @param obj 原始对象
 * @returns 清理后的对象
 */
export function cleanJsonStrings(obj: any): any {
    if (typeof obj === 'string') {
        return cleanText(obj);
    }
    
    if (Array.isArray(obj)) {
        return obj.map(item => cleanJsonStrings(item));
    }
    
    if (obj && typeof obj === 'object') {
        const cleaned: any = {};
        for (const [key, value] of Object.entries(obj)) {
            cleaned[key] = cleanJsonStrings(value);
        }
        return cleaned;
    }
    
    return obj;
}
