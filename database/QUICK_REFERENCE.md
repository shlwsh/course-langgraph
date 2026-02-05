# 数据库备份快速参考

## 备份命令

### 跨平台（推荐）

```bash
# 创建备份（自动清理旧备份）
bun run backup
```

**注意**：每次备份会自动清理所有旧备份文件，只保留最新的备份。

### 平台特定

**Linux/Mac:**

```bash
cd database && ./backup.sh
```

**Windows CMD:**

```cmd
cd database && backup.bat
```

## 恢复命令

### 自动恢复脚本

**Linux/Mac:**

```bash
cd database && ./restore.sh
```

**Windows PowerShell:**

```powershell
cd database && .\restore.ps1
```

**Windows CMD:**

```cmd
cd database && restore.bat
```

恢复脚本会自动使用当前目录下的最新备份文件。

### 手动恢复

**二进制格式（推荐）:**

```bash
pg_restore -h localhost -U postgres -d personnel_db database/personnel_db_backup_YYYYMMDD_HHMMSS.dump
```

**SQL 格式:**

```bash
psql -h localhost -U postgres -d personnel_db -f database/personnel_db_backup_YYYYMMDD_HHMMSS.sql
```

## 环境变量

```bash
# Linux/Mac
export DB_HOST=localhost
export DB_PORT=5432
export DB_USER=postgres
export DB_PASSWORD=postgres
export DB_NAME=personnel_db

# Windows CMD
set DB_HOST=localhost
set DB_PASSWORD=mypassword

# Windows PowerShell
$env:DB_HOST="localhost"
$env:DB_PASSWORD="mypassword"
```

## 常用操作

### 查看备份内容

```bash
pg_restore -l database/personnel_db_backup_YYYYMMDD_HHMMSS.dump
```

### 只恢复特定表

```bash
pg_restore -h localhost -U postgres -d personnel_db -t table_name backup.dump
```

### 只恢复表结构

```bash
pg_restore -h localhost -U postgres -d personnel_db -s backup.dump
```

### 只恢复数据

```bash
pg_restore -h localhost -U postgres -d personnel_db -a backup.dump
```

## 故障排查

### 连接失败

- 检查 PostgreSQL 服务是否运行
- 验证连接参数是否正确
- 确认防火墙设置

### 权限错误

```bash
# 使用 --no-owner 和 --no-privileges 选项
pg_restore -h localhost -U postgres -d personnel_db --no-owner --no-privileges backup.dump
```

### 对象已存在

```bash
# 使用 -c 选项清理现有对象
pg_restore -h localhost -U postgres -d personnel_db -c backup.dump
```

## 备份策略

- **自动清理**：每次备份自动清理旧文件，保持目录整洁
- **单一备份**：只保留最新的备份文件（.dump 和 .sql 两种格式）
- **异地备份**：建议定期将备份文件复制到其他位置
- **版本控制**：重要变更前建议手动复制备份文件到其他目录

## 更多信息

详细文档请参考: [database/README.md](./README.md)
