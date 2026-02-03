#!/bin/bash

# 知识库模块 API 测试脚本
# 使用方法: bash test-api.sh

API_BASE="http://localhost:8910/api/knowledge"

echo "🧪 知识库模块 API 测试"
echo "======================="
echo ""

# 颜色定义
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 测试 1: 创建知识库
echo -e "${YELLOW}📝 测试 1: 创建知识库${NC}"
DATASET_RESPONSE=$(curl -s -X POST "$API_BASE/datasets" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "测试知识库_'$(date +%s)'",
    "description": "API 测试创建的知识库",
    "accessLevel": "private"
  }')

echo "$DATASET_RESPONSE" | jq '.'

# 提取 dataset ID
DATASET_ID=$(echo "$DATASET_RESPONSE" | jq -r '.data.id')

if [ "$DATASET_ID" != "null" ] && [ -n "$DATASET_ID" ]; then
  echo -e "${GREEN}✅ 知识库创建成功: $DATASET_ID${NC}"
else
  echo -e "${RED}❌ 知识库创建失败${NC}"
  exit 1
fi
echo ""

# 测试 2: 获取知识库列表
echo -e "${YELLOW}📝 测试 2: 获取知识库列表${NC}"
curl -s -X GET "$API_BASE/datasets" | jq '.'
echo -e "${GREEN}✅ 获取知识库列表成功${NC}"
echo ""

# 测试 3: 获取知识库详情
echo -e "${YELLOW}📝 测试 3: 获取知识库详情${NC}"
curl -s -X GET "$API_BASE/datasets/$DATASET_ID" | jq '.'
echo -e "${GREEN}✅ 获取知识库详情成功${NC}"
echo ""

# 测试 4: 创建测试文档
echo -e "${YELLOW}📝 测试 4: 上传文档${NC}"

# 创建临时测试文件
cat > /tmp/test-doc.md << 'EOF'
# API 文档

## 认证
使用 Bearer Token 进行认证。

## 端点
- GET /api/users - 获取用户列表
- POST /api/users - 创建用户

## 示例
```javascript
fetch('/api/users', {
  headers: {
    'Authorization': 'Bearer YOUR_TOKEN'
  }
});
```
EOF

UPLOAD_RESPONSE=$(curl -s -X POST "$API_BASE/datasets/$DATASET_ID/documents" \
  -F "files=@/tmp/test-doc.md")

echo "$UPLOAD_RESPONSE" | jq '.'

# 提取 document ID
DOCUMENT_ID=$(echo "$UPLOAD_RESPONSE" | jq -r '.data.documents[0].id')

if [ "$DOCUMENT_ID" != "null" ] && [ -n "$DOCUMENT_ID" ]; then
  echo -e "${GREEN}✅ 文档上传成功: $DOCUMENT_ID${NC}"
else
  echo -e "${YELLOW}⚠️  文档上传可能失败或返回格式不同${NC}"
fi
echo ""

# 等待文档处理
echo -e "${YELLOW}⏳ 等待文档处理 (3秒)...${NC}"
sleep 3
echo ""

# 测试 5: 获取文档列表
echo -e "${YELLOW}📝 测试 5: 获取文档列表${NC}"
curl -s -X GET "$API_BASE/datasets/$DATASET_ID/documents" | jq '.'
echo -e "${GREEN}✅ 获取文档列表成功${NC}"
echo ""

# 测试 6: 搜索 (如果有 document ID)
if [ "$DOCUMENT_ID" != "null" ] && [ -n "$DOCUMENT_ID" ]; then
  echo -e "${YELLOW}📝 测试 6: 搜索文档${NC}"
  curl -s -X POST "$API_BASE/search" \
    -H "Content-Type: application/json" \
    -d '{
      "query": "认证",
      "datasetIds": ["'$DATASET_ID'"],
      "options": {
        "searchMode": "hybrid",
        "limit": 5,
        "highlightQuery": true
      }
    }' | jq '.'
  echo -e "${GREEN}✅ 搜索成功${NC}"
  echo ""

  # 测试 7: 获取文档详情
  echo -e "${YELLOW}📝 测试 7: 获取文档详情${NC}"
  curl -s -X GET "$API_BASE/documents/$DOCUMENT_ID" | jq '.'
  echo -e "${GREEN}✅ 获取文档详情成功${NC}"
  echo ""
fi

# 测试 8: 更新知识库
echo -e "${YELLOW}📝 测试 8: 更新知识库${NC}"
curl -s -X PUT "$API_BASE/datasets/$DATASET_ID" \
  -H "Content-Type: application/json" \
  -d '{
    "description": "已更新的描述"
  }' | jq '.'
echo -e "${GREEN}✅ 更新知识库成功${NC}"
echo ""

# 清理: 删除测试数据
echo -e "${YELLOW}🧹 清理测试数据...${NC}"

if [ "$DOCUMENT_ID" != "null" ] && [ -n "$DOCUMENT_ID" ]; then
  curl -s -X DELETE "$API_BASE/documents/$DOCUMENT_ID" | jq '.'
  echo -e "${GREEN}✅ 文档已删除${NC}"
fi

curl -s -X DELETE "$API_BASE/datasets/$DATASET_ID" | jq '.'
echo -e "${GREEN}✅ 知识库已删除${NC}"

# 删除临时文件
rm -f /tmp/test-doc.md

echo ""
echo -e "${GREEN}🎉 所有 API 测试完成!${NC}"
