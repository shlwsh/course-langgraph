# 数据库备份恢复快速参考

## 快速命令

### 备份数据库
```bash
cd database
./backup.sh
```

### 恢复数据库
```bash
cd database
./restore.sh
```

### 手动备份（一行命令）
```bash
PGPASSWORD=postgres pg_dump -h localhost -U postgres -d personnel_db -F c -f personnel_db_$(date +%Y%m%d).dump
```

### 手动恢复（一行命令）
```bash
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db personnel_db_backup_20260203_100325.dump
```

## 常用操作

### 查看备份内容
```bash
pg_restore -l personnel_db_backup_20260203_100325.dump | less
```

### 只恢复特定表
```bash
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db -t trace_events personnel_db_backup_20260203_100325.dump
```

### 恢复到新数据库
```bash
PGPASSWORD=postgres createdb -h localhost -U postgres personnel_db_test
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db_test personnel_db_backup_20260203_100325.dump
```

### 导出单个表
```bash
PGPASSWORD=postgres pg_dump -h localhost -U postgres -d personnel_db -t trace_events -f trace_events.sql
```

### 查看数据库大小
```bash
PGPASSWORD=postgres psql -h localhost -U postgres -d personnel_db -c "SELECT pg_size_pretty(pg_database_size('personnel_db'));"
```

### 查看表大小
```bash
PGPASSWORD=postgres psql -h localhost -U postgres -d personnel_db -c "SELECT schemaname, tablename, pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size FROM pg_tables WHERE schemaname='public' ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC LIMIT 10;"
```

## 环境变量

可以通过环境变量自定义配置：

```bash
export DB_HOST=localhost
export DB_PORT=5432
export DB_USER=postgres
export DB_PASSWORD=postgres
export DB_NAME=personnel_db

./backup.sh
```

## 定时备份

### 使用 cron（Linux/macOS）
```bash
# 编辑 crontab
crontab -e

# 添加每天凌晨 2 点备份
0 2 * * * cd /path/to/project/database && ./backup.sh >> backup.log 2>&1
```

### 使用 launchd（macOS）
创建 `~/Library/LaunchAgents/com.myapp.backup.plist`：
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.myapp.backup</string>
    <key>ProgramArguments</key>
    <array>
        <string>/path/to/project/database/backup.sh</string>
    </array>
    <key>StartCalendarInterval</key>
    <dict>
        <key>Hour</key>
        <integer>2</integer>
        <key>Minute</key>
        <integer>0</integer>
    </dict>
</dict>
</plist>
```

加载任务：
```bash
launchctl load ~/Library/LaunchAgents/com.myapp.backup.plist
```

## 故障排查

### 连接被拒绝
```bash
# 检查 PostgreSQL 是否运行
pg_isready -h localhost -p 5432

# 检查监听地址
PGPASSWORD=postgres psql -h localhost -U postgres -c "SHOW listen_addresses;"
```

### 权限错误
```bash
# 使用 --no-owner --no-privileges 选项
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db --no-owner --no-privileges personnel_db_backup_20260203_100325.dump
```

### 磁盘空间不足
```bash
# 检查磁盘空间
df -h

# 清理旧备份
find database -name "*.dump" -mtime +7 -delete
```

## 备份策略建议

- **每日备份**: 保留最近 7 天
- **每周备份**: 保留最近 4 周
- **每月备份**: 保留最近 12 个月
- **异地备份**: 定期将备份复制到其他服务器或云存储

## 相关文件

- `README.md` - 详细文档
- `backup.sh` - 备份脚本
- `restore.sh` - 恢复脚本
- `.gitignore` - Git 忽略规则
