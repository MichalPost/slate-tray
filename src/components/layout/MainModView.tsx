import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { open } from '@tauri-apps/plugin-dialog'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  GripVertical,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'
import { ModList } from '../mod-list/ModList'
import { ModDetailPanel } from '../mod-list/ModDetailPanel'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { modApi, settingsApi } from '../../api/tauri-api'
import { matchesKeybinding } from '../../config/keybindings'
import { getCachedScriptExtenderStatus } from '../../lib/scriptExtenderStatusCache'
import { subscribeAppEvent } from '../../lib/appEvents'
import {
  findAdjacentVisibleUuid,
  findSelectedMod,
  indexModsByUuid,
  selectModsByUuid,
} from '../../lib/mainModSelection'
import type { ModData } from '../../types'

const ACTIVE_LIST_ID = 'active-mods-droppable'
const INACTIVE_LIST_ID = 'inactive-mods-droppable'

export function MainModView() {
  const {
    activeMods,
    inactiveMods,
    activeFilter,
    inactiveFilter,
    setActiveFilter,
    setInactiveFilter,
    activateMod,
    deactivateMod,
    activateModsBatch,
    deactivateModsBatch,
    reorderActiveMods,
    activateAll,
    deactivateAll,
    moveToTop,
    moveToBottom,
    smartAutoSortActiveMods,
  } = useModStore()

  const {
    selectedActiveMod,
    selectedInactiveMod,
    selectedActiveMods,
    selectedInactiveMods,
    selectActiveMod,
    selectInactiveMod,
    setSelectedActiveMods,
    setSelectedInactiveMods,
    openDeleteConfirm,
    addAlert,
    setProgress,
    resetProgress,
    requestConfirm,
  } = useUIStore()

  const { settings, save: saveSettings } = useSettingsStore()

  const [focusedSide, setFocusedSide] = useState<'active' | 'inactive'>('active')
  const [detailCollapsed, setDetailCollapsed] = useState(false)
  const [draggingUuid, setDraggingUuid] = useState<string | null>(null)
  const [scrollToActiveUuid, setScrollToActiveUuid] = useState<string | null>(null)
  const [scrollToInactiveUuid, setScrollToInactiveUuid] = useState<string | null>(null)
  const [visibleActiveMods, setVisibleActiveMods] = useState<ModData[]>(activeMods)
  const [visibleInactiveMods, setVisibleInactiveMods] = useState<ModData[]>(inactiveMods)

  const activeFilterRef = useRef<HTMLInputElement>(null)
  const inactiveFilterRef = useRef<HTMLInputElement>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const activeByUuid = useMemo(() => indexModsByUuid(activeMods), [activeMods])
  const inactiveByUuid = useMemo(() => indexModsByUuid(inactiveMods), [inactiveMods])

  const inspectedMod = useMemo(() => {
    if (focusedSide === 'active') {
      return findSelectedMod(activeByUuid, inactiveByUuid, selectedActiveMod, selectedInactiveMod)
    }
    return findSelectedMod(inactiveByUuid, activeByUuid, selectedInactiveMod, selectedActiveMod)
  }, [focusedSide, activeByUuid, inactiveByUuid, selectedActiveMod, selectedInactiveMod])

  // 检测已激活模组是否依赖脚本扩展器并提示
  useEffect(() => {
    const needsSe = activeMods.some((m) => m.osirisModStatus === 'SCRIPTS')
    if (!needsSe || (!settings.gameExecutablePath && !settings.gameDataPath)) return
    let cancelled = false
    getCachedScriptExtenderStatus({
      gameExecutablePath: settings.gameExecutablePath,
      gameDataPath: settings.gameDataPath || undefined,
      load: () =>
        settingsApi.checkScriptExtenderInstallation(
          settings.gameExecutablePath,
          settings.gameDataPath || undefined,
        ),
    })
      .then((status) => {
        if (!cancelled && !status.installed) {
          addAlert(
            'warning',
            '当前已激活依赖脚本扩展器 (Script Extender) 的模组，但游戏 bin 目录尚未检测到 DWrite.dll，可在设置中一键安装',
            9000,
          )
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [activeMods, settings.gameExecutablePath, settings.gameDataPath, addAlert])

  // 响应 Ctrl+K 命令面板的快速跳转定位
  useEffect(() => {
    return subscribeAppEvent('mainModView:jumpToMod', ({ uuid, side }) => {
      if (side === 'active') {
        if (activeFilter) setActiveFilter('')
        setFocusedSide('active')
        selectActiveMod(uuid)
        setScrollToActiveUuid(uuid)
      } else {
        if (inactiveFilter) setInactiveFilter('')
        setFocusedSide('inactive')
        selectInactiveMod(uuid)
        setScrollToInactiveUuid(uuid)
      }
      setDetailCollapsed(false)
    })
  }, [
    activeFilter,
    inactiveFilter,
    setActiveFilter,
    setInactiveFilter,
    selectActiveMod,
    selectInactiveMod,
  ])

  const handleSelectActive = useCallback(
    (uuid: string, event: MouseEvent) => {
      setFocusedSide('active')
      if (event.shiftKey && selectedActiveMod) {
        const list = visibleActiveMods.map((m) => m.uuid)
        const a = list.indexOf(selectedActiveMod)
        const b = list.indexOf(uuid)
        if (a !== -1 && b !== -1) {
          const [start, end] = a < b ? [a, b] : [b, a]
          setSelectedActiveMods(list.slice(start, end + 1), uuid)
          return
        }
      }
      if (event.ctrlKey || event.metaKey) {
        const exists = selectedActiveMods.includes(uuid)
        const next = exists
          ? selectedActiveMods.filter((id) => id !== uuid)
          : [...selectedActiveMods, uuid]
        setSelectedActiveMods(next, exists ? (next[0] ?? null) : uuid)
        return
      }
      selectActiveMod(uuid)
    },
    [selectedActiveMod, selectedActiveMods, visibleActiveMods, setSelectedActiveMods, selectActiveMod],
  )

  const handleSelectInactive = useCallback(
    (uuid: string, event: MouseEvent) => {
      setFocusedSide('inactive')
      if (event.shiftKey && selectedInactiveMod) {
        const list = visibleInactiveMods.map((m) => m.uuid)
        const a = list.indexOf(selectedInactiveMod)
        const b = list.indexOf(uuid)
        if (a !== -1 && b !== -1) {
          const [start, end] = a < b ? [a, b] : [b, a]
          setSelectedInactiveMods(list.slice(start, end + 1), uuid)
          return
        }
      }
      if (event.ctrlKey || event.metaKey) {
        const exists = selectedInactiveMods.includes(uuid)
        const next = exists
          ? selectedInactiveMods.filter((id) => id !== uuid)
          : [...selectedInactiveMods, uuid]
        setSelectedInactiveMods(next, exists ? (next[0] ?? null) : uuid)
        return
      }
      selectInactiveMod(uuid)
    },
    [
      selectedInactiveMod,
      selectedInactiveMods,
      visibleInactiveMods,
      setSelectedInactiveMods,
      selectInactiveMod,
    ],
  )

  const handleBatchActivate = useCallback(() => {
    const targets =
      selectedInactiveMods.length > 0
        ? selectedInactiveMods
        : selectedInactiveMod
          ? [selectedInactiveMod]
          : []
    if (targets.length === 0) return
    activateModsBatch(targets)
    setSelectedInactiveMods([], null)
    setSelectedActiveMods(targets, targets[0] ?? null)
    if (settings.shiftListFocusOnSwap) setFocusedSide('active')
  }, [
    selectedInactiveMods,
    selectedInactiveMod,
    activateModsBatch,
    setSelectedInactiveMods,
    setSelectedActiveMods,
    settings.shiftListFocusOnSwap,
  ])

  const handleBatchDeactivate = useCallback(() => {
    const targets =
      selectedActiveMods.length > 0
        ? selectedActiveMods
        : selectedActiveMod
          ? [selectedActiveMod]
          : []
    if (targets.length === 0) return
    deactivateModsBatch(targets)
    setSelectedActiveMods([], null)
    setSelectedInactiveMods(targets, targets[0] ?? null)
    if (settings.shiftListFocusOnSwap) setFocusedSide('inactive')
  }, [
    selectedActiveMods,
    selectedActiveMod,
    deactivateModsBatch,
    setSelectedActiveMods,
    setSelectedInactiveMods,
    settings.shiftListFocusOnSwap,
  ])

  const handleBulkExtract = useCallback(
    async (uuids: string[]) => {
      if (!settings.modsPath || uuids.length === 0) return
      const candidates = [
        ...selectModsByUuid(activeMods, uuids),
        ...selectModsByUuid(inactiveMods, uuids),
      ].filter((m) => m.fileName && !m.isEditorMod)
      if (candidates.length === 0) return

      const chosen = await open({
        directory: true,
        multiple: false,
        title: `选择 ${candidates.length} 个模组的批量解包目录`,
        defaultPath: settings.lastExtractOutputPath || settings.modsPath,
      })
      if (!chosen || typeof chosen !== 'string') return
      await saveSettings({ lastExtractOutputPath: chosen })

      let cancelled = false
      const sep = settings.modsPath.includes('/') && !settings.modsPath.includes('\\') ? '/' : '\\'
      setProgress({
        active: true,
        title: '批量解包 .pak 模组',
        message: `准备解包 ${candidates.length} 个文件...`,
        value: 0,
        canCancel: true,
        onCancel: () => {
          cancelled = true
        },
      })

      let done = 0
      try {
        for (const mod of candidates) {
          if (cancelled) {
            addAlert('info', `已取消剩余解包任务（已完成 ${done}/${candidates.length}）`)
            break
          }
          const pakPath =
            mod.filePath || `${settings.modsPath.replace(/[\\/]+$/, '')}${sep}${mod.fileName}`
          setProgress({
            message: `正在解包 (${done + 1}/${candidates.length}): ${mod.fileName}`,
            value: done / candidates.length,
          })
          await modApi.extractMod(pakPath, `${chosen}${sep}${mod.folder || mod.name}`, true)
          done += 1
        }
        if (!cancelled) {
          addAlert('success', `已成功批量解包 ${done} 个模组到 ${chosen}`)
        }
      } catch (err) {
        addAlert('error', `批量解包中断：${err instanceof Error ? err.message : String(err)}`)
      } finally {
        resetProgress()
      }
    },
    [
      settings.modsPath,
      settings.lastExtractOutputPath,
      activeMods,
      inactiveMods,
      saveSettings,
      setProgress,
      resetProgress,
      addAlert,
    ],
  )

  const handleOpenModFolder = useCallback(
    (mod: ModData) => {
      const sep = settings.modsPath.includes('/') && !settings.modsPath.includes('\\') ? '/' : '\\'
      const path =
        mod.filePath ||
        (settings.modsPath && mod.fileName
          ? `${settings.modsPath.replace(/[\\/]+$/, '')}${sep}${mod.fileName}`
          : '')
      if (path) {
        void settingsApi.revealFile(path).catch(() => addAlert('warning', '定位文件失败'))
      }
    },
    [settings.modsPath, addAlert],
  )

  const actionRef = useRef<(action: string) => void>(() => {})
  actionRef.current = (action: string) => {
    if (action === 'selectAllActive') {
      const ids = visibleActiveMods.map((m) => m.uuid)
      setSelectedActiveMods(ids, ids[0] ?? null)
      setFocusedSide('active')
    } else if (action === 'selectAllInactive') {
      const ids = visibleInactiveMods.map((m) => m.uuid)
      setSelectedInactiveMods(ids, ids[0] ?? null)
      setFocusedSide('inactive')
    } else if (action === 'activateSelected') {
      handleBatchActivate()
    } else if (action === 'deactivateSelected') {
      handleBatchDeactivate()
    } else if (action === 'deleteSelectedMods') {
      const uuids = focusedSide === 'active' ? selectedActiveMods : selectedInactiveMods
      const list = focusedSide === 'active' ? activeMods : inactiveMods
      const sep = settings.modsPath.includes('/') && !settings.modsPath.includes('\\') ? '/' : '\\'
      const targets = selectModsByUuid(list, uuids)
        .filter((m) => m.fileName && !m.isEditorMod)
        .map((m) => ({
          uuid: m.uuid,
          name: m.name,
          filePath:
            m.filePath || `${settings.modsPath.replace(/[\\/]+$/, '')}${sep}${m.fileName}`,
        }))
      if (targets.length > 0) openDeleteConfirm(targets)
    }
  }

  useEffect(() => {
    return subscribeAppEvent('mainModView:action', (detail) => {
      if (detail) actionRef.current(detail)
    })
  }, [])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return

      if (matchesKeybinding(e, settings, 'focusSearch')) {
        e.preventDefault()
        ;(focusedSide === 'active' ? activeFilterRef : inactiveFilterRef).current?.focus()
        return
      }
      if (matchesKeybinding(e, settings, 'swapSelected')) {
        e.preventDefault()
        if (focusedSide === 'active') handleBatchDeactivate()
        else handleBatchActivate()
        return
      }
      if (matchesKeybinding(e, settings, 'deleteSelected')) {
        e.preventDefault()
        handleBatchDeactivate()
        return
      }
      if (matchesKeybinding(e, settings, 'moveToTop') && selectedActiveMod) {
        e.preventDefault()
        moveToTop(selectedActiveMod)
        return
      }
      if (matchesKeybinding(e, settings, 'moveToBottom') && selectedActiveMod) {
        e.preventDefault()
        moveToBottom(selectedActiveMod)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        if (focusedSide === 'active') {
          const ids = visibleActiveMods.map((m) => m.uuid)
          setSelectedActiveMods(ids, ids[0] ?? null)
        } else {
          const ids = visibleInactiveMods.map((m) => m.uuid)
          setSelectedInactiveMods(ids, ids[0] ?? null)
        }
        return
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const delta = e.key === 'ArrowDown' ? 1 : -1
        if (focusedSide === 'active' && visibleActiveMods.length > 0) {
          e.preventDefault()
          const next = findAdjacentVisibleUuid(visibleActiveMods, activeMods, selectedActiveMod, delta)
          if (next) selectActiveMod(next)
        } else if (focusedSide === 'inactive' && visibleInactiveMods.length > 0) {
          e.preventDefault()
          const next = findAdjacentVisibleUuid(visibleInactiveMods, inactiveMods, selectedInactiveMod, delta)
          if (next) selectInactiveMod(next)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    settings,
    focusedSide,
    selectedActiveMod,
    selectedInactiveMod,
    visibleActiveMods,
    visibleInactiveMods,
    activeMods,
    inactiveMods,
    handleBatchActivate,
    handleBatchDeactivate,
    moveToTop,
    moveToBottom,
    setSelectedActiveMods,
    setSelectedInactiveMods,
    selectActiveMod,
    selectInactiveMod,
  ])

  function handleDragStart(event: DragStartEvent) {
    setDraggingUuid(String(event.active.id))
  }

  function handleDragEnd(event: DragEndEvent) {
    setDraggingUuid(null)
    const { active, over } = event
    if (!over) return
    const activeId = String(active.id)
    const overId = String(over.id)
    if (activeId === overId) return

    const isFromActive = activeByUuid.has(activeId)
    const isOverInactive = overId === INACTIVE_LIST_ID || inactiveByUuid.has(overId)
    const isOverActive = overId === ACTIVE_LIST_ID || activeByUuid.has(overId)

    if (isFromActive && isOverInactive) {
      const batch =
        selectedActiveMods.includes(activeId) && selectedActiveMods.length > 1
          ? selectedActiveMods
          : [activeId]
      deactivateModsBatch(batch)
      return
    }

    if (!isFromActive && isOverActive) {
      const batch =
        selectedInactiveMods.includes(activeId) && selectedInactiveMods.length > 1
          ? selectedInactiveMods
          : [activeId]
      activateModsBatch(batch)
      return
    }

    if (isFromActive && activeByUuid.has(overId)) {
      const oldIdx = activeMods.findIndex((m) => m.uuid === activeId)
      const newIdx = activeMods.findIndex((m) => m.uuid === overId)
      if (oldIdx !== -1 && newIdx !== -1) {
        reorderActiveMods(arrayMove(activeMods, oldIdx, newIdx))
      }
    }
  }

  const draggingMod = draggingUuid
    ? (activeByUuid.get(draggingUuid) ?? inactiveByUuid.get(draggingUuid) ?? null)
    : null
  const draggingBatchCount =
    draggingUuid && selectedActiveMods.includes(draggingUuid) && selectedActiveMods.length > 1
      ? selectedActiveMods.length
      : 1

  const shuttleControls = (
    <div className="flex flex-col items-center justify-center gap-1.5 px-1 py-1 shrink-0">
      <Button
        size="icon"
        variant="outline"
        title="全部激活"
        disabled={inactiveMods.length === 0}
        onClick={() => {
          void requestConfirm({
            title: '确认全部激活',
            message: `确定要将右侧全部 ${inactiveMods.length} 个未激活模组移入已激活模组顺序吗？`,
            confirmText: '全部激活',
          }).then((c) => c === 'confirm' && activateAll())
        }}
      >
        <ChevronsLeft className="size-3.5" />
      </Button>
      <Button
        size="icon"
        variant="secondary"
        title="激活选中模组 (←)"
        disabled={selectedInactiveMods.length === 0 && !selectedInactiveMod}
        onClick={handleBatchActivate}
      >
        <ChevronLeft className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="primary"
        title="智能一键排序 (551 社区规则 + 拓扑依赖)"
        disabled={activeMods.length <= 1}
        onClick={() => {
          const res = smartAutoSortActiveMods()
          addAlert(
            res.movedCount > 0 ? 'success' : 'info',
            res.movedCount > 0
              ? `智能一键排序完成：已优化 ${res.movedCount} 个模组位置`
              : '当前激活顺序已处于最佳状态',
          )
        }}
      >
        <Sparkles className="size-3.5" />
      </Button>
      <Button
        size="icon"
        variant="secondary"
        title="停用选中模组 (→)"
        disabled={selectedActiveMods.length === 0 && !selectedActiveMod}
        onClick={handleBatchDeactivate}
      >
        <ChevronRight className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="outline"
        title="全部停用"
        disabled={activeMods.length === 0}
        onClick={() => {
          void requestConfirm({
            title: '确认全部停用',
            message: `确定要清空当前全部 ${activeMods.length} 个已激活模组吗？（系统会自动创建内存顺序恢复点）`,
            confirmText: '全部停用',
            danger: true,
          }).then((c) => {
            if (c === 'confirm') {
              useModStore.getState().captureOrderSnapshot('执行全部停用前')
              deactivateAll()
            }
          })
        }}
      >
        <ChevronsRight className="size-3.5" />
      </Button>
    </div>
  )

  const dualPaneWorkspace = (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <ResizablePanelGroup orientation="horizontal" className="h-full min-h-0">
        {/* 左栏：已激活模组 */}
        <ResizablePanel defaultSize="50%" minSize="28%">
          <ModList
            listId={ACTIVE_LIST_ID}
            title="已激活模组"
            mods={activeMods}
            selectedUuid={selectedActiveMod}
            selectedUuids={selectedActiveMods}
            activeDraggingUuid={draggingUuid}
            scrollToUuid={scrollToActiveUuid}
            filter={activeFilter}
            sortable
            showOverrides
            disableInternalDnd
            filterInputRef={activeFilterRef}
            onFilterChange={setActiveFilter}
            onVisibleModsChange={setVisibleActiveMods}
            onSelect={handleSelectActive}
            onActivate={deactivateMod}
            onReorder={reorderActiveMods}
            onBulkExtract={handleBulkExtract}
            onOpenFolder={handleOpenModFolder}
          />
        </ResizablePanel>

        <ResizableHandle className="w-11 cursor-col-resize">
          {shuttleControls}
        </ResizableHandle>

        {/* 右栏：未激活模组 */}
        <ResizablePanel defaultSize="50%" minSize="28%">
          <ModList
            listId={INACTIVE_LIST_ID}
            title="未激活模组"
            mods={inactiveMods}
            selectedUuid={selectedInactiveMod}
            selectedUuids={selectedInactiveMods}
            activeDraggingUuid={draggingUuid}
            scrollToUuid={scrollToInactiveUuid}
            filter={inactiveFilter}
            filterInputRef={inactiveFilterRef}
            onFilterChange={setInactiveFilter}
            onVisibleModsChange={setVisibleInactiveMods}
            onSelect={handleSelectInactive}
            onActivate={activateMod}
            onBulkExtract={handleBulkExtract}
            onOpenFolder={handleOpenModFolder}
          />
        </ResizablePanel>
      </ResizablePanelGroup>

      <DragOverlay>
        {draggingMod && (
          <div className="flex items-center gap-2 rounded-lg border border-primary/50 bg-card/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow-2xl backdrop-blur-md">
            <GripVertical className="size-3.5 text-primary" />
            <span className="max-w-xs truncate">{draggingMod.name}</span>
            {draggingBatchCount > 1 && <Badge variant="primary">共 {draggingBatchCount} 项</Badge>}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 p-2.5 bg-background">
      {detailCollapsed ? (
        <>
          <div className="flex-1 min-h-0">{dualPaneWorkspace}</div>
          <div className="flex items-center justify-between rounded-lg border border-border/75 bg-card/85 px-3 py-1 shrink-0">
            <span className="text-[11px] font-semibold text-muted-foreground">
              模组详情与依赖检视器
              {inspectedMod ? ` · ${inspectedMod.name}` : ''}
            </span>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setDetailCollapsed(false)}
            >
              <ChevronUp className="size-3" /> 展开详情面板
            </Button>
          </div>
        </>
      ) : (
        <ResizablePanelGroup orientation="vertical" className="flex-1 min-h-0">
          <ResizablePanel defaultSize="72%" minSize="42%">
            {dualPaneWorkspace}
          </ResizablePanel>

          <ResizableHandle orientation="vertical" withHandle />

          <ResizablePanel defaultSize="28%" minSize="18%">
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex items-center justify-between px-1 pb-1 shrink-0">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  模组详情与依赖检视器
                  {inspectedMod ? ` · ${inspectedMod.name}` : ''}
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setDetailCollapsed(true)}
                >
                  <ChevronDown className="size-3" /> 收起详情面板
                </Button>
              </div>
              <div className="flex-1 min-h-0">
                <ModDetailPanel mod={inspectedMod} />
              </div>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      )}
    </div>
  )
}
