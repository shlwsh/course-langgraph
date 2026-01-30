/**
 * 全局错误处理中间件
 */

import type { Context, Next } from 'hono';
import { logger } from '../../config/index.js';

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
}

/**
 * 错误处理中间件
 */
export async function errorHandler(c: Context, next: Next) {
  try {
    await next();
  } catch (error) {
    logger.error('请求处理错误', {
      path: c.req.path,
      method: c.req.method,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    });

    const appError = error as AppError;
    const statusCode = appError.statusCode || 500;
    const message = appError.message || '服务器内部错误';
    const code = appError.code || 'INTERNAL_ERROR';

    return c.json({
      success: false,
      error: message,
      code,
      requestId: c.req.header('x-request-id') || generateRequestId()
    }, statusCode);
  }
}

/**
 * 404 处理
 */
export function notFoundHandler(c: Context) {
  logger.warn('路由未找到', {
    path: c.req.path,
    method: c.req.method
  });

  return c.json({
    success: false,
    error: '请求的资源不存在',
    code: 'NOT_FOUND'
  }, 404);
}

/**
 * 生成请求 ID
 */
function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substring(7)}`;
}

/**
 * 创建应用错误
 */
export function createError(message: string, statusCode: number = 500, code?: string): AppError {
  const error = new Error(message) as AppError;
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

/**
 * 验证错误
 */
export function validationError(message: string): AppError {
  return createError(message, 400, 'VALIDATION_ERROR');
}

/**
 * 未授权错误
 */
export function unauthorizedError(message: string = '未授权访问'): AppError {
  return createError(message, 401, 'UNAUTHORIZED');
}

/**
 * 禁止访问错误
 */
export function forbiddenError(message: string = '禁止访问'): AppError {
  return createError(message, 403, 'FORBIDDEN');
}

/**
 * 未找到错误
 */
export function notFoundError(message: string = '资源不存在'): AppError {
  return createError(message, 404, 'NOT_FOUND');
}

/**
 * 冲突错误
 */
export function conflictError(message: string): AppError {
  return createError(message, 409, 'CONFLICT');
}
