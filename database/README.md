# 数据库备份与恢复工具

## 快速开始

### 恢复数据库

所有恢复脚本会自动：
- 从项目根目录的 `.env` 文件读取数据库配置
- 使用 `database` 目录下最新的 `.dump` 文件
- 支持 `DATABASE_URL` 或单独的环境变量配置

**跨平台方式（推荐）：**
```bash
bun run restore
```

**其他方式：**
```bash
# macOS/Linux
cd database && ./restore.sh

# Windows (CMD)
cd database && restore.bat

# Windows (PowerShell)
cd database && .\restore.ps1
```

### 备份数据库

```bash
bun run backup
```

**注意**：备份时会自动清理所有旧备份文件，保持目录整洁，只保留最新的备份。

## 配置说明

数据库连接信息从项目根目录的 `.env` 文件读取，支持两种配置方式：

### 方式 1：使用 DATABASE_URL（推荐）

```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/personnel_db
```

### 方式 2：使用单独的环境变量

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=personnel_db
```

## 备份文件

- 备份文件存储在 `database` 目录
- 文件名格式：`personnel_db_backup_YYYYMMDD_HHMMSS.dump`
- 恢复时自动使用最新的备份文件

## 注意事项

1. 恢复操作会覆盖现有数据，请谨慎操作
2. 恢复前会提示确认，可以选择是否删除现有数据库
3. 所有脚本都会验证恢复结果并显示表数量

---

## 数据库信息

- **数据库名**: personnel_db
- **用户名**: postgres
- **密码**: postgres
- **主机**: localhost
- **端口**: 5432
- **备份时间**: 2026-02-03 10:03:25

## 包含的表

### 核心业务表

- `personnel` - 人员信息
- `product` - 产品信息
- `product_category` - 产品分类
- `departments` - 部门信息

### 知识库相关表

- `knowledge_bases` - 知识库
- `knowledge_datasets` - 数据集
- `knowledge_documents` - 文档
- `page_index_entries` - 页面索引

### 系统管理表

- `sys_user` - 系统用户
- `sys_role` - 角色
- `sys_menu` - 菜单
- `sys_dict` - 字典
- `sys_config` - 系统配置
- `sys_migrations` - 系统迁移记录

### 计算状态分离相关表

- `checkpoints` - LangGraph 检查点（会话状态）
- `checkpoint_writes` - 检查点写入记录
- `checkpoint_blobs` - 检查点二进制数据
- `skills_metadata` - 技能元数据缓存
- `distributed_locks` - 分布式锁
- `trace_events` - 追踪事件日志

### 其他表

- `sync_jobs` - 同步任务
- `template_data_source` - 模板数据源
- `schema_migrations` - 数据库迁移记录

## 恢复方法

### 快速恢复（推荐）

#### Linux/Mac 系统

```bash
# 使用自动化脚本
cd database
./restore.sh
```

#### Windows 系统

```powershell
# 使用 PowerShell 脚本（推荐）
cd database
.\restore.ps1
```

或使用批处理脚本：

```cmd
# 使用批处理脚本
cd database
restore.bat
```

### 方法 1: 使用二进制备份恢复（推荐）

#### Linux/Mac

```bash
# 1. 创建新数据库（如果不存在）
PGPASSWORD=postgres createdb -h localhost -U postgres personnel_db

# 2. 恢复数据
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db -v database/personnel_db_backup_20260203_100325.dump

# 3. 验证恢复
PGPASSWORD=postgres psql -h localhost -U postgres -d personnel_db -c "\dt"
```

#### Windows (PowerShell)

```powershell
# 1. 设置密码环境变量
$env:PGPASSWORD = "postgres"

# 2. 创建新数据库（如果不存在）
createdb -h localhost -U postgres personnel_db

# 3. 恢复数据
pg_restore -h localhost -U postgres -d personnel_db -v database/personnel_db_backup_20260203_100325.dump

# 4. 验证恢复
psql -h localhost -U postgres -d personnel_db -c "\dt"
```

#### Windows (CMD)

```cmd
REM 1. 设置密码环境变量
set PGPASSWORD=postgres

REM 2. 创建新数据库（如果不存在）
createdb -h localhost -U postgres personnel_db

REM 3. 恢复数据
pg_restore -h localhost -U postgres -d personnel_db -v database\personnel_db_backup_20260203_100325.dump

REM 4. 验证恢复
psql -h localhost -U postgres -d personnel_db -c "\dt"
```

### 方法 2: 使用 SQL 文件恢复

#### Linux/Mac

```bash
# 1. 创建新数据库（如果不存在）
PGPASSWORD=postgres createdb -h localhost -U postgres personnel_db

# 2. 恢复数据
PGPASSWORD=postgres psql -h localhost -U postgres -d personnel_db -f database/personnel_db_backup_20260203_100325.sql

# 3. 验证恢复
PGPASSWORD=postgres psql -h localhost -U postgres -d personnel_db -c "\dt"
```

#### Windows (PowerShell)

```powershell
# 1. 设置密码环境变量
$env:PGPASSWORD = "postgres"

# 2. 创建新数据库（如果不存在）
createdb -h localhost -U postgres personnel_db

# 3. 恢复数据
psql -h localhost -U postgres -d personnel_db -f database/personnel_db_backup_20260203_100325.sql

# 4. 验证恢复
psql -h localhost -U postgres -d personnel_db -c "\dt"
```

### 方法 3: 恢复到不同的数据库

#### Linux/Mac

```bash
# 恢复到新数据库 personnel_db_test
PGPASSWORD=postgres createdb -h localhost -U postgres personnel_db_test
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db_test database/personnel_db_backup_20260203_100325.dump
```

#### Windows (PowerShell)

```powershell
# 恢复到新数据库 personnel_db_test
$env:PGPASSWORD = "postgres"
createdb -h localhost -U postgres personnel_db_test
pg_restore -h localhost -U postgres -d personnel_db_test database/personnel_db_backup_20260203_100325.dump
```

## 部分恢复

### 只恢复特定表

#### Linux/Mac

```bash
# 只恢复 trace_events 表
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db -t trace_events database/personnel_db_backup_20260203_100325.dump
```

#### Windows (PowerShell)

```powershell
# 只恢复 trace_events 表
$env:PGPASSWORD = "postgres"
pg_restore -h localhost -U postgres -d personnel_db -t trace_events database/personnel_db_backup_20260203_100325.dump
```

### 只恢复表结构（不含数据）

#### Linux/Mac

```bash
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db -s database/personnel_db_backup_20260203_100325.dump
```

#### Windows (PowerShell)

```powershell
$env:PGPASSWORD = "postgres"
pg_restore -h localhost -U postgres -d personnel_db -s database/personnel_db_backup_20260203_100325.dump
```

### 只恢复数据（不含表结构）

#### Linux/Mac

```bash
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db -a database/personnel_db_backup_20260203_100325.dump
```

#### Windows (PowerShell)

```powershell
$env:PGPASSWORD = "postgres"
pg_restore -h localhost -U postgres -d personnel_db -a database/personnel_db_backup_20260203_100325.dump
```

## 查看备份内容

### 查看二进制备份的内容

```bash
pg_restore -l database/personnel_db_backup_20260203_100325.dump
```

### 查看 SQL 备份的内容

```bash
less database/personnel_db_backup_20260203_100325.sql
# 或
head -100 database/personnel_db_backup_20260203_100325.sql
```

## 定期备份建议

建议设置定期备份任务：

```bash
# 每天凌晨 2 点备份
0 2 * * * PGPASSWORD=postgres pg_dump -h localhost -U postgres -d personnel_db -F c -f /path/to/backup/personnel_db_$(date +\%Y\%m\%d).dump
```

## 注意事项

1. **密码安全**: 生产环境不要在命令行中直接使用密码，建议使用 `.pgpass` 文件
2. **备份验证**: 定期验证备份文件的完整性和可恢复性
3. **存储位置**: 将备份文件存储在安全的位置，最好是异地备份
4. **保留策略**: 建议保留最近 7 天的每日备份和最近 4 周的周备份
5. **恢复测试**: 定期在测试环境中测试恢复流程

## 故障排查

### 恢复时出现权限错误

```bash
# 使用超级用户恢复
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db --no-owner --no-privileges database/personnel_db_backup_20260203_100325.dump
```

### 恢复时出现对象已存在错误

```bash
# 清理现有对象后恢复
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db -c database/personnel_db_backup_20260203_100325.dump
```

### 查看详细错误信息

```bash
# 使用 verbose 模式
PGPASSWORD=postgres pg_restore -h localhost -U postgres -d personnel_db -v database/personnel_db_backup_20260203_100325.dump 2>&1 | tee restore.log
```

## 相关文档

- [PostgreSQL 备份和恢复官方文档](https://www.postgresql.org/docs/current/backup.html)
- [pg_dump 命令参考](https://www.postgresql.org/docs/current/app-pgdump.html)
- [pg_restore 命令参考](https://www.postgresql.org/docs/current/app-pgrestore.html)
