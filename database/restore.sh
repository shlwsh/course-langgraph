#!/bin/bash

# PostgreSQL 数据库恢复脚本
# 用于快速恢复 personnel_db 数据库

set -e  # 遇到错误立即退出

# 获取脚本所在目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# 加载项目根目录的 .env 文件
if [ -f "$SCRIPT_DIR/../.env" ]; then
    export $(grep -v '^#' "$SCRIPT_DIR/../.env" | xargs)
fi

# 从 DATABASE_URL 解析配置（如果存在）
if [ ! -z "$DATABASE_URL" ]; then
    # 解析 postgres://user:password@host:port/database
    DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
    DB_PASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
    DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
    DB_PORT=$(echo $DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
    DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
fi

# 配置（使用环境变量或默认值）
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-postgres}"
DB_NAME="${DB_NAME:-personnel_db}"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}=== PostgreSQL 数据库恢复工具 ===${NC}"
echo ""

# 获取脚本所在目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# 查找最新的 .dump 文件
BACKUP_FILE=$(ls -t "$SCRIPT_DIR"/*.dump 2>/dev/null | head -1)

# 检查是否找到备份文件
if [ -z "$BACKUP_FILE" ]; then
    echo -e "${RED}错误: 在 $SCRIPT_DIR 目录下未找到 .dump 备份文件${NC}"
    exit 1
fi

echo "配置信息:"
echo "  主机: $DB_HOST"
echo "  端口: $DB_PORT"
echo "  用户: $DB_USER"
echo "  数据库: $DB_NAME"
echo "  备份文件: $(basename "$BACKUP_FILE")"
echo ""

# 询问用户确认
read -p "是否继续恢复？这将覆盖现有数据！(y/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}已取消恢复操作${NC}"
    exit 0
fi

# 检查数据库是否存在
echo -e "${YELLOW}检查数据库是否存在...${NC}"
export PGPASSWORD=$DB_PASSWORD
DB_EXISTS=$(psql -h $DB_HOST -p $DB_PORT -U $DB_USER -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" 2>/dev/null || echo "0")

if [ "$DB_EXISTS" = "1" ]; then
    echo -e "${YELLOW}数据库 $DB_NAME 已存在${NC}"
    read -p "是否删除现有数据库并重新创建？(y/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}删除现有数据库...${NC}"
        psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "DROP DATABASE IF EXISTS $DB_NAME;"
        echo -e "${GREEN}✓ 数据库已删除${NC}"
        
        echo -e "${YELLOW}创建新数据库...${NC}"
        psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "CREATE DATABASE $DB_NAME;"
        echo -e "${GREEN}✓ 数据库已创建${NC}"
    else
        echo -e "${YELLOW}将在现有数据库上恢复（可能会有冲突）${NC}"
    fi
else
    echo -e "${YELLOW}创建数据库 $DB_NAME...${NC}"
    psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "CREATE DATABASE $DB_NAME;"
    echo -e "${GREEN}✓ 数据库已创建${NC}"
fi

# 恢复数据
echo ""
echo -e "${YELLOW}开始恢复数据...${NC}"
pg_restore -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -v --no-owner --no-privileges "$BACKUP_FILE" 2>&1 | tail -20

# 验证恢复
echo ""
echo -e "${YELLOW}验证恢复结果...${NC}"
TABLE_COUNT=$(psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public'")
echo -e "${GREEN}✓ 恢复完成！共 $TABLE_COUNT 个表${NC}"

# 显示部分表
echo ""
echo "数据库中的表（前 10 个）:"
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c "\dt" | head -15

echo ""
echo -e "${GREEN}=== 恢复完成 ===${NC}"
echo ""
echo "连接数据库:"
echo "  psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME"
