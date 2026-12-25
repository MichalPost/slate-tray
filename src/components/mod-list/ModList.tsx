import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  startTransition,
  type MouseEvent,
  type RefObject,
} from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual'
import { open } from '@tauri-apps/plugin-dialog'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpDown,
  ArrowUpToLine,
  Copy,
  FolderOpen,
  Layers,
  PackageOpen,
  Power,
  PowerOff,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ModItem } from './ModItem'
import { SortableModItem } from './SortableModItem'
import type { ModData } from '../../types'
import { useUIStore } from '../../stores/uiStore'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { modApi, settingsApi } from '../../api/tauri-api'
import {
  buildFilteredModSections,
  hasFilterToken,
  toggleFilterToken,
  type ModListSortDir,
  type ModListSortKey,
} from '../../lib/modFiltering'
import { cn } from '@/lib/utils'

const ROW_HEIGHT = 32
const VIRTUAL_OVERSCAN = 12

const QUICK_FILTERS = [
  { key: '@scripts', token: '@scripts true', label: 'SE脚本' },
  { key: '@force', token: '@force true', label: '覆盖模组' },
  { key: '@deps', token: '@deps true', label: '含前置依赖' },
  { key: '@editor', token: '@editor true', label: '编辑器工程' },
] as const

interface ColHeaderProps {
  label: string
  sortKey: ModListSortKey
  currentKey: ModListSortKey | null
  currentDir: ModListSortDir
  sortableHeader: boolean
  className?: string
  onSort: (key: ModListSortKey) => void
}

function ColHeader({
  label,
  sortKey,
  currentKey,
  currentDir,
  sortableHeader,
  className,
  onSort,
}: ColHeaderProps) {
  if (!sortableHeader) {
    return (
      <span className={cn('text-[11px] font-semibold text-muted-foreground', className)}>
        {label}
      </span>
    )
  }
  const active = currentKey === sortKey
  return (
    <Button
      variant="ghost"
      size="xs"
      onClick={() => onSort(sortKey)}
      className={cn(
        'h-5 gap-1 px-1 text-[11px] font-semibold hover:bg-transparent',
        active ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
        className,
      )}
    >
      <span>{label}</span>
      {active ? (
        currentDir === 'asc' ? (
          <ArrowUp className="size-3" />
        ) : (
          <ArrowDown className="size-3" />
        )
      ) : (
        <ArrowUpDown className="size-2.5 opacity-55" />
      )}
    </Button>
  )
}

export interface ModListProps {
  listId?: string
  title: string
  mods: ModData[]
  selectedUuid: string | null
  selectedUuids?: string[]
  activeDraggingUuid?: string | null
  scrollToUuid?: string | null
  onBulkExtract?: (uuids: string[]) => Promise<void> | void
  filter: string
  sortable?: boolean
  showOverrides?: boolean
  disableInternalDnd?: boolean
  filterInputRef?: RefObject<HTMLInputElement | null>
  onFilterChange: (value: string) => void
  onVisibleModsChange?: (mods: ModData[]) => void
  onSelect: (uuid: string, event: MouseEvent) => void
  onActivate: (uuid: string) => void
  onReorder?: (mods: ModData[]) => void
  onOpenFolder?: (mod: ModData) => void
}

export function ModList({
  listId = 'mod-list',
  title,
  mods,
  selectedUuid,
  selectedUuids = [],
  activeDraggingUuid = null,
  scrollToUuid = null,
  onBulkExtract,
  filter,
  sortable = false,
  showOverrides = false,
  disableInternalDnd = false,
  filterInputRef,
  onFilterChange,
  onVisibleModsChange,
  onSelect,
  onActivate,
  onReorder,
  onOpenFolder,
}: ModListProps) {
  const { openDeleteConfirm, addAlert, setProgress, resetProgress, showFileNames } = useUIStore()
  const {
    moveToTop,
    moveToBottom,
    activateModsBatch,
    deactivateModsBatch,
    toggleAllowOverrideInLoadOrder,
  } = useModStore()
  const { settings, save: saveSettings } = useSettingsStore()

  const [draftFilter, setDraftFilter] = useState(filter)
  const deferredFilter = useDeferredValue(draftFilter)
  const [sortKey, setSortKey] = useState<ModListSortKey | null>(sortable ? null : 'name')
  const [sortDir, setSortDir] = useState<ModListSortDir>('asc')
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; uuid: string } | null>(null)

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const { setNodeRef: setDroppableRef, isOver } = useDroppable({ id: listId })

  useEffect(() => {
    setDraftFilter(filter)
  }, [filter])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const selectedSet = useMemo(() => new Set(selectedUuids), [selectedUuids])
  const modByUuid = useMemo(() => new Map(mods.map((m) => [m.uuid, m])), [mods])

  const { filteredNormal, filteredOverrides, allFiltered, hiddenCount, isFuzzyFallback } = useMemo(
    () =>
      buildFilteredModSections({
        mods,
        filter: deferredFilter,
        showFileNames,
        showOverrides,
        sortable,
        sortKey,
        sortDir,
      }),
    [mods, deferredFilter, showFileNames, showOverrides, sortable, sortKey, sortDir],
  )

  useEffect(() => {
    onVisibleModsChange?.(allFiltered)
  }, [allFiltered, onVisibleModsChange])

  const sortableIds = useMemo(() => filteredNormal.map((m) => m.uuid), [filteredNormal])
  const activeDragIndex = useMemo(
    () => (activeDraggingUuid ? filteredNormal.findIndex((m) => m.uuid === activeDraggingUuid) : -1),
    [activeDraggingUuid, filteredNormal],
  )

  // @tanstack/react-virtual 虚拟滚动引擎 + @dnd-kit 活跃拖拽项常驻挂载提取器
  const rowVirtualizer = useVirtualizer({
    count: filteredNormal.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: VIRTUAL_OVERSCAN,
    rangeExtractor: useCallback(
      (range: Range) => {
        const next = new Set(defaultRangeExtractor(range))
        if (activeDragIndex >= 0 && activeDragIndex < filteredNormal.length) {
          next.add(activeDragIndex)
        }
        return Array.from(next).sort((a, b) => a - b)
      },
      [activeDragIndex, filteredNormal.length],
    ),
  })

  // 响应 Ctrl+K 命令面板定位请求，精准平滑滚动至目标模组
  useEffect(() => {
    if (!scrollToUuid) return
    const idx = filteredNormal.findIndex((m) => m.uuid === scrollToUuid)
    if (idx !== -1) {
      rowVirtualizer.scrollToIndex(idx, { align: 'center' })
    }
  }, [scrollToUuid, filteredNormal, rowVirtualizer])

  const handleSortClick = useCallback(
    (key: ModListSortKey) => {
      if (sortKey === key) {
        setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
      } else {
        setSortKey(key)
        setSortDir('asc')
      }
    },
    [sortKey],
  )

  const handleFilterInput = useCallback(
    (nextValue: string) => {
      setDraftFilter(nextValue)
      startTransition(() => {
        onFilterChange(nextValue)
      })
    },
    [onFilterChange],
  )

  const activeQuickFilterValues = useMemo(
    () =>
      QUICK_FILTERS.filter((qf) => hasFilterToken(draftFilter, qf.key)).map((qf) => qf.key),
    [draftFilter],
  )

  const handleQuickFilterGroupChange = useCallback(
    (nextKeys: string[]) => {
      const nextSet = new Set(nextKeys)
      let updated = draftFilter
      for (const qf of QUICK_FILTERS) {
        const hasNow = hasFilterToken(updated, qf.key)
        const shouldHave = nextSet.has(qf.key)
        if (hasNow !== shouldHave) {
          updated = toggleFilterToken(updated, qf.token)
        }
      }
      handleFilterInput(updated)
    },
    [draftFilter, handleFilterInput],
  )

  const handleInternalDragEnd = useCallback(
    (event: DragEndEvent) => {
      if (!onReorder) return
      const { active, over } = event
      if (!over || active.id === over.id) return
      const activeUuid = String(active.id)
      const overUuid = String(over.id)
      const oldIdx = mods.findIndex((m) => m.uuid === activeUuid)
      const newIdx = mods.findIndex((m) => m.uuid === overUuid)
      if (oldIdx === -1 || newIdx === -1) return
      onReorder(arrayMove(mods, oldIdx, newIdx))
    },
    [mods, onReorder],
  )

  const handleItemContextMenu = useCallback((uuid: string, event: MouseEvent) => {
    setCtxMenu({ x: event.clientX, y: event.clientY, uuid })
  }, [])

  const handleExtractSingle = useCallback(
    async (mod: ModData) => {
      if (!mod.fileName || !settings.modsPath) return
      const chosen = await open({
        directory: true,
        multiple: false,
        title: `选择「${mod.name}」解包输出目录`,
        defaultPath: settings.lastExtractOutputPath || settings.modsPath,
      })
      if (!chosen || typeof chosen !== 'string') return
      await saveSettings({ lastExtractOutputPath: chosen })
      const sep = settings.modsPath.includes('/') && !settings.modsPath.includes('\\') ? '/' : '\\'
      const pakPath =
        mod.filePath || `${settings.modsPath.replace(/[\\/]+$/, '')}${sep}${mod.fileName}`
      setProgress({
        active: true,
        title: '正在解包 .pak 文件',
        message: mod.fileName,
        value: 0.45,
        canCancel: false,
      })
      try {
        await modApi.extractMod(pakPath, chosen, true)
        addAlert('success', `已将「${mod.name}」解包至 ${chosen}`)
      } catch (err) {
        addAlert('error', `解包失败：${err instanceof Error ? err.message : String(err)}`)
      } finally {
        resetProgress()
      }
    },
    [
      settings.modsPath,
      settings.lastExtractOutputPath,
      saveSettings,
      setProgress,
      resetProgress,
      addAlert,
    ],
  )

  const targetContextMod = ctxMenu ? (modByUuid.get(ctxMenu.uuid) ?? null) : null
  const contextBatchTargets = useMemo(() => {
    if (!targetContextMod) return []
    return selectedSet.has(targetContextMod.uuid) && selectedUuids.length > 1
      ? selectedUuids
      : [targetContextMod.uuid]
  }, [targetContextMod, selectedSet, selectedUuids])
  const isContextBatch = contextBatchTargets.length > 1
  const sep = settings.modsPath.includes('/') && !settings.modsPath.includes('\\') ? '/' : '\\'

  const virtualItems = rowVirtualizer.getVirtualItems()

  const normalRowsContent = (
    <div
      style={{
        height: `${rowVirtualizer.getTotalSize()}px`,
        width: '100%',
        position: 'relative',
      }}
    >
      {virtualItems.map((virtualRow) => {
        const mod = filteredNormal[virtualRow.index]
        if (!mod) return null
        const meta = settings.modUserMeta?.[mod.uuid.trim().toLowerCase()]
        return (
          <div
            key={mod.uuid}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: `${virtualRow.size}px`,
              transform: `translateY(${virtualRow.start}px)`,
            }}
          >
            {sortable ? (
              <SortableModItem
                mod={mod}
                index={virtualRow.index}
                isSelected={selectedUuid === mod.uuid}
                isMultiSelected={selectedSet.has(mod.uuid)}
                showFileName={showFileNames}
                userMeta={meta}
                onSelect={onSelect}
                onActivate={onActivate}
                onOpenContextMenu={handleItemContextMenu}
              />
            ) : (
              <ModItem
                mod={mod}
                isSelected={selectedUuid === mod.uuid}
                isMultiSelected={selectedSet.has(mod.uuid)}
                showFileName={showFileNames}
                userMeta={meta}
                onSelect={onSelect}
                onActivate={onActivate}
                onOpenContextMenu={handleItemContextMenu}
              />
            )}
          </div>
        )
      })}
    </div>
  )

  const listInner = sortable ? (
    <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
      {normalRowsContent}
    </SortableContext>
  ) : (
    normalRowsContent
  )

  return (
    <div
      ref={setDroppableRef}
      className={cn(
        'flex h-full min-h-0 flex-col rounded-xl border bg-card/90 shadow-xs transition-colors overflow-hidden',
        isOver ? 'border-primary ring-2 ring-primary/25' : 'border-border/85',
      )}
    >
      {/* 顶部标题栏 + 统计徽标 */}
      <div className="flex items-center justify-between gap-2 border-b border-border/75 bg-muted/35 px-3 py-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-xs font-semibold tracking-tight text-foreground truncate">{title}</h2>
          <Badge variant={sortable ? 'primary' : 'default'} className="tabular-nums">
            {allFiltered.length}
            {hiddenCount > 0 ? ` / ${mods.length}` : ''}
          </Badge>
          {showOverrides && filteredOverrides.length > 0 && (
            <Badge variant="warning" className="tabular-nums">
              覆盖模组 {filteredOverrides.length}
            </Badge>
          )}
          {isFuzzyFallback && (
            <Badge variant="info" className="gap-1">
              <Sparkles className="size-2.5" /> 智能模糊匹配
            </Badge>
          )}
        </div>
        {selectedUuids.length > 1 && (
          <Badge variant="info" className="tabular-nums">
            已选 {selectedUuids.length}
          </Badge>
        )}
      </div>

      {/* 搜索框 + ToggleGroup 快捷语法筛选芯片 */}
      <div className="flex flex-col gap-1.5 border-b border-border/70 bg-background/45 px-2.5 py-2 shrink-0">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 z-10 size-3.5 text-muted-foreground" />
          <Input
            ref={filterInputRef}
            type="text"
            value={draftFilter}
            onChange={(e) => handleFilterInput(e.target.value)}
            placeholder="搜索名称、作者、UUID (支持拼写容错模糊搜索)..."
            className="h-7 pr-7 pl-8 text-xs"
          />
          {draftFilter && (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="清空筛选"
              onClick={() => handleFilterInput('')}
              className="absolute right-1.5 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" />
            </Button>
          )}
        </div>

        <ToggleGroup
          type="multiple"
          value={activeQuickFilterValues}
          onValueChange={handleQuickFilterGroupChange}
          className="flex-wrap justify-start"
        >
          {QUICK_FILTERS.map((qf) => (
            <ToggleGroupItem key={qf.key} value={qf.key} size="xs">
              {qf.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {/* 列头 */}
      <div className="flex h-7 items-center gap-2 border-b border-border/75 bg-muted/45 px-2.5 shrink-0 select-none">
        {sortable && <span className="w-5 shrink-0" />}
        {sortable && (
          <span className="w-8 shrink-0 text-right font-mono text-[10px] font-semibold text-muted-foreground">
            #
          </span>
        )}
        <div className="min-w-0 flex-1">
          <ColHeader
            label={showFileNames ? 'PAK 文件名' : '模组名称'}
            sortKey="name"
            currentKey={sortKey}
            currentDir={sortDir}
            sortableHeader={!sortable}
            onSort={handleSortClick}
          />
        </div>
        <div className="w-24 shrink-0 text-right">
          <ColHeader
            label="版本"
            sortKey="version"
            currentKey={sortKey}
            currentDir={sortDir}
            sortableHeader={!sortable}
            className="justify-end"
            onSort={handleSortClick}
          />
        </div>
        <div className="hidden sm:flex w-28 shrink-0 justify-end">
          <ColHeader
            label="作者"
            sortKey="author"
            currentKey={sortKey}
            currentDir={sortDir}
            sortableHeader={!sortable}
            className="justify-end"
            onSort={handleSortClick}
          />
        </div>
      </div>

      {/* TanStack Virtual 虚拟化滚动列表主体 */}
      <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-y-auto">
        {allFiltered.length === 0 ? (
          <div className="flex h-full min-h-[9rem] flex-col items-center justify-center gap-1.5 px-4 text-center">
            <span className="text-xs font-medium text-muted-foreground">
              {mods.length === 0
                ? sortable
                  ? '暂无已激活模组，可从右侧双击或拖拽模组到此处激活'
                  : '未激活模组列表为空'
                : '没有匹配当前筛选条件的模组'}
            </span>
            {draftFilter && (
              <Button
                variant="link"
                size="xs"
                onClick={() => handleFilterInput('')}
              >
                清除搜索筛选条件
              </Button>
            )}
          </div>
        ) : sortable && !disableInternalDnd ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleInternalDragEnd}
          >
            {listInner}
          </DndContext>
        ) : (
          listInner
        )}

        {/* 覆盖模组独立分组区 */}
        {showOverrides && filteredOverrides.length > 0 && (
          <div className="border-t-2 border-warning/30 bg-warning/4">
            <div className="flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold text-warning bg-warning/10 border-b border-warning/20">
              <span className="flex items-center gap-1.5">
                <Layers className="size-3.5" /> 覆盖模组 (强制优先生效，不占常规顺序槽位)
              </span>
              <span className="font-mono tabular-nums">{filteredOverrides.length}</span>
            </div>
            {filteredOverrides.map((mod) => (
              <ModItem
                key={mod.uuid}
                mod={mod}
                isSelected={selectedUuid === mod.uuid}
                isMultiSelected={selectedSet.has(mod.uuid)}
                showFileName={showFileNames}
                userMeta={settings.modUserMeta?.[mod.uuid.trim().toLowerCase()]}
                onSelect={onSelect}
                onActivate={onActivate}
                onOpenContextMenu={handleItemContextMenu}
              />
            ))}
          </div>
        )}
      </div>

      {/* Radix DropdownMenu 虚拟坐标右键上下文菜单 (Radix 原生弹出层) */}
      <DropdownMenu open={Boolean(ctxMenu && targetContextMod)} onOpenChange={(o) => !o && setCtxMenu(null)}>
        <DropdownMenuTrigger asChild>
          <span
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: ctxMenu?.x ?? 0,
              top: ctxMenu?.y ?? 0,
              width: 1,
              height: 1,
              pointerEvents: 'none',
            }}
          />
        </DropdownMenuTrigger>
        {targetContextMod && (
          <DropdownMenuContent align="start" sideOffset={2} className="min-w-56">
            <DropdownMenuItem
              onClick={() => {
                if (isContextBatch) {
                  if (sortable) deactivateModsBatch(contextBatchTargets)
                  else activateModsBatch(contextBatchTargets)
                } else {
                  onActivate(targetContextMod.uuid)
                }
              }}
            >
              {sortable ? <PowerOff /> : <Power />}
              <span>
                {sortable
                  ? isContextBatch
                    ? `停用选中的 ${contextBatchTargets.length} 个模组`
                    : '停用此模组'
                  : isContextBatch
                    ? `激活选中的 ${contextBatchTargets.length} 个模组`
                    : '激活此模组'}
              </span>
            </DropdownMenuItem>

            {sortable && (
              <>
                <DropdownMenuItem onClick={() => moveToTop(targetContextMod.uuid)}>
                  <ArrowUpToLine />
                  <span>移至加载顺序顶部</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => moveToBottom(targetContextMod.uuid)}>
                  <ArrowDownToLine />
                  <span>移至加载顺序底部</span>
                </DropdownMenuItem>
              </>
            )}

            {targetContextMod.modType !== 'File Override' && (
              <DropdownMenuItem
                onClick={() => {
                  toggleAllowOverrideInLoadOrder(targetContextMod.uuid)
                  addAlert(
                    'info',
                    targetContextMod.isForceLoaded
                      ? `已允许「${targetContextMod.name}」参与常规加载顺序编排`
                      : `已将「${targetContextMod.name}」标记为覆盖模组`,
                  )
                }}
              >
                <Layers />
                <span>
                  {targetContextMod.isForceLoaded
                    ? '允许进入常规加载顺序 (解除覆盖锁定)'
                    : '标记为覆盖模组 (不写入常规顺序)'}
                </span>
              </DropdownMenuItem>
            )}

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onClick={() => {
                const text = contextBatchTargets.join('\n')
                void writeText(text)
                  .then(() => addAlert('success', `已复制 ${contextBatchTargets.length} 个 UUID`))
                  .catch(() => addAlert('warning', '复制 UUID 失败'))
              }}
            >
              <Copy />
              <span>
                {isContextBatch ? `复制 ${contextBatchTargets.length} 个模组 UUID` : '复制 UUID'}
              </span>
            </DropdownMenuItem>

            <DropdownMenuItem
              disabled={!targetContextMod.fileName && !targetContextMod.filePath}
              onClick={() => {
                if (onOpenFolder) {
                  onOpenFolder(targetContextMod)
                  return
                }
                const path =
                  targetContextMod.filePath ||
                  (settings.modsPath && targetContextMod.fileName
                    ? `${settings.modsPath.replace(/[\\/]+$/, '')}${sep}${targetContextMod.fileName}`
                    : '')
                if (path) {
                  void settingsApi.revealFile(path).catch(() => addAlert('warning', '定位模组文件失败'))
                }
              }}
            >
              <FolderOpen />
              <span>在资源管理器中定位文件</span>
            </DropdownMenuItem>

            <DropdownMenuItem
              disabled={!targetContextMod.fileName || Boolean(targetContextMod.isEditorMod)}
              onClick={() => {
                if (isContextBatch && onBulkExtract) {
                  void onBulkExtract(contextBatchTargets)
                } else {
                  void handleExtractSingle(targetContextMod)
                }
              }}
            >
              <PackageOpen />
              <span>
                {isContextBatch
                  ? `批量解包选中模组 (${contextBatchTargets.length})`
                  : '解包 .pak 到文件夹...'}
              </span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              variant="destructive"
              disabled={Boolean(targetContextMod.isEditorMod) || !settings.modsPath}
              onClick={() => {
                const deletable = contextBatchTargets
                  .map((u) => modByUuid.get(u))
                  .filter((m): m is ModData => Boolean(m && m.fileName && !m.isEditorMod))
                  .map((m) => ({
                    uuid: m.uuid,
                    name: m.name,
                    filePath:
                      m.filePath ||
                      `${settings.modsPath.replace(/[\\/]+$/, '')}${sep}${m.fileName}`,
                  }))
                if (deletable.length > 0) openDeleteConfirm(deletable)
              }}
            >
              <Trash2 />
              <span>
                {isContextBatch
                  ? `从磁盘永久删除 (${contextBatchTargets.length})`
                  : '从磁盘永久删除 .pak...'}
              </span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        )}
      </DropdownMenu>
    </div>
  )
}
