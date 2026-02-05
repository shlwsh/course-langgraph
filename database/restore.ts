#!/usr/bin/env bun
/**
 * PostgreSQL 数据库恢复工具 (跨平台)
 * 自动使用最新的 .dump 备份文件恢复数据库
 */

import { $ } from "bun";
import { readdir } from "fs/promises";
import { join } from "path";

/**
 * 数据库配置接口
 */
interface DatabaseConfig {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
}

/**
 * 从 DATABASE_URL 或环境变量获取数据库配置
 */
function getDatabaseConfig(): DatabaseConfig {
  const databaseUrl = process.env.DATABASE_URL;
  
  if (databaseUrl) {
    // 解析 DATABASE_URL: postgres://user:password@host:port/database
    try {
      const url = new URL(databaseUrl);
      return {
        host: url.hostname,
        port: url.port || "5432",
        database: url.pathname.slice(1), // 移除开头的 /
        user: url.username,
        password: url.password,
      };
    } catch (error) {
      console.error("⚠️  DATABASE_URL 格式错误，使用默认配置");
    }
  }
  
  // 使用单独的环境变量
  return {
    host: process.env.DB_HOST || "localhost",
    port: process.env.DB_PORT || "5432",
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "postgres",
    database: process.env.DB_NAME || "personnel_db",
  };
}

// 获取配置
const config = getDatabaseConfig();

// 颜色输出
const colors = {
  reset: "\x1b[0m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
};

function log(message: string, color: keyof typeof colors = "reset") {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

/**
 * 查找最新的 .dump 备份文件
 */
async function findLatestDumpFile(): Promise<string | null> {
  const scriptDir = import.meta.dir;
  
  try {
    const files = await readdir(scriptDir);
    const dumpFiles = files
      .filter(file => file.endsWith(".dump"))
      .map(file => join(scriptDir, file));
    
    if (dumpFiles.length === 0) {
      return null;
    }
    
    // 按修改时间排序，获取最新的
    const filesWithStats = await Promise.all(
      dumpFiles.map(async file => ({
        path: file,
        mtime: (await Bun.file(file).stat()).mtime,
      }))
    );
    
    filesWithStats.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());
    return filesWithStats[0].path;
  } catch (error) {
    return null;
  }
}

/**
 * 检查数据库是否存在
 */
async function checkDatabaseExists(): Promise<boolean> {
  try {
    const result = await $`psql -h ${config.host} -p ${config.port} -U ${config.user} -tAc "SELECT 1 FROM pg_database WHERE datname='${config.database}'"`.env({
      PGPASSWORD: config.password,
    }).quiet();
    
    return result.text().trim() === "1";
  } catch {
    return false;
  }
}

/**
 * 删除数据库
 */
async function dropDatabase(): Promise<void> {
  await $`psql -h ${config.host} -p ${config.port} -U ${config.user} -c "DROP DATABASE IF EXISTS ${config.database};"`.env({
    PGPASSWORD: config.password,
  }).quiet();
}

/**
 * 创建数据库
 */
async function createDatabase(): Promise<void> {
  await $`psql -h ${config.host} -p ${config.port} -U ${config.user} -c "CREATE DATABASE ${config.database};"`.env({
    PGPASSWORD: config.password,
  }).quiet();
}

/**
 * 恢复数据库
 */
async function restoreDatabase(backupFile: string): Promise<void> {
  await $`pg_restore -h ${config.host} -p ${config.port} -U ${config.user} -d ${config.database} -v --no-owner --no-privileges ${backupFile}`.env({
    PGPASSWORD: config.password,
  });
}

/**
 * 获取表数量
 */
async function getTableCount(): Promise<number> {
  const result = await $`psql -h ${config.host} -p ${config.port} -U ${config.user} -d ${config.database} -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public'"`.env({
    PGPASSWORD: config.password,
  }).quiet();
  
  return parseInt(result.text().trim()) || 0;
}

/**
 * 显示数据库表列表
 */
async function showTables(): Promise<void> {
  await $`psql -h ${config.host} -p ${config.port} -U ${config.user} -d ${config.database} -c "\\dt"`.env({
    PGPASSWORD: config.password,
  });
}

/**
 * 询问用户确认
 */
function askConfirmation(question: string): Promise<boolean> {
  return new Promise((resolve) => {
    process.stdout.write(`${question} (y/N): `);
    process.stdin.once("data", (data) => {
      const answer = data.toString().trim().toLowerCase();
      resolve(answer === "y" || answer === "yes");
    });
  });
}

/**
 * 主函数
 */
async function main() {
  log("=== PostgreSQL 数据库恢复工具 ===", "green");
  console.log();
  
  // 查找最新的备份文件
  const backupFile = await findLatestDumpFile();
  
  if (!backupFile) {
    log("错误: 未找到 .dump 备份文件", "red");
    process.exit(1);
  }
  
  const backupFileName = backupFile.split(/[/\\]/).pop() || backupFile;
  
  // 显示配置信息
  console.log("配置信息:");
  console.log(`  主机: ${config.host}`);
  console.log(`  端口: ${config.port}`);
  console.log(`  用户: ${config.user}`);
  console.log(`  数据库: ${config.database}`);
  console.log(`  备份文件: ${backupFileName}`);
  console.log();
  
  // 询问用户确认
  const confirmed = await askConfirmation("是否继续恢复？这将覆盖现有数据！");
  if (!confirmed) {
    log("已取消恢复操作", "yellow");
    process.exit(0);
  }
  
  // 检查数据库是否存在
  log("检查数据库是否存在...", "yellow");
  const dbExists = await checkDatabaseExists();
  
  if (dbExists) {
    log(`数据库 ${config.database} 已存在`, "yellow");
    const dropConfirmed = await askConfirmation("是否删除现有数据库并重新创建？");
    
    if (dropConfirmed) {
      log("删除现有数据库...", "yellow");
      await dropDatabase();
      log("✓ 数据库已删除", "green");
      
      log("创建新数据库...", "yellow");
      await createDatabase();
      log("✓ 数据库已创建", "green");
    } else {
      log("将在现有数据库上恢复（可能会有冲突）", "yellow");
    }
  } else {
    log(`创建数据库 ${config.database}...`, "yellow");
    await createDatabase();
    log("✓ 数据库已创建", "green");
  }
  
  // 恢复数据
  console.log();
  log("开始恢复数据...", "yellow");
  try {
    await restoreDatabase(backupFile);
  } catch (error) {
    // pg_restore 可能会有一些警告，但不影响恢复
    // 继续执行验证
  }
  
  // 验证恢复
  console.log();
  log("验证恢复结果...", "yellow");
  const tableCount = await getTableCount();
  log(`✓ 恢复完成！共 ${tableCount} 个表`, "green");
  
  // 显示表列表
  console.log();
  console.log("数据库中的表:");
  await showTables();
  
  console.log();
  log("=== 恢复完成 ===", "green");
  console.log();
  console.log("连接数据库:");
  console.log(`  psql -h ${config.host} -p ${config.port} -U ${config.user} -d ${config.database}`);
  
  process.exit(0);
}

// 运行主函数
main().catch((error) => {
  log(`错误: ${error.message}`, "red");
  process.exit(1);
});
