# 版本管理快速参考

## 🏷️ 版本号格式

```
格式: 主版本.日期.序号
示例: 10.20260126.001
当前: 10.20260126.001
```

## 📈 升级规则

| 场景 | 规则 | 示例 |
|------|------|------|
| 同日升级 | 序号 +1 | `10.20260126.001` → `10.20260126.002` |
| 跨日升级 | 序号重置为001 | `10.20260126.005` → `10.20260127.001` |

## 🔧 常用命令

### API调用
```bash
# 获取当前版本
curl http://localhost:3000/api/version

# 升级版本
curl -X POST http://localhost:3000/api/version/upgrade \
  -H "Content-Type: application/json" \
  -d '{"description": "版本升级"}'

# 查看版本历史
curl http://localhost:3000/api/version/history
```

### 脚本升级
```bash
# 手动升级版本
bun run scripts/upgrade-version.ts

# 带描述升级
bun run scripts/upgrade-version.ts --description "修复bug"
```

## 📁 文件位置

```
项目根目录/
├── version.json              # 当前版本
├── version-history.json      # 版本历史
├── version-config.json       # 配置文件
└── docs/
    ├── version-management-rules.md    # 完整规则
    └── version-quick-reference.md     # 快速参考
```

## 🎯 前端集成

### Vue组件使用
```vue
<template>
  <VersionDisplay />
</template>

<script setup>
import VersionDisplay from '@/components/VersionDisplay.vue'
</script>
```

### 状态管理
```typescript
import { useVersionStore } from '@/stores/version'

const versionStore = useVersionStore()
await versionStore.fetchVersion()
console.log(versionStore.currentVersion) // "10.20260126.001"
```

## ⚠️ 注意事项

- ✅ 版本号必须全局唯一
- ✅ 升级前会自动备份
- ✅ 支持并发安全控制
- ❌ 不支持手动设置版本号
- ❌ 不支持版本号回退

## 🚨 应急处理

### 版本文件损坏
```bash
# 恢复默认版本
cp version-backup.json version.json
```

### 版本冲突
```bash
# 强制重新生成版本
rm version.json
# 重启应用自动生成新版本
```

## 📞 联系方式

- **技术支持**: 开发团队
- **规则问题**: 项目经理
- **紧急情况**: 运维团队