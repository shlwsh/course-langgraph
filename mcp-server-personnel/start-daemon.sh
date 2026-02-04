#!/bin/bash

# MCP Personnel 服务后台启动脚本

cd "$(dirname "$0")"

# 检查服务是否已在运行
if lsof -i :8913 > /dev/null 2>&1; then
    echo "✓ MCP Personnel 服务已在运行 (端口 8913)"
    exit 0
fi

# 启动服务
echo "启动 MCP Personnel 服务..."
nohup ./target/release/mcp-server-personnel > logs/mcp-personnel.log 2>&1 &

# 等待服务启动
sleep 2

# 验证服务是否成功启动
if lsof -i :8913 > /dev/null 2>&1; then
    echo "✓ MCP Personnel 服务启动成功 (端口 8913)"
    echo "日志文件: logs/mcp-personnel.log"
else
    echo "✗ MCP Personnel 服务启动失败"
    exit 1
fi
