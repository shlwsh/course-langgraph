# API 文档

## 认证
使用 Bearer Token 进行认证。

## 端点
- GET /api/users - 获取用户列表
- POST /api/users - 创建用户
- PUT /api/users/:id - 更新用户
- DELETE /api/users/:id - 删除用户

## 示例
```javascript
fetch('/api/users', {
  headers: {
    'Authorization': 'Bearer YOUR_TOKEN'
  }
});
```
