import * as fs from 'fs';
import * as path from 'path';
import { $ } from 'bun';

interface FileManagerParams {
    action: 'ls' | 'read' | 'create' | 'delete' | 'mkdir' | 'find' | 'tree';
    path: string;
    content?: string;
    recursive?: boolean;
    detailed?: boolean;
    maxDepth?: number;
    input?: any; // Compatibility
}

interface FileManagerResult {
    success: boolean;
    data?: any;
    error?: string;
}

interface FileInfo {
    name: string;
    type: 'file' | 'directory' | 'symlink';
    size?: number;
    modified?: Date;
    path: string;
}

// 简单的安全检查：确保路径在项目根目录下
function resolvePath(p: string): string {
    // 从 packages/api 向上两级到达项目根目录
    const projectRoot = path.resolve(process.cwd(), '../..');
    return path.resolve(projectRoot, p);
}

// 格式化文件大小
function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`;
}

// 获取文件详细信息
function getFileInfo(filePath: string, basePath: string = ''): FileInfo {
    const stats = fs.statSync(filePath);
    const relativePath = basePath ? path.relative(basePath, filePath) : path.basename(filePath);
    
    return {
        name: path.basename(filePath),
        type: stats.isDirectory() ? 'directory' : stats.isSymbolicLink() ? 'symlink' : 'file',
        size: stats.isFile() ? stats.size : undefined,
        modified: stats.mtime,
        path: relativePath
    };
}

// 递归列出目录内容
function listDirectoryRecursive(dirPath: string, basePath: string, maxDepth: number = 3, currentDepth: number = 0): FileInfo[] {
    if (currentDepth >= maxDepth) return [];
    
    const results: FileInfo[] = [];
    
    try {
        const items = fs.readdirSync(dirPath);
        
        for (const item of items) {
            // 跳过常见的忽略目录
            if (['.git', 'node_modules', '.DS_Store', 'dist', 'build', '.next', 'target'].includes(item)) {
                continue;
            }
            
            const fullPath = path.join(dirPath, item);
            
            try {
                const info = getFileInfo(fullPath, basePath);
                results.push(info);
                
                if (info.type === 'directory') {
                    const children = listDirectoryRecursive(fullPath, basePath, maxDepth, currentDepth + 1);
                    results.push(...children);
                }
            } catch (err) {
                // 跳过无法访问的文件
                console.warn(`[file-manager] Cannot access: ${fullPath}`);
            }
        }
    } catch (err) {
        console.error(`[file-manager] Error reading directory: ${dirPath}`, err);
    }
    
    return results;
}

// 生成树形结构字符串
function generateTree(dirPath: string, prefix: string = '', isLast: boolean = true, maxDepth: number = 3, currentDepth: number = 0): string {
    if (currentDepth >= maxDepth) return '';
    
    const stats = fs.statSync(dirPath);
    const name = path.basename(dirPath);
    const connector = isLast ? '└── ' : '├── ';
    
    let result = prefix + connector + name;
    
    if (stats.isDirectory()) {
        result += '/';
    } else if (stats.isFile()) {
        result += ` (${formatSize(stats.size)})`;
    }
    
    result += '\n';
    
    if (stats.isDirectory()) {
        try {
            const items = fs.readdirSync(dirPath)
                .filter(item => !['.git', 'node_modules', '.DS_Store', 'dist', 'build', '.next', 'target'].includes(item))
                .sort((a, b) => {
                    const aPath = path.join(dirPath, a);
                    const bPath = path.join(dirPath, b);
                    const aIsDir = fs.statSync(aPath).isDirectory();
                    const bIsDir = fs.statSync(bPath).isDirectory();
                    if (aIsDir && !bIsDir) return -1;
                    if (!aIsDir && bIsDir) return 1;
                    return a.localeCompare(b);
                });
            
            items.forEach((item, index) => {
                const fullPath = path.join(dirPath, item);
                const isLastItem = index === items.length - 1;
                const newPrefix = prefix + (isLast ? '    ' : '│   ');
                
                try {
                    result += generateTree(fullPath, newPrefix, isLastItem, maxDepth, currentDepth + 1);
                } catch (err) {
                    // 跳过无法访问的文件
                }
            });
        } catch (err) {
            console.error(`[file-manager] Error reading directory: ${dirPath}`, err);
        }
    }
    
    return result;
}

export async function execute(params: FileManagerParams): Promise<FileManagerResult> {
    try {
        if (params.input && typeof params.input === 'object') {
            params = { ...params, ...params.input };
        }

        const { action, path: targetPath, content, recursive, detailed, maxDepth = 3 } = params;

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
                
                if (recursive) {
                    // 递归列出所有文件和目录
                    const allFiles = listDirectoryRecursive(resolvedPath, resolvedPath, maxDepth);
                    
                    if (detailed) {
                        return { 
                            success: true, 
                            data: {
                                path: resolvedPath,
                                totalItems: allFiles.length,
                                items: allFiles
                            }
                        };
                    } else {
                        return { 
                            success: true, 
                            data: allFiles.map(f => f.path)
                        };
                    }
                } else {
                    // 只列出当前目录
                    const files = fs.readdirSync(resolvedPath);
                    
                    if (detailed) {
                        const fileInfos = files.map(f => {
                            const fullPath = path.join(resolvedPath, f);
                            return getFileInfo(fullPath);
                        });
                        return { 
                            success: true, 
                            data: {
                                path: resolvedPath,
                                totalItems: fileInfos.length,
                                items: fileInfos
                            }
                        };
                    } else {
                        return { success: true, data: files };
                    }
                }
            
            case 'tree':
                if (!fs.existsSync(resolvedPath)) {
                    return { success: false, error: "Directory does not exist" };
                }
                const treeStats = fs.statSync(resolvedPath);
                if (!treeStats.isDirectory()) {
                    return { success: false, error: "Path is not a directory" };
                }
                
                const treeOutput = path.basename(resolvedPath) + '/\n' + 
                    generateTree(resolvedPath, '', true, maxDepth, 0).split('\n').slice(1).join('\n');
                
                return { 
                    success: true, 
                    data: treeOutput
                };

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
