@echo off
echo ========================================
echo 启动所有服务
echo ========================================
echo.

echo [1/4] 启动知识库服务 (端口 8912)...
start "知识库服务" cmd /k "cd packages\knowledge-service && bun run dev"
timeout /t 3 /nobreak >nul

echo [2/4] 启动文件服务 (端口 8914)...
start "文件服务" cmd /k "cd packages\file-service && bun run dev"
timeout /t 3 /nobreak >nul

echo [3/4] 启动 Agent 服务 (端口 8910)...
start "Agent 服务" cmd /k "cd packages\api && bun run dev"
timeout /t 5 /nobreak >nul

echo [4/4] 启动前端服务 (端口 8911)...
start "前端服务" cmd /k "cd packages\web && bun run dev"

echo.
echo ========================================
echo 所有服务启动完成！
echo ========================================
echo.
echo 访问地址:
echo   - 主前端: http://localhost:8911
echo   - Agent 服务: http://localhost:8910
echo   - 知识库服务: http://localhost:8912
echo   - 文件服务: http://localhost:8914
echo.
echo 按任意键退出...
pause >nul
