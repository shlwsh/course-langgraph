import { exec } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import { logger } from '../config/index';

const execAsync = promisify(exec);

export interface ValidationResult {
    name: string;
    success: boolean;
    version?: string;
    error?: string;
}

/**
 * 校验工具是否正常运行
 */
export async function validateTool(name: string, toolPath: string, checkCommand: string = 'check'): Promise<ValidationResult> {
    try {
        // 规范化路径：将相对路径转换为绝对路径
        const resolvedPath = path.resolve(toolPath);

        // 在 Windows 上，如果路径包含空格，需要用引号包裹
        const quotedPath = process.platform === 'win32'
            ? `"${resolvedPath}"`
            : resolvedPath;

        const command = `${quotedPath} ${checkCommand}`;

        logger.debug(`执行工具效验命令`, { name, command });

        const { stdout } = await execAsync(command, {
            env: { ...process.env }
        });
        const response = JSON.parse(stdout);

        if (response.success) {
            return {
                name,
                success: true,
                version: response.data?.version || 'unknown'
            };
        } else {
            logger.warn(`工具 [${name}] 自检返回失败`, { response });
            return {
                name,
                success: false,
                error: response.error || '工具自检失败'
            };
        }
    } catch (error: any) {
        logger.error(`工具 [${name}] 调用异常`, {
            message: error.message,
            stdout: error.stdout,
            stderr: error.stderr
        });
        return {
            name,
            success: false,
            error: `无法调用工具: ${error.message}`
        };
    }
}

/**
 * 校验 HTTP 服务是否在线（带重试机制）
 */
export async function validateHttpService(name: string, url: string, retries = 5): Promise<ValidationResult> {
    for (let i = 0; i < retries; i++) {
        try {
            // 使用简化的 fetch 检查，添加超时控制
            const response = await fetch(url, {
                signal: AbortSignal.timeout(2000)
            }).catch(() => null);
            
            // 任何响应（包括 404）都表示服务在运行
            if (response) {
                return { name, success: true };
            }
        } catch (e) {
            // 继续重试
        }
        logger.info(`等待服务 [${name}] 响应 (${i + 1}/${retries})...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
    return { name, success: false, error: `服务 ${url} 连通性校验超时` };
}

/**
 * 启动时校验所有关键工具
 */
export async function validateAllTools(configs: { name: string; path?: string; checkCommand?: string; url?: string }[]): Promise<void> {
    logger.info('开始启动时工具效验...');

    const results: ValidationResult[] = [];

    for (const c of configs) {
        // 1. 校验二进制可用性
        if (c.path) {
            const res = await validateTool(c.name, c.path, c.checkCommand);
            results.push(res);
            if (!res.success) continue;
        }

        // 2. 校验服务可用性（如果是网络服务）
        if (c.url) {
            const res = await validateHttpService(`${c.name}_endpoint`, c.url);
            results.push(res);
        }
    }

    const failures = results.filter(r => !r.success);

    if (failures.length > 0) {
        const errorMsg = failures.map(f => `${f.name}: ${f.error}`).join('; ');
        logger.error('工具效验失败', { failures });
        throw new Error(`系统启动失败，关键工具效验未通过: ${errorMsg}`);
    }

    results.forEach(r => {
        if (r.success) {
            logger.info(`工具效验通过: ${r.name}`, { version: r.version });
        }
    });
}
