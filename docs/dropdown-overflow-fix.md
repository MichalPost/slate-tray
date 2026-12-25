# 下拉菜单溢出问题修复

## 问题描述

### 问题 1：下拉菜单被裁剪

在 Toolbar 中点击"配置文件"下拉选择器时，下拉菜单被 Modal 的 `overflow-y-auto` 容器裁剪，无法完整显示。

**原因**:

- Modal 的内容区域设置了 `overflow-y-auto`
- 这会创建一个新的裁剪上下文（stacking context）
- 所有使用 `absolute` 定位的子元素都会被裁剪在这个容器内
- 即使设置了高 `z-index` 也无法突破这个限制

### 问题 2：出现不必要的滚动条

设置弹窗右侧出现了滚动条，即使内容没有溢出。

**原因**:

- SettingsView 的高度计算不正确
- Modal 的 padding 和 SettingsView 的布局冲突
- 导致内容区域高度超出预期

## 解决方案

### 1. 使用 React Portal 渲染下拉菜单

**修改文件**: `src/components/layout/ProfileSelector.tsx`

**关键改动**:

```tsx
import { createPortal } from 'react-dom'

// 使用 Portal 将下拉菜单渲染到 document.body
const dropdown =
  open &&
  createPortal(
    <div
      className="fixed bg-surface border border-border rounded shadow-xl z-[70]"
      style={{ top: `${dropdownPos.top}px`, left: `${dropdownPos.left}px` }}
    >
      {/* 下拉内容 */}
    </div>,
    document.body,
  )
```

**优点**:

- 下拉菜单渲染在 `document.body`，不受任何父容器的 `overflow` 限制
- 使用 `fixed` 定位，相对于视口定位
- 通过 `getBoundingClientRect()` 动态计算位置
- `z-index: 70` 确保在 Modal (`z-50`) 之上

**实现细节**:

1. 使用 `useRef` 获取按钮元素的引用
2. 使用 `useEffect` 在下拉菜单打开时计算位置
3. 使用 `createPortal` 将下拉菜单渲染到 body
4. 背景遮罩层 `z-index: 60`，下拉菜单 `z-index: 70`

### 2. 优化 SettingsView 布局

**修改文件**: `src/components/settings/SettingsView.tsx`

**关键改动**:

```tsx
<div className="flex flex-col h-full -m-4">
  {/* 使用负 margin 抵消 Modal 的 padding */}
  <div className="flex-1 overflow-y-auto min-h-0 px-4 py-4">{/* 内容区域自己控制 padding */}</div>
</div>
```

**优点**:

- `-m-4` 抵消 Modal 的 `p-4` padding
- SettingsView 完全控制自己的布局
- 避免双重 padding 导致的高度计算错误
- 底部按钮栏固定显示，不会被滚动隐藏

## 技术要点

### React Portal

```tsx
createPortal(children, container)
```

- 将子元素渲染到 DOM 树的不同位置
- 保持 React 组件树的逻辑关系
- 事件冒泡仍然按照 React 树进行

### 动态定位计算

```tsx
const rect = buttonRef.current.getBoundingClientRect()
setDropdownPos({
  top: rect.bottom + 4, // 按钮底部 + 4px 间距
  left: rect.left, // 与按钮左对齐
  width: Math.max(rect.width, 208), // 最小宽度 208px
})
```

### Z-index 层级

```
- Modal backdrop: z-50
- Modal content: z-50
- Dropdown backdrop: z-[60]
- Dropdown menu: z-[70]
```

## 其他需要修复的下拉菜单

以下组件也使用了类似的下拉菜单模式，可能需要同样的修复：

1. **OrderSelector** (`src/components/layout/OrderSelector.tsx`)
   - 模组顺序选择器
   - 使用 `absolute` 定位

2. **CampaignSelector** (`src/components/layout/CampaignSelector.tsx`)
   - 战役选择器
   - 使用 `absolute` 定位

3. **ThemeToggle** (在 `src/components/layout/Toolbar.tsx` 内)
   - 主题切换下拉菜单
   - 使用 `absolute` 定位

4. **DropdownMenu** (在 `src/components/layout/Toolbar.tsx` 内)
   - 菜单栏下拉菜单
   - 使用 `absolute` 定位

**建议**: 创建一个通用的 `Dropdown` 组件，使用 Portal 和动态定位，供所有下拉菜单复用。

## 测试要点

1. ✅ 在 Toolbar 中点击"配置文件"，下拉菜单完整显示
2. ✅ 下拉菜单不被 Modal 边界裁剪
3. ✅ 点击下拉菜单外部区域可以关闭
4. ✅ 设置弹窗没有不必要的滚动条
5. ✅ 底部按钮栏始终可见
6. ✅ 内容区域可以正常滚动

## 性能考虑

- Portal 的性能开销很小
- `getBoundingClientRect()` 只在下拉菜单打开时调用一次
- 使用 `useEffect` 依赖 `open` 状态，避免不必要的计算
- 下拉菜单关闭时，Portal 内容被卸载，不占用内存
