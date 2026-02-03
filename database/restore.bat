@echo off
chcp 65001 >nul
REM PostgreSQL 数据库恢复脚本 (批处理)
REM 用于快速恢复 personnel_db 数据库

setlocal enabledelayedexpansion

REM 配置
if "%DB_HOST%"=="" set DB_HOST=localhost
if "%DB_PORT%"=="" set DB_PORT=5432
if "%DB_USER%"=="" set DB_USER=postgres
if "%DB_PASSWORD%"=="" set DB_PASSWORD=postgres
if "%DB_NAME%"=="" set DB_NAME=personnel_db
set BACKUP_FILE=personnel_db_backup_20260203_100325.dump

REM 设置 PostgreSQL 密码环境变量
set PGPASSWORD=%DB_PASSWORD%

echo === PostgreSQL 数据库恢复工具 ===
echo.
echo 配置信息:
echo   主机: %DB_HOST%
echo   端口: %DB_PORT%
echo   用户: %DB_USER%
echo   数据库: %DB_NAME%
echo   备份文件: %BACKUP_FILE%
echo.

REM 检查备份文件是否存在
if not exist "%BACKUP_FILE%" (
    echo [错误] 备份文件 %BACKUP_FILE% 不存在
    exit /b 1
)

REM 询问用户确认
set /p confirm="是否继续恢复？这将覆盖现有数据！(y/N): "
if /i not "%confirm%"=="y" (
    echo [取消] 已取消恢复操作
    exit /b 0
)

REM 检查数据库是否存在
echo [检查] 检查数据库是否存在...
psql -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -tAc "SELECT 1 FROM pg_database WHERE datname='%DB_NAME%'" >nul 2>&1
if %errorlevel%==0 (
    echo [警告] 数据库 %DB_NAME% 已存在
    set /p drop_confirm="是否删除现有数据库并重新创建？(y/N): "
    if /i "!drop_confirm!"=="y" (
        echo [删除] 删除现有数据库...
        psql -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -c "DROP DATABASE IF EXISTS %DB_NAME%;" >nul 2>&1
        echo [完成] 数据库已删除
        
        echo [创建] 创建新数据库...
        psql -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -c "CREATE DATABASE %DB_NAME%;" >nul 2>&1
        echo [完成] 数据库已创建
    ) else (
        echo [警告] 将在现有数据库上恢复（可能会有冲突）
    )
) else (
    echo [创建] 创建数据库 %DB_NAME%...
    psql -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -c "CREATE DATABASE %DB_NAME%;" >nul 2>&1
    echo [完成] 数据库已创建
)

REM 恢复数据
echo.
echo [恢复] 开始恢复数据...
pg_restore -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -d %DB_NAME% -v --no-owner --no-privileges "%BACKUP_FILE%"

REM 验证恢复
echo.
echo [验证] 验证恢复结果...
for /f %%i in ('psql -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -d %DB_NAME% -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public'"') do set TABLE_COUNT=%%i
echo [完成] 恢复完成！共 %TABLE_COUNT% 个表

REM 显示部分表
echo.
echo 数据库中的表:
psql -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -d %DB_NAME% -c "\dt"

echo.
echo === 恢复完成 ===
echo.
echo 连接数据库:
echo   psql -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -d %DB_NAME%

endlocal
