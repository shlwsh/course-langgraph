@echo off
chcp 65001 >nul
echo ========================================
echo 启动开发环境
echo ========================================
echo.

echo [1/3] 启动 Agent 服务 (端口 8910)...
start "Agent Service" cmd /k "cd packages\agent-service && bun run src\main.ts"
timeout /t 3 /nobreak >nul

echo [2/3] 启动知识库服务 (端口 8912)...
start "Knowledge Service" cmd /k "cd packages\knowledge-service && bun run src\main.ts"
timeout /t 3 /nobreak >nul

echo [3/3] 启动前端服务 (端口 8911)...
start "Web Frontend" cmd /k "cd packages\web && bun run dev"
timeout /t 3 /nobreak >nul

echo.
echo ========================================
echo ✅ 所有服务已启动
echo ========================================
echo.
echo Agent 服务:     http://localhost:8910
echo 知识库服务:     http://localhost:8912
echo 前端界面:       http://localhost:8911
echo.
echo 按任意键关闭此窗口...
pause >nul
