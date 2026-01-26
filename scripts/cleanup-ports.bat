@echo off
setlocal enabledelayedexpansion
REM ==========================================
REM 端口清理脚本 (Windows Batch)
REM 作用: 自动查找并关闭占用指定端口的进程
REM 会优先从根目录 .env 中读取 API_PORT 和 WEB_PORT
REM ==========================================

echo 🔍 正在检查端口占用情况...

REM 设置默认端口
set API_PORT=3000
set WEB_PORT=5173

REM 尝试从 .env 文件读取端口配置
if exist .env (
    for /f "tokens=1,2 delims==" %%a in (.env) do (
        if "%%a"=="API_PORT" set API_PORT=%%b
        if "%%a"=="WEB_PORT" set WEB_PORT=%%b
    )
)

echo 检查端口: API_PORT=%API_PORT%, WEB_PORT=%WEB_PORT%

REM 清理 API 端口
echo.
echo 检查端口 %API_PORT%...
set "found_api=false"
for /f "tokens=1,2,3,4,5" %%a in ('netstat -ano ^| findstr ":%API_PORT% " ^| findstr "LISTENING"') do (
    if not "%%e"=="0" (
        set "found_api=true"
        echo 发现进程 %%e 占用端口 %API_PORT%. 正在强制清理...
        taskkill /PID %%e /F /T >nul 2>&1
        if !errorlevel! equ 0 (
            echo ✅ 成功清理端口 %API_PORT% ^(PID: %%e^)
        ) else (
            echo ❌ 清理端口 %API_PORT% ^(PID: %%e^) 失败，尝试强制终止...
            wmic process where "ProcessId=%%e" delete >nul 2>&1
            if !errorlevel! equ 0 (
                echo ✅ 强制清理端口 %API_PORT% ^(PID: %%e^) 成功
            ) else (
                echo ❌ 无法清理端口 %API_PORT% ^(PID: %%e^)
            )
        )
    )
)
if "%found_api%"=="false" (
    echo 稳定: 端口 %API_PORT% 已经空闲
)

REM 清理 WEB 端口
echo.
echo 检查端口 %WEB_PORT%...
set "found_web=false"
for /f "tokens=1,2,3,4,5" %%a in ('netstat -ano ^| findstr ":%WEB_PORT% " ^| findstr "LISTENING"') do (
    if not "%%e"=="0" (
        set "found_web=true"
        echo 发现进程 %%e 占用端口 %WEB_PORT%. 正在强制清理...
        taskkill /PID %%e /F /T >nul 2>&1
        if !errorlevel! equ 0 (
            echo ✅ 成功清理端口 %WEB_PORT% ^(PID: %%e^)
        ) else (
            echo ❌ 清理端口 %WEB_PORT% ^(PID: %%e^) 失败，尝试强制终止...
            wmic process where "ProcessId=%%e" delete >nul 2>&1
            if !errorlevel! equ 0 (
                echo ✅ 强制清理端口 %WEB_PORT% ^(PID: %%e^) 成功
            ) else (
                echo ❌ 无法清理端口 %WEB_PORT% ^(PID: %%e^)
            )
        )
    )
)
if "%found_web%"=="false" (
    echo 稳定: 端口 %WEB_PORT% 已经空闲
)

REM 清理 3001 端口
echo.
echo 检查端口 3001...
set "found_extra=false"
for /f "tokens=1,2,3,4,5" %%a in ('netstat -ano ^| findstr ":3001 " ^| findstr "LISTENING"') do (
    if not "%%e"=="0" (
        set "found_extra=true"
        echo 发现进程 %%e 占用端口 3001. 正在强制清理...
        taskkill /PID %%e /F /T >nul 2>&1
        if !errorlevel! equ 0 (
            echo ✅ 成功清理端口 3001 ^(PID: %%e^)
        ) else (
            echo ❌ 清理端口 3001 ^(PID: %%e^) 失败，尝试强制终止...
            wmic process where "ProcessId=%%e" delete >nul 2>&1
            if !errorlevel! equ 0 (
                echo ✅ 强制清理端口 3001 ^(PID: %%e^) 成功
            ) else (
                echo ❌ 无法清理端口 3001 ^(PID: %%e^)
            )
        )
    )
)
if "%found_extra%"=="false" (
    echo 稳定: 端口 3001 已经空闲
)

echo.
echo ✨ 所有清理操作已完成
pause