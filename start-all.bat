@echo off
echo ========================================
echo 启动所有服务
echo ========================================
echo.

echo [1/3] 启动知识库服务 (端口 3100)...
start "知识库服务" cmd /k "cd packages\knowledge-service && bun run dev"
timeout /t 3 /nobreak >nul

echo [2/3] 启动主 API 服务 (端口 3000)...
start "主 API 服务" cmd /k "cd packages\api && bun run dev"
timeout /t 5 /nobreak >nul

echo [3/3] 启动前端服务 (端口 5173)...
start "前端服务" cmd /k "cd packages\web && bun run dev"

echo.
echo ========================================
echo 所有服务启动完成！
echo ========================================
echo.
echo 访问地址: http://localhost:5173
echo.
echo 按任意键退出...
pause >nul
