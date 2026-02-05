@echo off
REM PostgreSQL 数据库备份脚本 (Windows)
REM 用于定期备份 personnel_db 数据库

setlocal enabledelayedexpansion

REM 配置
if "%DB_HOST%"=="" set DB_HOST=localhost
if "%DB_PORT%"=="" set DB_PORT=5432
if "%DB_USER%"=="" set DB_USER=postgres
if "%DB_PASSWORD%"=="" set DB_PASSWORD=postgres
if "%DB_NAME%"=="" set DB_NAME=personnel_db

set BACKUP_DIR=%~dp0
set TIMESTAMP=%date:~0,4%%date:~5,2%%date:~8,2%_%time:~0,2%%time:~3,2%%time:~6,2%
set TIMESTAMP=%TIMESTAMP: =0%
set BACKUP_PREFIX=personnel_db_backup

echo === PostgreSQL 数据库备份工具 ===
echo.
echo 配置信息:
echo   主机: %DB_HOST%
echo   端口: %DB_PORT%
echo   用户: %DB_USER%
echo   数据库: %DB_NAME%
echo   备份目录: %BACKUP_DIR%
echo   时间戳: %TIMESTAMP%
echo.

REM 设置密码环境变量
set PGPASSWORD=%DB_PASSWORD%

REM 检查数据库连接
echo 检查数据库连接...
psql -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -d %DB_NAME% -c "SELECT 1" >nul 2>&1
if errorlevel 1 (
    echo 错误: 无法连接到数据库
    exit /b 1
)
echo √ 数据库连接成功
echo.

REM 清理所有旧备份
echo 清理旧备份...
del /q "%BACKUP_DIR%%BACKUP_PREFIX%_*.dump" 2>nul
del /q "%BACKUP_DIR%%BACKUP_PREFIX%_*.sql" 2>nul
echo √ 旧备份已清理
echo.

REM 创建二进制备份
echo 创建二进制备份（.dump）...
set DUMP_FILE=%BACKUP_DIR%%BACKUP_PREFIX%_%TIMESTAMP%.dump
pg_dump -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -d %DB_NAME% -F c -b -v -f "%DUMP_FILE%"
if errorlevel 1 (
    echo 错误: 二进制备份失败
    exit /b 1
)
for %%A in ("%DUMP_FILE%") do set DUMP_SIZE=%%~zA
echo √ 二进制备份完成: %DUMP_FILE% (%DUMP_SIZE% bytes)
echo.

REM 创建 SQL 备份
echo 创建 SQL 备份（.sql）...
set SQL_FILE=%BACKUP_DIR%%BACKUP_PREFIX%_%TIMESTAMP%.sql
pg_dump -h %DB_HOST% -p %DB_PORT% -U %DB_USER% -d %DB_NAME% -F p -f "%SQL_FILE%"
if errorlevel 1 (
    echo 错误: SQL 备份失败
    exit /b 1
)
for %%A in ("%SQL_FILE%") do set SQL_SIZE=%%~zA
echo √ SQL 备份完成: %SQL_FILE% (%SQL_SIZE% bytes)
echo.

REM 验证备份
echo 验证备份文件...
pg_restore -l "%DUMP_FILE%" | find /c "TABLE DATA" > temp_count.txt
set /p TABLE_COUNT=<temp_count.txt
del temp_count.txt
echo √ 备份包含 %TABLE_COUNT% 个表
echo.

REM 显示备份统计
echo === 备份完成 ===
echo.
echo 备份文件:
echo   二进制: %DUMP_FILE% (%DUMP_SIZE% bytes)
echo   SQL:    %SQL_FILE% (%SQL_SIZE% bytes)
echo.
echo 恢复命令:
echo   pg_restore -h %DB_HOST% -U %DB_USER% -d %DB_NAME% "%DUMP_FILE%"
echo   或
echo   psql -h %DB_HOST% -U %DB_USER% -d %DB_NAME% -f "%SQL_FILE%"
echo.

echo.
echo 备份任务完成！

endlocal
