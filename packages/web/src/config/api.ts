/**
 * API 配置
 * 从环境变量读取 API 基础地址
 */

// 从环境变量读取 API 端口,如果没有则使用默认值
const API_PORT = import.meta.env.VITE_API_PORT || '8910';
const API_HOST = import.meta.env.VITE_API_HOST || 'localhost';

// API 基础地址
export const API_BASE = `http://${API_HOST}:${API_PORT}/api`;

// 导出配置
export const config = {
    API_BASE,
    API_PORT,
    API_HOST,
};
