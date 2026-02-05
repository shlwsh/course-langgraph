#!/bin/bash

# 数据库初始化脚本
# 创建数据库并运行迁移

set -e

echo "🚀 开始初始化知识库数据库..."
echo "================================"

# 从 DATABASE_URL 解析数据库信息
if [ -z "$DATABASE_URL" ]; then
    echo "❌ 错误: DATABASE_URL 环境变量未设置"
    echo "请在 .env 文件中设置 DATABASE_URL"
    exit 1
fi

# 解析 DATABASE_URL
# 格式: postgres://user:password@host:port/database
DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
DB_PASS=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
DB_PORT=$(echo $DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\(.*\)/\1/p')

echo "📋 数据库信息:"
echo "   主机: $DB_HOST"
echo "   端口: $DB_PORT"
echo "   用户: $DB_USER"
echo "   数据库: $DB_NAME"
echo ""

# 检查 PostgreSQL 是否运行
echo "🔍 检查 PostgreSQL 服务..."
if ! pg_isready -h $DB_HOST -p $DB_PORT -U $DB_USER > /dev/null 2>&1; then
    echo "❌ PostgreSQL 服务未运行或无法连接"
    echo "请确保 PostgreSQL 已启动并可访问"
    exit 1
fi
echo "✅ PostgreSQL 服务正常"
echo ""

# 检查数据库是否存在
echo "🔍 检查数据库是否存在..."
DB_EXISTS=$(PGPASSWORD=$DB_PASS psql -h $DB_HOST -p $DB_PORT -U $DB_USER -lqt | cut -d \| -f 1 | grep -w $DB_NAME | wc -l)

if [ $DB_EXISTS -eq 0 ]; then
    echo "📦 数据库不存在，正在创建..."
    PGPASSWORD=$DB_PASS createdb -h $DB_HOST -p $DB_PORT -U $DB_USER $DB_NAME
    echo "✅ 数据库创建成功"
else
    echo "✅ 数据库已存在"
fi
echo ""

# 运行迁移脚本
echo "🔄 运行数据库迁移..."
MIGRATION_FILE="packages/agent-service/migrations/001_create_knowledge_base_schema.sql"

if [ ! -f "$MIGRATION_FILE" ]; then
    echo "❌ 迁移文件不存在: $MIGRATION_FILE"
    exit 1
fi

PGPASSWORD=$DB_PASS psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f $MIGRATION_FILE

if [ $? -eq 0 ]; then
    echo "✅ 数据库迁移完成"
else
    echo "❌ 数据库迁移失败"
    exit 1
fi
echo ""

# 验证表是否创建成功
echo "🔍 验证表结构..."
TABLE_COUNT=$(PGPASSWORD=$DB_PASS psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'")

echo "✅ 找到 $TABLE_COUNT 个表"
echo ""

echo "================================"
echo "🎉 数据库初始化完成！"
echo ""
echo "📊 下一步:"
echo "   1. 运行系统状态检查: bun run packages/agent-service/scripts/check-system-status.ts"
echo "   2. 启动 Agent 服务: bun run dev"
echo ""
