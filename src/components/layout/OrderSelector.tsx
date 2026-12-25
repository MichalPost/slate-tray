import { useMemo, useState, useRef, useEffect } from 'react'
import {
  ChevronDown,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  FolderOpen,
  Copy,
  GitCompareArrows,
  Download,
  Star,
  StickyNote,
  Search,
} from 'lucide-react'
import { createPortal } from 'react-dom'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { modApi, profileApi, settingsApi } from '../../api/tauri-api'
import type { LoadOrder } from '../../types'
import { Modal } from '../common/Modal'
import {
  buildLoadOrderDiff,
  collectLoadOrderDiffSelection,
  describeLoadOrderDiff,
  formatLoadOrderDiffReport,
  type LoadOrderDiffSummary,
  type LoadOrderDiffRecommendation,
} from '../../lib/orderDiff'
import { signatureForLoadOrder } from '../../lib/importedLoadOrders'
import {
  buildLoadOrderPresetCatalog,
  getLoadOrderPresetMeta,
} from '../../lib/loadOrderPresetCatalog'

export function OrderSelector() {
  const {
    loadOrders,
    selectedOrderIndex,
    setSelectedOrderIndex,
    addLoadOrder,
    removeLoadOrder,
    updateLoadOrder,
    applyLoadOrder,
    activeMods,
    inactiveMods,
    getCurrentOrderAsLoadOrder,
    markCurrentOrderSaved,
    captureOrderSnapshot,
    hasUnsavedOrderChanges,
  } = useModStore()
  const { settings } = useSettingsStore()
  const { addAlert, setSelectedActiveMods, setSelectedInactiveMods, requestConfirm } = useUIStore()

  const [open, setOpen] = useState(false)
  const [renaming, setRenaming] = useState<number | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [compareIndex, setCompareIndex] = useState<number | null>(null)
  const [editingNotePath, setEditingNotePath] = useState<string | null>(null)
  const [noteValue, setNoteValue] = useState('')
  const [searchValue, setSearchValue] = useState('')
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 })
  const renameRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLInputElement>(null)

  const selectedOrder = loadOrders[selectedOrderIndex]
  const compareOrder = compareIndex !== null ? loadOrders[compareIndex] : null
  const compareSummary = useMemo(
    () => buildLoadOrderDiff(activeMods, compareOrder),
    [activeMods, compareOrder],
  )
  const compareRecommendation = useMemo(
    () => (compareSummary ? describeLoadOrderDiff(compareSummary) : null),
    [compareSummary],
  )
  const deployedOrderName = settings.lastDeploymentSession?.loadOrderName?.trim() || ''
  const deployedOrderSignature =
    settings.lastDeploymentSession?.loadOrderSignature?.trim().toLowerCase() || ''
  const deployedSnapshotFilePath = settings.loadOrderPath
    ? `${settings.loadOrderPath}\\LastExported.json`.toLowerCase()
    : ''

  useEffect(() => {
    function handleCompareCurrentOrder() {
      if (selectedOrderIndex >= 0 && selectedOrderIndex < loadOrders.length) {
        setCompareIndex(selectedOrderIndex)
      }
    }

    function handleApplyCurrentSelectedOrderToProfile() {
      if (selectedOrderIndex >= 0 && selectedOrderIndex < loadOrders.length) {
        void handleApplyOrderToProfile(selectedOrderIndex)
      }
    }

    document.addEventListener('toolbar:compareCurrentOrder', handleCompareCurrentOrder)
    document.addEventListener(
      'toolbar:applyCurrentSelectedOrderToProfile',
      handleApplyCurrentSelectedOrderToProfile,
    )
    return () => {
      document.removeEventListener('toolbar:compareCurrentOrder', handleCompareCurrentOrder)
      document.removeEventListener(
        'toolbar:applyCurrentSelectedOrderToProfile',
        handleApplyCurrentSelectedOrderToProfile,
      )
    }
  }, [loadOrders.length, selectedOrderIndex, hasUnsavedOrderChanges, selectedOrder])

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (buttonRef.current && !buttonRef.current.contains(e.target as Node)) {
        const dropdown = document.getElementById('order-dropdown')
        if (dropdown && !dropdown.contains(e.target as Node)) {
          setOpen(false)
        }
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  useEffect(() => {
    if (open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setDropdownPos({
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 224), // min-w-56 = 224px
      })
    }
  }, [open])

  useEffect(() => {
    if (renaming !== null) renameRef.current?.focus()
  }, [renaming])

  useEffect(() => {
    if (editingNotePath) noteRef.current?.focus()
  }, [editingNotePath])

  const presetSections = useMemo(
    () => buildLoadOrderPresetCatalog(loadOrders, settings.loadOrderPresetMeta, searchValue),
    [loadOrders, settings.loadOrderPresetMeta, searchValue],
  )

  async function saveCurrentOrderBeforeSwitch() {
    if (!selectedOrder?.filePath) return false

    const savedOrder = {
      ...getCurrentOrderAsLoadOrder(selectedOrder.name),
      filePath: selectedOrder.filePath,
    }
    await profileApi.saveLoadOrder(savedOrder, selectedOrder.filePath)
    updateLoadOrder(selectedOrderIndex, savedOrder)
    markCurrentOrderSaved(savedOrder.name)
    addAlert('success', `已保存当前顺序：${savedOrder.name}`)
    return true
  }

  async function confirmProceedWithUnsavedOrderChanges(targetLabel: string) {
    if (!hasUnsavedOrderChanges) return true

    if (selectedOrder?.filePath) {
      const choice = await requestConfirm({
        title: '当前顺序尚未保存',
        message: `切换到“${targetLabel}”前，当前顺序有未保存改动。是否先保存当前顺序“${selectedOrder.name}”？`,
        confirmText: '保存并继续',
        alternateText: '不保存继续',
        cancelText: '取消',
      })

      if (choice === 'cancel') return false
      if (choice === 'alternate') return true

      return await saveCurrentOrderBeforeSwitch()
    }

    const choice = await requestConfirm({
      title: '当前顺序尚未保存',
      message: `切换到“${targetLabel}”前，当前顺序有未保存改动，并且还没有保存到顺序文件。继续会丢失这些改动。`,
      confirmText: '继续切换',
      cancelText: '取消',
      danger: true,
    })
    return choice === 'confirm'
  }

  async function handleSelect(idx: number) {
    const order = loadOrders[idx]
    if (!order) return
    const canProceed = await confirmProceedWithUnsavedOrderChanges(order.name)
    if (!canProceed) return

    captureOrderSnapshot(`应用顺序“${order.name}”前`, selectedOrder?.name || '当前顺序')
    setSelectedOrderIndex(idx)
    applyLoadOrder(order)
    markCurrentOrderSaved(order.name)
    if (order.filePath) {
      void useSettingsStore
        .getState()
        .saveLoadOrderPresetMeta(order.filePath, { lastUsedAt: Date.now() })
    }
    setOpen(false)
  }

  async function handleApplyOrderToProfile(idx: number) {
    const order = loadOrders[idx]
    if (!order) return

    const canProceed = await confirmProceedWithUnsavedOrderChanges(
      `${order.name} 并写回当前 Profile`,
    )
    if (!canProceed) return

    captureOrderSnapshot(
      `应用顺序“${order.name}”到当前 Profile 前`,
      selectedOrder?.name || '当前顺序',
    )
    setSelectedOrderIndex(idx)
    applyLoadOrder(order)
    markCurrentOrderSaved(order.name)
    if (order.filePath) {
      void useSettingsStore
        .getState()
        .saveLoadOrderPresetMeta(order.filePath, { lastUsedAt: Date.now() })
    }
    setOpen(false)
    document.dispatchEvent(
      new CustomEvent('toolbar:writeCurrentOrderToProfile', {
        detail: {
          orderName: order.name,
          sourceLabel: `已应用顺序“${order.name}”`,
        },
      }),
    )
  }

  function handleNew() {
    const order: LoadOrder = {
      name: `顺序 ${loadOrders.length + 1}`,
      order: [],
      isModSettings: false,
    }
    addLoadOrder(order)
    setOpen(false)
  }

  function startRename(idx: number, e: React.MouseEvent) {
    e.stopPropagation()
    setRenaming(idx)
    setRenameValue(loadOrders[idx].name)
  }

  async function commitRename(idx: number) {
    if (!renameValue.trim()) {
      setRenaming(null)
      return
    }
    const order = loadOrders[idx]
    const newName = renameValue.trim()
    if (order.filePath) {
      const dir = order.filePath.replace(/[\\/][^\\/]+$/, '')
      const newPath = `${dir}\\${newName}.json`
      try {
        await modApi.renameLoadOrderFile(order.filePath, newPath, settings.loadOrderPath)
        updateLoadOrder(idx, { ...order, name: newName, filePath: newPath })
        addAlert('success', `已重命名为：${newName}`)
      } catch (e: any) {
        addAlert('error', `重命名失败：${e}`)
      }
    } else {
      updateLoadOrder(idx, { ...order, name: newName })
    }
    setRenaming(null)
  }

  async function handleDelete(idx: number, e: React.MouseEvent) {
    e.stopPropagation()
    const order = loadOrders[idx]
    if (order.filePath) {
      try {
        await modApi.deleteLoadOrderFile(order.filePath, settings.loadOrderPath)
        await useSettingsStore.getState().removeLoadOrderPresetMeta(order.filePath)
      } catch (e: any) {
        addAlert('error', `删除失败：${e}`)
        return
      }
    }
    removeLoadOrder(idx)
    addAlert('info', `已删除顺序：${order.name}`)
  }

  function handleCopyDiffReport() {
    if (!compareSummary || !compareOrder) return
    void writeText(formatLoadOrderDiffReport(compareOrder.name, compareSummary))
      .then(() => addAlert('success', '已复制顺序对比报告'))
      .catch(() => addAlert('error', '复制顺序对比报告失败'))
  }

  function handleSelectDiff(section: 'onlyCurrent' | 'onlyTarget' | 'moved' | 'currentActionable') {
    if (!compareSummary) return

    const uuids = new Set(collectLoadOrderDiffSelection(compareSummary, section))
    const activeSelection = activeMods.filter((mod) => uuids.has(mod.uuid)).map((mod) => mod.uuid)
    const inactiveSelection = inactiveMods
      .filter((mod) => uuids.has(mod.uuid))
      .map((mod) => mod.uuid)

    setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
    setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
    setCompareIndex(null)

    const matchedCount = activeSelection.length + inactiveSelection.length
    if (matchedCount === 0) {
      addAlert(
        'warning',
        section === 'onlyTarget'
          ? '目标顺序中的差异模组当前未安装，无法在列表中选中'
          : '当前没有可选中的差异模组',
      )
      return
    }

    const label =
      section === 'onlyCurrent'
        ? '仅当前有'
        : section === 'onlyTarget'
          ? '仅目标有'
          : section === 'currentActionable'
            ? '当前需处理项'
            : '位置变化'
    addAlert('success', `已选中 ${matchedCount} 个“${label}”差异模组`, 8000)
  }

  function isDeployedOrder(order: LoadOrder) {
    if (deployedOrderSignature) {
      return signatureForLoadOrder(order) === deployedOrderSignature
    }
    return Boolean(deployedOrderName) && order.name === deployedOrderName
  }

  function getPresetMeta(order: LoadOrder) {
    return getLoadOrderPresetMeta(order, settings.loadOrderPresetMeta)
  }

  function isDeploymentSnapshotOrder(order: LoadOrder) {
    const filePath = order.filePath
    if (!filePath) return false
    return filePath.toLowerCase() === deployedSnapshotFilePath
  }

  function getOrderBadges(order: LoadOrder, idx: number) {
    const badges: Array<{ key: string; label: string; className: string }> = []
    if (idx === selectedOrderIndex) {
      badges.push({ key: 'current', label: '当前', className: 'bg-accent/15 text-accent' })
    }
    if (isDeployedOrder(order)) {
      badges.push({ key: 'deployed', label: '已部署', className: 'bg-info/15 text-info' })
    }
    if (isDeploymentSnapshotOrder(order)) {
      badges.push({
        key: 'last-exported',
        label: '部署快照',
        className: 'bg-warning/15 text-warning',
      })
    }
    if (getPresetMeta(order)?.starred) {
      badges.push({ key: 'starred', label: '收藏', className: 'bg-amber-500/15 text-amber-600' })
    }
    return badges
  }

  async function toggleStar(order: LoadOrder, e: React.MouseEvent) {
    e.stopPropagation()
    if (!order.filePath) return

    const meta = getPresetMeta(order)
    const nextStarred = !meta?.starred
    await useSettingsStore
      .getState()
      .saveLoadOrderPresetMeta(order.filePath, { starred: nextStarred })
    addAlert('success', nextStarred ? `已收藏顺序：${order.name}` : `已取消收藏：${order.name}`)
  }

  function startEditNote(order: LoadOrder, e: React.MouseEvent) {
    e.stopPropagation()
    if (!order.filePath) return
    setEditingNotePath(order.filePath)
    setNoteValue(getPresetMeta(order)?.note ?? '')
  }

  async function commitNote(order: LoadOrder) {
    if (!order.filePath) {
      setEditingNotePath(null)
      return
    }
    await useSettingsStore
      .getState()
      .saveLoadOrderPresetMeta(order.filePath, { note: noteValue.trim() })
    setEditingNotePath(null)
    addAlert(
      'success',
      noteValue.trim() ? `已更新备注：${order.name}` : `已清空备注：${order.name}`,
    )
  }

  const dropdown =
    open &&
    createPortal(
      <>
        <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
        <div
          id="order-dropdown"
          className="fixed bg-surface border border-border rounded shadow-xl z-[70]"
          style={{
            top: `${dropdownPos.top}px`,
            left: `${dropdownPos.left}px`,
            minWidth: `${dropdownPos.width}px`,
          }}
        >
          <div className="border-b border-border-subtle px-2 py-2">
            <div className="relative">
              <Search
                size={12}
                className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-text-faint"
              />
              <input
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="搜索顺序 / 备注 / 模组数"
                className="w-full rounded border border-border bg-bg py-1 pl-6 pr-2 text-xs text-text focus:outline-none focus:border-accent"
              />
            </div>
          </div>
          {loadOrders.length === 0 ? (
            <div className="px-3 py-2 text-xs text-text-faint">暂无保存的顺序</div>
          ) : presetSections.length === 0 ? (
            <div className="px-3 py-3 text-xs text-text-faint">
              没有匹配“{searchValue.trim()}”的顺序
            </div>
          ) : (
            <div className="max-h-[28rem] overflow-y-auto">
              {presetSections.map((section) => (
                <div key={section.key}>
                  <div className="sticky top-0 z-[1] border-y border-border-subtle bg-surface px-3 py-1 text-[11px] font-medium text-text-faint">
                    {section.title}
                  </div>
                  {section.items.map(({ order, index: idx }) => (
                    <div
                      key={`${order.filePath || order.name}:${idx}`}
                      className={`flex items-center gap-1 px-2 py-1.5 hover:bg-surface-2 cursor-pointer group ${
                        idx === selectedOrderIndex ? 'bg-surface-2' : ''
                      }`}
                      onClick={() => {
                        if (renaming !== idx) void handleSelect(idx)
                      }}
                    >
                      {(() => {
                        const presetMeta = getPresetMeta(order)
                        const lastUsedAt = presetMeta.lastUsedAt
                        return renaming === idx ? (
                          <input
                            ref={renameRef}
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void commitRename(idx)
                              if (e.key === 'Escape') setRenaming(null)
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="flex-1 bg-bg border border-border rounded px-1.5 py-0.5 text-xs text-text focus:outline-none focus:border-accent"
                          />
                        ) : (
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="min-w-0 flex-1 truncate text-xs text-text">
                                {order.name}
                              </span>
                              <span className="shrink-0 text-[10px] text-text-faint">
                                {order.order.length} 模组
                              </span>
                              <div className="flex shrink-0 items-center gap-1">
                                {getOrderBadges(order, idx).map((badge) => (
                                  <span
                                    key={badge.key}
                                    className={`rounded px-1 py-0.5 text-[10px] leading-none ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                ))}
                              </div>
                            </div>
                            {editingNotePath === order.filePath ? (
                              <input
                                ref={noteRef}
                                value={noteValue}
                                onChange={(e) => setNoteValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void commitNote(order)
                                  if (e.key === 'Escape') setEditingNotePath(null)
                                }}
                                onClick={(e) => e.stopPropagation()}
                                placeholder="给这套顺序写个备注"
                                className="bg-bg border border-border rounded px-1.5 py-0.5 text-[11px] text-text focus:outline-none focus:border-accent"
                              />
                            ) : (
                              <div className="flex min-h-4 items-center justify-between gap-2 text-[11px] text-text-faint">
                                <span className="min-w-0 flex-1 truncate">
                                  {presetMeta.note || '无备注'}
                                </span>
                                {typeof lastUsedAt === 'number' && (
                                  <span className="shrink-0">
                                    最近使用 {formatRelativePresetTime(lastUsedAt)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })()}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        {renaming === idx ? (
                          <>
                            <button
                              onClick={() => void commitRename(idx)}
                              className="p-0.5 text-success hover:text-success/80"
                            >
                              <Check size={11} />
                            </button>
                            <button
                              onClick={() => setRenaming(null)}
                              className="p-0.5 text-text-faint hover:text-text"
                            >
                              <X size={11} />
                            </button>
                          </>
                        ) : (
                          <>
                            {order.filePath && (
                              <>
                                <button
                                  onClick={(e) => {
                                    void toggleStar(order, e)
                                  }}
                                  title={getPresetMeta(order).starred ? '取消收藏' : '收藏这套顺序'}
                                  className={`p-0.5 ${getPresetMeta(order).starred ? 'text-amber-500 hover:text-amber-400' : 'text-text-faint hover:text-amber-500'}`}
                                >
                                  <Star
                                    size={11}
                                    fill={getPresetMeta(order).starred ? 'currentColor' : 'none'}
                                  />
                                </button>
                                <button
                                  onClick={(e) => startEditNote(order, e)}
                                  title="编辑备注"
                                  className={`p-0.5 ${getPresetMeta(order).note ? 'text-accent hover:text-accent/80' : 'text-text-faint hover:text-text'}`}
                                >
                                  <StickyNote size={11} />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setCompareIndex(idx)
                                    setOpen(false)
                                  }}
                                  title="对比当前激活顺序"
                                  className="p-0.5 text-text-faint hover:text-text"
                                >
                                  <GitCompareArrows size={11} />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void handleApplyOrderToProfile(idx)
                                  }}
                                  title="应用到当前 Profile"
                                  className="p-0.5 text-text-faint hover:text-accent"
                                >
                                  <Download size={11} />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    settingsApi.revealFile(order.filePath!)
                                  }}
                                  title="打开顺序文件位置"
                                  className="p-0.5 text-text-faint hover:text-text"
                                >
                                  <FolderOpen size={11} />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    writeText(order.filePath!).catch(() => {})
                                  }}
                                  title="复制顺序文件路径"
                                  className="p-0.5 text-text-faint hover:text-text"
                                >
                                  <Copy size={11} />
                                </button>
                              </>
                            )}
                            <button
                              onClick={(e) => startRename(idx, e)}
                              className="p-0.5 text-text-faint hover:text-text"
                            >
                              <Edit2 size={11} />
                            </button>
                            <button
                              onClick={(e) => handleDelete(idx, e)}
                              className="p-0.5 text-danger hover:text-danger/80"
                            >
                              <Trash2 size={11} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
          <div className="border-t border-border-subtle mt-1 pt-1 pb-1">
            <button
              onClick={handleNew}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-text-muted hover:bg-surface-2 transition-colors"
            >
              <Plus size={12} /> 新建顺序
            </button>
          </div>
        </div>
      </>,
      document.body,
    )

  return (
    <div className="relative flex items-center gap-1">
      <button
        ref={buttonRef}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-surface-2 hover:bg-border border border-border rounded text-xs text-text transition-colors min-w-32 max-w-48"
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          <span className="min-w-0 flex-1 truncate">{selectedOrder?.name || '无顺序'}</span>
          {selectedOrder && getPresetMeta(selectedOrder)?.starred && (
            <Star size={10} className="shrink-0 text-amber-500" fill="currentColor" />
          )}
          {selectedOrder && isDeployedOrder(selectedOrder) && (
            <span className="shrink-0 rounded bg-info/15 px-1 py-0.5 text-[10px] leading-none text-info">
              已部署
            </span>
          )}
          {selectedOrder && isDeploymentSnapshotOrder(selectedOrder) && (
            <span className="shrink-0 rounded bg-warning/15 px-1 py-0.5 text-[10px] leading-none text-warning">
              快照
            </span>
          )}
        </span>
        <ChevronDown size={12} />
      </button>
      {dropdown}
      <OrderDiffModal
        open={compareIndex !== null && compareSummary !== null}
        onClose={() => setCompareIndex(null)}
        orderName={compareOrder?.name ?? ''}
        summary={compareSummary}
        recommendation={compareRecommendation}
        onCopyReport={handleCopyDiffReport}
        onSelectOnlyCurrent={() => handleSelectDiff('onlyCurrent')}
        onSelectOnlyTarget={() => handleSelectDiff('onlyTarget')}
        onSelectMoved={() => handleSelectDiff('moved')}
        onSelectCurrentActionable={() => handleSelectDiff('currentActionable')}
      />
    </div>
  )
}

function formatRelativePresetTime(timestamp: number) {
  const diffMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000))
  if (diffMinutes < 1) return '刚刚'
  if (diffMinutes < 60) return `${diffMinutes} 分钟前`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours} 小时前`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays} 天前`

  return new Date(timestamp).toLocaleDateString()
}

function OrderDiffModal({
  open,
  onClose,
  orderName,
  summary,
  recommendation,
  onCopyReport,
  onSelectOnlyCurrent,
  onSelectOnlyTarget,
  onSelectMoved,
  onSelectCurrentActionable,
}: {
  open: boolean
  onClose: () => void
  orderName: string
  summary: LoadOrderDiffSummary | null
  recommendation: LoadOrderDiffRecommendation | null
  onCopyReport: () => void
  onSelectOnlyCurrent: () => void
  onSelectOnlyTarget: () => void
  onSelectMoved: () => void
  onSelectCurrentActionable: () => void
}) {
  if (!summary) return null

  return (
    <Modal title={`顺序对比 · ${orderName}`} open={open} onClose={onClose} width="max-w-3xl">
      <div className="space-y-4 text-sm">
        {recommendation && (
          <div
            className={`rounded border px-3 py-2 ${
              recommendation.tone === 'success'
                ? 'border-success/30 bg-success/5'
                : recommendation.tone === 'danger'
                  ? 'border-danger/30 bg-danger/5'
                  : recommendation.tone === 'warning'
                    ? 'border-warning/30 bg-warning/5'
                    : 'border-info/30 bg-info/5'
            }`}
          >
            <div className="text-sm text-text">{recommendation.title}</div>
            <div className="mt-1 text-xs text-text-faint">{recommendation.detail}</div>
            {recommendation.primarySelection && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (recommendation.primarySelection === 'onlyCurrent') onSelectOnlyCurrent()
                    if (recommendation.primarySelection === 'onlyTarget') onSelectOnlyTarget()
                    if (recommendation.primarySelection === 'moved') onSelectMoved()
                    if (recommendation.primarySelection === 'currentActionable')
                      onSelectCurrentActionable()
                  }}
                  className="text-[11px] text-accent hover:underline"
                >
                  {recommendation.primarySelection === 'onlyTarget'
                    ? '选中已安装的目标差异'
                    : recommendation.primarySelection === 'currentActionable'
                      ? '选中当前需处理项'
                      : '选中相关差异模组'}
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <SummaryTile label="当前激活顺序" value={`${summary.currentCount} 个模组`} />
          <SummaryTile label="目标已保存顺序" value={`${summary.targetCount} 个模组`} />
          <SummaryTile label="两边共有" value={`${summary.sharedCount} 个`} />
          <SummaryTile label="位置一致" value={`${summary.unchangedCount} 个`} />
          <SummaryTile label="仅当前有" value={`${summary.onlyCurrent.length} 个`} />
          <SummaryTile label="仅目标有" value={`${summary.onlyTarget.length} 个`} />
          <SummaryTile label="位置变化" value={`${summary.moved.length} 个`} />
        </div>

        <DiffSection
          title="仅当前激活顺序有"
          empty="两边一致，没有只存在于当前的模组"
          items={summary.onlyCurrent.map(
            (entry) => `${entry.position}. ${entry.name} (${entry.uuid})`,
          )}
          actionLabel="选中这些模组"
          onAction={summary.onlyCurrent.length > 0 ? onSelectOnlyCurrent : undefined}
        />
        <DiffSection
          title="仅目标已保存顺序有"
          empty="两边一致，没有只存在于目标顺序的模组"
          items={summary.onlyTarget.map(
            (entry) => `${entry.position}. ${entry.name} (${entry.uuid})`,
          )}
          actionLabel="选中已安装项"
          onAction={summary.onlyTarget.length > 0 ? onSelectOnlyTarget : undefined}
        />
        <DiffSection
          title="位置发生变化"
          empty="共有模组的顺序一致"
          items={summary.moved.map(
            (entry) =>
              `${entry.name}: 当前 ${entry.currentPosition} -> 目标 ${entry.targetPosition}`,
          )}
          actionLabel="选中这些模组"
          onAction={summary.moved.length > 0 ? onSelectMoved : undefined}
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCopyReport}
            className="rounded border border-border px-3 py-1.5 text-xs text-text-muted hover:bg-surface-2 hover:text-text transition-colors"
          >
            复制报告
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-accent px-3 py-1.5 text-xs text-white hover:opacity-90 transition-opacity"
          >
            关闭
          </button>
        </div>
      </div>
    </Modal>
  )
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-border-subtle bg-surface-2 px-3 py-2">
      <div className="text-xs text-text-faint">{label}</div>
      <div className="text-sm text-text mt-1">{value}</div>
    </div>
  )
}

function DiffSection({
  title,
  items,
  empty,
  actionLabel,
  onAction,
}: {
  title: string
  items: string[]
  empty: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="text-xs font-medium text-text-muted">{title}</div>
        {onAction && actionLabel && (
          <button
            type="button"
            onClick={onAction}
            className="text-[11px] text-accent hover:underline"
          >
            {actionLabel}
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <div className="rounded border border-border-subtle bg-bg px-3 py-2 text-xs text-text-faint">
          {empty}
        </div>
      ) : (
        <div className="max-h-40 overflow-y-auto rounded border border-border-subtle divide-y divide-border-subtle">
          {items.map((item) => (
            <div key={item} className="px-3 py-2 text-xs text-text break-all">
              {item}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
