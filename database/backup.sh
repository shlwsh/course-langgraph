#!/bin/bash

# PostgreSQL 数据库备份脚本
# 用于定期备份 personnel_db 数据库

set -e  # 遇到错误立即退出

# 配置
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-postgres}"
DB_NAME="${DB_NAME:-personnel_db}"
BACKUP_DIR="$(cd "$(dirname "$0")" && pwd)"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_PREFIX="personnel_db_backup"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}=== PostgreSQL 数据库备份工具 ===${NC}"
echo ""
echo "配置信息:"
echo "  主机: $DB_HOST"
echo "  端口: $DB_PORT"
echo "  用户: $DB_USER"
echo "  数据库: $DB_NAME"
echo "  备份目录: $BACKUP_DIR"
echo "  时间戳: $TIMESTAMP"
echo ""

# 设置密码环境变量
export PGPASSWORD=$DB_PASSWORD

# 检查数据库连接
echo -e "${YELLOW}检查数据库连接...${NC}"
if ! psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c "SELECT 1" > /dev/null 2>&1; then
    echo -e "${RED}错误: 无法连接到数据库${NC}"
    exit 1
fi
echo -e "${GREEN}✓ 数据库连接成功${NC}"

# 创建二进制备份
echo ""
echo -e "${YELLOW}创建二进制备份（.dump）...${NC}"
DUMP_FILE="${BACKUP_DIR}/${BACKUP_PREFIX}_${TIMESTAMP}.dump"
pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -F c -b -v -f "$DUMP_FILE" 2>&1 | tail -10
DUMP_SIZE=$(ls -lh "$DUMP_FILE" | awk '{print $5}')
echo -e "${GREEN}✓ 二进制备份完成: $DUMP_FILE ($DUMP_SIZE)${NC}"

# 创建 SQL 备份
echo ""
echo -e "${YELLOW}创建 SQL 备份（.sql）...${NC}"
SQL_FILE="${BACKUP_DIR}/${BACKUP_PREFIX}_${TIMESTAMP}.sql"
pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -F p -f "$SQL_FILE" 2>&1 | tail -5
SQL_SIZE=$(ls -lh "$SQL_FILE" | awk '{print $5}')
echo -e "${GREEN}✓ SQL 备份完成: $SQL_FILE ($SQL_SIZE)${NC}"

# 验证备份
echo ""
echo -e "${YELLOW}验证备份文件...${NC}"
TABLE_COUNT=$(pg_restore -l "$DUMP_FILE" | grep "TABLE DATA" | wc -l | tr -d ' ')
echo -e "${GREEN}✓ 备份包含 $TABLE_COUNT 个表${NC}"

# 显示备份统计
echo ""
echo -e "${GREEN}=== 备份完成 ===${NC}"
echo ""
echo "备份文件:"
echo "  二进制: $DUMP_FILE ($DUMP_SIZE)"
echo "  SQL:    $SQL_FILE ($SQL_SIZE)"
echo ""
echo "恢复命令:"
echo "  pg_restore -h $DB_HOST -U $DB_USER -d $DB_NAME $DUMP_FILE"
echo "  或"
echo "  psql -h $DB_HOST -U $DB_USER -d $DB_NAME -f $SQL_FILE"
echo ""

# 清理旧备份（可选，保留最近 7 天）
read -p "是否清理 7 天前的旧备份？(y/N) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${YELLOW}清理旧备份...${NC}"
    find "$BACKUP_DIR" -name "${BACKUP_PREFIX}_*.dump" -mtime +7 -delete
    find "$BACKUP_DIR" -name "${BACKUP_PREFIX}_*.sql" -mtime +7 -delete
    echo -e "${GREEN}✓ 旧备份已清理${NC}"
fi

echo ""
echo -e "${GREEN}备份任务完成！${NC}"
