/**
 * 测试配置
 */

// 设置测试环境变量
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/personnel_db';
process.env.STORAGE_ROOT_PATH = './test-storage';
process.env.LOG_LEVEL = 'ERROR'; // 测试时减少日志输出

export {};
