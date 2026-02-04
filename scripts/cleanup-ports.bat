@echo off
setlocal enabledelayedexpansion
REM ==========================================
REM 端口清理脚本 (Windows Batch)
REM 作用: 自动查找并关闭占用指定端口的进程
REM 会优先从根目录 .env 中读取 API_PORT 和 WEB_PORT
REM ==========================================

echo 🔍 正在检查端口占用情况...

REM 设置默认端口
set API_PORT=8910
set WEB_PORT=8911
set KNOWLEDGE_PORT=8912
set MCP_PERSONNEL_PORT=8913
set FILE_SERVICE_PORT=8914

REM 尝试从 .env 文件读取端口配置
if exist .env (
    for /f "tokens=1,2 delims==" %%a in (.env) do (
        if "%%a"=="API_PORT" set API_PORT=%%b
        if "%%a"=="WEB_PORT" set WEB_PORT=%%b
        if "%%a"=="KNOWLEDGE_PORT" set KNOWLEDGE_PORT=%%b
        if "%%a"=="MCP_PERSONNEL_PORT" set MCP_PERSONNEL_PORT=%%b
        if "%%a"=="FILE_SERVICE_PORT" set FILE_SERVICE_PORT=%%b
    )
)

echo 检查端口: API_PORT=%API_PORT%, WEB_PORT=%WEB_PORT%, KNOWLEDGE_PORT=%KNOWLEDGE_PORT%, MCP_PERSONNEL_PORT=%MCP_PERSONNEL_PORT%, FILE_SERVICE_PORT=%FILE_SERVICE_PORT%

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

REM 清理知识库服务端口
echo.
echo 检查端口 %KNOWLEDGE_PORT%...
set "found_knowledge=false"
for /f "tokens=1,2,3,4,5" %%a in ('netstat -ano ^| findstr ":%KNOWLEDGE_PORT% " ^| findstr "LISTENING"') do (
    if not "%%e"=="0" (
        set "found_knowledge=true"
        echo 发现进程 %%e 占用端口 %KNOWLEDGE_PORT%. 正在强制清理...
        taskkill /PID %%e /F /T >nul 2>&1
        if !errorlevel! equ 0 (
            echo ✅ 成功清理端口 %KNOWLEDGE_PORT% ^(PID: %%e^)
        ) else (
            echo ❌ 清理端口 %KNOWLEDGE_PORT% ^(PID: %%e^) 失败，尝试强制终止...
            wmic process where "ProcessId=%%e" delete >nul 2>&1
            if !errorlevel! equ 0 (
                echo ✅ 强制清理端口 %KNOWLEDGE_PORT% ^(PID: %%e^) 成功
            ) else (
                echo ❌ 无法清理端口 %KNOWLEDGE_PORT% ^(PID: %%e^)
            )
        )
    )
)
if "%found_knowledge%"=="false" (
    echo 稳定: 端口 %KNOWLEDGE_PORT% 已经空闲
)

REM 清理 MCP Personnel 服务端口
echo.
echo 检查端口 %MCP_PERSONNEL_PORT%...
set "found_mcp=false"
for /f "tokens=1,2,3,4,5" %%a in ('netstat -ano ^| findstr ":%MCP_PERSONNEL_PORT% " ^| findstr "LISTENING"') do (
    if not "%%e"=="0" (
        set "found_mcp=true"
        echo 发现进程 %%e 占用端口 %MCP_PERSONNEL_PORT%. 正在强制清理...
        taskkill /PID %%e /F /T >nul 2>&1
        if !errorlevel! equ 0 (
            echo ✅ 成功清理端口 %MCP_PERSONNEL_PORT% ^(PID: %%e^)
        ) else (
            echo ❌ 清理端口 %MCP_PERSONNEL_PORT% ^(PID: %%e^) 失败，尝试强制终止...
            wmic process where "ProcessId=%%e" delete >nul 2>&1
            if !errorlevel! equ 0 (
                echo ✅ 强制清理端口 %MCP_PERSONNEL_PORT% ^(PID: %%e^) 成功
            ) else (
                echo ❌ 无法清理端口 %MCP_PERSONNEL_PORT% ^(PID: %%e^)
            )
        )
    )
)
if "%found_mcp%"=="false" (
    echo 稳定: 端口 %MCP_PERSONNEL_PORT% 已经空闲
)

REM 清理文件服务端口
echo.
echo 检查端口 %FILE_SERVICE_PORT%...
set "found_file=false"
for /f "tokens=1,2,3,4,5" %%a in ('netstat -ano ^| findstr ":%FILE_SERVICE_PORT% " ^| findstr "LISTENING"') do (
    if not "%%e"=="0" (
        set "found_file=true"
        echo 发现进程 %%e 占用端口 %FILE_SERVICE_PORT%. 正在强制清理...
        taskkill /PID %%e /F /T >nul 2>&1
        if !errorlevel! equ 0 (
            echo ✅ 成功清理端口 %FILE_SERVICE_PORT% ^(PID: %%e^)
        ) else (
            echo ❌ 清理端口 %FILE_SERVICE_PORT% ^(PID: %%e^) 失败，尝试强制终止...
            wmic process where "ProcessId=%%e" delete >nul 2>&1
            if !errorlevel! equ 0 (
                echo ✅ 强制清理端口 %FILE_SERVICE_PORT% ^(PID: %%e^) 成功
            ) else (
                echo ❌ 无法清理端口 %FILE_SERVICE_PORT% ^(PID: %%e^)
            )
        )
    )
)
if "%found_file%"=="false" (
    echo 稳定: 端口 %FILE_SERVICE_PORT% 已经空闲
)

echo.
echo ✨ 所有清理操作已完成
pause