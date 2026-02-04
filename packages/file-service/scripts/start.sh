#!/bin/bash

# 文件服务启动脚本

set -e

echo "🚀 启动文件服务..."

# 检查环境变量
if [ -z "$DATABASE_URL" ]; then
  echo "❌ 错误: DATABASE_URL 未设置"
  exit 1
fi

# 等待数据库就绪
echo "⏳ 等待数据库连接..."
until bun run -e "import pg from 'pg'; const pool = new pg.Pool({connectionString: process.env.DATABASE_URL}); await pool.query('SELECT 1'); await pool.end();" 2>/dev/null; do
  echo "   数据库未就绪，5秒后重试..."
  sleep 5
done

echo "✅ 数据库连接成功"

# 运行数据库迁移
echo "📦 运行数据库迁移..."
bun run migrate:up

# 创建必要的目录
mkdir -p data/uploads logs

# 启动服务
echo "🎉 启动文件服务..."
exec bun run start
