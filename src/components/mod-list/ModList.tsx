import { startTransition, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { SortableModItem } from './SortableModItem'
import { ModItem } from './ModItem'
import { ContextMenu } from '../common/ContextMenu'
import type { ContextMenuEntry } from '../common/ContextMenu'
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Copy,
  FolderOpen,
  Trash2,
  Archive,
} from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { open } from '@tauri-apps/plugin-dialog'
import { useUIStore } from '../../stores/uiStore'
import { useModStore } from '../../stores/modStore'
import { modApi, settingsApi } from '../../api/tauri-api'
import { useSettingsStore } from '../../stores/settingsStore'
import type { ModData } from '../../types'
import {
  buildFilteredModSections,
  hasFilterToken,
  toggleFilterToken,
  type ModListSortDir,
  type ModListSortKey,
} from '../../lib/modFiltering'

interface Props {
  title: string
  mods: ModData[]
  selectedUuid: string | null
  selectedUuids?: string[]
  onBulkExtract?: (mods: ModData[]) => void
  filter: string
  sortable?: boolean
  showOverrides?: boolean
  filterInputRef?: React.RefObject<HTMLInputElement | null>
  onFilterChange: (v: string) => void
  onVisibleModsChange?: (mods: ModData[]) => void
  onSelect: (uuid: string, event: React.MouseEvent, visibleMods: ModData[]) => void
  onActivate: (uuid: string) => void
  onReorder?: (mods: ModData[]) => void
  onOpenFolder?: (mod: ModData) => void
}

export function ModList({
  title,
  mods,
  selectedUuid,
  selectedUuids = [],
  onBulkExtract,
  filter,
  sortable,
  showOverrides,
  filterInputRef,
  onFilterChange,
  onVisibleModsChange,
  onSelect,
  onActivate,
  onReorder,
}: Props) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [sortKey, setSortKey] = useState<ModListSortKey>(null)
  const [sortDir, setSortDir] = useState<ModListSortDir>('asc')
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; mod: ModData } | null>(null)
  const [draftFilter, setDraftFilter] = useState(filter)
  const deferredFilter = useDeferredValue(filter)
  const selectedUuidSet = useMemo(() => new Set(selectedUuids), [selectedUuids])

  const { openDeleteConfirm, addAlert, setProgress, resetProgress, showFileNames, requestConfirm } =
    useUIStore()
  const { moveToTop, moveToBottom } = useModStore()
  const { settings } = useSettingsStore()

  const quickFilters = [
    { label: '项目模组', token: '@editor true', active: hasFilterToken(draftFilter, '@editor') },
    { label: '强制加载', token: '@force true', active: hasFilterToken(draftFilter, '@force') },
    { label: '有依赖', token: '@deps true', active: hasFilterToken(draftFilter, '@deps') },
    { label: '脚本模组', token: '@scripts true', active: hasFilterToken(draftFilter, '@scripts') },
  ]

  useEffect(() => {
    setDraftFilter(filter)
  }, [filter])

  function handleSortClick(key: ModListSortKey) {
    if (sortable) return
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  function toggleQuickFilter(token: string) {
    const next = toggleFilterToken(draftFilter, token)
    setDraftFilter(next)
    startTransition(() => onFilterChange(next))
  }

  function handleDragEnd(event: any) {
    const { active, over } = event
    if (over && active.id !== over.id) {
      const oldIdx = mods.findIndex((m) => m.uuid === active.id)
      const newIdx = mods.findIndex((m) => m.uuid === over.id)
      onReorder?.(arrayMove(mods, oldIdx, newIdx))
    }
  }

  const handleContextMenu = useCallback((e: React.MouseEvent, mod: ModData) => {
    e.preventDefault()
    setCtxMenu({ x: e.clientX, y: e.clientY, mod })
  }, [])

  async function handleExtractMod(mod: ModData) {
    const extractErrorMessage = (value: unknown) => String(value ?? '')
    try {
      const outputDir = await open({ directory: true, title: '选择解压目录' })
      if (!outputDir || !settings.modsPath) return
      const pakPath = `${settings.modsPath}\\${mod.fileName}`
      setProgress({
        active: true,
        title: '解压模组',
        message: mod.name,
        value: 0.3,
        canCancel: false,
      })
      try {
        await modApi.extractMod(pakPath, outputDir as string)
      } catch (e) {
        const message = extractErrorMessage(e)
        if (!message.includes('不为空') && !message.includes('already exists')) {
          throw e
        }
        const choice = await requestConfirm({
          title: '解压目录不为空',
          message: '继续会覆盖同名文件。是否继续？',
          confirmText: '覆盖',
          cancelText: '取消',
        })
        if (choice !== 'confirm') throw e
        await modApi.extractMod(pakPath, outputDir as string, true)
      }
      resetProgress()
      addAlert('success', `已解压：${mod.name}`)
    } catch (e: any) {
      resetProgress()
      addAlert('error', `解压失败：${e}`)
    }
  }

  function buildContextMenuItems(mod: ModData): ContextMenuEntry[] {
    const pakPath = settings.modsPath ? `${settings.modsPath}\\${mod.fileName}` : ''
    const selectedMods = mods.filter((item) => selectedUuidSet.has(item.uuid))
    const canBulkExtract = onBulkExtract && selectedMods.length > 1
    const sourceMenuItems: ContextMenuEntry[] = [
      ...(mod.workshopId
        ? [
            {
              label: '打开 Steam Workshop 页面',
              onClick: () =>
                settingsApi.openUrl(
                  `https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`,
                ),
            },
          ]
        : []),
      ...(mod.nexusModId
        ? [
            {
              label: '打开 Nexus Mods 页面',
              onClick: () =>
                settingsApi.openUrl(
                  `https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId}`,
                ),
            },
          ]
        : []),
    ]
    return [
      { label: mod.isActive ? '停用模组' : '激活模组', onClick: () => onActivate(mod.uuid) },
      { separator: true as const },
      ...(canBulkExtract
        ? [
            {
              label: `批量解压选中模组 (${selectedMods.length})`,
              icon: <Archive size={12} />,
              onClick: () => onBulkExtract?.(selectedMods),
            },
            { separator: true as const },
          ]
        : []),
      ...(sortable
        ? [
            { label: '移到顶部', onClick: () => moveToTop(mod.uuid) },
            { label: '移到底部', onClick: () => moveToBottom(mod.uuid) },
            { separator: true as const },
          ]
        : []),
      {
        label: '复制 UUID',
        icon: <Copy size={12} />,
        onClick: () => writeText(mod.uuid).catch(() => {}),
      },
      {
        label: '复制模组名',
        icon: <Copy size={12} />,
        onClick: () => writeText(mod.name).catch(() => {}),
      },
      {
        label: '复制 FolderName',
        icon: <Copy size={12} />,
        onClick: () => writeText(mod.folder).catch(() => {}),
        disabled: !mod.folder,
      },
      { separator: true as const },
      {
        label: '在 Explorer 中显示文件',
        icon: <FolderOpen size={12} />,
        onClick: () => pakPath && settingsApi.revealFile(pakPath),
        disabled: !pakPath || !mod.fileName,
      },
      {
        label: '打开模组文件夹',
        icon: <FolderOpen size={12} />,
        onClick: () => settings.modsPath && settingsApi.openFolder(settings.modsPath),
        disabled: !settings.modsPath,
      },
      ...(sourceMenuItems.length > 0 ? [{ separator: true as const }, ...sourceMenuItems] : []),
      { separator: true as const },
      {
        label: '解压模组到...',
        icon: <Archive size={12} />,
        onClick: () => handleExtractMod(mod),
        disabled: !mod.fileName,
      },
      {
        label: '删除模组文件...',
        icon: <Trash2 size={12} />,
        onClick: () =>
          pakPath && openDeleteConfirm({ uuid: mod.uuid, name: mod.name, filePath: pakPath }),
        disabled: !pakPath || !mod.fileName,
        danger: true,
      },
    ]
  }

  const SortIcon = ({ k }: { k: ModListSortKey }) => {
    if (sortKey !== k) return <ArrowUpDown size={10} className="text-text-faint" />
    return sortDir === 'asc' ? (
      <ArrowUp size={10} className="text-accent" />
    ) : (
      <ArrowDown size={10} className="text-accent" />
    )
  }

  const ColHeader = ({
    label,
    k,
    className,
  }: {
    label: string
    k: ModListSortKey
    className?: string
  }) => (
    <button
      onClick={() => handleSortClick(k)}
      disabled={sortable}
      className={`flex items-center gap-0.5 transition-colors ${sortable ? 'cursor-default' : 'hover:text-text'} ${className ?? ''}`}
      title={sortable ? '已激活列表按加载顺序显示' : undefined}
    >
      {label} {!sortable && <SortIcon k={k} />}
    </button>
  )

  const { filteredNormal, filteredOverrides, allFiltered, hiddenCount } = useMemo(
    () =>
      buildFilteredModSections({
        mods,
        filter: deferredFilter,
        showFileNames,
        sortable,
        sortKey,
        sortDir,
      }),
    [mods, deferredFilter, showFileNames, sortable, sortKey, sortDir],
  )
  const totalCount = mods.length

  const handleItemSelect = useCallback(
    (uuid: string, event: React.MouseEvent) => {
      onSelect(uuid, event, allFiltered)
    },
    [onSelect, allFiltered],
  )

  const handleItemActivate = useCallback(
    (uuid: string) => {
      onActivate(uuid)
    },
    [onActivate],
  )

  const handleItemContextMenu = useCallback(
    (uuid: string, event: React.MouseEvent) => {
      const mod = mods.find((item) => item.uuid === uuid)
      if (!mod) return
      handleContextMenu(event, mod)
    },
    [mods, handleContextMenu],
  )

  useEffect(() => {
    onVisibleModsChange?.(allFiltered)
  }, [allFiltered, onVisibleModsChange])

  return (
    <div className="flex flex-col h-full bg-surface rounded-lg border border-border-subtle">
      {/* 标题栏 */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
        <span className="text-sm font-medium text-text">{title}</span>
        <span className="text-xs text-text-faint">
          {totalCount} 个
          {hiddenCount > 0 && <span className="text-accent ml-1">({hiddenCount} 隐藏)</span>}
        </span>
      </div>

      {/* 搜索栏 */}
      <div className="px-2 py-1.5 border-b border-border-subtle">
        <div className="relative">
          <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-faint" />
          <input
            ref={filterInputRef}
            id={`mod-filter-${title}`}
            name={`mod-filter-${title}`}
            aria-label={`${title}搜索`}
            value={draftFilter}
            onChange={(e) => {
              const next = e.target.value
              setDraftFilter(next)
              startTransition(() => onFilterChange(next))
            }}
            placeholder="搜索，或用 @author / @tag / @uuid ..."
            className="w-full bg-bg-subtle border border-border rounded pl-6 pr-2 py-1 text-xs text-text placeholder-text-faint focus:outline-none focus:border-accent"
          />
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {quickFilters.map((chip) => (
            <button
              key={chip.token}
              type="button"
              onClick={() => toggleQuickFilter(chip.token)}
              className={`rounded-full border px-2 py-0.5 text-[11px] transition-colors ${
                chip.active
                  ? 'border-accent/40 bg-accent/15 text-accent'
                  : 'border-border bg-bg-subtle text-text-muted hover:border-accent/30 hover:text-text'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* 列头 */}
      <div className="flex items-center gap-1 px-2 py-1 border-b border-border-subtle text-xs text-text-faint bg-bg-subtle">
        {sortable && <span className="w-3 shrink-0" />}
        <span className="w-6 text-right shrink-0">#</span>
        <div className="flex-1 min-w-0">
          <ColHeader label={showFileNames ? '文件名' : '名称'} k="name" />
        </div>
        <ColHeader
          label="版本"
          k="version"
          className="w-16 text-right justify-end shrink-0 hidden sm:flex"
        />
        <ColHeader label="作者" k="author" className="w-24 shrink-0 hidden lg:flex" />
        <ColHeader
          label="更新时间"
          k="lastUpdated"
          className="w-24 text-right justify-end shrink-0 hidden md:flex"
        />
      </div>

      {/* 列表内容 */}
      <div className="flex-1 overflow-y-auto p-1 space-y-0.5">
        {sortable ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={filteredNormal.map((m) => m.uuid)}
              strategy={verticalListSortingStrategy}
            >
              {filteredNormal.map((mod, i) => (
                <SortableModItem
                  key={mod.uuid}
                  mod={mod}
                  index={i}
                  isSelected={selectedUuid === mod.uuid}
                  isMultiSelected={selectedUuidSet.has(mod.uuid)}
                  showFileName={showFileNames}
                  onSelect={handleItemSelect}
                  onActivate={handleItemActivate}
                  onOpenContextMenu={handleItemContextMenu}
                />
              ))}
            </SortableContext>
          </DndContext>
        ) : (
          filteredNormal.map((mod, i) => (
            <ModItem
              key={mod.uuid}
              mod={mod}
              index={i}
              isSelected={selectedUuid === mod.uuid}
              isMultiSelected={selectedUuidSet.has(mod.uuid)}
              showFileName={showFileNames}
              onSelect={handleItemSelect}
              onActivate={handleItemActivate}
              onOpenContextMenu={handleItemContextMenu}
            />
          ))
        )}

        {showOverrides && (
          <>
            <div className="relative flex items-center my-1 mx-1">
              <div className="flex-1 h-px bg-border" />
              <div className="px-4 py-0.5 bg-surface-2 border border-border rounded-sm mx-1">
                <span className="text-xs text-text-muted tracking-widest select-none">
                  Overrides
                </span>
              </div>
              <div className="flex-1 h-px bg-border" />
            </div>
            {filteredOverrides.length > 0 ? (
              filteredOverrides.map((mod, i) => (
                <ModItem
                  key={mod.uuid}
                  mod={mod}
                  index={filteredNormal.length + i}
                  isSelected={selectedUuid === mod.uuid}
                  isMultiSelected={selectedUuidSet.has(mod.uuid)}
                  showFileName={showFileNames}
                  onSelect={handleItemSelect}
                  onActivate={handleItemActivate}
                  onOpenContextMenu={handleItemContextMenu}
                />
              ))
            ) : (
              <div className="px-3 py-3 text-xs text-text-faint">当前没有识别到 Overrides。</div>
            )}
          </>
        )}

        {allFiltered.length === 0 && (
          <div className="text-center text-text-faint text-sm py-8">
            {filter ? '没有匹配的模组' : '暂无模组'}
          </div>
        )}
      </div>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={buildContextMenuItems(ctxMenu.mod)}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  )
}
