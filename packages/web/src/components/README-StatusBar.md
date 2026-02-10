# 格式校验状态栏

## 功能概述

格式校验状态栏位于 SkillEditor 组件的编辑器区域与底部操作栏之间，用于实时显示工作流格式的校验状态和兼容性信息。

## 功能特性

### 1. 兼容性状态显示（左侧）

显示当前技能的工作流兼容性状态，包括：

- **已支持**（绿色）：技能包含有效的 workflow 定义
- **可转换**（黄色）：代码结构简单，可通过 LLM 自动转换
- **需手动适配**（灰色）：代码复杂度超出自动转换能力
- **旧格式**（灰色）：无 workflow 字段的旧技能

每个状态都有对应的彩色圆点和文字标签。

### 2. 校验状态显示（右侧）

显示格式校验的结果：

- **校验中**：显示加载动画和"校验中..."文字
- **有错误/警告**：显示错误数量（红色）和警告数量（黄色）
- **校验通过**：显示绿色的"✓ 校验通过"

## 实现细节

### 组件结构

```vue
<div class="format-validation-status-bar">
  <div class="status-left">
    <!-- 兼容性状态 -->
    <div class="compatibility-status" :class="`status-${compatibilityStatus}`">
      <span class="status-dot"></span>
      <span class="status-text">{{ compatibilityStatusText }}</span>
    </div>
  </div>
  
  <div class="status-right">
    <!-- 校验状态 -->
    <div v-if="formatValidating">...</div>
    <div v-else-if="formatValidationResult">...</div>
  </div>
</div>
```

### 响应式状态

- `compatibilityStatus`: 兼容性状态（'supported' | 'convertible' | 'manual' | 'legacy'）
- `compatibilityStatusText`: 兼容性状态的中文文本
- `formatValidating`: 是否正在校验
- `formatValidationResult`: 格式校验结果

### 自动更新机制

状态栏会在以下情况自动更新：

1. **内容变化时**：用户编辑 SKILL.md 内容后 300ms 触发校验
2. **组件挂载时**：初始加载时执行一次校验
3. **模式切换时**：切换编辑模式后重新校验

### 校验流程

```typescript
handleMarkdownChange()
  → scheduleFormatValidation() // 300ms 防抖
    → performFormatValidation()
      → validateWorkflowFormat() // 格式校验
      → detectCompatibility() // 兼容性检测
      → updateMonacoMarkers() // 更新编辑器标记
```

## 样式设计

### 颜色方案

- **已支持**：绿色 (#22c55e)
- **可转换**：黄色 (#eab308)
- **需手动适配**：灰色 (#6b7280)
- **旧格式**：灰色 (#6b7280)
- **错误**：红色 (#ef4444)
- **警告**：橙色 (#f59e0b)
- **成功**：绿色 (#22c55e)

### 布局

- 状态栏高度：自适应（padding: 0.75rem）
- 左右两侧使用 `justify-content: space-between` 分布
- 状态标签使用圆角矩形背景（border-radius: 6px）
- 状态圆点使用阴影效果增强视觉效果

## 使用示例

状态栏会自动集成到 SkillEditor 组件中，无需额外配置。只需确保：

1. 导入了必要的工具函数：
   - `validateWorkflowFormat` - 格式校验
   - `detectCompatibility` - 兼容性检测
   - `getCompatibilityStatusText` - 状态文本转换

2. 在文本编辑模式下显示状态栏：
   ```vue
   <div v-if="currentMode === 'text'" class="format-validation-status-bar">
     ...
   </div>
   ```

## 测试

运行测试文件验证功能：

```bash
bun run packages/web/src/utils/__test-status-bar.ts
```

测试覆盖：
- 4 种兼容性状态的检测
- 有效/无效 workflow 的格式校验
- 错误和警告的计数显示

## 相关文件

- `packages/web/src/components/SkillEditor.vue` - 主组件
- `packages/web/src/utils/compatibility-detector.ts` - 兼容性检测器
- `packages/web/src/utils/workflow-format-validator.ts` - 格式校验器
- `packages/web/src/types/workflow-dsl.ts` - 类型定义
