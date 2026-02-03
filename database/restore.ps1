# PostgreSQL 数据库恢复脚本 (PowerShell)
# 用于快速恢复 personnel_db 数据库

# 配置
$DB_HOST = if ($env:DB_HOST) { $env:DB_HOST } else { "localhost" }
$DB_PORT = if ($env:DB_PORT) { $env:DB_PORT } else { "5432" }
$DB_USER = if ($env:DB_USER) { $env:DB_USER } else { "postgres" }
$DB_PASSWORD = if ($env:DB_PASSWORD) { $env:DB_PASSWORD } else { "postgres" }
$DB_NAME = if ($env:DB_NAME) { $env:DB_NAME } else { "personnel_db" }
$BACKUP_FILE = "personnel_db_backup_20260203_100325.dump"

# 设置 PostgreSQL 密码环境变量
$env:PGPASSWORD = $DB_PASSWORD

Write-Host "=== PostgreSQL 数据库恢复工具 ===" -ForegroundColor Green
Write-Host ""
Write-Host "配置信息:"
Write-Host "  主机: $DB_HOST"
Write-Host "  端口: $DB_PORT"
Write-Host "  用户: $DB_USER"
Write-Host "  数据库: $DB_NAME"
Write-Host "  备份文件: $BACKUP_FILE"
Write-Host ""

# 检查备份文件是否存在
if (-not (Test-Path $BACKUP_FILE)) {
    Write-Host "错误: 备份文件 $BACKUP_FILE 不存在" -ForegroundColor Red
    exit 1
}

# 询问用户确认
$confirmation = Read-Host "是否继续恢复？这将覆盖现有数据！(y/N)"
if ($confirmation -ne 'y' -and $confirmation -ne 'Y') {
    Write-Host "已取消恢复操作" -ForegroundColor Yellow
    exit 0
}

# 检查数据库是否存在
Write-Host "检查数据库是否存在..." -ForegroundColor Yellow
try {
    $dbExists = & psql -h $DB_HOST -p $DB_PORT -U $DB_USER -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" 2>$null
    
    if ($dbExists -eq "1") {
        Write-Host "数据库 $DB_NAME 已存在" -ForegroundColor Yellow
        $dropConfirm = Read-Host "是否删除现有数据库并重新创建？(y/N)"
        
        if ($dropConfirm -eq 'y' -or $dropConfirm -eq 'Y') {
            Write-Host "删除现有数据库..." -ForegroundColor Yellow
            & psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "DROP DATABASE IF EXISTS $DB_NAME;" | Out-Null
            Write-Host "✓ 数据库已删除" -ForegroundColor Green
            
            Write-Host "创建新数据库..." -ForegroundColor Yellow
            & psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "CREATE DATABASE $DB_NAME;" | Out-Null
            Write-Host "✓ 数据库已创建" -ForegroundColor Green
        } else {
            Write-Host "将在现有数据库上恢复（可能会有冲突）" -ForegroundColor Yellow
        }
    } else {
        Write-Host "创建数据库 $DB_NAME..." -ForegroundColor Yellow
        & psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "CREATE DATABASE $DB_NAME;" | Out-Null
        Write-Host "✓ 数据库已创建" -ForegroundColor Green
    }
} catch {
    Write-Host "创建数据库 $DB_NAME..." -ForegroundColor Yellow
    & psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "CREATE DATABASE $DB_NAME;" | Out-Null
    Write-Host "✓ 数据库已创建" -ForegroundColor Green
}

# 恢复数据
Write-Host ""
Write-Host "开始恢复数据..." -ForegroundColor Yellow
& pg_restore -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -v --no-owner --no-privileges $BACKUP_FILE 2>&1 | Select-Object -Last 20

# 验证恢复
Write-Host ""
Write-Host "验证恢复结果..." -ForegroundColor Yellow
$tableCount = & psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public'"
Write-Host "✓ 恢复完成！共 $tableCount 个表" -ForegroundColor Green

# 显示部分表
Write-Host ""
Write-Host "数据库中的表（前 10 个）:"
& psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c "\dt" | Select-Object -First 15

Write-Host ""
Write-Host "=== 恢复完成 ===" -ForegroundColor Green
Write-Host ""
Write-Host "连接数据库:"
Write-Host "  psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME"
