import { useCallback, useEffect, useMemo, useState } from 'react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import {
  Check,
  ChevronDown,
  Copy,
  Edit3,
  FolderOpen,
  GitCompare,
  ListOrdered,
  Plus,
  RefreshCw,
  Save,
  Star,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Card, CardContent } from '@/components/ui/card'
import { modApi, profileApi, settingsApi } from '../../api/tauri-api'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { buildLoadOrderPresetCatalog } from '../../lib/loadOrderPresetCatalog'
import { buildOrderDiff, formatOrderDiffReport } from '../../lib/orderDiff'
import { emitAppEvent, subscribeAppEvent } from '../../lib/appEvents'
import type { LoadOrder } from '../../types'

export function OrderSelector() {
  const {
    activeMods,
    loadOrders,
    currentOrder,
    isOrderDirty,
    setLoadOrders,
    applyLoadOrder,
    captureOrderSnapshot,
  } = useModStore()
  const {
    settings,
    save: saveSettings,
    saveLoadOrderPresetMeta,
    removeLoadOrderPresetMeta,
  } = useSettingsStore()
  const { addAlert, requestConfirm } = useUIStore()

  const [open, setOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [diffOpen, setDiffOpen] = useState(false)
  const [diffTargetPath, setDiffTargetPath] = useState<string>('')
  const [renameTarget, setRenameTarget] = useState<LoadOrder | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [noteTarget, setNoteTarget] = useState<LoadOrder | null>(null)
  const [noteDraft, setNoteDraft] = useState('')

  const refreshOrders = useCallback(async () => {
    if (!settings.loadOrderPath) return
    try {
      const scanned = await modApi.scanLoadOrders(settings.loadOrderPath)
      setLoadOrders(scanned)
    } catch (err) {
      addAlert('warning', `扫描加载顺序目录失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }, [settings.loadOrderPath, setLoadOrders, addAlert])

  useEffect(() => {
    return subscribeAppEvent('toolbar:compareCurrentOrder', () => {
      if (loadOrders.length === 0) {
        addAlert('warning', '当前尚无已保存的加载顺序可供对比')
        return
      }
      setDiffTargetPath(
        currentOrder?.filePath || loadOrders[0]?.filePath || loadOrders[0]?.name || '',
      )
      setDiffOpen(true)
    })
  }, [loadOrders, currentOrder?.filePath, addAlert])

  const catalog = useMemo(
    () =>
      buildLoadOrderPresetCatalog({
        orders: loadOrders,
        presetMeta: settings.loadOrderPresetMeta,
        currentOrderFilePath: currentOrder?.filePath ?? null,
        query: searchQuery,
      }),
    [loadOrders, settings.loadOrderPresetMeta, currentOrder?.filePath, searchQuery],
  )

  async function handleSelectOrder(order: LoadOrder) {
    if (isOrderDirty) {
      const choice = await requestConfirm({
        title: '切换加载顺序确认',
        message: `当前顺序有未保存的编排修改，确定要加载预设「${order.name}」吗？（系统将自动创建内存顺序恢复点）`,
        confirmText: '创建恢复点并切换',
        cancelText: '取消',
      })
      if (choice !== 'confirm') return
      captureOrderSnapshot(`切换至顺序「${order.name}」前`)
    }

    applyLoadOrder(order)
    if (order.filePath) {
      await saveSettings({ lastLoadedOrderFilePath: order.filePath })
      await saveLoadOrderPresetMeta(order.filePath, { lastUsedAt: Date.now() })
    }
    setOpen(false)
    addAlert('success', `已加载顺序预设「${order.name}」（共 ${order.order.length} 项）`)
  }

  async function handleToggleStar(order: LoadOrder) {
    if (!order.filePath) return
    const key = order.filePath.trim().toLowerCase()
    const current = settings.loadOrderPresetMeta[key]?.starred ?? false
    await saveLoadOrderPresetMeta(order.filePath, { starred: !current })
  }

  async function handleRenameSubmit() {
    if (!renameTarget?.filePath || !settings.loadOrderPath) return
    const clean = renameDraft.trim()
    if (!clean) return
    const sep = settings.loadOrderPath.includes('/') ? '/' : '\\'
    const newPath = `${settings.loadOrderPath.replace(/[\\/]+$/, '')}${sep}${clean}.json`
    try {
      await modApi.renameLoadOrderFile(renameTarget.filePath, newPath, settings.loadOrderPath)
      const updatedOrder: LoadOrder = { ...renameTarget, name: clean, filePath: newPath }
      await profileApi.saveLoadOrder(updatedOrder, newPath)
      await refreshOrders()
      if (currentOrder?.filePath === renameTarget.filePath) {
        applyLoadOrder(updatedOrder)
      }
      setRenameTarget(null)
      addAlert('success', `已将顺序重命名为「${clean}」`)
    } catch (err) {
      addAlert('error', `重命名顺序失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }

  async function handleSaveNote() {
    if (!noteTarget?.filePath) return
    await saveLoadOrderPresetMeta(noteTarget.filePath, { note: noteDraft.trim() })
    setNoteTarget(null)
    addAlert('success', '已更新加载顺序备注')
  }

  async function handleDeleteOrder(order: LoadOrder) {
    if (!order.filePath || !settings.loadOrderPath) return
    const choice = await requestConfirm({
      title: '删除加载顺序预设',
      message: `确定要从磁盘删除加载顺序文件「${order.name}.json」吗？`,
      confirmText: '删除预设',
      cancelText: '取消',
      danger: true,
    })
    if (choice !== 'confirm') return
    try {
      await modApi.deleteLoadOrderFile(order.filePath, settings.loadOrderPath)
      await removeLoadOrderPresetMeta(order.filePath)
      await refreshOrders()
      addAlert('success', `已删除顺序预设「${order.name}」`)
    } catch (err) {
      addAlert('error', `删除顺序失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const diffTargetOrder = useMemo(
    () =>
      loadOrders.find((o) => (o.filePath || o.name) === diffTargetPath) ?? loadOrders[0] ?? null,
    [loadOrders, diffTargetPath],
  )

  const orderDiff = useMemo(() => {
    if (!diffTargetOrder) return null
    const liveAsOrder: LoadOrder = {
      name: currentOrder?.name ? `${currentOrder.name} (当前内存顺序)` : '当前顺序',
      order: activeMods
        .filter((m) => !m.isForceLoaded)
        .map((m) => ({
          uuid: m.uuid,
          name: m.name,
          fileName: m.fileName,
          folder: m.folder,
          version: m.version,
          author: m.author,
        })),
      isModSettings: false,
    }
    return buildOrderDiff(diffTargetOrder, liveAsOrder)
  }, [diffTargetOrder, currentOrder?.name, activeMods])

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="h-7 max-w-[15rem] justify-between gap-1.5 px-2.5"
            title="切换、收藏、对比或管理本地加载顺序预设 (.json)"
          >
            <span className="flex items-center gap-1.5 truncate">
              <ListOrdered className="size-3.5 text-primary" />
              <span className="text-[11px] text-muted-foreground">顺序:</span>
              <span className="truncate font-semibold text-foreground">
                {currentOrder?.name || '当前顺序'}
              </span>
              {isOrderDirty && (
                <Badge variant="warning" className="px-1 py-0 text-[10px]">
                  未保存
                </Badge>
              )}
            </span>
            <ChevronDown className="size-3 text-muted-foreground" />
          </Button>
        </PopoverTrigger>

        <PopoverContent align="start" className="w-84 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">加载顺序预设库</span>
            <Badge variant="outline" className="tabular-nums">
              {loadOrders.length} 份预设
            </Badge>
          </div>

          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索顺序预设名称或备注..."
            className="h-7 text-xs"
          />

          <ScrollArea className="max-h-60">
            <div className="space-y-1 pr-1">
              {catalog.items.length === 0 ? (
                <div className="py-5 text-center text-xs text-muted-foreground">
                  {loadOrders.length === 0 ? '暂无已保存的加载顺序预设' : '未找到匹配的预设'}
                </div>
              ) : (
                catalog.items.map((item) => {
                  const isCurrent =
                    Boolean(currentOrder?.filePath) &&
                    currentOrder?.filePath === item.order.filePath
                  return (
                    <div
                      key={item.order.filePath ?? item.order.name}
                      className={`group flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 transition-colors ${
                        isCurrent
                          ? 'border-primary/40 bg-primary/10'
                          : 'border-transparent hover:border-border/70 hover:bg-muted/50'
                      }`}
                    >
                      <Button
                        variant="ghost"
                        size="xs"
                        className="h-auto min-w-0 flex-1 flex-col items-start gap-0.5 px-1 py-0.5 text-left hover:bg-transparent"
                        onClick={() => void handleSelectOrder(item.order)}
                      >
                        <span className="flex w-full items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-foreground">
                            {item.order.name}
                          </span>
                          <Badge variant="outline" className="px-1 py-0 text-[10px] tabular-nums">
                            {item.order.order.length}
                          </Badge>
                          {isCurrent && <Check className="size-3 text-primary" />}
                        </span>
                        {item.note && (
                          <span className="w-full truncate text-[10px] text-muted-foreground">
                            {item.note}
                          </span>
                        )}
                      </Button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title={item.starred ? '取消星标收藏' : '设为星标预设'}
                          onClick={() => void handleToggleStar(item.order)}
                        >
                          <Star
                            className={`size-3 ${item.starred ? 'fill-warning text-warning' : 'text-muted-foreground'}`}
                          />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="编辑预设备注"
                          onClick={() => {
                            setOpen(false)
                            setNoteTarget(item.order)
                            setNoteDraft(item.note)
                          }}
                        >
                          <StickyNote className="size-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="与当前顺序对比"
                          onClick={() => {
                            setOpen(false)
                            setDiffTargetPath(item.order.filePath || item.order.name)
                            setDiffOpen(true)
                          }}
                        >
                          <GitCompare className="size-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="重命名预设"
                          onClick={() => {
                            setOpen(false)
                            setRenameTarget(item.order)
                            setRenameDraft(item.order.name)
                          }}
                        >
                          <Edit3 className="size-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          title="删除预设"
                          className="text-destructive hover:text-destructive"
                          onClick={() => void handleDeleteOrder(item.order)}
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <Separator />

          <div className="grid grid-cols-2 gap-1">
            <Button
              variant="ghost"
              size="xs"
              className="justify-start"
              onClick={() => {
                setOpen(false)
                emitAppEvent('toolbar:newOrder')
              }}
            >
              <Plus className="size-3" /> 新建空白顺序
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="justify-start"
              onClick={() => {
                setOpen(false)
                emitAppEvent('toolbar:saveAs')
              }}
            >
              <Save className="size-3" /> 另存为新预设
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="justify-start"
              disabled={loadOrders.length === 0}
              onClick={() => {
                setOpen(false)
                setDiffTargetPath(
                  currentOrder?.filePath || loadOrders[0]?.filePath || loadOrders[0]?.name || '',
                )
                setDiffOpen(true)
              }}
            >
              <GitCompare className="size-3" /> 顺序对比
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="justify-start"
              onClick={() => {
                if (settings.loadOrderPath) {
                  void settingsApi.openFolder(settings.loadOrderPath).catch(() => {})
                }
              }}
            >
              <FolderOpen className="size-3" /> 打开预设目录
            </Button>
          </div>

          <div className="flex justify-end">
            <Button variant="ghost" size="xs" onClick={() => void refreshOrders()}>
              <RefreshCw className="size-3" /> 刷新列表
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {/* 重命名预设弹窗 */}
      <Dialog open={renameTarget !== null} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>重命名加载顺序预设</DialogTitle>
            <DialogDescription>将同步更新 Orders 目录下的 JSON 预设文件名与显示名称</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
          <Input
            autoFocus
            label="加载顺序名称"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleRenameSubmit()}
          />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)}>
              取消
            </Button>
            <Button variant="primary" onClick={() => void handleRenameSubmit()}>
              保存重命名
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 预设备注弹窗 */}
      <Dialog open={noteTarget !== null} onOpenChange={(o) => !o && setNoteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>编辑顺序预设备注</DialogTitle>
            <DialogDescription>为「{noteTarget?.name}」记录战役周目、联机队友或补丁版本说明</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
          <Input
            autoFocus
            label="预设备注说明"
            value={noteDraft}
            placeholder="例如：Patch 8 荣誉模式四人联机专用"
            onChange={(e) => setNoteDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSaveNote()}
          />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoteTarget(null)}>
              取消
            </Button>
            <Button variant="primary" onClick={() => void handleSaveNote()}>
              保存备注
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 顺序对比弹窗 */}
      <Dialog open={diffOpen} onOpenChange={setDiffOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>顺序对比 (基准预设 vs 当前顺序)</DialogTitle>
            <DialogDescription>
              清晰检视新增模组、移除模组与加载槽位变更，防止联机存档顺序漂移
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">

          {loadOrders.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground">对比基准预设：</span>
              {loadOrders.slice(0, 8).map((o) => {
                const key = o.filePath || o.name
                return (
                  <Button
                    key={key}
                    size="xs"
                    variant={key === (diffTargetOrder?.filePath || diffTargetOrder?.name) ? 'primary' : 'outline'}
                    onClick={() => setDiffTargetPath(key)}
                  >
                    {o.name}
                  </Button>
                )
              })}
            </div>
          )}

          {orderDiff ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">新增 {orderDiff.added.length}</Badge>
                <Badge variant="error">移除 {orderDiff.removed.length}</Badge>
                <Badge variant="warning">位置移动 {orderDiff.moved.length}</Badge>
                <Badge variant="outline">未变化 {orderDiff.unchangedCount}</Badge>
              </div>

              <ScrollArea className="h-72 rounded-xl border border-border bg-muted/25 p-3">
                <div className="space-y-2.5 text-xs">
                  {orderDiff.identical ? (
                    <div className="py-10 text-center text-muted-foreground">
                      当前内存加载顺序与预设「{diffTargetOrder?.name}」完全一致！
                    </div>
                  ) : (
                    <>
                      {orderDiff.added.length > 0 && (
                        <Card>
                          <CardContent className="p-2.5 space-y-1">
                            <div className="font-semibold text-success">
                              当前新增激活 ({orderDiff.added.length})
                            </div>
                            {orderDiff.added.map((item) => (
                              <div key={item.uuid} className="flex justify-between text-[11px]">
                                <span className="font-medium text-foreground">{item.name}</span>
                                <span className="font-mono text-muted-foreground">
                                  #{item.currentIndex + 1}
                                </span>
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      )}

                      {orderDiff.removed.length > 0 && (
                        <Card>
                          <CardContent className="p-2.5 space-y-1">
                            <div className="font-semibold text-destructive">
                              较基准预设已移除 ({orderDiff.removed.length})
                            </div>
                            {orderDiff.removed.map((item) => (
                              <div key={item.uuid} className="flex justify-between text-[11px]">
                                <span className="font-medium text-foreground">{item.name}</span>
                                <span className="font-mono text-muted-foreground">
                                  原 #{item.baseIndex + 1}
                                </span>
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      )}

                      {orderDiff.moved.length > 0 && (
                        <Card>
                          <CardContent className="p-2.5 space-y-1">
                            <div className="font-semibold text-warning">
                              加载位置调整 ({orderDiff.moved.length})
                            </div>
                            {orderDiff.moved.map((item) => (
                              <div key={item.uuid} className="flex justify-between text-[11px]">
                                <span className="font-medium text-foreground">{item.name}</span>
                                <span className="font-mono text-muted-foreground">
                                  #{item.baseIndex + 1} → #{item.currentIndex + 1}
                                </span>
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      )}
                    </>
                  )}
                </div>
              </ScrollArea>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-muted-foreground">暂无可对比的顺序预设</div>
          )}

          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiffOpen(false)}>
              关闭
            </Button>
            {orderDiff && diffTargetOrder && (
              <Button
                variant="primary"
                onClick={() => {
                  const text = formatOrderDiffReport(
                    diffTargetOrder.name,
                    currentOrder?.name || '当前顺序',
                    orderDiff,
                  )
                  void writeText(text)
                    .then(() => addAlert('success', '已复制顺序对比差异报告'))
                    .catch(() => addAlert('warning', '复制对比报告失败'))
                }}
              >
                <Copy className="size-3.5" /> 复制差异摘要
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
