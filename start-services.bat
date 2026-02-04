@echo off
echo Stopping existing services...
taskkill /F /IM bun.exe >nul 2>&1

echo Starting Vector Store Service (8914)...
cd packages/vector-store-service
start /B bun run dev
cd ../..

echo Waiting for vector service...
timeout /t 5 >nul

echo Starting Main Services...
start /B bun run dev

echo Services started!
