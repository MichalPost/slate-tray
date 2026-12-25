import { useEffect, useCallback, useRef, useState } from 'react'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { ModList } from '../mod-list/ModList'
import { ModDetailPanel } from '../mod-list/ModDetailPanel'
import { Button } from '../common'
import {
  ChevronRight,
  ChevronLeft,
  ChevronsRight,
  ChevronsLeft,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react'
import { modApi, settingsApi } from '../../api/tauri-api'
import type { ModData } from '../../types'
import { matchesKeybinding } from '../../config/keybindings'
import {
  findAdjacentVisibleUuid,
  findSelectedMod,
  indexModsByUuid,
  selectModsByUuid,
} from '../../lib/mainModSelection'
import { getCachedScriptExtenderStatus } from '../../lib/scriptExtenderStatusCache'
import { open } from '@tauri-apps/plugin-dialog'

// 详情面板：宽窗口时固定显示，窄窗口时可折叠
function DetailPanel({ mod }: { mod: ModData | null }) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div
      className={`shrink-0 flex flex-col bg-surface rounded-lg border border-border-subtle transition-all duration-200 ${collapsed ? 'w-8' : 'w-56 xl:w-64'}`}
    >
      <div className="flex items-center justify-between px-2 py-2 border-b border-border-subtle shrink-0">
        {!collapsed && <span className="text-sm font-medium text-text truncate">模组详情</span>}
        <button
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? '展开详情' : '折叠详情'}
          className="p-0.5 rounded text-text-faint hover:text-text hover:bg-surface-2 transition-colors shrink-0 ml-auto"
        >
          {collapsed ? <PanelRightOpen size={13} /> : <PanelRightClose size={13} />}
        </button>
      </div>
      {!collapsed && <ModDetailPanel mod={mod} />}
    </div>
  )
}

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
    reorderActiveMods,
    activateAll,
    deactivateAll,
    moveToTop,
    moveToBottom,
    adventureMods,
    selectedAdventureModUuid,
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

  // refs for filter inputs (Ctrl+F focus)
  const activeFilterRef = useRef<HTMLInputElement>(null)
  const inactiveFilterRef = useRef<HTMLInputElement>(null)
  // track which panel has logical focus
  const focusedPanel = useRef<'active' | 'inactive'>('active')
  const activeListRef = useRef<HTMLDivElement>(null)
  const inactiveListRef = useRef<HTMLDivElement>(null)
  const activeAnchorRef = useRef<string | null>(null)
  const inactiveAnchorRef = useRef<string | null>(null)
  const activeVisibleModsRef = useRef<ModData[]>([])
  const inactiveVisibleModsRef = useRef<ModData[]>([])
  const extenderWarningKeyRef = useRef('')
  const activeModsByUuid = indexModsByUuid(activeMods)
  const inactiveModsByUuid = indexModsByUuid(inactiveMods)
  const selectedActiveModEntries = selectModsByUuid(activeMods, selectedActiveMods)
  const selectedInactiveModEntries = selectModsByUuid(inactiveMods, selectedInactiveMods)

  const selectedMod = findSelectedMod(
    activeModsByUuid,
    inactiveModsByUuid,
    selectedActiveMod,
    selectedInactiveMod,
  )

  useEffect(() => {
    const requiringExtender = activeMods.filter(
      (mod) => mod.osirisModStatus === 'SCRIPTS' || mod.osirisModStatus === 'MODFIXER',
    )
    if (requiringExtender.length === 0) {
      extenderWarningKeyRef.current = ''
      return
    }
    if (!settings.gameExecutablePath && !settings.gameDataPath) return

    const warningKey = requiringExtender
      .map((mod) => mod.uuid)
      .sort()
      .join('|')
    if (extenderWarningKeyRef.current === warningKey) return

    let cancelled = false
    const check = async () => {
      try {
        const status = await getCachedScriptExtenderStatus({
          gameExecutablePath: settings.gameExecutablePath,
          gameDataPath: settings.gameDataPath || undefined,
          load: () =>
            settingsApi.checkScriptExtenderInstallation(
              settings.gameExecutablePath,
              settings.gameDataPath || undefined,
            ),
        })
        if (cancelled || status.installed) return

        const names = requiringExtender.map((mod) => mod.name)
        const preview = names.slice(0, 5).join('、')
        const suffix = names.length > 5 ? ` 等 ${names.length} 个模组` : ''
        addAlert(
          'warning',
          `当前激活顺序中有模组依赖 Script Extender：${preview}${suffix}。未检测到 Script Extender，部分功能可能不可用。`,
          12000,
        )
        extenderWarningKeyRef.current = warningKey
      } catch {
        // Ignore detection failures here to avoid noisy alerts during ordinary navigation.
      }
    }

    void check()
    return () => {
      cancelled = true
    }
  }, [activeMods, addAlert, settings.gameDataPath, settings.gameExecutablePath])

  function handleActivate(uuid: string) {
    activateMod(uuid)
    setSelectedInactiveMods([])
    setSelectedActiveMods([uuid], uuid)
    focusedPanel.current = 'active'
  }

  function handleDeactivate(uuid: string) {
    deactivateMod(uuid)
    setSelectedActiveMods([])
    setSelectedInactiveMods([uuid], uuid)
    focusedPanel.current = 'inactive'
  }

  function handleBatchActivate(uuids: string[]) {
    uuids.forEach(activateMod)
    setSelectedInactiveMods([])
    setSelectedActiveMods(uuids, uuids[uuids.length - 1] ?? null)
    focusedPanel.current = 'active'
  }

  function handleBatchDeactivate(uuids: string[]) {
    uuids.forEach(deactivateMod)
    setSelectedActiveMods([])
    setSelectedInactiveMods(uuids, uuids[uuids.length - 1] ?? null)
    focusedPanel.current = 'inactive'
  }

  function resolveSelection(
    uuid: string,
    event: React.MouseEvent,
    visibleMods: ModData[],
    selectedUuids: string[],
    anchorRef: React.MutableRefObject<string | null>,
  ) {
    if (event.shiftKey && anchorRef.current) {
      const start = visibleMods.findIndex((mod) => mod.uuid === anchorRef.current)
      const end = visibleMods.findIndex((mod) => mod.uuid === uuid)
      if (start !== -1 && end !== -1) {
        const [from, to] = start < end ? [start, end] : [end, start]
        return visibleMods.slice(from, to + 1).map((mod) => mod.uuid)
      }
    }

    if (event.ctrlKey || event.metaKey) {
      const next = selectedUuids.includes(uuid)
        ? selectedUuids.filter((id) => id !== uuid)
        : [...selectedUuids, uuid]
      anchorRef.current = uuid
      return next
    }

    anchorRef.current = uuid
    return [uuid]
  }

  function handleOpenFolder(_mod: ModData) {
    if (settings.modsPath) modApi.openModFolder(settings.modsPath)
  }

  async function extractMod(mod: ModData) {
    const extractErrorMessage = (value: unknown) => String(value ?? '')
    try {
      const outputDir = await open({
        directory: true,
        title: '选择解压目录',
        defaultPath: settings.lastExtractOutputPath || undefined,
      })
      if (!outputDir || !settings.modsPath || !mod.fileName) return
      await saveSettings({ lastExtractOutputPath: outputDir as string })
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

  async function extractMods(mods: ModData[]) {
    const eligible = mods.filter((mod) => mod.fileName)
    if (eligible.length === 0) {
      addAlert('warning', '当前没有可解压的模组')
      return
    }

    try {
      const outputDir = await open({
        directory: true,
        title: '选择解压目录',
        defaultPath: settings.lastExtractOutputPath || undefined,
      })
      if (!outputDir || !settings.modsPath) return
      await saveSettings({ lastExtractOutputPath: outputDir as string })
      setProgress({
        active: true,
        title: '批量解压模组',
        message: `正在解压 ${eligible.length} 个模组...`,
        value: 0.3,
        canCancel: false,
      })

      let extracted = 0
      for (const mod of eligible) {
        const pakPath = `${settings.modsPath}\\${mod.fileName}`
        try {
          await modApi.extractMod(pakPath, outputDir as string, true)
          extracted += 1
        } catch (e) {
          addAlert('error', `解压 ${mod.name} 失败：${e}`)
        }
      }
      resetProgress()
      addAlert('success', `已批量解压 ${extracted} 个模组`)
    } catch (e: any) {
      resetProgress()
      addAlert('error', `批量解压失败：${e}`)
    }
  }

  const focusPanel = useCallback(
    (panel: 'active' | 'inactive') => {
      focusedPanel.current = panel
      if (panel === 'active') {
        if (!selectedActiveMod && activeMods.length > 0) selectActiveMod(activeMods[0].uuid)
        activeListRef.current?.focus()
      } else {
        if (!selectedInactiveMod && inactiveMods.length > 0) selectInactiveMod(inactiveMods[0].uuid)
        inactiveListRef.current?.focus()
      }
    },
    [
      activeMods,
      inactiveMods,
      selectedActiveMod,
      selectedInactiveMod,
      selectActiveMod,
      selectInactiveMod,
    ],
  )

  const toggleFocusedPanelFilter = useCallback(() => {
    if (focusedPanel.current === 'active') {
      if (document.activeElement !== activeFilterRef.current) {
        activeFilterRef.current?.focus()
      } else {
        activeListRef.current?.focus()
      }
      return
    }

    if (document.activeElement !== inactiveFilterRef.current) {
      inactiveFilterRef.current?.focus()
    } else {
      inactiveListRef.current?.focus()
    }
  }, [])

  const performMainAction = useCallback(
    (action: string) => {
      switch (action) {
        case 'swapSelected':
          if (selectedInactiveMods.length > 0) handleBatchActivate(selectedInactiveMods)
          else if (selectedActiveMods.length > 0) handleBatchDeactivate(selectedActiveMods)
          break
        case 'focusActive':
          focusPanel('active')
          break
        case 'focusInactive':
          focusPanel('inactive')
          break
        case 'toggleFocus':
          focusPanel(focusedPanel.current === 'active' ? 'inactive' : 'active')
          break
        case 'moveToTop':
          if (selectedActiveMod) moveToTop(selectedActiveMod)
          break
        case 'moveToBottom':
          if (selectedActiveMod) moveToBottom(selectedActiveMod)
          break
        case 'focusSearch':
          toggleFocusedPanelFilter()
          break
        case 'deleteSelected': {
          const selectedMods =
            selectedActiveMods.length > 0 ? selectedActiveModEntries : selectedInactiveModEntries
          if (selectedMods.some((mod) => mod.isEditorMod)) {
            addAlert('warning', 'Editor 模组无法通过 Mod Manager 删除', 8000)
          }
          const deletableMods = selectedMods
            .filter((mod) => !mod.isEditorMod && settings.modsPath && mod.fileName)
            .map((mod) => ({
              uuid: mod.uuid,
              name: mod.name,
              filePath: `${settings.modsPath}\\${mod.fileName}`,
            }))
          if (deletableMods.length > 0) {
            openDeleteConfirm(deletableMods)
          }
          break
        }
        case 'extractSelected': {
          const selectedMods =
            selectedActiveMods.length > 0 ? selectedActiveModEntries : selectedInactiveModEntries
          if (selectedMods.length > 1) {
            void extractMods(selectedMods)
          } else {
            const mod = selectedActiveMod
              ? (activeModsByUuid.get(selectedActiveMod) ?? null)
              : selectedInactiveMod
                ? (inactiveModsByUuid.get(selectedInactiveMod) ?? null)
                : null
            if (mod) {
              void extractMod(mod)
            } else {
              addAlert('warning', '请先选择一个模组')
            }
          }
          break
        }
        case 'extractAdventure': {
          const adventureMod = selectedAdventureModUuid
            ? adventureMods.find((m) => m.uuid === selectedAdventureModUuid)
            : adventureMods[0]
          if (adventureMod) {
            void extractMod(adventureMod)
          } else {
            addAlert('warning', '当前没有可解压的战役模组')
          }
          break
        }
      }
    },
    [
      selectedActiveMod,
      selectedInactiveMod,
      selectedActiveMods,
      selectedInactiveMods,
      selectedActiveModEntries,
      selectedInactiveModEntries,
      activeModsByUuid,
      inactiveModsByUuid,
      settings.modsPath,
      selectedAdventureModUuid,
      adventureMods,
      moveToTop,
      moveToBottom,
      openDeleteConfirm,
      focusPanel,
      toggleFocusedPanelFilter,
      addAlert,
      setProgress,
      resetProgress,
      extractMods,
      requestConfirm,
    ],
  )

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const inInput = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement

      if (matchesKeybinding(e, settings, 'focusSearch')) {
        e.preventDefault()
        performMainAction('focusSearch')
        return
      }

      if (inInput) return

      if (matchesKeybinding(e, settings, 'swapSelected')) {
        e.preventDefault()
        performMainAction('swapSelected')
        return
      }

      if (matchesKeybinding(e, settings, 'deleteSelected')) {
        e.preventDefault()
        performMainAction('deleteSelected')
        return
      }

      if (matchesKeybinding(e, settings, 'focusActive')) {
        e.preventDefault()
        focusPanel('active')
        return
      }
      if (matchesKeybinding(e, settings, 'focusInactive')) {
        e.preventDefault()
        focusPanel('inactive')
        return
      }

      if (matchesKeybinding(e, settings, 'toggleFocus')) {
        e.preventDefault()
        performMainAction('toggleFocus')
        return
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        if (focusedPanel.current === 'active') {
          const visible = activeVisibleModsRef.current
          const uuids = visible.map((mod) => mod.uuid)
          if (uuids.length > 0) {
            activeAnchorRef.current = uuids[0]
            setSelectedActiveMods(uuids, uuids[0])
          }
        } else {
          const visible = inactiveVisibleModsRef.current
          const uuids = visible.map((mod) => mod.uuid)
          if (uuids.length > 0) {
            inactiveAnchorRef.current = uuids[0]
            setSelectedInactiveMods(uuids, uuids[0])
          }
        }
        return
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        if (focusedPanel.current === 'active') {
          activeAnchorRef.current = null
          setSelectedActiveMods([], null)
        } else {
          inactiveAnchorRef.current = null
          setSelectedInactiveMods([], null)
        }
        return
      }

      // ↑ ↓ — 在列表内导航
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const dir = e.key === 'ArrowDown' ? 1 : -1
        if (focusedPanel.current === 'active' && selectedActiveMod) {
          const nextUuid = findAdjacentVisibleUuid(
            activeVisibleModsRef.current,
            activeMods,
            selectedActiveMod,
            dir,
          )
          if (nextUuid) selectActiveMod(nextUuid)
        } else if (focusedPanel.current === 'inactive' && selectedInactiveMod) {
          const nextUuid = findAdjacentVisibleUuid(
            inactiveVisibleModsRef.current,
            inactiveMods,
            selectedInactiveMod,
            dir,
          )
          if (nextUuid) selectInactiveMod(nextUuid)
        }
        return
      }

      if (matchesKeybinding(e, settings, 'moveToTop')) {
        e.preventDefault()
        performMainAction('moveToTop')
        return
      }

      if (matchesKeybinding(e, settings, 'moveToBottom')) {
        e.preventDefault()
        performMainAction('moveToBottom')
        return
      }
    },
    [
      selectedActiveMod,
      selectedInactiveMod,
      activeMods,
      inactiveMods,
      settings,
      performMainAction,
      focusPanel,
      setSelectedActiveMods,
      setSelectedInactiveMods,
    ],
  )

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  useEffect(() => {
    function onAction(event: Event) {
      const action = (event as CustomEvent<string>).detail
      performMainAction(action)
    }

    document.addEventListener('mainModView:action', onAction)
    return () => document.removeEventListener('mainModView:action', onAction)
  }, [performMainAction])

  return (
    <div className="flex h-full gap-2 p-2 min-w-0">
      {/* 已激活模组列表 */}
      <div
        ref={activeListRef}
        className="flex-1 min-w-0 outline-none"
        tabIndex={-1}
        onFocus={() => {
          focusedPanel.current = 'active'
        }}
        onClick={() => {
          focusedPanel.current = 'active'
        }}
      >
        <ModList
          title="已激活模组"
          mods={activeMods}
          selectedUuid={selectedActiveMod}
          selectedUuids={selectedActiveMods}
          filter={activeFilter}
          sortable
          showOverrides
          filterInputRef={activeFilterRef}
          onFilterChange={setActiveFilter}
          onVisibleModsChange={(mods) => {
            activeVisibleModsRef.current = mods
          }}
          onSelect={(uuid, event, visibleMods) => {
            const next = resolveSelection(
              uuid,
              event,
              visibleMods,
              selectedActiveMods,
              activeAnchorRef,
            )
            setSelectedActiveMods(next, uuid)
            focusedPanel.current = 'active'
          }}
          onActivate={handleDeactivate}
          onReorder={reorderActiveMods}
          onOpenFolder={handleOpenFolder}
          onBulkExtract={(mods) => void extractMods(mods)}
        />
      </div>

      {/* 中间操作按钮 */}
      <div className="flex flex-col items-center justify-center gap-1.5 py-4 shrink-0">
        <Button
          size="sm"
          variant="ghost"
          disabled={inactiveMods.length === 0}
          onClick={activateAll}
          title="全部激活"
        >
          <ChevronsLeft size={15} />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={selectedInactiveMods.length === 0}
          onClick={() =>
            selectedInactiveMods.length > 0 && handleBatchActivate(selectedInactiveMods)
          }
          title="激活选中模组 (Enter)"
        >
          <ChevronLeft size={15} />
        </Button>
        <div className="w-4 border-t border-border my-0.5" />
        <Button
          size="sm"
          variant="ghost"
          disabled={selectedActiveMods.length === 0}
          onClick={() => selectedActiveMods.length > 0 && handleBatchDeactivate(selectedActiveMods)}
          title="停用选中模组 (Delete)"
        >
          <ChevronRight size={15} />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={activeMods.length === 0}
          onClick={deactivateAll}
          title="全部停用"
        >
          <ChevronsRight size={15} />
        </Button>
      </div>

      {/* 未激活模组列表 */}
      <div
        ref={inactiveListRef}
        className="flex-1 min-w-0 outline-none"
        tabIndex={-1}
        onFocus={() => {
          focusedPanel.current = 'inactive'
        }}
        onClick={() => {
          focusedPanel.current = 'inactive'
        }}
      >
        <ModList
          title="未激活模组"
          mods={inactiveMods}
          selectedUuid={selectedInactiveMod}
          selectedUuids={selectedInactiveMods}
          filter={inactiveFilter}
          filterInputRef={inactiveFilterRef}
          onFilterChange={setInactiveFilter}
          onVisibleModsChange={(mods) => {
            inactiveVisibleModsRef.current = mods
          }}
          onSelect={(uuid, event, visibleMods) => {
            const next = resolveSelection(
              uuid,
              event,
              visibleMods,
              selectedInactiveMods,
              inactiveAnchorRef,
            )
            setSelectedInactiveMods(next, uuid)
            focusedPanel.current = 'inactive'
          }}
          onActivate={handleActivate}
          onOpenFolder={handleOpenFolder}
          onBulkExtract={(mods) => void extractMods(mods)}
        />
      </div>

      {/* 详情面板：可折叠 */}
      <DetailPanel mod={selectedMod} />
    </div>
  )
}
