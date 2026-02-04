/**
 * SHA-256 哈希计算工具
 */

import { createHash } from 'crypto';

/**
 * 计算 Buffer 的 SHA-256 哈希
 */
export function hashBuffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * 计算文件的 SHA-256 哈希
 */
export async function hashFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return hashBuffer(Buffer.from(buffer));
}
