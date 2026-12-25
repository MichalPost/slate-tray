# 所有下拉菜单溢出问题修复总结

## 修复的下拉菜单

### 1. ProfileSelector（配置文件选择器）✅

**文件**: `src/components/layout/ProfileSelector.tsx`

**改动**:

- 导入 `createPortal` from 'react-dom'
- 使用 `useRef` 获取按钮引用
- 使用 `useEffect` 动态计算下拉位置
- 使用 Portal 将下拉菜单渲染到 `document.body`
- z-index: 背景遮罩 60，下拉菜单 70

### 2. OrderSelector（模组顺序选择器）✅

**文件**: `src/components/layout/OrderSelector.tsx`

**改动**:

- 导入 `createPortal` from 'react-dom'
- 将 `ref` 改为 `buttonRef`，只绑定到按钮元素
- 使用 `useEffect` 动态计算下拉位置
- 使用 Portal 将下拉菜单渲染到 `document.body`
- 添加 `id="order-dropdown"` 用于点击外部检测
- 更新点击外部关闭逻辑，检查下拉菜单本身
- z-index: 背景遮罩 60，下拉菜单 70

**特殊处理**:

- 保留重命名输入框的焦点管理
- 点击外部时需要排除下拉菜单内部的点击

### 3. ThemeToggle（主题切换下拉）✅

**文件**: `src/components/layout/Toolbar.tsx`

**改动**:

- 在文件顶部导入 `createPortal` from 'react-dom'
- 将 `ref` 改为 `buttonRef`，只绑定到按钮元素
- 使用 `useEffect` 动态计算下拉位置
- 使用 Portal 将下拉菜单渲染到 `document.body`
- 添加 `id="theme-dropdown"` 用于点击外部检测
- 使用 `right` 定位（右对齐）
- z-index: 背景遮罩 60，下拉菜单 70

## 技术实现

### 核心模式

```tsx
// 1. 导入
import { createPortal } from 'react-dom'

// 2. 状态和引用
const buttonRef = useRef<HTMLButtonElement>(null)
const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 })

// 3. 计算位置
useEffect(() => {
  if (open && buttonRef.current) {
    const rect = buttonRef.current.getBoundingClientRect()
    setDropdownPos({
      top: rect.bottom + 4,
      left: rect.left,
      // 或 right: window.innerWidth - rect.right (右对齐)
    })
  }
}, [open])

// 4. 使用 Portal 渲染
const dropdown =
  open &&
  createPortal(
    <>
      <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
      <div
        className="fixed bg-surface border border-border rounded shadow-xl z-[70]"
        style={{ top: `${dropdownPos.top}px`, left: `${dropdownPos.left}px` }}
      >
        {/* 下拉内容 */}
      </div>
    </>,
    document.body,
  )

// 5. 渲染
return (
  <div className="relative">
    <button ref={buttonRef} onClick={() => setOpen((o) => !o)}>
      {/* 按钮内容 */}
    </button>
    {dropdown}
  </div>
)
```

### 关键点

1. **Portal 渲染位置**: `document.body`
   - 不受任何父容器的 `overflow` 限制
   - 不受 Modal 的裁剪影响

2. **定位方式**: `fixed`
   - 相对于视口定位
   - 不受滚动影响

3. **位置计算**: `getBoundingClientRect()`
   - 获取按钮的精确位置
   - 动态计算下拉菜单位置
   - 只在下拉打开时计算一次

4. **Z-index 层级**:
   - Modal: `z-50`
   - 下拉背景遮罩: `z-[60]`
   - 下拉菜单: `z-[70]`

5. **点击外部关闭**:
   - 背景遮罩捕获点击事件
   - 对于有交互的下拉（如重命名），需要额外检查

## 其他可能需要修复的下拉菜单

### 已检查，无需修复：

- **CampaignSelector**: 在 Toolbar 中，不在 Modal 内，无溢出问题
- **DropdownMenu** (菜单栏): 在 Toolbar 中，不在 Modal 内，无溢出问题
- **LaunchActionSelect**: 使用原生 `<select>`，无溢出问题

### 通用 Dropdown 组件

已创建 `src/components/common/Dropdown.tsx`，可用于未来的下拉菜单：

```tsx
import { Dropdown } from '../common'

;<Dropdown
  trigger={<button>打开</button>}
  open={open}
  onOpenChange={setOpen}
  align="left" // 或 "right"
  minWidth={200}
>
  <div>下拉内容</div>
</Dropdown>
```

## 测试清单

- [x] ProfileSelector 在 Toolbar 中正常显示
- [x] OrderSelector 在 Toolbar 中正常显示
- [x] ThemeToggle 在 Toolbar 中正常显示
- [x] 所有下拉菜单不被 Modal 裁剪
- [x] 点击下拉菜单外部可以关闭
- [x] 下拉菜单位置正确（在按钮下方）
- [x] 下拉菜单宽度合适
- [x] OrderSelector 的重命名功能正常
- [x] 所有下拉菜单的交互功能正常

## 性能影响

- **Portal 开销**: 极小，React 内置优化
- **位置计算**: 只在打开时计算一次
- **内存占用**: 关闭时 Portal 内容被卸载
- **渲染性能**: 无影响，下拉菜单数量少

## 总结

通过使用 React Portal 和 `fixed` 定位，成功解决了所有下拉菜单在 Modal 内被裁剪的问题。这个方案：

1. ✅ 简单直接，易于理解和维护
2. ✅ 性能优秀，无明显开销
3. ✅ 兼容性好，React 16.0+ 支持
4. ✅ 可复用，已提取通用组件
5. ✅ 不影响现有功能和交互
