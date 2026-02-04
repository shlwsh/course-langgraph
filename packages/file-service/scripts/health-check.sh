#!/bin/bash

# 健康检查脚本

set -e

SERVICE_URL="${SERVICE_URL:-http://localhost:8914}"

echo "🔍 检查文件服务健康状态..."

# 检查健康端点
response=$(curl -s -o /dev/null -w "%{http_code}" "$SERVICE_URL/health" || echo "000")

if [ "$response" = "200" ]; then
  echo "✅ 服务健康"
  
  # 获取详细信息
  health_data=$(curl -s "$SERVICE_URL/health")
  echo "$health_data" | jq '.' 2>/dev/null || echo "$health_data"
  
  exit 0
else
  echo "❌ 服务不健康 (HTTP $response)"
  exit 1
fi
