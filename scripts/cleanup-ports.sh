#!/bin/bash

# ==========================================
# 端口清理脚本
# 作用: 自动查找并关闭占用 3000 (Backend) 和 5173 (Frontend) 端口的进程
# ==========================================

echo "🔍 正在检查端口占用情况..."

# 定义要清理的端口
PORTS=(3000 5173)

for PORT in "${PORTS[@]}"
do
    PID=$(lsof -t -i:$PORT)
    if [ -n "$PID" ]; then
        echo "Found process $PID on port $PORT. Killing it..."
        kill -9 $PID
        if [ $? -eq 0 ]; then
            echo "✅ 成功清理端口 $PORT"
        else
            echo "❌ 清理端口 $PORT 失败"
        fi
    else
        echo "稳定: 端口 $PORT 已经空闲"
    fi
done

echo "✨ 所有清理操作已完成"
