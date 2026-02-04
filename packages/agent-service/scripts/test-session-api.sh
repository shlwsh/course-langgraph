#!/bin/bash

# 会话管理 API 测试脚本

API_BASE="http://localhost:8910"

echo "=========================================="
echo "会话管理 API 测试"
echo "=========================================="
echo ""

# 1. 获取会话统计信息
echo "1. 获取会话统计信息"
curl -s "${API_BASE}/api/sessions/stats/overview" | jq '.'
echo ""
echo ""

# 2. 获取会话列表（第一页）
echo "2. 获取会话列表（第一页，每页10条）"
curl -s "${API_BASE}/api/sessions?page=1&pageSize=10" | jq '.data.sessions[] | {id, thread_id, message_count, updated_at}'
echo ""
echo ""

# 3. 搜索会话
echo "3. 搜索会话（如果有的话）"
curl -s "${API_BASE}/api/sessions?search=thread" | jq '.data.pagination'
echo ""
echo ""

# 4. 手动触发清理（需要确认）
echo "4. 手动触发清理过期会话"
read -p "是否执行清理操作？(y/n) " -n 1 -r
echo ""
if [[ $REPLY =~ ^[Yy]$ ]]
then
    curl -s -X POST "${API_BASE}/api/sessions/cleanup" | jq '.'
fi
echo ""
echo ""

echo "=========================================="
echo "测试完成"
echo "=========================================="
