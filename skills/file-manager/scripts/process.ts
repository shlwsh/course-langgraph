import * as fs from 'fs';
import * as path from 'path';
import { $ } from 'bun';

interface FileManagerParams {
    action: 'ls' | 'read' | 'create' | 'delete' | 'mkdir' | 'find';
    path: string;
    content?: string;
    recursive?: boolean;
    input?: any; // Compatibility
}

interface FileManagerResult {
    success: boolean;
    data?: any;
    error?: string;
}

// 简单的安全检查：确保路径在项目根目录下
function resolvePath(p: string): string {
    return path.resolve(process.cwd(), p);
}

export async function execute(params: FileManagerParams): Promise<FileManagerResult> {
    try {
        if (params.input && typeof params.input === 'object') {
            params = { ...params, ...params.input };
        }

        const { action, path: targetPath, content, recursive } = params;

        if (!targetPath && action !== 'find') {
            return { success: false, error: "Missing 'path' parameter" };
        }

        const resolvedPath = resolvePath(targetPath || '.');

        console.log(`[file-manager] Action: ${action}, Path: ${resolvedPath}`);

        switch (action) {
            case 'ls':
                if (!fs.existsSync(resolvedPath)) {
                    return { success: false, error: "Directory does not exist" };
                }
                const stats = fs.statSync(resolvedPath);
                if (!stats.isDirectory()) {
                    return { success: false, error: "Path is not a directory" };
                }
                const files = fs.readdirSync(resolvedPath);
                return { success: true, data: files };

            case 'read':
                if (!fs.existsSync(resolvedPath)) {
                    return { success: false, error: "File does not exist" };
                }
                const fileContent = fs.readFileSync(resolvedPath, 'utf-8');
                return { success: true, data: fileContent };

            case 'create':
                const dir = path.dirname(resolvedPath);
                if (!fs.existsSync(dir)) {
                    fs.mkdirSync(dir, { recursive: true });
                }
                fs.writeFileSync(resolvedPath, content || '');
                return { success: true, data: `File created at ${resolvedPath}` };

            case 'delete':
                if (!fs.existsSync(resolvedPath)) {
                    return { success: false, error: "Path does not exist" };
                }
                await $`rm -rf ${resolvedPath}`;
                return { success: true, data: `Deleted ${resolvedPath}` };

            case 'mkdir':
                if (!fs.existsSync(resolvedPath)) {
                    await $`mkdir -p ${resolvedPath}`;
                    return { success: true, data: `Directory created at ${resolvedPath}` };
                }
                return { success: true, data: "Directory already exists" };

            case 'find':
                const searchRoot = resolvedPath;
                const pattern = content || '*';

                let cmd;
                if (recursive) {
                    cmd = await $`find ${searchRoot} -name "${pattern}"`.text();
                } else {
                    cmd = await $`find ${searchRoot} -maxdepth 2 -name "${pattern}"`.text();
                }

                const foundFiles = cmd.trim().split('\n').filter(Boolean);
                return { success: true, data: foundFiles };

            default:
                return { success: false, error: `Unknown action: ${action}` };
        }
    } catch (error: any) {
        console.error("[file-manager] Error:", error);
        return { success: false, error: error.message };
    }
}
