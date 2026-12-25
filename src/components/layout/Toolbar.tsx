import { lazy, Suspense, useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { listen } from '@tauri-apps/api/event'
import {
  DropdownMenu as RadixDropdownMenu,
  DropdownMenuContent as RadixDropdownMenuContent,
  DropdownMenuItem as RadixDropdownMenuItem,
  DropdownMenuSeparator as RadixDropdownMenuSeparator,
  DropdownMenuShortcut as RadixDropdownMenuShortcut,
  DropdownMenuTrigger as RadixDropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select as RadixSelect,
  SelectContent as RadixSelectContent,
  SelectItem as RadixSelectItem,
  SelectTrigger as RadixSelectTrigger,
  SelectValue as RadixSelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import {
  Play,
  FolderOpen,
  Save,
  RefreshCw,
  Settings,
  Download,
  FileDown,
  Archive,
  FolderArchive,
  LogsIcon,
  Plus,
  Check,
  PackageOpen,
  BellDot,
  ChevronDown,
  HardDriveDownload,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  ShieldAlert,
} from 'lucide-react'
import { open, save } from '@tauri-apps/plugin-dialog'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { ProfileSelector } from './ProfileSelector'
import { OrderSelector } from './OrderSelector'
import { CampaignSelector } from './CampaignSelector'
import { Badge } from '@/components/ui/badge'
import {
  ContextMenuRoot as RadixContextMenu,
  ContextMenuContent as RadixContextMenuContent,
  ContextMenuItem as RadixContextMenuItem,
  ContextMenuTrigger as RadixContextMenuTrigger,
} from '@/components/ui/context-menu'
import { AppMenubar, type AppMenuEntry } from './AppMenubar'
import type { NxmDownloadProgressPayload } from '../../types'
import { useModStore, resolveExportOrder } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { modApi, profileApi, settingsApi, type ImportZipResult } from '../../api/tauri-api'
import type {
  AppSettings,
  LoadOrder,
  GameLaunchWindowAction,
  ModSettingsBackupInfo,
} from '../../types'
import { getKeybindingMap } from '../../config/keybindings'
import { buildExportPreflight, type ExportPreflightSummary } from '../../stores/exportPreflight'
import {
  canRollbackLastDeployment,
  describeLastDeploymentSessionContext,
  isLastDeploymentSessionForProfile,
} from '../../lib/deploymentSession'
import { buildImportResultSummary } from '../../lib/importDiagnostics'
import {
  buildImportPostflight,
  decideImportPostflightState,
  removeMissingModsFromImportedOrder,
} from '../../lib/importPostflight'
import {
  buildImportPreflightDecision,
  buildImportPreflightSummary,
  buildPakImportPreflightSummary,
} from '../../lib/importPreflight'
import { mergeImportedLoadOrders, signatureForLoadOrder } from '../../lib/importedLoadOrders'
import { buildDeploymentWritebackPlan } from '../../lib/deploymentWritebackPlan'
import { restoreLastDeployedOrderIntoList } from '../../lib/restoredDeploymentOrder'
import {
  shouldClearLastDeploymentSessionAfterProfileRestore,
  shouldKeepLastDeploymentSessionAfterBackupRestore,
} from '../../lib/deploymentRecovery'
import { buildProfileRestoreOutcome } from '../../lib/profileRestoreOutcome'
import { classifyLastDeployedOrderRestoreFailure } from '../../lib/lastDeployedOrderRestoreFailure'
import { validateLastDeployedSnapshot } from '../../lib/lastDeployedSnapshotValidation'
import { describeLastDeployedOrderStatus } from '../../lib/lastDeployedOrderStatus'
import { describeRecoveryCenterCurrentState } from '../../lib/recoveryCenterCurrentState'
import { describeRecoveryOperationFeedback } from '../../lib/recoveryOperationFeedback'
import {
  describeProfileWritebackFailure,
  ProfileWritebackError,
} from '../../lib/profileWritebackFailure'
import { pickPreferredProfile, syncProfileModSettings } from '../../lib/modSettingsOrder'
import { buildZipExportPreflight, buildZipExportSelection } from '../../lib/zipExport'
import { serializeLogs } from '../../lib/uiLogs'
import { shouldRefreshBackupViews } from '../../lib/backupViewRefresh'
import { shouldAutoReloadBackupsForProfileChange } from '../../lib/profileBackupViewState'
import { shouldResetTransientImportState } from '../../lib/profileTransientCleanup'
import {
  shouldApplyBackupRequestResult,
  shouldReportBackupRequestError,
} from '../../lib/backupRequestGuard'
import { isOverrideMod } from '../../lib/modOverrides'
import { buildSelectionByUuids } from '../../lib/modSelection'
import { sortModsByDependencies } from '../../lib/modHealth'

const ExportPreflightModal = lazy(() =>
  import('./ToolbarPanels').then((module) => ({ default: module.ExportPreflightModal })),
)
const ModSettingsBackupsModal = lazy(() =>
  import('./ToolbarPanels').then((module) => ({ default: module.ModSettingsBackupsModal })),
)
const RecoveryCenterModal = lazy(() =>
  import('./ToolbarPanels').then((module) => ({ default: module.RecoveryCenterModal })),
)
const LogPanel = lazy(() =>
  import('../common/LogPanel').then((module) => ({ default: module.LogPanel })),
)
const ImportPostflightModal = lazy(() =>
  import('../common/ImportPostflightModal').then((module) => ({
    default: module.ImportPostflightModal,
  })),
)

type MenuItemDef = AppMenuEntry

interface MenuDef {
  label: string
  items: MenuItemDef[]
}

function IconBtn({
  icon,
  title,
  onClick,
  disabled,
}: {
  icon: React.ReactNode
  title: string
  onClick?: () => void
  disabled?: boolean
}) {
  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
    >
      {icon}
    </Button>
  )
}

function Sep() {
  return <div className="mx-1 h-4 w-px bg-border/80 shrink-0" />
}

function Label({ text }: { text: string }) {
  return (
    <span className="hidden xl:inline text-[11px] font-medium text-muted-foreground select-none">
      {text}
    </span>
  )
}

const THEME_MODES = [
  { value: 'dark', label: '奥术黑曜石 (暗色)', icon: Moon },
  { value: 'light', label: '烛光羊皮纸 (亮色)', icon: Sun },
  { value: 'system', label: '跟随系统外观', icon: Monitor },
] as const

function ThemeToggle() {
  const { settings, save } = useSettingsStore()
  const current = settings.theme === 'light' || settings.theme === 'system' ? settings.theme : 'dark'

  return (
    <RadixDropdownMenu>
      <RadixDropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" title="切换界面主题 (暗色 / 亮色 / 跟随系统)">
          {current === 'light' ? (
            <Sun className="size-3.5 text-primary" />
          ) : current === 'system' ? (
            <Monitor className="size-3.5 text-primary" />
          ) : (
            <Moon className="size-3.5 text-primary" />
          )}
        </Button>
      </RadixDropdownMenuTrigger>
      <RadixDropdownMenuContent align="end" className="min-w-44">
        {THEME_MODES.map((m) => {
          const Icon = m.icon
          return (
            <RadixDropdownMenuItem
              key={m.value}
              onClick={() => void save({ theme: m.value })}
            >
              <Icon className="size-3.5" />
              <span className="flex-1">{m.label}</span>
              {current === m.value && <Check className="size-3.5 text-primary" />}
            </RadixDropdownMenuItem>
          )
        })}
      </RadixDropdownMenuContent>
    </RadixDropdownMenu>
  )
}

const LAUNCH_ACTIONS: { value: GameLaunchWindowAction; label: string }[] = [
  { value: 'None', label: '启动后保持窗口' },
  { value: 'Minimize', label: '启动后最小化' },
  { value: 'Close', label: '启动后关闭' },
]

function LaunchActionSelect() {
  const { settings, save: saveSettings } = useSettingsStore()
  return (
    <RadixSelect
      value={settings.actionOnGameLaunch}
      onValueChange={(val) => void saveSettings({ actionOnGameLaunch: val as GameLaunchWindowAction })}
    >
      <RadixSelectTrigger className="h-7 w-[7.8rem] px-2 text-[11px]" title="游戏启动后的管理器窗口行为">
        <RadixSelectValue />
      </RadixSelectTrigger>
      <RadixSelectContent align="end">
        {LAUNCH_ACTIONS.map((a) => (
          <RadixSelectItem key={a.value} value={a.value}>
            {a.label}
          </RadixSelectItem>
        ))}
      </RadixSelectContent>
    </RadixSelect>
  )
}

interface ToolbarQuickMenuAction {
  label: string
  onClick: () => void
  disabled?: boolean
}

function ContextIconBtn({
  icon,
  title,
  onClick,
  menuActions = [],
  disabled,
}: {
  icon: React.ReactNode
  title: string
  onClick?: () => void
  menuActions?: ToolbarQuickMenuAction[]
  disabled?: boolean
}) {
  return (
    <RadixContextMenu>
      <RadixContextMenuTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          onClick={onClick}
          disabled={disabled}
          title={title}
          aria-label={title}
        >
          {icon}
        </Button>
      </RadixContextMenuTrigger>
      {menuActions.length > 0 && (
        <RadixContextMenuContent className="min-w-48">
          {menuActions.map((item) => (
            <RadixContextMenuItem
              key={item.label}
              disabled={item.disabled}
              onClick={item.onClick}
            >
              {item.label}
            </RadixContextMenuItem>
          ))}
        </RadixContextMenuContent>
      )}
    </RadixContextMenu>
  )
}

function IconDropdownMenu({
  icon,
  title,
  items,
  disabled,
}: {
  icon: React.ReactNode
  title: string
  items: MenuItemDef[]
  disabled?: boolean
}) {
  return (
    <RadixDropdownMenu>
      <RadixDropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" disabled={disabled} title={title} className="px-1.5">
          {icon}
          <ChevronDown className="size-3 opacity-65" />
        </Button>
      </RadixDropdownMenuTrigger>
      <RadixDropdownMenuContent align="start" className="min-w-56">
        {items.map((item, i) =>
          item.separator ? (
            <RadixDropdownMenuSeparator key={`isep-${i}`} />
          ) : (
            <RadixDropdownMenuItem
              key={`${item.label}-${i}`}
              disabled={item.disabled}
              onClick={() => item.onClick?.()}
            >
              <span>{item.label}</span>
              {item.shortcut && (
                <RadixDropdownMenuShortcut>{item.shortcut}</RadixDropdownMenuShortcut>
              )}
            </RadixDropdownMenuItem>
          ),
        )}
      </RadixDropdownMenuContent>
    </RadixDropdownMenu>
  )
}

function dispatchMainAction(action: string) {
  document.dispatchEvent(new CustomEvent('mainModView:action', { detail: action }))
}

function canLaunchGame(settings: ReturnType<typeof useSettingsStore.getState>['settings']) {
  if (settings.launchType === 'Steam') return true
  if (settings.launchType === 'Custom') return Boolean(settings.customLaunchAction.trim())
  return Boolean(settings.gameExecutablePath)
}

function resolveLogsPath(settings: AppSettings) {
  const explicitPath = settings.extenderSettings?.logDirectory?.trim()
  if (explicitPath) return explicitPath

  const appDataRoot =
    settings.documentsFolderPathOverride.trim() ||
    settings.profilesPath.replace(/[\\/]PlayerProfiles$/i, '')
  if (!appDataRoot) return ''

  return `${appDataRoot}\\Script Extender Logs`
}

function resolveAppDataGameFolder(settings: AppSettings) {
  return (
    settings.documentsFolderPathOverride.trim() ||
    settings.profilesPath.replace(/[\\/]PlayerProfiles$/i, '')
  )
}

function resolveLarianAppDataFolder(settings: AppSettings) {
  const gameFolder = resolveAppDataGameFolder(settings)
  return gameFolder.replace(/[\\/]Baldur's Gate 3$/i, '')
}

function toParentFolder(path: string) {
  return path.replace(/[\\/][^\\/]+$/, '')
}

function directoryDefaultPath(path: string, fallback = '') {
  return path.trim() || fallback
}

function isPathInsideDirectory(filePath: string, directoryPath: string) {
  const normalizedFilePath = filePath.trim().toLowerCase()
  const normalizedDirectoryPath = directoryPath
    .trim()
    .replace(/[\\/]+$/, '')
    .toLowerCase()
  if (!normalizedFilePath || !normalizedDirectoryPath) return false
  return (
    normalizedFilePath.startsWith(`${normalizedDirectoryPath}\\`) ||
    normalizedFilePath.startsWith(`${normalizedDirectoryPath}/`)
  )
}

function escapeMarkdownCell(value: string) {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br/>')
}

function formatModSourceMarkdown(
  mod: AppSettings['modSourceOverrides'][string] & {
    workshopId?: string
    nexusModId?: number
  },
) {
  const links = [
    mod.workshopId
      ? `[Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId})`
      : '',
    mod.nexusModId ? `[Nexus](https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId})` : '',
  ].filter(Boolean)

  return links.length > 0 ? links.join('<br/>') : '-'
}

// ── 主 Toolbar ────────────────────────────────────────────
export function Toolbar() {
  const previousProfilePathRef = useRef('')
  const backupRequestIdRef = useRef(0)
  const [exportPreflight, setExportPreflight] = useState<ExportPreflightSummary | null>(null)
  const [exportingToGame, setExportingToGame] = useState(false)
  const [modSettingsBackupsOpen, setModSettingsBackupsOpen] = useState(false)
  const [modSettingsBackups, setModSettingsBackups] = useState<ModSettingsBackupInfo[]>([])
  const [modSettingsBackupsLoading, setModSettingsBackupsLoading] = useState(false)
  const [recoveryCenterOpen, setRecoveryCenterOpen] = useState(false)
  const [importPostflightSourceOrder, setImportPostflightSourceOrder] = useState<LoadOrder | null>(
    null,
  )
  const [importPostflightRefreshing, setImportPostflightRefreshing] = useState(false)
  const {
    activeMods,
    inactiveMods,
    skippedMods,
    loadOrders,
    selectedOrderIndex,
    addLoadOrder,
    getCurrentOrderAsLoadOrder,
    setSelectedOrderIndex,
    applyLoadOrder,
    setLoadOrders,
    adventureMods,
    selectedAdventureModUuid,
    markCurrentOrderSaved,
    restoreLastOrderSnapshot,
    restoreOrderSnapshot,
    lastOrderSnapshot,
    orderSnapshots,
    clearOrderSnapshots,
    hasUnsavedOrderChanges,
  } = useModStore()
  const {
    settings,
    currentProfilePath,
    setProfile,
    save: saveSettings,
    saveLastDeploymentSession,
  } = useSettingsStore()
  const {
    setLoading,
    addAlert,
    setTab,
    openSettings,
    openKeybindings,
    openMissingMods,
    openSkippedMods,
    openModHealth,
    toggleAbout,
    toggleVersionGenerator,
    setProgress,
    resetProgress,
    toggleShowFileNames,
    selectedActiveMods,
    selectedInactiveMods,
    activeTab,
    modUpdatesCount,
    requestConfirm,
    logsOpen,
    logs,
    openLogs,
    closeLogs,
    clearLogs,
    addLog,
  } = useUIStore()
  const lastExportedSnapshotPath = settings.loadOrderPath
    ? `${settings.loadOrderPath}\\LastExported.json`.toLowerCase()
    : ''
  const lastExportedSnapshotOrder = loadOrders.find(
    (order) => order.filePath?.toLowerCase() === lastExportedSnapshotPath,
  )
  const lastExportedSnapshotSignature = lastExportedSnapshotOrder
    ? signatureForLoadOrder(lastExportedSnapshotOrder)
    : ''
  const lastDeployedOrderStatus = describeLastDeployedOrderStatus({
    session: settings.lastDeploymentSession,
    loadOrderPath: settings.loadOrderPath,
    snapshotSignature: lastExportedSnapshotSignature,
    currentProfilePath,
  })
  const lastDeploymentSessionContext = describeLastDeploymentSessionContext({
    session: settings.lastDeploymentSession,
    currentProfilePath,
  })
  const canRollbackCurrentProfileDeployment =
    canRollbackLastDeployment(settings.lastDeploymentSession) &&
    isLastDeploymentSessionForProfile(settings.lastDeploymentSession, currentProfilePath)
  const currentRecoveryOrder = getCurrentOrderAsLoadOrder(
    loadOrders[selectedOrderIndex]?.name || '当前顺序',
  )
  const currentOrderStatus = describeRecoveryCenterCurrentState({
    currentOrder: currentRecoveryOrder,
    lastDeploymentSession: settings.lastDeploymentSession,
    lastDeployedSnapshotOrder: lastExportedSnapshotOrder,
    latestSnapshot: orderSnapshots[0] ?? null,
    hasUnsavedOrderChanges,
  })
  const importPostflight = useMemo(() => {
    if (!importPostflightSourceOrder) return null

    const state = useModStore.getState()
    return buildImportPostflight({
      importedOrder: importPostflightSourceOrder,
      activeMods: state.activeMods,
      inactiveMods: state.inactiveMods,
      adventureMods: state.adventureMods,
      selectedAdventureModUuid: state.selectedAdventureModUuid,
      skippedMods: state.skippedMods,
    })
  }, [
    importPostflightSourceOrder,
    activeMods,
    inactiveMods,
    adventureMods,
    selectedAdventureModUuid,
    skippedMods,
  ])

  const refreshImportPostflight = useCallback(async () => {
    if (!importPostflightSourceOrder) return

    setImportPostflightRefreshing(true)
    try {
      await handleRefresh()
      const refreshed = buildImportPostflight({
        importedOrder: importPostflightSourceOrder,
        activeMods: useModStore.getState().activeMods,
        inactiveMods: useModStore.getState().inactiveMods,
        adventureMods: useModStore.getState().adventureMods,
        selectedAdventureModUuid: useModStore.getState().selectedAdventureModUuid,
        skippedMods: useModStore.getState().skippedMods,
      })
      const decision = decideImportPostflightState(refreshed)

      if (decision.shouldClearMissingMods) {
        useModStore.getState().clearMissingMods()
      } else {
        useModStore.getState().setMissingMods(decision.nextMissingMods)
      }

      if (!decision.shouldRetainImportedOrder) {
        setImportPostflightSourceOrder(null)
        addAlert('success', '导入后问题已全部处理完成', 8000)
      } else {
        addAlert('info', refreshed.summaryText, 8000)
      }
    } finally {
      setImportPostflightRefreshing(false)
    }
  }, [importPostflightSourceOrder])

  function announceRecoveryOperationResult(baseLevel: 'success' | 'warning', baseMessage: string) {
    const modState = useModStore.getState()
    const settingsState = useSettingsStore.getState().settings
    const selectedOrder = modState.loadOrders[modState.selectedOrderIndex]
    const currentOrder = modState.getCurrentOrderAsLoadOrder(selectedOrder?.name || '当前顺序')
    const lastExportedPath = settingsState.loadOrderPath
      ? `${settingsState.loadOrderPath}\\LastExported.json`.toLowerCase()
      : ''
    const lastExportedOrder = modState.loadOrders.find(
      (order) => order.filePath?.toLowerCase() === lastExportedPath,
    )
    const currentStatus = describeRecoveryCenterCurrentState({
      currentOrder,
      lastDeploymentSession: settingsState.lastDeploymentSession,
      lastDeployedSnapshotOrder: lastExportedOrder,
      latestSnapshot: modState.orderSnapshots[0] ?? null,
      hasUnsavedOrderChanges: modState.hasUnsavedOrderChanges,
    })
    const feedback = describeRecoveryOperationFeedback(currentStatus)
    const level =
      baseLevel === 'warning' || feedback.level === 'warning'
        ? 'warning'
        : feedback.level === 'info'
          ? 'info'
          : 'success'
    addAlert(level, `${baseMessage} ${feedback.message}`, 10000)
    if (feedback.followUpAction !== 'none') {
      void handleOpenRecoveryCenter()
    }
  }

  useEffect(() => {
    function handleImportPostflightMissingModsRemoved(event: Event) {
      const detail = (event as CustomEvent<{ missingMods?: Array<{ uuid: string }> }>).detail
      const removedMissingMods = detail?.missingMods ?? []
      if (removedMissingMods.length === 0) return

      setImportPostflightSourceOrder((current) => {
        const nextOrder = removeMissingModsFromImportedOrder(current, removedMissingMods)
        if (!nextOrder) return nextOrder

        const nextPostflight = buildImportPostflight({
          importedOrder: nextOrder,
          activeMods: useModStore.getState().activeMods,
          inactiveMods: useModStore.getState().inactiveMods,
          adventureMods: useModStore.getState().adventureMods,
          selectedAdventureModUuid: useModStore.getState().selectedAdventureModUuid,
          skippedMods: useModStore.getState().skippedMods,
        })

        if (nextPostflight.primaryAction === 'open-mod-health') {
          openModHealth()
        } else if (nextPostflight.primaryAction === 'open-skipped-mods') {
          openSkippedMods()
        }

        return nextOrder
      })
    }

    document.addEventListener(
      'import-postflight:missing-mods-removed',
      handleImportPostflightMissingModsRemoved as EventListener,
    )
    return () =>
      document.removeEventListener(
        'import-postflight:missing-mods-removed',
        handleImportPostflightMissingModsRemoved as EventListener,
      )
  }, [])

  useEffect(() => {
    function handleImportPostflightHealthChanged() {
      setImportPostflightSourceOrder((current) =>
        current ? { ...current, order: [...current.order] } : current,
      )
    }

    document.addEventListener(
      'import-postflight:health-changed',
      handleImportPostflightHealthChanged,
    )
    return () =>
      document.removeEventListener(
        'import-postflight:health-changed',
        handleImportPostflightHealthChanged,
      )
  }, [])

  useEffect(() => {
    function handleImportPostflightSkippedModsCleared() {
      const current = importPostflightSourceOrder
      if (!current) return

      const nextPostflight = buildImportPostflight({
        importedOrder: current,
        activeMods: useModStore.getState().activeMods,
        inactiveMods: useModStore.getState().inactiveMods,
        adventureMods: useModStore.getState().adventureMods,
        selectedAdventureModUuid: useModStore.getState().selectedAdventureModUuid,
        skippedMods: [],
      })

      if (nextPostflight.primaryAction === 'open-missing-mods') {
        openMissingMods()
      } else if (nextPostflight.primaryAction === 'open-mod-health') {
        openModHealth()
      }
    }

    document.addEventListener(
      'import-postflight:skipped-mods-cleared',
      handleImportPostflightSkippedModsCleared,
    )
    return () =>
      document.removeEventListener(
        'import-postflight:skipped-mods-cleared',
        handleImportPostflightSkippedModsCleared,
      )
  }, [importPostflightSourceOrder, openMissingMods, openModHealth])

  useEffect(() => {
    setModSettingsBackups([])

    if (
      !shouldAutoReloadBackupsForProfileChange({
        modSettingsBackupsOpen,
        recoveryCenterOpen,
        hasProfilePath: Boolean(currentProfilePath),
        hasProfilesPath: Boolean(settings.profilesPath),
      })
    ) {
      return
    }

    void refreshModSettingsBackups()
  }, [currentProfilePath, settings.profilesPath, modSettingsBackupsOpen, recoveryCenterOpen])

  useEffect(() => {
    const previousProfilePath = previousProfilePathRef.current
    previousProfilePathRef.current = currentProfilePath

    if (
      !shouldResetTransientImportState({
        previousProfilePath,
        nextProfilePath: currentProfilePath,
      })
    ) {
      return
    }

    setExportPreflight(null)
    setImportPostflightSourceOrder(null)
    useModStore.getState().clearMissingMods()
    useModStore.getState().clearSkippedMods()
    useUIStore.getState().closeMissingMods()
    useUIStore.getState().closeSkippedMods()
  }, [currentProfilePath])

  async function copyLogsToClipboard() {
    try {
      if (logs.length === 0) {
        addAlert('warning', '当前没有可复制的日志')
        return
      }
      await writeText(serializeLogs(logs))
      addAlert('success', `已复制 ${logs.length} 条日志`)
    } catch (e: any) {
      addAlert('error', `复制日志失败：${e}`)
    }
  }

  // ── 刷新 ────────────────────────────────────────────────
  async function handleRefresh() {
    if (!settings.modsPath) {
      addAlert('warning', '请先在设置中配置模组路径')
      return
    }
    addLog('info', '开始扫描模组', settings.modsPath)
    setLoading(true, '正在加载模组...')
    try {
      const { loadMods } = useModStore.getState()
      await loadMods(settings.modsPath, settings.gameDataPath)
      const skippedCount = useModStore.getState().skippedMods.length
      const [_, orders] = await Promise.all([applyCurrentProfileOrder(), refreshSavedLoadOrders()])
      if (orders) {
        setLoadOrders(orders)
      }
      if (skippedCount > 0) {
        addAlert('warning', `模组加载完成，但有 ${skippedCount} 个 .pak 文件未能解析`)
      } else {
        addAlert('success', '模组加载完成')
      }
    } catch (e: any) {
      addAlert('error', `加载失败：${e}`)
    } finally {
      setLoading(false)
    }
  }

  async function applyCurrentProfileOrder() {
    if (!settings.profilesPath) return
    const profiles = await profileApi.getProfiles(settings.profilesPath)
    const preferred = pickPreferredProfile(profiles, {
      currentProfileName: settings.currentProfileName,
      currentProfilePath,
    })
    if (!preferred) return

    const [name, path] = preferred
    const { allMods } = useModStore.getState()
    const result = await syncProfileModSettings({
      profileName: name,
      profilePath: path,
      profilesPath: settings.profilesPath,
      mods: allMods,
      parseModSettings: profileApi.parseModSettings,
      writeModSettings: profileApi.writeModSettings,
      applyLoadOrder,
      markCurrentOrderSaved,
      setProfile,
    })

    if (result.didWriteBack) {
      addAlert('warning', `已修复 ${result.plan.repairedCount} 个配置文件条目`, 10000)
    }
  }

  async function refreshSavedLoadOrders() {
    if (!settings.loadOrderPath) return [] as LoadOrder[]
    return await modApi.scanLoadOrders(settings.loadOrderPath)
  }

  async function refreshSavedLoadOrdersIntoStore() {
    const orders = await refreshSavedLoadOrders()
    setLoadOrders(orders)
    return orders
  }

  // ── 保存顺序 ─────────────────────────────────────────────
  async function handleSaveOrder() {
    const existing = loadOrders[selectedOrderIndex]
    const order = getCurrentOrderAsLoadOrder(existing?.name || '新顺序')
    if (existing?.filePath) {
      try {
        await profileApi.saveLoadOrder({ ...order, filePath: existing.filePath }, existing.filePath)
        useModStore.getState().markCurrentOrderSaved(order.name)
        addAlert('success', `已保存：${order.name}`)
      } catch (e: any) {
        addAlert('error', `保存失败：${e}`)
      }
    } else {
      await handleSaveOrderAs()
    }
  }

  async function handleSaveOrderAs() {
    const existing = loadOrders[selectedOrderIndex]
    const order = getCurrentOrderAsLoadOrder(existing?.name || '新顺序')
    try {
      const defaultPath = settings.loadOrderPath
        ? `${settings.loadOrderPath}\\${order.name}.json`
        : `${order.name}.json`
      const filePath = await save({
        defaultPath,
        filters: [{ name: '加载顺序', extensions: ['json'] }],
      })
      if (!filePath) return
      const name = (filePath as string).split(/[\\/]/).pop()?.replace('.json', '') ?? '新顺序'
      const saved = { ...order, name, filePath: filePath as string }
      await profileApi.saveLoadOrder(saved, filePath as string)
      const { addLoadOrder, updateLoadOrder } = useModStore.getState()
      if (existing?.filePath) updateLoadOrder(selectedOrderIndex, saved)
      else addLoadOrder(saved)
      useModStore.getState().markCurrentOrderSaved(saved.name)
      if (
        settings.loadOrderPath &&
        isPathInsideDirectory(filePath as string, settings.loadOrderPath)
      ) {
        const orders = await refreshSavedLoadOrders()
        setLoadOrders(orders)
      }
      addAlert('success', `已保存：${name}`)
    } catch (e: any) {
      addAlert('error', `保存失败：${e}`)
    }
  }

  async function handleCopyOrderToClipboard() {
    try {
      if (activeMods.length === 0) {
        addAlert('warning', '当前激活顺序为空')
        return
      }

      const text = activeMods.map((mod, index) => `${index + 1}. ${mod.name}`).join('\n')
      await writeText(text)
      addAlert('success', '已复制当前激活顺序到剪贴板')
    } catch (e: any) {
      addAlert('error', `复制顺序失败：${e}`)
    }
  }

  async function handleCopyOrderAsMarkdown() {
    try {
      if (activeMods.length === 0) {
        addAlert('warning', '当前激活顺序为空')
        return
      }

      const text = [
        '| # | 模组 | 作者 | 文件 |',
        '| --- | --- | --- | --- |',
        ...activeMods.map(
          (mod, index) =>
            `| ${index + 1} | ${escapeMarkdownCell(mod.name)} | ${escapeMarkdownCell(mod.author || '-')} | ${escapeMarkdownCell(mod.fileName || '-')} |`,
        ),
      ].join('\n')
      await writeText(text)
      addAlert('success', '已复制当前激活顺序（Markdown）')
    } catch (e: any) {
      addAlert('error', `复制 Markdown 失败：${e}`)
    }
  }

  async function handleCopyOrderAsLinkedMarkdown() {
    try {
      if (activeMods.length === 0) {
        addAlert('warning', '当前激活顺序为空')
        return
      }

      const text = [
        '| # | 模组 | 作者 | 文件 | 来源 |',
        '| --- | --- | --- | --- | --- |',
        ...activeMods.map(
          (mod, index) =>
            `| ${index + 1} | ${escapeMarkdownCell(mod.name)} | ${escapeMarkdownCell(mod.author || '-')} | ${escapeMarkdownCell(mod.fileName || '-')} | ${formatModSourceMarkdown(mod)} |`,
        ),
      ].join('\n')
      await writeText(text)
      addAlert('success', '已复制当前激活顺序（Markdown + 来源链接）')
    } catch (e: any) {
      addAlert('error', `复制 Markdown 来源表失败：${e}`)
    }
  }

  async function handleCopySelectedModUuids() {
    try {
      const selected = [...selectedActiveMods, ...selectedInactiveMods]
      if (selected.length === 0) {
        addAlert('warning', '当前没有选中的模组')
        return
      }
      await writeText(selected.join('\n'))
      addAlert('success', `已复制 ${selected.length} 个模组 UUID`)
    } catch (e: any) {
      addAlert('error', `复制 UUID 失败：${e}`)
    }
  }

  function getSelectedMods() {
    const selectedUuids = [...selectedActiveMods, ...selectedInactiveMods]
    return selectedUuids
      .map((uuid) =>
        [...activeMods, ...useModStore.getState().inactiveMods].find((mod) => mod.uuid === uuid),
      )
      .filter((mod): mod is NonNullable<typeof mod> => Boolean(mod))
  }

  async function handleCopySelectedModNames() {
    try {
      const selectedMods = getSelectedMods()
      if (selectedMods.length === 0) {
        addAlert('warning', '当前没有选中的模组')
        return
      }
      await writeText(selectedMods.map((mod) => mod.name).join('\n'))
      addAlert('success', `已复制 ${selectedMods.length} 个模组名称`)
    } catch (e: any) {
      addAlert('error', `复制模组名称失败：${e}`)
    }
  }

  async function handleCopySelectedModFileNames() {
    try {
      const selectedMods = getSelectedMods().filter((mod) => mod.fileName)
      if (selectedMods.length === 0) {
        addAlert('warning', '选中的模组没有可复制的文件名')
        return
      }
      await writeText(selectedMods.map((mod) => mod.fileName).join('\n'))
      addAlert('success', `已复制 ${selectedMods.length} 个模组文件名`)
    } catch (e: any) {
      addAlert('error', `复制文件名失败：${e}`)
    }
  }

  async function handleCopySelectedSourceLinks() {
    try {
      const links = getSelectedMods()
        .flatMap((mod) => [
          mod.workshopId
            ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`
            : '',
          mod.nexusModId ? `https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId}` : '',
        ])
        .filter(Boolean)

      if (links.length === 0) {
        addAlert('warning', '选中的模组没有可复制的来源链接')
        return
      }

      await writeText(links.join('\n'))
      addAlert('success', `已复制 ${links.length} 条来源链接`)
    } catch (e: any) {
      addAlert('error', `复制来源链接失败：${e}`)
    }
  }

  async function handleNewOrder() {
    const order: LoadOrder = {
      name: `顺序 ${loadOrders.length + 1}`,
      order: [],
      isModSettings: false,
    }
    addLoadOrder(order)
  }

  // ── 导出到游戏 ───────────────────────────────────────────
  async function handleExportToGame() {
    if (!currentProfilePath) {
      addAlert('warning', '请先选择配置文件')
      return
    }
    const state = useModStore.getState()
    const resolved = resolveExportOrder(state)
    addLog('info', '开始准备导出到游戏', currentProfilePath)
    if (resolved.missing.length > 0) {
      state.setMissingMods(resolved.missing)
    }
    setExportPreflight(
      buildExportPreflight({
        activeMods: state.activeMods,
        exportMods: resolved.mods,
        missingMods: resolved.missing,
        targetPath: currentProfilePath,
      }),
    )
  }

  function refreshExportPreflightFromCurrentState() {
    if (!currentProfilePath) return

    const state = useModStore.getState()
    const resolved = resolveExportOrder(state)
    if (resolved.missing.length > 0) {
      state.setMissingMods(resolved.missing)
    } else {
      state.clearMissingMods()
    }

    setExportPreflight(
      buildExportPreflight({
        activeMods: state.activeMods,
        exportMods: resolved.mods,
        missingMods: resolved.missing,
        targetPath: currentProfilePath,
      }),
    )
  }

  async function confirmExportToGame() {
    if (!currentProfilePath || !exportPreflight?.canExport) return
    setExportingToGame(true)
    addLog('info', '开始导出顺序到游戏', currentProfilePath)
    try {
      await writeCurrentProfileWithBackup({
        activityLabel: '开始导出顺序到游戏',
        successMessage: '加载顺序已导出到游戏',
        lastExportedBackupWarningPrefix: '已导出到游戏，但保存 LastExported 备份失败',
      })
      setExportPreflight(null)
    } catch (e: any) {
      if (useModStore.getState().missingMods.length > 0) {
        openMissingMods()
      }
      addAlert('error', `导出失败：${e}`)
    } finally {
      setExportingToGame(false)
    }
  }

  function removeBlockedModsFromExportPreflight() {
    const result = useModStore.getState().removeModsBlockedByMissingDependencies()
    if (result.removedCount === 0) {
      addAlert('warning', '当前没有可自动移除的阻断模组，请先检查缺失依赖来源', 10000)
      return
    }

    addAlert(
      result.remainingMissingCount > 0 ? 'warning' : 'success',
      result.remainingMissingCount > 0
        ? `已移除 ${result.removedCount} 个阻断模组，但仍有 ${result.remainingMissingCount} 个缺失依赖需要继续处理`
        : `已移除 ${result.removedCount} 个阻断模组，当前顺序已不再受这些缺失依赖阻断`,
      10000,
    )
    refreshExportPreflightFromCurrentState()
  }

  async function handleRollbackLastDeployment() {
    const session = settings.lastDeploymentSession
    if (!session || !canRollbackLastDeployment(session) || !settings.profilesPath) {
      addAlert('warning', '还没有可回滚的最近一次部署记录')
      return
    }
    if (!isLastDeploymentSessionForProfile(session, currentProfilePath)) {
      addAlert('warning', lastDeploymentSessionContext.detail, 10000)
      return
    }

    const choice = await requestConfirm({
      title: '回滚最近一次部署',
      message: (
        <div className="space-y-2">
          <p>这会恢复到最近一次导出前自动创建的 modsettings 备份。</p>
          <p className="text-xs text-muted-foreground/80 font-mono break-all">{session.backupPath}</p>
        </div>
      ),
      confirmText: '回滚',
      cancelText: '取消',
      danger: true,
    })
    if (choice !== 'confirm') return

    try {
      capturePreChangeSnapshot('回滚最近部署前')
      addLog('warning', '开始回滚最近一次部署', session.backupPath)
      await profileApi.restoreModSettingsBackup(
        session.profilePath,
        settings.profilesPath,
        session.backupPath,
      )
      if (shouldClearLastDeploymentSessionAfterProfileRestore(session, session.profilePath)) {
        await saveLastDeploymentSession(null)
      }
      const followUpIssues: Array<'profile-order' | 'saved-orders' | 'backup-list'> = []
      let restoredProfileOrder: LoadOrder | null = null
      try {
        await applyCurrentProfileOrder()
        restoredProfileOrder = useModStore
          .getState()
          .getCurrentOrderAsLoadOrder(
            `${settings.currentProfileName || '当前 Profile'} (modsettings)`,
          )
      } catch {
        followUpIssues.push('profile-order')
      }
      if (
        !shouldKeepLastDeploymentSessionAfterBackupRestore(
          settings.lastDeploymentSession,
          currentProfilePath,
          restoredProfileOrder,
        )
      ) {
        if (
          shouldClearLastDeploymentSessionAfterProfileRestore(
            settings.lastDeploymentSession,
            currentProfilePath,
          )
        ) {
          await saveLastDeploymentSession(null)
        }
      }
      try {
        await refreshSavedLoadOrdersIntoStore()
      } catch {
        followUpIssues.push('saved-orders')
      }
      if (shouldRefreshBackupViews({ modSettingsBackupsOpen, recoveryCenterOpen })) {
        try {
          await refreshModSettingsBackups()
        } catch {
          followUpIssues.push('backup-list')
        }
      }
      const outcome = buildProfileRestoreOutcome({
        successMessage: '已回滚到最近一次部署前的 modsettings 状态',
        followUpIssues,
      })
      announceRecoveryOperationResult(outcome.level, outcome.message)
    } catch (e: any) {
      addAlert('error', `回滚最近一次部署失败：${e}`)
    }
  }

  async function updateLauncherPreferencesForExport(hasExportedMods: boolean) {
    const appDataLarianFolder = resolveLarianAppDataFolder(settings)
    if (!appDataLarianFolder) return
    if (hasExportedMods) {
      await updateLauncherPreferences(appDataLarianFolder, false, false, true)
      return
    }
    await updateLauncherPreferencesFromSettings(appDataLarianFolder)
  }

  async function updateLauncherPreferencesFromSettings(
    appDataLarianFolder = resolveLarianAppDataFolder(settings),
  ) {
    if (!appDataLarianFolder) return
    if (!settings.disableLauncherTelemetry && !settings.disableLauncherModWarnings) return
    await updateLauncherPreferences(
      appDataLarianFolder,
      !settings.disableLauncherTelemetry,
      !settings.disableLauncherModWarnings,
      false,
    )
  }

  async function updateLauncherPreferences(
    appDataLarianFolder: string,
    enableTelemetry: boolean,
    enableModWarnings: boolean,
    force: boolean,
  ) {
    try {
      const updated = await settingsApi.updateLauncherPreferences(
        appDataLarianFolder,
        enableTelemetry,
        enableModWarnings,
        force,
      )
      if (
        !updated &&
        (force || settings.disableLauncherTelemetry || settings.disableLauncherModWarnings)
      ) {
        addAlert('warning', '未找到 Launcher preferences.json，跳过启动器偏好同步')
      }
    } catch (error) {
      addAlert('warning', `同步 Launcher preferences 失败：${error}`)
    }
  }

  async function deleteModCrashSanityCheckIfEnabled() {
    if (!settings.deleteModCrashSanityCheck) return
    const appDataGameFolder = resolveAppDataGameFolder(settings)
    if (!appDataGameFolder) return
    try {
      const removed = await settingsApi.deleteModCrashSanityCheck(appDataGameFolder)
      if (removed) {
        addAlert('info', '已删除 ModCrashSanityCheck')
      }
    } catch (error) {
      addAlert('warning', `清理 ModCrashSanityCheck 失败：${error}`)
    }
  }

  async function backupLastExportedOrder(exportedMods: typeof activeMods) {
    if (!settings.loadOrderPath) return
    const backupPath = `${settings.loadOrderPath}\\LastExported.json`
    const backupOrder = {
      ...buildDeploymentWritebackPlan({
        currentProfilePath: backupPath,
        currentOrderName: 'LastExported',
        exportMods: exportedMods,
        currentOrder: {
          name: 'LastExported',
          filePath: backupPath,
          isModSettings: false,
          order: exportedMods.map((mod) => ({
            uuid: mod.uuid,
            name: mod.name,
            fileName: mod.fileName,
            folder: mod.folder,
            version: mod.version,
            author: mod.author,
          })),
        },
      }).lastExportedOrder,
      filePath: backupPath,
    }
    await profileApi.saveLoadOrder(backupOrder, backupPath)
    const orders = await modApi.scanLoadOrders(settings.loadOrderPath)
    setLoadOrders(orders)
  }

  // ── 导出到 zip ───────────────────────────────────────────
  async function handleExportToZip() {
    const temporaryPakPaths: string[] = []
    try {
      const filePath = await save({
        defaultPath: directoryDefaultPath(settings.lastImportDirectoryPath, 'mods.zip'),
        filters: [{ name: '模组压缩包 (.zip / .7z / .rar)', extensions: ['zip', '7z', 'rar', 'tgz'] }],
      })
      if (!filePath || !settings.modsPath) return
      addLog('info', '开始导出模组压缩包', String(filePath))
      await saveSettings({ lastImportDirectoryPath: toParentFolder(filePath as string) })
      const state = useModStore.getState()
      const selection = buildZipExportSelection({
        activeMods: state.activeMods,
        adventureMods: state.adventureMods,
        selectedAdventureModUuid: state.selectedAdventureModUuid,
        allMods: state.allMods,
        orderName: '压缩包顺序',
      })
      const zipPreflight = buildZipExportPreflight({
        selection,
        gameDataPath: settings.gameDataPath,
      })
      if (selection.mods.length === 0) {
        addAlert('warning', '当前没有可导出的模组')
        return
      }
      if (!zipPreflight.canExport) {
        const invalidUuids = Array.from(
          new Set(zipPreflight.invalidEntries.map((entry) => entry.uuid)),
        )
        const { activeSelection, inactiveSelection } = buildSelectionByUuids({
          activeMods: state.activeMods,
          inactiveMods: state.inactiveMods,
          uuids: invalidUuids,
        })
        useUIStore.getState().setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
        useUIStore
          .getState()
          .setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
        addAlert(
          'warning',
          zipPreflight.blockers[0] ?? '当前有模组无法导出到压缩包，请先修正后再重试',
          12000,
        )
        openModHealth()
        return
      }
      const pakNames: string[] = []
      for (const mod of selection.mods) {
        if (mod.isEditorMod) {
          const tempPakName = `__bg3mm_export_${mod.folder}_${mod.uuid}.pak`
          const outputPakPath = `${settings.modsPath}\\${tempPakName}`
          await modApi.buildEditorProjectPak(settings.gameDataPath, mod.folder, outputPakPath)
          temporaryPakPaths.push(outputPakPath)
          pakNames.push(tempPakName)
        } else if (mod.fileName) {
          pakNames.push(mod.fileName)
        }
      }
      setProgress({
        active: true,
        title: '导出压缩包',
        message: '正在打包...',
        value: 0.3,
        canCancel: false,
      })
      const count = await modApi.exportOrderToZip(
        filePath as string,
        pakNames,
        settings.modsPath,
        selection.loadOrder,
      )
      resetProgress()
      const forceLoadedCount = selection.mods.filter(isOverrideMod).length
      const adventureCount = selection.mods.filter((mod) => mod.modType === 'Adventure').length
      addAlert(
        'success',
        `已导出 ${count} 个模组和当前顺序${formatZipExportBreakdown({ adventureCount, forceLoadedCount })}`,
      )
    } catch (e: any) {
      resetProgress()
      addAlert('error', `导出失败：${e}`)
    } finally {
      for (const tempPath of temporaryPakPaths) {
        try {
          await modApi.deleteModFile(tempPath, settings.modsPath)
        } catch {
          // best effort
        }
      }
    }
  }

  async function handleExportToZipAs() {
    await handleExportToZip() // 同上，都弹文件选择
  }

  // ── 导入 ─────────────────────────────────────────────────
  async function handleImportMod() {
    try {
      const filePath = await open({
        multiple: false,
        defaultPath: directoryDefaultPath(settings.lastImportDirectoryPath),
        filters: [{ name: '模组文件', extensions: ['pak', 'zip', '7z', 'rar', 'tgz'] }],
      })
      if (!filePath || !settings.modsPath) return
      const fp = filePath as string
      addLog('info', '开始导入模组文件', fp)
      await saveSettings({ lastImportDirectoryPath: toParentFolder(fp) })
      let importedZipResult: ImportZipResult | null | undefined
      if (fp.toLowerCase().match(/\.(zip|7z|rar|tgz|tar\.gz)$/)) {
        setProgress({
          active: true,
          title: '导入压缩包',
          message: fp,
          value: 0.3,
          canCancel: false,
        })
        const extracted = await importZipWithConflictChoice(fp)
        resetProgress()
        if (!extracted) return
        importedZipResult = extracted
        addAlert('success', buildImportResultSummary(extracted))
      } else {
        const importedPath = await importPakWithConflictChoice(fp)
        if (!importedPath) return
        const importedName = importedPath.split(/[\\/]/).pop() ?? '模组文件'
        const originalName = fp.split(/[\\/]/).pop() ?? importedName
        if (importedName === originalName) {
          addAlert('success', `已导入：${importedName}`)
        } else {
          addAlert('success', `已导入：${originalName} -> ${importedName}`)
        }
      }
      await handleRefresh()
      if (importedZipResult) {
        applyImportedLoadOrders(importedZipResult)
        handleImportPostflight(
          importedZipResult.loadOrder ?? importedZipResult.loadOrders[0] ?? null,
        )
      }
    } catch (e: any) {
      resetProgress()
      addAlert('error', `导入失败：${e}`)
    }
  }

  async function importPakWithConflictChoice(filePath: string) {
    const preflight = await modApi.inspectImportPak(filePath, settings.modsPath)
    if (preflight.conflictExists) {
      const choice = await requestConfirm({
        title: '导入前检查',
        message: (
          <div className="space-y-2">
            <p>{buildPakImportPreflightSummary(preflight)}</p>
            <p className="text-xs text-muted-foreground/80 font-mono break-all">{filePath}</p>
          </div>
        ),
        confirmText: '继续',
        cancelText: '取消',
      })
      if (choice !== 'confirm') {
        addAlert('info', '已取消导入')
        return null
      }
    }

    try {
      return await modApi.importModFromFile(filePath, settings.modsPath, 'Fail')
    } catch (e: any) {
      const message = String(e)
      if (!message.includes('已存在')) throw e

      const choice = await requestConfirm({
        title: '模组文件已存在',
        message: (
          <div className="space-y-2">
            <p>目标模组文件已存在。请选择如何处理冲突。</p>
            <p className="text-xs text-muted-foreground/80 font-mono break-all">{filePath}</p>
          </div>
        ),
        confirmText: '覆盖',
        alternateText: '自动重命名',
        cancelText: '取消',
      })
      if (choice === 'confirm') {
        return await modApi.importModFromFile(filePath, settings.modsPath, 'Overwrite')
      }

      if (choice === 'alternate') {
        return await modApi.importModFromFile(filePath, settings.modsPath, 'Rename')
      }

      addAlert('info', '已取消导入')
      return null
    }
  }

  async function importZipWithConflictChoice(filePath: string) {
    const preflight = await modApi.inspectImportArchive(filePath, settings.modsPath)
    const decision = buildImportPreflightDecision(preflight)

    if (!decision.canImport) {
      addAlert('error', decision.blockers.join('；'), 12000)
      return null
    }

    const shouldConfirmPreflight =
      preflight.conflictingPakFileNames.length > 0 ||
      preflight.duplicatePakFileNames.length > 0 ||
      preflight.invalidEntries.length > 0 ||
      preflight.loadOrderFileNames.length > 1

    if (shouldConfirmPreflight) {
      const choice = await requestConfirm({
        title: '导入前检查',
        message: (
          <div className="space-y-2">
            <p>{buildImportPreflightSummary(preflight)}</p>
            {preflight.conflictingPakFileNames.length > 0 && (
              <p className="text-xs text-muted-foreground/80 break-all">
                冲突文件：{preflight.conflictingPakFileNames.join('、')}
              </p>
            )}
            {preflight.duplicatePakFileNames.length > 0 && (
              <p className="text-xs text-muted-foreground/80 break-all">
                压缩包内重复模组：{preflight.duplicatePakFileNames.join('、')}
              </p>
            )}
            {preflight.loadOrderFileNames.length > 1 && preflight.preferredLoadOrderFileName && (
              <p className="text-xs text-muted-foreground/80 break-all">
                多个顺序文件中，将优先采用：{preflight.preferredLoadOrderFileName}
              </p>
            )}
            {preflight.invalidEntries.length > 0 && (
              <p className="text-xs text-muted-foreground/80 break-all">
                无效条目：{preflight.invalidEntries.join('、')}
              </p>
            )}
          </div>
        ),
        confirmText: '继续导入',
        cancelText: '取消',
      })
      if (choice !== 'confirm') {
        addAlert('info', '已取消导入')
        return null
      }
    }

    try {
      return await modApi.importOrderFromZip(filePath, settings.modsPath, 'Fail')
    } catch (e: any) {
      const message = String(e)
      if (!message.includes('已存在')) throw e

      const choice = await requestConfirm({
        title: '压缩包模组文件冲突',
        message: '压缩包中包含已存在的模组文件。请选择如何处理冲突。',
        confirmText: '覆盖',
        alternateText: '自动重命名',
        cancelText: '取消',
      })
      if (choice === 'confirm') {
        return await modApi.importOrderFromZip(filePath, settings.modsPath, 'Overwrite')
      }

      if (choice === 'alternate') {
        return await modApi.importOrderFromZip(filePath, settings.modsPath, 'Rename')
      }

      addAlert('info', '已取消导入')
      return null
    }
  }

  function applyImportedLoadOrders(result: ImportZipResult) {
    const orders =
      result.loadOrders.length > 0 ? result.loadOrders : result.loadOrder ? [result.loadOrder] : []
    const preferredSignature = result.loadOrder
      ? signatureForLoadOrder(result.loadOrder)
      : signatureForLoadOrder(orders[0] ?? { name: '', order: [], isModSettings: false })
    const merged = mergeImportedLoadOrders(loadOrders, orders, preferredSignature, {
      stripFilePath: true,
    })

    setLoadOrders(merged.orders)
    if (merged.selectedIndex >= 0) {
      setSelectedOrderIndex(merged.selectedIndex)
    }

    if (merged.preferredOrder) {
      applyLoadOrder(merged.preferredOrder)
      markCurrentOrderSaved(merged.preferredOrder.name)
    }
  }

  function applyImportedStandaloneOrder(
    order: LoadOrder,
    options: {
      preserveFilePath?: boolean
      successMessage: string
    },
  ) {
    const merged = mergeImportedLoadOrders(loadOrders, [order], signatureForLoadOrder(order), {
      stripFilePath: !(options.preserveFilePath ?? false),
    })

    setLoadOrders(merged.orders)
    if (merged.selectedIndex >= 0) {
      setSelectedOrderIndex(merged.selectedIndex)
    }

    if (merged.preferredOrder) {
      applyLoadOrder(merged.preferredOrder)
      markCurrentOrderSaved(merged.preferredOrder.name)
      addAlert('success', options.successMessage.replace('{name}', merged.preferredOrder.name))
      return merged.preferredOrder
    }

    return null
  }

  async function confirmProceedWithUnsavedOrderChanges(targetLabel: string) {
    const state = useModStore.getState()
    if (!state.hasUnsavedOrderChanges) return true

    const currentOrder = loadOrders[selectedOrderIndex]
    if (currentOrder?.filePath) {
      const choice = await requestConfirm({
        title: '当前顺序尚未保存',
        message: `执行“${targetLabel}”前，当前顺序“${currentOrder.name}”有未保存改动。是否先保存当前顺序？`,
        confirmText: '保存并继续',
        alternateText: '不保存继续',
        cancelText: '取消',
      })

      if (choice === 'cancel') return false
      if (choice === 'alternate') return true

      try {
        const order = {
          ...state.getCurrentOrderAsLoadOrder(currentOrder.name),
          filePath: currentOrder.filePath,
        }
        await profileApi.saveLoadOrder(order, currentOrder.filePath)
        useModStore.getState().updateLoadOrder(selectedOrderIndex, order)
        useModStore.getState().markCurrentOrderSaved(order.name)
        addAlert('success', `已保存当前顺序：${order.name}`)
        return true
      } catch (error) {
        addAlert('error', `保存当前顺序失败：${String(error)}`)
        return false
      }
    }

    const choice = await requestConfirm({
      title: '当前顺序尚未保存',
      message: `执行“${targetLabel}”前，当前顺序“${state.currentOrderReferenceName || '当前顺序'}”有未保存改动。继续会丢失这些改动。`,
      confirmText: '继续',
      cancelText: '取消',
      danger: true,
    })
    return choice === 'confirm'
  }

  function capturePreChangeSnapshot(reason: string) {
    const state = useModStore.getState()
    state.captureOrderSnapshot(
      reason,
      loadOrders[selectedOrderIndex]?.name || state.currentOrderReferenceName || '当前顺序',
    )
  }

  function handleRestoreLastOrderSnapshot() {
    const restored = restoreLastOrderSnapshot()
    if (!restored) {
      addAlert('warning', '当前没有可恢复的顺序快照')
      return
    }

    const snapshot = useModStore.getState().lastOrderSnapshot
    addAlert('success', `已恢复快照：${snapshot?.reason || '最近一次顺序快照'}`, 9000)
  }

  async function writeCurrentProfileWithBackup(options: {
    activityLabel: string
    successMessage: string
    lastExportedBackupWarningPrefix: string
  }) {
    if (!currentProfilePath || !settings.profilesPath) {
      throw new Error('请先选择配置文件')
    }

    const state = useModStore.getState()
    const exported = resolveExportOrder(state)
    const currentOrderName = loadOrders[selectedOrderIndex]?.name || '当前顺序'
    const deploymentPlan = buildDeploymentWritebackPlan({
      currentProfilePath: currentProfilePath,
      currentOrderName,
      exportMods: exported.mods,
      currentOrder: state.getCurrentOrderAsLoadOrder(currentOrderName),
    })

    addLog('info', options.activityLabel, currentProfilePath)
    let backupPath = ''

    try {
      backupPath = await profileApi.backupModSettings(currentProfilePath, settings.profilesPath)
    } catch (error) {
      throw new ProfileWritebackError({
        stage: 'backup',
        originalMessage: String(error),
      })
    }

    try {
      await deleteModCrashSanityCheckIfEnabled()
      await state.saveToModSettings(currentProfilePath)
      markCurrentOrderSaved(currentOrderName)
      await saveLastDeploymentSession({
        ...deploymentPlan.session,
        backupPath,
      })
    } catch (error) {
      throw new ProfileWritebackError({
        stage: 'write',
        backupPath,
        originalMessage: String(error),
      })
    }

    try {
      await backupLastExportedOrder(exported.mods)
    } catch (backupError) {
      addAlert('warning', `${options.lastExportedBackupWarningPrefix}：${backupError}`)
    }

    try {
      await updateLauncherPreferencesForExport(exported.mods.length > 0)
      await applyCurrentProfileOrder()
      await refreshSavedLoadOrdersIntoStore()
      if (shouldRefreshBackupViews({ modSettingsBackupsOpen, recoveryCenterOpen })) {
        await refreshModSettingsBackups()
      }
    } catch (error) {
      throw new ProfileWritebackError({
        stage: 'follow-up',
        backupPath,
        originalMessage: String(error),
      })
    }

    announceRecoveryOperationResult('success', options.successMessage)
  }

  async function maybeWriteBackCurrentProfileAfterImport(sourceLabel: string) {
    if (!currentProfilePath || !settings.profilesPath) return

    const choice = await requestConfirm({
      title: '同步当前 Profile',
      message: (
        <div className="space-y-2">
          <p>{sourceLabel} 已应用到界面当前顺序。</p>
          <p>是否立即回写到当前 profile 的 `modsettings.lsx`？写入前会自动备份。</p>
          <p className="text-xs text-muted-foreground/80 font-mono break-all">{currentProfilePath}</p>
        </div>
      ),
      confirmText: '写回当前 Profile',
      cancelText: '暂不写回',
    })
    if (choice !== 'confirm') return

    try {
      await writeCurrentProfileWithBackup({
        activityLabel: '开始回写当前 profile',
        successMessage: '已回写当前 profile，并同步刷新当前界面顺序',
        lastExportedBackupWarningPrefix: '已回写当前 profile，但保存 LastExported 备份失败',
      })
    } catch (e: any) {
      if (useModStore.getState().missingMods.length > 0) {
        openMissingMods()
      }
      const feedback = describeProfileWritebackFailure({
        actionLabel: '已导入，但回写当前 profile',
        error: e,
      })
      addAlert(feedback.level, feedback.message, 12000)
      if (feedback.shouldOpenBackups) {
        await handleOpenModSettingsBackups()
      }
      if (feedback.shouldOpenRecoveryCenter) {
        await handleOpenRecoveryCenter()
      }
    }
  }

  function removeMissingModsFromCurrentImportPostflight() {
    const missingMods = [...useModStore.getState().missingMods]
    if (missingMods.length === 0) {
      addAlert('warning', '当前没有可移除的缺失条目')
      return
    }

    document.dispatchEvent(
      new CustomEvent('import-postflight:missing-mods-removed', {
        detail: {
          missingMods,
        },
      }),
    )
    useModStore.getState().clearMissingMods()
    addAlert('success', `已从当前导入顺序中移除 ${missingMods.length} 个缺失条目`, 9000)
  }

  function autoFixImportPostflightHealthIssues() {
    const modState = useModStore.getState()
    const dependencyResult = modState.autoActivateDependencies()
    document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))

    if (dependencyResult.activatedCount > 0) {
      if (dependencyResult.missingCount > 0) {
        addAlert(
          'warning',
          `已自动启用 ${dependencyResult.activatedCount} 个依赖，但仍有 ${dependencyResult.missingCount} 个依赖缺失`,
          10000,
        )
        return
      }
      if (dependencyResult.unresolvedCycleCount > 0) {
        addAlert(
          'warning',
          `已自动启用 ${dependencyResult.activatedCount} 个依赖并调整顺序，但仍有循环依赖需要手动处理`,
          10000,
        )
        return
      }
      addAlert(
        'success',
        dependencyResult.movedCount > 0
          ? `已自动启用 ${dependencyResult.activatedCount} 个依赖，并修复 ${dependencyResult.movedCount} 个顺序问题`
          : `已自动启用 ${dependencyResult.activatedCount} 个依赖`,
        9000,
      )
      return
    }

    const sorted = sortModsByDependencies(modState.activeMods)
    if (sorted.movedCount > 0) {
      useModStore.getState().reorderActiveMods(sorted.sortedMods)
      document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))
      if (sorted.unresolvedCycleUuids.length > 0) {
        addAlert(
          'warning',
          `已调整 ${sorted.movedCount} 个模组位置，但仍有循环依赖需要手动检查`,
          10000,
        )
      } else {
        addAlert('success', `已修复 ${sorted.movedCount} 个依赖顺序问题`, 9000)
      }
      return
    }

    addAlert('success', '当前没有可自动修复的依赖或顺序问题')
  }

  async function confirmApplyCurrentOrderToProfile(sourceLabel: string, orderName: string) {
    if (!currentProfilePath || !settings.profilesPath) {
      addAlert('warning', '请先选择配置文件')
      return
    }

    const choice = await requestConfirm({
      title: '应用顺序到当前 Profile',
      message: (
        <div className="space-y-2">
          <p>{sourceLabel}，准备写回当前 profile 的 `modsettings.lsx`。</p>
          <p>写入前会自动创建备份，并可在恢复中心里回滚最近部署。</p>
          <p className="text-xs text-muted-foreground/80 font-mono break-all">{currentProfilePath}</p>
        </div>
      ),
      confirmText: `应用“${orderName}”`,
      cancelText: '取消',
    })
    if (choice !== 'confirm') return

    try {
      await writeCurrentProfileWithBackup({
        activityLabel: `开始将顺序“${orderName}”写回当前 profile`,
        successMessage: `已将顺序“${orderName}”写回当前 profile，并同步刷新当前界面顺序`,
        lastExportedBackupWarningPrefix: `已将顺序“${orderName}”写回当前 profile，但保存 LastExported 备份失败`,
      })
    } catch (e: any) {
      if (useModStore.getState().missingMods.length > 0) {
        openMissingMods()
      }
      const feedback = describeProfileWritebackFailure({
        actionLabel: '应用顺序到当前 profile',
        error: e,
      })
      addAlert(feedback.level, feedback.message, 12000)
      if (feedback.shouldOpenBackups) {
        await handleOpenModSettingsBackups()
      }
      if (feedback.shouldOpenRecoveryCenter) {
        await handleOpenRecoveryCenter()
      }
    }
  }
  function formatZipExportBreakdown({
    adventureCount,
    forceLoadedCount,
  }: {
    adventureCount: number
    forceLoadedCount: number
  }) {
    const parts = []
    if (adventureCount > 0) parts.push(`${adventureCount} 个战役模组`)
    if (forceLoadedCount > 0) parts.push(`${forceLoadedCount} 个强制加载模组`)
    return parts.length > 0 ? `（含 ${parts.join('、')}）` : ''
  }

  async function handleImportOrderFromFile() {
    try {
      const canProceed = await confirmProceedWithUnsavedOrderChanges('从文件导入顺序')
      if (!canProceed) return
      capturePreChangeSnapshot('导入顺序文件前')
      const filePath = await open({
        multiple: false,
        defaultPath: directoryDefaultPath(settings.lastLoadedOrderFilePath),
        filters: [{ name: '加载顺序', extensions: ['json', 'txt', 'tsv'] }],
      })
      if (!filePath) return
      addLog('info', '开始从文件导入顺序', String(filePath))
      await saveSettings({ lastLoadedOrderFilePath: toParentFolder(filePath as string) })
      const order = await profileApi.loadLoadOrder(filePath as string)
      const appliedOrder = applyImportedStandaloneOrder(order, {
        preserveFilePath: true,
        successMessage: '已导入顺序：{name}',
      })
      if (appliedOrder) {
        await maybeWriteBackCurrentProfileAfterImport(`已导入顺序“${appliedOrder.name}”`)
      }
    } catch (e: any) {
      addAlert('error', `导入失败：${e}`)
    }
  }

  async function handleImportOrderFromSave() {
    try {
      const canProceed = await confirmProceedWithUnsavedOrderChanges('从存档导入到当前顺序')
      if (!canProceed) return
      capturePreChangeSnapshot('从存档导入当前顺序前')
      const filePath = await open({
        multiple: false,
        defaultPath: directoryDefaultPath(settings.lastLoadedOrderFilePath),
        filters: [{ name: '存档文件', extensions: ['lsv'] }],
      })
      if (!filePath) return
      addLog('info', '开始从存档导入到当前顺序', String(filePath))
      await saveSettings({ lastLoadedOrderFilePath: toParentFolder(filePath as string) })
      const entries = await profileApi.importOrderFromSave(filePath as string)
      const existing = loadOrders[selectedOrderIndex]
      const order: LoadOrder = existing
        ? {
            ...existing,
            order: entries.map((e: any) => ({ uuid: e.uuid, name: e.name })),
          }
        : {
            name: '从存档导入',
            order: entries.map((e: any) => ({ uuid: e.uuid, name: e.name })),
            isModSettings: false,
          }

      if (existing) {
        const { updateLoadOrder } = useModStore.getState()
        updateLoadOrder(selectedOrderIndex, order)
      } else {
        const { addLoadOrder } = useModStore.getState()
        addLoadOrder(order)
      }

      applyLoadOrder(order)
      markCurrentOrderSaved(order.name)
      addAlert('success', `已将存档顺序导入到当前顺序（${entries.length} 个模组）`)
      handleImportPostflight(order)
      await maybeWriteBackCurrentProfileAfterImport('已将存档顺序导入当前顺序')
    } catch (e: any) {
      addAlert('error', `导入失败：${e}`)
    }
  }

  async function handleImportOrderFromSaveAsNew() {
    try {
      const canProceed = await confirmProceedWithUnsavedOrderChanges('从存档导入为新顺序')
      if (!canProceed) return
      capturePreChangeSnapshot('从存档导入新顺序前')
      const filePath = await open({
        multiple: false,
        defaultPath: directoryDefaultPath(settings.lastLoadedOrderFilePath),
        filters: [{ name: '存档文件', extensions: ['lsv'] }],
      })
      if (!filePath) return
      addLog('info', '开始从存档导入为新顺序', String(filePath))
      await saveSettings({ lastLoadedOrderFilePath: toParentFolder(filePath as string) })
      const entries = await profileApi.importOrderFromSave(filePath as string)
      const order: LoadOrder = {
        name: '从存档导入',
        order: entries.map((e: any) => ({ uuid: e.uuid, name: e.name })),
        isModSettings: false,
      }
      const appliedOrder = applyImportedStandaloneOrder(order, {
        successMessage: `已从存档导入为新顺序（${entries.length} 个模组）`,
      })
      if (appliedOrder) {
        handleImportPostflight(appliedOrder)
        await maybeWriteBackCurrentProfileAfterImport('已将存档顺序导入为新顺序并应用')
      }
    } catch (e: any) {
      addAlert('error', `导入失败：${e}`)
    }
  }

  async function handleRenameSave() {
    try {
      const startDir = currentProfilePath
        ? `${toParentFolder(currentProfilePath)}\\Savegames`
        : undefined
      const filePath = await open({
        multiple: false,
        defaultPath: directoryDefaultPath(settings.lastLoadedOrderFilePath, startDir),
        filters: [{ name: 'BG3 存档', extensions: ['lsv'] }],
      })
      if (!filePath) return

      const sourcePath = filePath as string
      await saveSettings({ lastLoadedOrderFilePath: toParentFolder(sourcePath) })
      const sourceName =
        sourcePath
          .split(/[\\/]/)
          .pop()
          ?.replace(/\.lsv$/i, '') || 'Save'
      const outputPath = await save({
        defaultPath: `${toParentFolder(sourcePath)}\\${sourceName}_1.lsv`,
        filters: [{ name: 'BG3 存档', extensions: ['lsv'] }],
      })
      if (!outputPath) return
      await saveSettings({ lastLoadedOrderFilePath: toParentFolder(outputPath as string) })

      const renamed = await profileApi.renameSave(sourcePath, outputPath as string)
      addAlert('success', `已重命名存档：${renamed}`)
    } catch (e: any) {
      addAlert('error', `重命名存档失败：${e}`)
    }
  }

  async function handleImportFromZip() {
    try {
      const canProceed = await confirmProceedWithUnsavedOrderChanges('从压缩包导入顺序和模组')
      if (!canProceed) return
      capturePreChangeSnapshot('从压缩包导入顺序前')
      const filePath = await open({
        multiple: false,
        defaultPath: directoryDefaultPath(settings.lastImportDirectoryPath),
        filters: [{ name: '模组压缩包 (.zip / .7z / .rar)', extensions: ['zip', '7z', 'rar', 'tgz'] }],
      })
      if (!filePath || !settings.modsPath) return
      addLog('info', '开始从压缩包导入顺序和模组', String(filePath))
      await saveSettings({ lastImportDirectoryPath: toParentFolder(filePath as string) })
      setProgress({
        active: true,
        title: '导入压缩包',
        message: '正在解压...',
        value: 0.3,
        canCancel: false,
      })
      const extracted = await importZipWithConflictChoice(filePath as string)
      resetProgress()
      if (!extracted) return
      await handleRefresh()
      if (extracted.loadOrder || extracted.loadOrders.length > 0) {
        applyImportedLoadOrders(extracted)
      }
      addAlert('success', buildImportResultSummary(extracted))
      handleImportPostflight(extracted.loadOrder ?? extracted.loadOrders[0] ?? null)
      if (extracted.loadOrder || extracted.loadOrders.length > 0) {
        const importedOrderName =
          extracted.loadOrder?.name ?? extracted.loadOrders[0]?.name ?? '压缩包顺序'
        await maybeWriteBackCurrentProfileAfterImport(`已从压缩包导入并应用“${importedOrderName}”`)
      }
    } catch (e: any) {
      resetProgress()
      addAlert('error', `导入失败：${e}`)
    }
  }

  function handleImportPostflight(importedOrder: LoadOrder | null) {
    const state = useModStore.getState()
    const postflight = buildImportPostflight({
      importedOrder,
      activeMods: state.activeMods,
      inactiveMods: state.inactiveMods,
      adventureMods: state.adventureMods,
      selectedAdventureModUuid: state.selectedAdventureModUuid,
      skippedMods: state.skippedMods,
    })
    const decision = decideImportPostflightState(postflight)

    if (decision.shouldClearMissingMods) {
      state.clearMissingMods()
    } else {
      state.setMissingMods(decision.nextMissingMods)
    }

    if (decision.shouldRetainImportedOrder) {
      addAlert('warning', postflight.summaryText, 9000)
      setImportPostflightSourceOrder(importedOrder)
      if (postflight.primaryAction === 'open-missing-mods') {
        openMissingMods()
      } else if (postflight.primaryAction === 'open-skipped-mods') {
        openSkippedMods()
      } else if (postflight.primaryAction === 'open-mod-health') {
        openModHealth()
      }
    } else {
      setImportPostflightSourceOrder(null)
    }
  }

  async function handleExportToText() {
    try {
      const filePath = await save({
        defaultPath: 'load-order.txt',
        filters: [{ name: '文本文件', extensions: ['txt', 'tsv'] }],
      })
      if (!filePath) return
      const isTsv = String(filePath).toLowerCase().endsWith('.tsv')
      const lines = isTsv
        ? [
            'Index\tName\tAuthor\tFileName\tTags\tDependencies\tURL',
            ...activeMods.map((m, i) => {
              const urls = [
                m.workshopId
                  ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${m.workshopId}`
                  : '',
                m.nexusModId ? `https://www.nexusmods.com/baldursgate3/mods/${m.nexusModId}` : '',
              ].filter(Boolean)
              const index = isOverrideMod(m) ? 'Override' : String(i + 1)
              return `${index}\t${m.name}\t${m.author}\t${m.fileName}\t${(m.tags ?? []).join(', ')}\t${m.dependencies.join(', ')}\t${urls.join(';')}`
            }),
          ].join('\n')
        : activeMods
            .map((m, i) => {
              const urls = [
                m.workshopId
                  ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${m.workshopId}`
                  : '',
                m.nexusModId ? `https://www.nexusmods.com/baldursgate3/mods/${m.nexusModId}` : '',
              ]
                .filter(Boolean)
                .join(';')
              const index = isOverrideMod(m) ? 'Override' : `${i + 1}.`
              return urls
                ? `${index} ${m.name} (${m.fileName}) ${urls}`
                : `${index} ${m.name} (${m.fileName})`
            })
            .join('\n')
      await modApi.exportOrderToText(lines, filePath as string)
      addAlert('success', '加载顺序已导出为文本')
    } catch (e: any) {
      addAlert('error', `导出失败：${e}`)
    }
  }

  async function handleLaunch() {
    if (
      settings.launchType !== 'Steam' &&
      !settings.gameExecutablePath &&
      !settings.customLaunchAction
    ) {
      addAlert('warning', '请先配置游戏路径或自定义启动命令')
      return
    }
    try {
      await deleteModCrashSanityCheckIfEnabled()
      await updateLauncherPreferencesFromSettings()
      await modApi.launchGameWithOptions(settings)
      addAlert('success', '游戏已启动')
    } catch (e: any) {
      addAlert('error', `启动失败：${e}`)
    }
  }

  function handleOpenModsFolder() {
    if (settings.modsPath) settingsApi.openFolder(settings.modsPath)
  }

  function handleOpenGameFolder() {
    if (settings.gameExecutablePath) modApi.openGameFolder(settings.gameExecutablePath)
  }

  function handleOpenLogsFolder() {
    const logsPath = resolveLogsPath(settings)
    if (logsPath) modApi.openLogsFolder(logsPath)
  }

  
  async function handleOpenWorkshopFolder() {
    try {
      const workshopPath = await settingsApi.getWorkshopPath()
      await settingsApi.openFolder(workshopPath)
    } catch (e: any) {
      addAlert('error', `打开 Steam Workshop 文件夹失败：${e}`)
    }
  }

  async function handleInstallScriptExtender() {
    if (!settings.gameExecutablePath && !settings.gameDataPath) {
      addAlert('warning', '请先在设置中配置 BG3 可执行文件路径或 Data 目录')
      return
    }

    try {
      setProgress({
        active: true,
        title: '安装 Script Extender',
        message: '正在下载并安装...',
        value: 0.3,
        canCancel: false,
      })
      const result = await settingsApi.installScriptExtender(
        settings.gameExecutablePath,
        settings.gameDataPath || undefined,
      )
      resetProgress()
      addAlert('success', `${result.message}（${result.releaseTag} / ${result.assetName}）`, 8000)
    } catch (e: any) {
      resetProgress()
      addAlert('error', `安装 Script Extender 失败：${e}`)
    }
  }

  function handleExtractSelectedMods() {
    document.dispatchEvent(new CustomEvent('mainModView:action', { detail: 'extractSelected' }))
  }

  function handleExtractSelectedAdventure() {
    document.dispatchEvent(new CustomEvent('mainModView:action', { detail: 'extractAdventure' }))
  }

  function handleSpeakActiveOrder() {
    document.dispatchEvent(new CustomEvent('toolbar:speakActiveOrder'))
  }

  function handleStopSpeaking() {
    document.dispatchEvent(new CustomEvent('toolbar:stopSpeaking'))
  }

  async function handleBackupCurrentModSettings() {
    if (!currentProfilePath || !settings.profilesPath) {
      addAlert('warning', '请先选择配置文件')
      return
    }

    try {
      addLog('info', '开始备份 modsettings', currentProfilePath)
      const backupPath = await profileApi.backupModSettings(
        currentProfilePath,
        settings.profilesPath,
      )
      if (shouldRefreshBackupViews({ modSettingsBackupsOpen, recoveryCenterOpen })) {
        await refreshModSettingsBackups()
      }
      addAlert('success', `已创建 modsettings 备份：${backupPath}`, 9000)
    } catch (e: any) {
      addAlert('error', `备份 modsettings 失败：${e}`)
    }
  }

  async function refreshModSettingsBackups() {
    if (!currentProfilePath || !settings.profilesPath) {
      addAlert('warning', '请先选择配置文件')
      return
    }
    const requestId = backupRequestIdRef.current + 1
    backupRequestIdRef.current = requestId
    const requestedProfilePath = currentProfilePath
    setModSettingsBackupsLoading(true)
    try {
      const backups = await profileApi.listModSettingsBackups(
        requestedProfilePath,
        settings.profilesPath,
      )
      if (
        !shouldApplyBackupRequestResult({
          requestId,
          latestRequestId: backupRequestIdRef.current,
          requestedProfilePath,
          currentProfilePath: useSettingsStore.getState().currentProfilePath,
        })
      ) {
        return
      }
      setModSettingsBackups(backups)
    } catch (e: any) {
      if (
        shouldReportBackupRequestError({
          requestId,
          latestRequestId: backupRequestIdRef.current,
          requestedProfilePath,
          currentProfilePath: useSettingsStore.getState().currentProfilePath,
        })
      ) {
        addAlert('error', `读取 modsettings 备份失败：${e}`)
      }
    } finally {
      if (requestId === backupRequestIdRef.current) {
        setModSettingsBackupsLoading(false)
      }
    }
  }

  async function handleOpenModSettingsBackups() {
    if (!currentProfilePath || !settings.profilesPath) {
      addAlert('warning', '请先选择配置文件')
      return
    }
    setModSettingsBackupsOpen(true)
    await refreshModSettingsBackups()
  }

  async function handleOpenRecoveryCenter() {
    setRecoveryCenterOpen(true)
    if (currentProfilePath && settings.profilesPath) {
      await refreshModSettingsBackups()
    }
  }

  async function handleRestoreCurrentModSettingsBackup(backup?: ModSettingsBackupInfo) {
    if (!currentProfilePath || !settings.profilesPath) {
      addAlert('warning', '请先选择配置文件')
      return
    }

    const backupLabel = backup?.fileName ?? '最新备份'
    const choice = await requestConfirm({
      title: '恢复 modsettings 备份',
      message: (
        <div className="space-y-2">
          <p>将使用 {backupLabel} 覆盖当前配置文件的 modsettings.lsx。</p>
          <p>当前文件会先保存为一份 pre-restore 备份。</p>
          <p className="text-xs text-muted-foreground/80 font-mono break-all">{currentProfilePath}</p>
        </div>
      ),
      confirmText: '恢复备份',
      cancelText: '取消',
      danger: true,
    })
    if (choice !== 'confirm') return

    try {
      capturePreChangeSnapshot(`恢复 modsettings 备份 ${backupLabel} 前`)
      addLog('warning', '开始恢复 modsettings 备份', backup?.filePath ?? currentProfilePath)
      await profileApi.restoreModSettingsBackup(
        currentProfilePath,
        settings.profilesPath,
        backup?.filePath,
      )
      const followUpIssues: Array<'profile-order' | 'saved-orders' | 'backup-list'> = []
      let restoredProfileOrder: LoadOrder | null = null
      try {
        await applyCurrentProfileOrder()
        restoredProfileOrder = useModStore
          .getState()
          .getCurrentOrderAsLoadOrder(
            `${settings.currentProfileName || '当前 Profile'} (modsettings)`,
          )
      } catch {
        followUpIssues.push('profile-order')
      }
      if (
        !shouldKeepLastDeploymentSessionAfterBackupRestore(
          settings.lastDeploymentSession,
          currentProfilePath,
          restoredProfileOrder,
        )
      ) {
        if (
          shouldClearLastDeploymentSessionAfterProfileRestore(
            settings.lastDeploymentSession,
            currentProfilePath,
          )
        ) {
          await saveLastDeploymentSession(null)
        }
      }
      try {
        await refreshSavedLoadOrdersIntoStore()
      } catch {
        followUpIssues.push('saved-orders')
      }
      try {
        await refreshModSettingsBackups()
      } catch {
        followUpIssues.push('backup-list')
      }
      const outcome = buildProfileRestoreOutcome({
        successMessage: `已恢复备份 ${backupLabel}`,
        followUpIssues,
      })
      announceRecoveryOperationResult(outcome.level, outcome.message)
    } catch (e: any) {
      addAlert('error', `恢复 modsettings 备份失败：${e}`)
    }
  }

  async function handleRestoreLastDeployedOrder() {
    const session = settings.lastDeploymentSession
    if (!session || !settings.loadOrderPath) {
      addAlert('warning', '当前还没有最近部署顺序可恢复')
      return
    }
    if (!isLastDeploymentSessionForProfile(session, currentProfilePath)) {
      addAlert('warning', lastDeploymentSessionContext.detail, 12000)
      return
    }

    const canProceed = await confirmProceedWithUnsavedOrderChanges('恢复最近已部署顺序')
    if (!canProceed) return

    const snapshotPath = `${settings.loadOrderPath}\\LastExported.json`
    capturePreChangeSnapshot('恢复最近已部署顺序前')

    try {
      addLog('info', '开始恢复最近已部署顺序', snapshotPath)
      const loaded = await profileApi.loadLoadOrder(snapshotPath)
      const snapshotValidation = validateLastDeployedSnapshot({
        session,
        loadedOrder: loaded,
        snapshotPath,
      })
      if (!snapshotValidation.ok) {
        if (snapshotValidation.shouldClearSession) {
          await saveLastDeploymentSession(null)
        }
        addAlert(snapshotValidation.level, snapshotValidation.message, 12000)
        return
      }
      const restored = restoreLastDeployedOrderIntoList({
        session,
        existingOrders: loadOrders,
        loadedOrder: loaded,
        snapshotPath,
      })

      setLoadOrders(restored.orders)
      if (restored.selectedIndex >= 0) {
        setSelectedOrderIndex(restored.selectedIndex)
      }
      applyLoadOrder(restored.restoredOrder)
      markCurrentOrderSaved(restored.restoredOrder.name)
      announceRecoveryOperationResult(
        'success',
        `已恢复最近部署到游戏的顺序：${restored.restoredOrder.name}`,
      )
    } catch (e: any) {
      const failure = classifyLastDeployedOrderRestoreFailure({
        error: String(e),
        snapshotPath,
      })
      if (failure.shouldClearSession) {
        await saveLastDeploymentSession(null)
      }
      addAlert(failure.level, failure.message, 12000)
    }
  }

  async function handleClearOrderSnapshots() {
    const choice = await requestConfirm({
      title: '清空顺序快照',
      message: (
        <div className="space-y-2">
          <p>这会移除当前保存的顺序恢复点，但不会改动当前已激活顺序。</p>
          <p className="text-xs text-muted-foreground/80">
            之后仍会在导入顺序、切换顺序或切换 profile 前自动创建新的快照。
          </p>
        </div>
      ),
      confirmText: '清空快照',
      cancelText: '取消',
      danger: true,
    })
    if (choice !== 'confirm') return

    clearOrderSnapshots()
    addAlert('success', '已清空顺序快照历史')
  }

  function handleRestoreOrderSnapshot(snapshotId?: string) {
    const restored = snapshotId ? restoreOrderSnapshot(snapshotId) : restoreLastOrderSnapshot()
    if (!restored) {
      addAlert('warning', '当前没有可恢复的顺序快照')
      return
    }
    const snapshot = snapshotId
      ? useModStore.getState().orderSnapshots.find((item) => item.id === snapshotId)
      : useModStore.getState().lastOrderSnapshot
    announceRecoveryOperationResult(
      'success',
      `已恢复快照：${snapshot?.reason || '最近一次顺序快照'}`,
    )
  }

  // ── 菜单定义 ─────────────────────────────────────────────
  const shortcuts = getKeybindingMap(settings)
  const exportToGameMenuItems: MenuItemDef[] = [
    {
      label: '打开导出的 modsettings 文件',
      onClick: () => currentProfilePath && settingsApi.openFile(currentProfilePath),
      disabled: !currentProfilePath,
    },
    {
      label: '打开导出的 modsettings 文件夹',
      onClick: () =>
        currentProfilePath && settingsApi.openFolder(toParentFolder(currentProfilePath)),
      disabled: !currentProfilePath,
    },
    {
      label: '复制导出路径',
      onClick: () => currentProfilePath && writeText(currentProfilePath),
      disabled: !currentProfilePath,
    },
    { separator: true },
    {
      label: '打开恢复中心',
      onClick: () => void handleOpenRecoveryCenter(),
    },
    {
      label: '将当前顺序写回到当前 Profile',
      onClick: () =>
        document.dispatchEvent(
          new CustomEvent('toolbar:writeCurrentOrderToProfile', {
            detail: {
              orderName: loadOrders[selectedOrderIndex]?.name || '当前顺序',
              sourceLabel: '已准备将当前顺序写回',
            },
          }),
        ),
      disabled: !currentProfilePath,
    },
    { separator: true },
    {
      label: '备份当前 modsettings',
      onClick: handleBackupCurrentModSettings,
      disabled: !currentProfilePath,
    },
    {
      label: '恢复 modsettings 备份...',
      onClick: handleOpenModSettingsBackups,
      disabled: !currentProfilePath,
    },
    {
      label: '回滚最近一次部署',
      onClick: handleRollbackLastDeployment,
      disabled: !canRollbackCurrentProfileDeployment,
    },
    {
      label: '恢复最近顺序快照',
      onClick: handleRestoreLastOrderSnapshot,
      disabled: !lastOrderSnapshot,
    },
    { separator: true },
    { label: '打开应用日志', onClick: openLogs },
    {
      label: '复制应用日志',
      onClick: () => void copyLogsToClipboard(),
      disabled: logs.length === 0,
    },
    { label: '清空应用日志', onClick: clearLogs, disabled: logs.length === 0 },
    { separator: true },
    {
      label: '复制当前顺序到剪贴板',
      shortcut: shortcuts.copyOrderToClipboard,
      onClick: handleCopyOrderToClipboard,
    },
    { label: '复制当前顺序为 Markdown', onClick: handleCopyOrderAsMarkdown },
    { label: '复制当前顺序为 Markdown（含来源）', onClick: handleCopyOrderAsLinkedMarkdown },
    { label: '导出顺序为文本...', shortcut: shortcuts.exportToText, onClick: handleExportToText },
  ]
  const fileMenu: MenuDef = {
    label: '文件',
    items: [
      { label: '导入模组...', shortcut: shortcuts.importMod, onClick: handleImportMod },
      { label: '新建顺序', shortcut: shortcuts.newOrder, onClick: handleNewOrder },
      { separator: true },
      { label: '保存顺序', shortcut: shortcuts.saveOrder, onClick: handleSaveOrder },
      { label: '另存为...', shortcut: shortcuts.saveOrderAs, onClick: handleSaveOrderAs },
      {
        label: '复制当前顺序到剪贴板',
        shortcut: shortcuts.copyOrderToClipboard,
        onClick: handleCopyOrderToClipboard,
      },
      { label: '复制当前顺序为 Markdown', onClick: handleCopyOrderAsMarkdown },
      { label: '复制当前顺序为 Markdown（含来源）', onClick: handleCopyOrderAsLinkedMarkdown },
      {
        label: '复制选中模组 UUID',
        shortcut: shortcuts.copySelectedModUuids,
        onClick: handleCopySelectedModUuids,
      },
      {
        label: '对比当前顺序与已保存顺序',
        shortcut: shortcuts.compareCurrentOrder,
        onClick: () => document.dispatchEvent(new CustomEvent('toolbar:compareCurrentOrder')),
      },
      { separator: true },
      {
        label: '从存档导入到当前顺序...',
        shortcut: shortcuts.importFromSave,
        onClick: handleImportOrderFromSave,
      },
      {
        label: '从存档导入为新顺序...',
        shortcut: shortcuts.importFromSaveAsNew,
        onClick: handleImportOrderFromSaveAsNew,
      },
      { label: '重命名存档...', shortcut: shortcuts.renameSave, onClick: handleRenameSave },
      {
        label: '从文件导入顺序...',
        shortcut: shortcuts.importOrderFromFile,
        onClick: handleImportOrderFromFile,
      },
      {
        label: '从压缩包导入顺序和模组...',
        shortcut: shortcuts.importOrderFromZip,
        onClick: handleImportFromZip,
      },
      { separator: true },
      { label: '导出顺序到游戏', shortcut: shortcuts.exportToGame, onClick: handleExportToGame },
      { label: '打开恢复中心', onClick: () => void handleOpenRecoveryCenter() },
      {
        label: '将当前顺序写回到当前 Profile',
        onClick: () =>
          document.dispatchEvent(
            new CustomEvent('toolbar:writeCurrentOrderToProfile', {
              detail: {
                orderName: loadOrders[selectedOrderIndex]?.name || '当前顺序',
                sourceLabel: '已准备将当前顺序写回',
              },
            }),
          ),
        disabled: !currentProfilePath,
      },
      {
        label: '备份当前 modsettings',
        onClick: handleBackupCurrentModSettings,
        disabled: !currentProfilePath,
      },
      {
        label: '管理 modsettings 备份...',
        onClick: handleOpenModSettingsBackups,
        disabled: !currentProfilePath,
      },
      {
        label: '回滚最近一次部署',
        onClick: handleRollbackLastDeployment,
        disabled: !canRollbackCurrentProfileDeployment,
      },
      { label: '导出顺序为文本...', shortcut: shortcuts.exportToText, onClick: handleExportToText },
      {
        label: '导出激活模组到压缩包',
        shortcut: shortcuts.exportToZip,
        onClick: handleExportToZip,
      },
      {
        label: '导出激活模组到压缩包（另存为）',
        shortcut: shortcuts.exportToZipAs,
        onClick: handleExportToZipAs,
      },
      { separator: true },
      { label: '刷新', shortcut: shortcuts.refresh, onClick: handleRefresh },
    ],
  }

  const editMenu: MenuDef = {
    label: '编辑',
    items: [
      {
        label: '移动选中到对面列表',
        shortcut: shortcuts.swapSelected,
        onClick: () => dispatchMainAction('swapSelected'),
      },
      {
        label: '聚焦已激活列表',
        shortcut: shortcuts.focusActive,
        onClick: () => dispatchMainAction('focusActive'),
      },
      {
        label: '聚焦未激活列表',
        shortcut: shortcuts.focusInactive,
        onClick: () => dispatchMainAction('focusInactive'),
      },
      {
        label: '切换列表焦点',
        shortcut: shortcuts.toggleFocus,
        onClick: () => dispatchMainAction('toggleFocus'),
      },
      { separator: true },
      {
        label: '移到顶部',
        shortcut: shortcuts.moveToTop,
        onClick: () => dispatchMainAction('moveToTop'),
      },
      {
        label: '移到底部',
        shortcut: shortcuts.moveToBottom,
        onClick: () => dispatchMainAction('moveToBottom'),
      },
      { separator: true },
      {
        label: '切换显示文件名',
        shortcut: shortcuts.toggleFileNameDisplay,
        onClick: toggleShowFileNames,
      },
      {
        label: '聚焦搜索框',
        shortcut: shortcuts.focusSearch,
        onClick: () => dispatchMainAction('focusSearch'),
      },
      { separator: true },
      {
        label: '删除选中模组文件...',
        shortcut: shortcuts.deleteSelected,
        onClick: () => dispatchMainAction('deleteSelected'),
      },
    ],
  }

  const settingsMenu: MenuDef = {
    label: '设置',
    items: [
      { label: '偏好设置', shortcut: shortcuts.openSettings, onClick: openSettings },
      { label: '快捷键设置', shortcut: shortcuts.openKeybindings, onClick: openKeybindings },
      { separator: true },
      {
        label: '切换浅色/深色模式',
        shortcut: shortcuts.toggleTheme,
        onClick: () => {
          const currentTheme = useSettingsStore.getState().settings.theme
          void useSettingsStore.getState().save({
            theme: currentTheme === 'light' ? 'dark' : 'light',
          })
        },
      },
    ],
  }

  const goMenu: MenuDef = {
    label: '前往',
    items: [
      {
        label: '打开模组文件夹',
        shortcut: shortcuts.openModsFolder,
        onClick: handleOpenModsFolder,
        disabled: !settings.modsPath,
      },
      {
        label: '打开游戏文件夹',
        shortcut: shortcuts.openGameFolder,
        onClick: handleOpenGameFolder,
        disabled: !settings.gameExecutablePath,
      },
      { label: '打开 Steam Workshop 文件夹', onClick: handleOpenWorkshopFolder },
      {
        label: '打开日志文件夹',
        shortcut: shortcuts.openLogsFolder,
        onClick: handleOpenLogsFolder,
      },
      { separator: true },
      { label: '启动游戏', shortcut: shortcuts.launchGame, onClick: handleLaunch },
    ],
  }

  const canToggleUpdatesView = activeTab === 'updates' || modUpdatesCount > 0
  const selectedExtractableMods = [...selectedActiveMods, ...selectedInactiveMods]
    .map((uuid) =>
      [...activeMods, ...useModStore.getState().inactiveMods].find((mod) => mod.uuid === uuid),
    )
    .filter((mod): mod is NonNullable<typeof mod> => Boolean(mod))
    .filter((mod) => !mod.isEditorMod && Boolean(mod.fileName))
  const selectedAdventureMod = selectedAdventureModUuid
    ? adventureMods.find((mod) => mod.uuid === selectedAdventureModUuid)
    : adventureMods[0]
  const canExtractAdventure = Boolean(
    selectedAdventureMod &&
    !selectedAdventureMod.isEditorMod &&
    selectedAdventureMod.modType !== 'Builtin',
  )

  const toolsMenu: MenuDef = {
    label: '工具',
    items: [
      {
        label: '检查模组更新',
        shortcut: shortcuts.refreshModUpdates,
        onClick: () => document.dispatchEvent(new CustomEvent('toolbar:refreshModUpdates')),
      },
      {
        label: '切换模组更新视图',
        shortcut: shortcuts.toggleUpdatesView,
        onClick: () => setTab(activeTab === 'updates' ? 'mods' : 'updates'),
        disabled: !canToggleUpdatesView,
      },
      { separator: true },
      {
        label: '解压选中模组到...',
        shortcut: shortcuts.extractSelectedMods,
        onClick: handleExtractSelectedMods,
        disabled: selectedExtractableMods.length === 0,
      },
      {
        label: '解压当前战役模组到...',
        shortcut: shortcuts.extractSelectedAdventure,
        onClick: handleExtractSelectedAdventure,
        disabled: !canExtractAdventure,
      },
      { separator: true },
      {
        label: '复制选中模组名称',
        onClick: handleCopySelectedModNames,
        disabled: [...selectedActiveMods, ...selectedInactiveMods].length === 0,
      },
      {
        label: '复制选中模组文件名',
        onClick: handleCopySelectedModFileNames,
        disabled: [...selectedActiveMods, ...selectedInactiveMods].length === 0,
      },
      {
        label: '复制选中来源链接',
        onClick: handleCopySelectedSourceLinks,
        disabled: [...selectedActiveMods, ...selectedInactiveMods].length === 0,
      },
      { separator: true },
      {
        label: '朗读当前激活顺序',
        shortcut: shortcuts.speakActiveOrder,
        onClick: handleSpeakActiveOrder,
      },
      { label: '停止朗读', shortcut: shortcuts.stopSpeaking, onClick: handleStopSpeaking },
      { separator: true },
      { label: '显示缺失模组', onClick: openMissingMods },
      { label: '模组健康检查', onClick: openModHealth },
      { label: '打开恢复中心', onClick: () => void handleOpenRecoveryCenter() },
      {
        label: '将当前顺序写回到当前 Profile',
        onClick: () =>
          document.dispatchEvent(
            new CustomEvent('toolbar:writeCurrentOrderToProfile', {
              detail: {
                orderName: loadOrders[selectedOrderIndex]?.name || '当前顺序',
                sourceLabel: '已准备将当前顺序写回',
              },
            }),
          ),
        disabled: !currentProfilePath,
      },
      {
        label: '恢复最近顺序快照',
        onClick: handleRestoreLastOrderSnapshot,
        disabled: !lastOrderSnapshot,
      },
      {
        label: 'Version Generator',
        shortcut: shortcuts.openVersionGenerator,
        onClick: toggleVersionGenerator,
      },
      { separator: true },
      {
        label: '下载 Script Extender...',
        shortcut: shortcuts.installScriptExtender,
        onClick: handleInstallScriptExtender,
      },
    ],
  }

  const helpMenu: MenuDef = {
    label: '帮助',
    items: [{ label: '关于', shortcut: shortcuts.openAbout, onClick: toggleAbout }],
  }

  const logsPath = resolveLogsPath(settings)

  function handleSmartSortFromToolbar() {
    const res = useModStore.getState().smartAutoSortActiveMods()
    addAlert(
      res.movedCount > 0 ? 'success' : 'info',
      res.movedCount > 0
        ? `智能一键排序完成：匹配社区预设 ${res.presetMatchedCount} 项，解算依赖 ${res.dependencyEdgesResolved} 条，移动 ${res.movedCount} 项`
        : '当前激活模组顺序已是最优拓扑顺序',
    )
  }

  // 使用稳定 Ref 绑定快捷键与系统托盘事件，彻底消除每次渲染重绑 28 个 DOM 监听器的严重性能泄漏
  const shortcutDispatchRef = useRef<Record<string, () => void>>({})
  shortcutDispatchRef.current = {
    'toolbar:refresh': () => void handleRefresh(),
    'toolbar:importMod': () => void handleImportMod(),
    'toolbar:newOrder': () => void handleNewOrder(),
    'toolbar:save': () => void handleSaveOrder(),
    'toolbar:saveAs': () => void handleSaveOrderAs(),
    'toolbar:copyOrderToClipboard': () => void handleCopyOrderToClipboard(),
    'toolbar:copySelectedModUuids': () => void handleCopySelectedModUuids(),
    'toolbar:importFromSave': () => void handleImportOrderFromSave(),
    'toolbar:importFromSaveAsNew': () => void handleImportOrderFromSaveAsNew(),
    'toolbar:renameSave': () => void handleRenameSave(),
    'toolbar:importOrderFromFile': () => void handleImportOrderFromFile(),
    'toolbar:importOrderFromZip': () => void handleImportFromZip(),
    'toolbar:refreshModUpdates': () => {
      setTab('updates')
      document.dispatchEvent(new CustomEvent('updates:check'))
    },
    'toolbar:exportToGame': () => void handleExportToGame(),
    'toolbar:exportToText': () => void handleExportToText(),
    'toolbar:exportToZip': () => void handleExportToZip(),
    'toolbar:exportToZipAs': () => void handleExportToZipAs(),
    'toolbar:launchGame': () => void handleLaunch(),
    'toolbar:openModsFolder': () => handleOpenModsFolder(),
    'toolbar:openGameFolder': () => handleOpenGameFolder(),
    'toolbar:openLogsFolder': () => handleOpenLogsFolder(),
    'toolbar:openRecoveryCenter': () => void handleOpenRecoveryCenter(),
    'toolbar:extractSelectedMods': () => void handleExtractSelectedMods(),
    'toolbar:extractSelectedAdventure': () => void handleExtractSelectedAdventure(),
    'toolbar:openVersionGenerator': () => toggleVersionGenerator(),
    'toolbar:installScriptExtender': () => void handleInstallScriptExtender(),
    'toolbar:smartAutoSort': () => handleSmartSortFromToolbar(),
  }

  useEffect(() => {
    const events = Object.keys(shortcutDispatchRef.current)
    const wrappers = events.map((ev) => {
      const listener = () => shortcutDispatchRef.current[ev]?.()
      document.addEventListener(ev, listener)
      return [ev, listener] as const
    })

    let unlistenTray: (() => void) | undefined
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      void listen<string>('tray:action', (event) => {
        const action = event.payload
        if (action === 'exportToGame') shortcutDispatchRef.current['toolbar:exportToGame']?.()
        else if (action === 'launchGameDx11') {
          void useSettingsStore.getState().save({ launchDX11: true }).then(() => {
            shortcutDispatchRef.current['toolbar:launchGame']?.()
          })
        } else if (action === 'launchGameVulkan') {
          void useSettingsStore.getState().save({ launchDX11: false }).then(() => {
            shortcutDispatchRef.current['toolbar:launchGame']?.()
          })
        } else if (action === 'openModsFolder')
          shortcutDispatchRef.current['toolbar:openModsFolder']?.()
        else if (action === 'checkModUpdates')
          shortcutDispatchRef.current['toolbar:refreshModUpdates']?.()
      }).then((fn) => {
        unlistenTray = fn
      })
    }

    return () => {
      wrappers.forEach(([ev, listener]) => document.removeEventListener(ev, listener))
      unlistenTray?.()
    }
  }, [])

  useEffect(() => {
    function handleWriteCurrentOrderToProfile(event: Event) {
      const detail = (event as CustomEvent<{ orderName?: string; sourceLabel?: string }>).detail
      void confirmApplyCurrentOrderToProfile(
        detail?.sourceLabel || '已准备将当前顺序写回',
        detail?.orderName || loadOrders[selectedOrderIndex]?.name || '当前顺序',
      )
    }

    document.addEventListener(
      'toolbar:writeCurrentOrderToProfile',
      handleWriteCurrentOrderToProfile as EventListener,
    )
    return () =>
      document.removeEventListener(
        'toolbar:writeCurrentOrderToProfile',
        handleWriteCurrentOrderToProfile as EventListener,
      )
  }, [currentProfilePath, settings.profilesPath, loadOrders, selectedOrderIndex])


  // v3.0: 响应原生窗口级文件拖拽导入 (.pak / .zip / .7z / .rar / .lsv / .json) 及 Nexus nxm:// 一键流式下载安装
  useEffect(() => {
    async function handleDroppedFilesEvent(ev: Event) {
      const paths = (ev as CustomEvent<{ paths: string[] }>).detail?.paths ?? []
      if (paths.length === 0) return
      const curSettings = useSettingsStore.getState().settings
      if (!curSettings.modsPath) {
        addAlert('warning', '请先在偏好设置中配置模组文件夹 (Mods) 路径后再拖入文件')
        openSettings()
        return
      }

      let importedCount = 0
      for (const filePath of paths) {
        const lower = filePath.toLowerCase()
        try {
          if (lower.endsWith('.pak')) {
            await modApi.importModFromFile(filePath, curSettings.modsPath, 'Overwrite')
            importedCount += 1
          } else if (/\.(zip|7z|rar|tgz|tar\.gz)$/.test(lower)) {
            const res = await modApi.importOrderFromZip(filePath, curSettings.modsPath, 'Overwrite')
            importedCount += res.importedFileNames.length
            if (res.inferredNexusModId && res.infoMetadata?.length) {
              const overrides = { ...useSettingsStore.getState().settings.modSourceOverrides }
              for (const meta of res.infoMetadata) {
                if (meta.uuid) {
                  overrides[meta.uuid.toLowerCase()] = {
                    ...overrides[meta.uuid.toLowerCase()],
                    nexusModId: res.inferredNexusModId,
                  }
                }
              }
              await useSettingsStore.getState().save({ modSourceOverrides: overrides })
            }
            if (res.loadOrder) {
              useModStore.getState().applyLoadOrder(res.loadOrder)
            }
          } else if (lower.endsWith('.lsv')) {
            const rawEntries = await profileApi.importOrderFromSave(filePath)
            const orderEntries = rawEntries
              .map((r) => {
                const uuid = (r.uuid ?? r.UUID ?? '').trim()
                const folder = (r.folder ?? r.Folder ?? '').trim()
                const name = (r.name ?? r.Name ?? folder ?? uuid).trim()
                return {
                  uuid,
                  name: name || uuid,
                  folder: folder || undefined,
                }
              })
              .filter((entry) => Boolean(entry.uuid))
            useModStore.getState().applyLoadOrder({
              name: filePath.replace(/^.*[\\/]/, '').replace(/\.lsv$/i, ''),
              order: orderEntries,
              isModSettings: false,
            })
            addAlert('success', `已从存档提取并应用加载顺序（${orderEntries.length} 项）`)
          } else if (lower.endsWith('.json')) {
            const loadedOrder = await profileApi.loadLoadOrder(filePath)
            useModStore.getState().applyLoadOrder(loadedOrder)
            addAlert('success', `已加载顺序预设「${loadedOrder.name}」`)
          } else {
            addAlert('warning', `已跳过不支持的文件格式：${filePath.replace(/^.*[\\/]/, '')}`)
          }
        } catch (err) {
          addAlert(
            'error',
            `导入 ${filePath.replace(/^.*[\\/]/, '')} 失败：${err instanceof Error ? err.message : String(err)}`,
          )
        }
      }

      if (importedCount > 0) {
        await useModStore.getState().loadMods(curSettings.modsPath, curSettings.gameDataPath)
        addAlert('success', `拖拽导入完成：已成功载入 ${importedCount} 个模组文件`)
      }
    }

    async function handleNxmDownloadEvent(ev: Event) {
      const nxmUrl = (ev as CustomEvent<{ url: string }>).detail?.url?.trim()
      if (!nxmUrl) return
      const curSettings = useSettingsStore.getState().settings
      if (!curSettings.modsPath) {
        addAlert('warning', '请先配置模组目录 (Mods) 路径后再执行 Nexus 一键下载')
        openSettings()
        return
      }
      if (!curSettings.nexusModsApiKey.trim()) {
        addAlert('warning', '使用 nxm:// 一键下载需要先配置 Nexus Mods 个人 API 密钥')
        openSettings()
        return
      }

      const { setProgress, resetProgress } = useUIStore.getState()
      setProgress({
        active: true,
        title: '正在从 Nexus Mods 下载并安装模组',
        message: '正在解析 nxm:// 下载镜像...',
        value: 0.05,
        canCancel: false,
      })

      let unlistenProgress: (() => void) | undefined
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        try {
          unlistenProgress = await listen<NxmDownloadProgressPayload>(
            'nxm:download-progress',
            (pEv) => {
              const p = pEv.payload
              if (p.phase === 'extracting') {
                setProgress({
                  message: '下载完成，正在通过 SharpCompress / LSLib 校验并解压安装...',
                  value: 0.92,
                })
              } else {
                const mbDone = (p.downloadedBytes / (1024 * 1024)).toFixed(1)
                const ratio =
                  p.totalBytes && p.totalBytes > 0
                    ? Math.min(0.88, Math.max(0.08, (p.downloadedBytes / p.totalBytes) * 0.88))
                    : 0.45
                const mbTotal =
                  p.totalBytes && p.totalBytes > 0
                    ? ` / ${(p.totalBytes / (1024 * 1024)).toFixed(1)} MB`
                    : ''
                setProgress({
                  message: `正在流式下载 Nexus #${p.modId}: ${mbDone} MB${mbTotal}`,
                  value: ratio,
                })
              }
            },
          )
        } catch {
          // Ignore event subscription errors outside Tauri runtime
        }
      }

      try {
        const res = await modApi.downloadNxmMod(
          nxmUrl,
          curSettings.modsPath,
          curSettings.nexusModsApiKey,
          'Overwrite',
        )
        await useModStore.getState().loadMods(curSettings.modsPath, curSettings.gameDataPath)

        // 自动把 nexusModId 写入已导入模组的 modSourceOverrides，实现零手动绑定后续更新检查！
        const importedNames = new Set(res.importedFileNames.map((n) => n.toLowerCase()))
        const allLoaded = useModStore.getState().allMods
        const nextOverrides = { ...useSettingsStore.getState().settings.modSourceOverrides }
        let boundCount = 0
        for (const m of allLoaded) {
          if (m.fileName && importedNames.has(m.fileName.toLowerCase())) {
            nextOverrides[m.uuid.toLowerCase()] = {
              ...nextOverrides[m.uuid.toLowerCase()],
              nexusModId: res.nexusModId,
            }
            boundCount += 1
          }
        }
        if (boundCount > 0) {
          await useSettingsStore.getState().save({ modSourceOverrides: nextOverrides })
        }

        addAlert(
          'success',
          `Nexus #${res.nexusModId} (${res.mirrorName}) 安装成功：已导入 ${res.importedFileNames.join('、')} 并自动关联更新源`,
          9000,
        )
      } catch (err) {
        addAlert(
          'error',
          `Nexus 一键下载安装失败：${err instanceof Error ? err.message : String(err)}`,
          11000,
        )
      } finally {
        unlistenProgress?.()
        resetProgress()
      }
    }

    document.addEventListener('toolbar:importDroppedFiles', handleDroppedFilesEvent)
    document.addEventListener('toolbar:downloadNxmUrl', handleNxmDownloadEvent)
    return () => {
      document.removeEventListener('toolbar:importDroppedFiles', handleDroppedFilesEvent)
      document.removeEventListener('toolbar:downloadNxmUrl', handleNxmDownloadEvent)
    }
  }, [addAlert, openSettings])

  return (
    <>
      <header className="flex flex-col border-b border-border/85 bg-card/95 shrink-0">
        {/* ── 顶部桌面菜单栏 + 快捷诊断入口 ── */}
        <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/35 px-2 py-1">
          <AppMenubar menus={[fileMenu, editMenu, settingsMenu, goMenu, toolsMenu, helpMenu]} />
          <div className="flex items-center gap-1.5">
            <Button
              size="xs"
              variant="outline"
              onClick={handleSmartSortFromToolbar}
              title="按 551 项社区权威预设 + 前置依赖拓扑一键重排激活顺序"
            >
              <Sparkles className="size-3 text-primary" /> 智能一键排序
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => void handleOpenRecoveryCenter()}
              title="打开四层部署回滚与备份恢复中心"
            >
              <ShieldAlert className="size-3 text-warning" /> 恢复中心
            </Button>
            <Button
              size="xs"
              variant="primary"
              onClick={() => void handleExportToGame()}
              title={`将当前激活顺序部署写入游戏 modsettings.lsx (${shortcuts.exportToGame})`}
            >
              <Download className="size-3" /> 部署到游戏
            </Button>
          </div>
        </div>

        {/* ── 主工作台控制栏（无裁剪 Radix Portal 架构）── */}
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 min-w-0">
          {/* 配置文件 */}
          <Label text="配置文件" />
          <ProfileSelector />

          <Sep />

          {/* 模组顺序 + 保存/另存/新建 */}
          <Label text="模组顺序" />
          <OrderSelector />
          <IconBtn
            icon={<Save size={14} />}
            title={`保存顺序 (${shortcuts.saveOrder})`}
            onClick={handleSaveOrder}
          />
          <IconBtn
            icon={<FileDown size={14} />}
            title={`另存为... (${shortcuts.saveOrderAs})`}
            onClick={handleSaveOrderAs}
          />
          <IconBtn
            icon={<Plus size={14} />}
            title={`新建顺序 (${shortcuts.newOrder})`}
            onClick={handleNewOrder}
          />

          <Sep />

          {/* 导出按钮组 */}
          <Label text="导出" />
          <IconBtn
            icon={<Download size={14} />}
            title={`导出顺序到游戏 (${shortcuts.exportToGame})`}
            onClick={handleExportToGame}
          />
          <IconDropdownMenu
            icon={<Download size={14} />}
            title="导出到游戏附加操作"
            items={exportToGameMenuItems}
          />
          <IconBtn
            icon={<Archive size={14} />}
            title={`导出激活模组到压缩包 (${shortcuts.exportToZip})`}
            onClick={handleExportToZip}
          />
          <IconBtn
            icon={<FolderArchive size={14} />}
            title="导出激活模组到压缩包 另存为..."
            onClick={handleExportToZipAs}
          />

          <Sep />

          {/* 战役 */}
          <Label text="战役" />
          <CampaignSelector />

          <Sep />

          {/* 刷新 */}
          <Label text="刷新" />
          <IconBtn
            icon={<RefreshCw size={14} />}
            title={`刷新模组 (${shortcuts.refresh})`}
            onClick={handleRefresh}
          />
          <Button
            size="sm"
            variant={activeTab === 'updates' ? 'primary' : modUpdatesCount > 0 ? 'secondary' : 'ghost'}
            onClick={() => {
              if (canToggleUpdatesView) {
                setTab(activeTab === 'updates' ? 'mods' : 'updates')
              } else {
                document.dispatchEvent(new CustomEvent('toolbar:refreshModUpdates'))
              }
            }}
            title={
              canToggleUpdatesView
                ? `切换模组更新视图 (${shortcuts.toggleUpdatesView || '未设置'})`
                : `检查模组更新 (${shortcuts.refreshModUpdates || '未设置'})`
            }
          >
            <BellDot className="size-3.5" />
            <span>模组更新</span>
            {modUpdatesCount > 0 && (
              <Badge variant="info" className="px-1.5 py-0 text-[10px]">
                {modUpdatesCount}
              </Badge>
            )}
          </Button>

          <Sep />

          {/* 快捷方式 */}
          <Label text="快捷方式" />
          <ContextIconBtn
            icon={<FolderOpen size={14} />}
            title={`打开模组文件夹 (${shortcuts.openModsFolder})`}
            onClick={handleOpenModsFolder}
            menuActions={[
                {
                  label: '复制模组文件夹路径',
                  onClick: () => settings.modsPath && writeText(settings.modsPath),
                  disabled: !settings.modsPath,
                },
            ]}
            disabled={!settings.modsPath}
          />
          <ContextIconBtn
            icon={<LogsIcon size={14} />}
            title={`打开日志文件夹 (${shortcuts.openLogsFolder})`}
            onClick={handleOpenLogsFolder}
            menuActions={[
                {
                  label: '打开应用日志面板',
                  onClick: openLogs,
                },
                {
                  label: '复制应用日志',
                  onClick: () => void copyLogsToClipboard(),
                  disabled: logs.length === 0,
                },
                {
                  label: '清空应用日志',
                  onClick: clearLogs,
                  disabled: logs.length === 0,
                },
                {
                  label: '复制日志文件夹路径',
                  onClick: () => logsPath && writeText(logsPath),
                  disabled: !logsPath,
                },
            ]}
            disabled={!logsPath}
          />
          <Button
            size="sm"
            variant={logsOpen ? 'secondary' : 'ghost'}
            onClick={openLogs}
            title="打开应用日志面板"
          >
            <LogsIcon className="size-3.5" />
            <span>应用日志</span>
            {logs.length > 0 && (
              <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                {logs.length}
              </Badge>
            )}
          </Button>
          <IconBtn
            icon={<HardDriveDownload size={14} />}
            title="打开 Steam Workshop 文件夹"
            onClick={handleOpenWorkshopFolder}
          />
          <IconBtn
            icon={<PackageOpen size={14} />}
            title={`解压选中模组到... (${shortcuts.extractSelectedMods || '未设置'})`}
            onClick={handleExtractSelectedMods}
            disabled={selectedExtractableMods.length === 0}
          />
          <ContextIconBtn
            icon={<Play size={14} />}
            title={`启动游戏 (${shortcuts.launchGame})`}
            onClick={handleLaunch}
            menuActions={[
                {
                  label: '打开游戏文件夹',
                  onClick: handleOpenGameFolder,
                  disabled: !settings.gameExecutablePath,
                },
                {
                  label: '复制游戏可执行文件路径',
                  onClick: () =>
                    settings.gameExecutablePath && writeText(settings.gameExecutablePath),
                  disabled: !settings.gameExecutablePath,
                },
            ]}
            disabled={!canLaunchGame(settings)}
          />
          <LaunchActionSelect />

          <div className="flex-1" />

          {/* 主题 + 设置按钮 */}
          <ThemeToggle />
          <IconBtn
            icon={<Settings size={14} />}
            title={`设置 (${shortcuts.openSettings})`}
            onClick={openSettings}
          />
        </div>
      </header>
      <Suspense fallback={null}>
        <ExportPreflightModal
          summary={exportPreflight}
          exporting={exportingToGame}
          onClose={() => !exportingToGame && setExportPreflight(null)}
          onConfirm={confirmExportToGame}
          onShowMissing={openMissingMods}
          onRemoveBlockedMods={removeBlockedModsFromExportPreflight}
          onOpenHealth={() => {
            setExportPreflight(null)
            openModHealth()
          }}
          onSelectDuplicateUuid={() => {
            const uuids = Array.from(
              new Set(
                (exportPreflight?.duplicateUuidEntries ?? []).flatMap((entry) =>
                  entry.mods.map((mod) => mod.uuid),
                ),
              ),
            )
            const { activeSelection, inactiveSelection } = buildSelectionByUuids({
              activeMods,
              inactiveMods: useModStore.getState().inactiveMods,
              uuids,
            })
            useUIStore.getState().setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
            useUIStore
              .getState()
              .setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
            setExportPreflight(null)
            addAlert(
              'warning',
              `已选中 ${uuids.length} 个重复 UUID 模组，请先处理冲突后再导出`,
              10000,
            )
          }}
          onSelectDuplicateFile={() => {
            const uuids = Array.from(
              new Set(
                (exportPreflight?.duplicateFileEntries ?? []).flatMap((entry) =>
                  entry.mods.map((mod) => mod.uuid),
                ),
              ),
            )
            const { activeSelection, inactiveSelection } = buildSelectionByUuids({
              activeMods,
              inactiveMods: useModStore.getState().inactiveMods,
              uuids,
            })
            useUIStore.getState().setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
            useUIStore
              .getState()
              .setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
            setExportPreflight(null)
            addAlert(
              'warning',
              `已选中 ${uuids.length} 个重复文件模组，请先处理冲突后再导出`,
              10000,
            )
          }}
          onSelectDuplicateFolder={() => {
            const uuids = Array.from(
              new Set(
                (exportPreflight?.duplicateFolderEntries ?? []).flatMap((entry) =>
                  entry.mods.map((mod) => mod.uuid),
                ),
              ),
            )
            const { activeSelection, inactiveSelection } = buildSelectionByUuids({
              activeMods,
              inactiveMods: useModStore.getState().inactiveMods,
              uuids,
            })
            useUIStore.getState().setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
            useUIStore
              .getState()
              .setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
            setExportPreflight(null)
            addAlert(
              'warning',
              `已选中 ${uuids.length} 个重复 Folder 模组，请先处理目录标识冲突后再导出`,
              10000,
            )
          }}
          onSelectInvalidEntries={() => {
            const uuids = Array.from(
              new Set((exportPreflight?.invalidEntries ?? []).map((entry) => entry.uuid)),
            )
            const { activeSelection, inactiveSelection } = buildSelectionByUuids({
              activeMods,
              inactiveMods: useModStore.getState().inactiveMods,
              uuids,
            })
            useUIStore.getState().setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
            useUIStore
              .getState()
              .setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
            setExportPreflight(null)
            addAlert(
              'warning',
              `已选中 ${uuids.length} 个无效条目模组，请先修正元数据或删除后再导出`,
              10000,
            )
          }}
        />
        <ModSettingsBackupsModal
          open={modSettingsBackupsOpen}
          backups={modSettingsBackups}
          loading={modSettingsBackupsLoading}
          profilePath={currentProfilePath}
          onClose={() => setModSettingsBackupsOpen(false)}
          onCreate={handleBackupCurrentModSettings}
          onRefresh={refreshModSettingsBackups}
          onRestore={handleRestoreCurrentModSettingsBackup}
          onReveal={(path) => settingsApi.revealFile(path)}
          onCopy={(path) => writeText(path)}
        />
        <RecoveryCenterModal
          open={recoveryCenterOpen}
          profilePath={currentProfilePath}
          lastDeploymentSession={settings.lastDeploymentSession}
          lastDeploymentSessionContext={lastDeploymentSessionContext}
          canRollbackDeployment={canRollbackCurrentProfileDeployment}
          lastDeployedOrderName={settings.lastDeploymentSession?.loadOrderName || ''}
          lastDeployedOrderStatus={lastDeployedOrderStatus}
          currentOrderStatus={currentOrderStatus}
          orderSnapshots={orderSnapshots}
          backups={modSettingsBackups}
          backupsLoading={modSettingsBackupsLoading}
          onClose={() => setRecoveryCenterOpen(false)}
          onOpenSettings={() => {
            setRecoveryCenterOpen(false)
            openSettings()
          }}
          onRefreshBackups={() => {
            void refreshModSettingsBackups()
          }}
          onCreateBackup={() => {
            void handleBackupCurrentModSettings()
          }}
          onExportToGame={() => {
            void handleExportToGame()
          }}
          onOpenBackups={() => {
            setRecoveryCenterOpen(false)
            void handleOpenModSettingsBackups()
          }}
          onRollbackDeployment={() => {
            void handleRollbackLastDeployment()
          }}
          onRestoreLastDeployedOrder={() => {
            void handleRestoreLastDeployedOrder()
          }}
          onRestoreOrderSnapshot={(snapshot) => handleRestoreOrderSnapshot(snapshot.id)}
          onRestoreLatestOrderSnapshot={() => handleRestoreOrderSnapshot()}
          onClearOrderSnapshots={() => {
            void handleClearOrderSnapshots()
          }}
          onRestoreBackup={(backup) => {
            void handleRestoreCurrentModSettingsBackup(backup)
          }}
        />
        <ImportPostflightModal
          open={Boolean(importPostflightSourceOrder)}
          postflight={importPostflight}
          refreshing={importPostflightRefreshing}
          onClose={() => {
            setImportPostflightSourceOrder(null)
          }}
          onRefresh={() => {
            void refreshImportPostflight()
          }}
          onAutoFixHealthIssues={autoFixImportPostflightHealthIssues}
          onRemoveMissingMods={removeMissingModsFromCurrentImportPostflight}
          onOpenMissingMods={() => {
            openMissingMods()
          }}
          onOpenSkippedMods={() => {
            openSkippedMods()
          }}
          onOpenModHealth={() => {
            openModHealth()
          }}
        />
      </Suspense>
      
      <Suspense fallback={null}>
        <LogPanel
          open={logsOpen}
          logs={logs}
          onClose={closeLogs}
          onClear={clearLogs}
          onCopy={() => void copyLogsToClipboard()}
        />
      </Suspense>
    </>
  )
}
