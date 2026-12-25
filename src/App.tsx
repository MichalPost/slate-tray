import { lazy, Suspense, useEffect, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { getCurrent as getCurrentDeepLinks } from '@tauri-apps/plugin-deep-link'
import { register, unregisterAll } from '@tauri-apps/plugin-global-shortcut'
import { AppDialog } from '@/components/ui/dialog'
import { Toaster } from '@/components/ui/sonner'
import { Toolbar } from './components/layout/Toolbar'
import { MainModView } from './components/layout/MainModView'
import { LoadingOverlay } from './components/common/LoadingOverlay'
import { ProgressModal } from './components/common/ProgressModal'
import { ConfirmModal } from './components/common/ConfirmModal'
import { WindowDropzoneOverlay } from './components/common/WindowDropzoneOverlay'
import { StatusBar } from './components/layout/StatusBar'
import { ThemeProvider } from './components/common/ThemeProvider'
import { useUIStore } from './stores/uiStore'
import { useSettingsStore } from './stores/settingsStore'
import { useModStore } from './stores/modStore'
import { modApi, profileApi, settingsApi } from './api/tauri-api'
import { matchesKeybinding } from './config/keybindings'
import { emitAppEvent } from './lib/appEvents'
import type {
  AppSettings,
  DetectedPaths,
  DiagnosticsReport,
  ModsFsChangedPayload,
} from './types'
import { pickPreferredProfile, syncProfileModSettings } from './lib/modSettingsOrder'
import { buildStartupHealthReport, type StartupHealthReport } from './lib/startupHealth'

const LIGHT_DARK_THEME_ORDER = ['light', 'dark'] as const

const CommandPalette = lazy(() =>
  import('./components/common/CommandPalette').then((m) => ({ default: m.CommandPalette })),
)
const ShareReportModal = lazy(() =>
  import('./components/common/ShareReportModal').then((m) => ({ default: m.ShareReportModal })),
)
const SettingsView = lazy(() =>
  import('./components/settings/SettingsView').then((module) => ({ default: module.SettingsView })),
)
const UpdatesView = lazy(() =>
  import('./components/updates/UpdatesView').then((module) => ({ default: module.UpdatesView })),
)
const AboutModal = lazy(() =>
  import('./components/common/AboutModal').then((module) => ({ default: module.AboutModal })),
)
const VersionGeneratorModal = lazy(() =>
  import('./components/common/VersionGeneratorModal').then((module) => ({
    default: module.VersionGeneratorModal,
  })),
)
const MissingModsModal = lazy(() =>
  import('./components/common/MissingModsModal').then((module) => ({
    default: module.MissingModsModal,
  })),
)
const SkippedModsModal = lazy(() =>
  import('./components/common/SkippedModsModal').then((module) => ({
    default: module.SkippedModsModal,
  })),
)
const ModHealthModal = lazy(() =>
  import('./components/common/ModHealthModal').then((module) => ({
    default: module.ModHealthModal,
  })),
)
const DeleteModModal = lazy(() =>
  import('./components/common/DeleteModModal').then((module) => ({
    default: module.DeleteModModal,
  })),
)
const StartupHealthModal = lazy(() =>
  import('./components/common/StartupHealthModal').then((module) => ({
    default: module.StartupHealthModal,
  })),
)
const KeybindingsModal = lazy(() =>
  import('./components/settings/KeybindingsModal').then((module) => ({
    default: module.KeybindingsModal,
  })),
)

export default function App() {
  const {
    activeTab,
    setTab,
    settingsOpen,
    closeSettings,
    openSettings,
    toggleAbout,
    openKeybindings,
    toggleCommandPalette,
    openShareReport,
    setLoading,
    openMissingMods: openMissing,
    addAlert,
  } = useUIStore()
  const { load, setProfile, settings, save } = useSettingsStore()
  const { loadMods, setLoadOrders, applyLoadOrder, missingMods } = useModStore()
  const [startupHealthOpen, setStartupHealthOpen] = useState(false)
  const [startupHealth, setStartupHealth] = useState<StartupHealthReport | null>(null)
  const [startupApplying, setStartupApplying] = useState(false)
  const [startupRepairing, setStartupRepairing] = useState(false)

  // 初始化：加载设置、自动健康预检、加载模组并挂载深链冷启动检测
  useEffect(() => {
    let cancelled = false

    async function initialize() {
      await load()
      if (cancelled) return

      const { settings } = useSettingsStore.getState()
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        void settingsApi.setTrayMinimizePreference(settings.minimizeToTray ?? true).catch(() => {})
        if (settings.globalLaunchShortcut?.trim()) {
          void unregisterAll()
            .then(() =>
              register(settings.globalLaunchShortcut!, (ev) => {
                if (ev.state === 'Pressed') {
                  emitAppEvent('toolbar:launchGame')
                }
              }),
            )
            .catch(() => {})
        }
      }
      const startupHealthPromise = assessStartupHealth(settings)
      const canAttemptLoadMods = Boolean(settings.modsPath.trim())

      let initialLoadPromise: Promise<void> | null = null
      if (canAttemptLoadMods) {
        setLoading(true, '正在加载模组...')
        initialLoadPromise = loadMods(settings.modsPath, settings.gameDataPath)
      }

      const { report } = await startupHealthPromise
      if (cancelled) return

      setStartupHealth(report)
      if (report.status !== 'pass') {
        setStartupHealthOpen(true)
        addAlert(report.canLoadMods ? 'warning' : 'error', report.summary, 10000)
      }

      if (!report.canLoadMods) {
        if (initialLoadPromise) {
          try {
            await initialLoadPromise
          } catch {
            // Ignore background load failures when startup health already blocks mod usage.
          } finally {
            if (!cancelled) setLoading(false)
          }
        }
        openSettings()
        return
      }

      try {
        if (initialLoadPromise) {
          await initialLoadPromise
        } else {
          setLoading(true, '正在加载模组...')
          await loadMods(settings.modsPath, settings.gameDataPath)
        }
        if (cancelled) return

        const [_, orders] = await Promise.all([
          applySavedProfileOrder(settings, setProfile, applyLoadOrder, addAlert),
          settings.loadOrderPath
            ? modApi.scanLoadOrders(settings.loadOrderPath)
            : Promise.resolve([]),
        ])
        if (!cancelled && settings.loadOrderPath) {
          setLoadOrders(orders)
        }

        const skippedCount = useModStore.getState().skippedMods.length
        if (skippedCount > 0) {
          addAlert(
            'warning',
            `启动加载完成，但有 ${skippedCount} 个 .pak 文件未能解析，可在状态栏查看跳过模组详情`,
            9000,
          )
        }

        // 处理通过点击 nxm:// 冷启动管理器的场景
        if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
          void getCurrentDeepLinks()
            .then((urls) => {
              const nxm = urls?.find((u) => u.toLowerCase().startsWith('nxm://'))
              if (nxm && !cancelled) {
                emitAppEvent('toolbar:downloadNxmUrl', { url: nxm })
              }
            })
            .catch(() => {})
        }
      } catch (e) {
        if (!cancelled) {
          addAlert('error', `启动加载失败：${formatError(e)}。请检查路径设置或运行高级诊断`, 12000)
          openSettings()
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void initialize()
    return () => {
      cancelled = true
    }
  }, [
    addAlert,
    applyLoadOrder,
    load,
    loadMods,
    openSettings,
    setLoadOrders,
    setLoading,
    setProfile,
  ])

  // 实时监听 nxm:// 热唤醒深链 + Mods 目录 notify 磁盘文件增删事件
  useEffect(() => {
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return

    let unlistenNxm: (() => void) | undefined
    let unlistenFs: (() => void) | undefined

    void listen<string>('nxm:deep-link', (ev) => {
      if (ev.payload?.toLowerCase().startsWith('nxm://')) {
        emitAppEvent('toolbar:downloadNxmUrl', { url: ev.payload })
      }
    }).then((fn) => {
      unlistenNxm = fn
    })

    void listen<ModsFsChangedPayload>('mods:fs-changed', (ev) => {
      const curSettings = useSettingsStore.getState().settings
      if (curSettings.autoWatchModsDirectory === false || !curSettings.modsPath) return
      if (useUIStore.getState().isLoading || useUIStore.getState().progress.active) return
      void useModStore
        .getState()
        .loadMods(curSettings.modsPath, curSettings.gameDataPath)
        .then(() => {
          const sample = ev.payload.changedFiles.slice(0, 2).join('、')
          addAlert('info', `检测到 Mods 目录外部变更 (${sample || '.pak'})，已自动同步列表`, 3500)
        })
        .catch(() => {})
    }).then((fn) => {
      unlistenFs = fn
    })

    return () => {
      unlistenNxm?.()
      unlistenFs?.()
    }
  }, [addAlert])

  // 动态绑定/解绑 Rust notify 目录监控器
  useEffect(() => {
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return
    if (settings.autoWatchModsDirectory !== false && settings.modsPath.trim()) {
      void settingsApi.watchModsDirectory(settings.modsPath).catch(() => {})
    } else {
      void settingsApi.unwatchModsDirectory().catch(() => {})
    }
  }, [settings.modsPath, settings.autoWatchModsDirectory])

  // 缺失模组自动提示
  useEffect(() => {
    if (missingMods.length > 0) {
      const { settings: s } = useSettingsStore.getState()
      if (!s.disableMissingModWarnings) {
        openMissing()
      }
    }
  }, [missingMods.length, openMissing])

  // 语音朗读当前激活顺序
  useEffect(() => {
    function stopSpeaking() {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }

    function speakActiveOrder() {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        addAlert('warning', '当前环境不支持语音朗读')
        return
      }

      const { activeMods } = useModStore.getState()
      if (activeMods.length === 0) {
        addAlert('warning', '当前激活顺序为空')
        return
      }

      stopSpeaking()
      const lines = activeMods.map((mod, index) => `${index + 1}. ${mod.name}`)
      const utterance = new SpeechSynthesisUtterance(lines.join('. '))
      utterance.lang = 'zh-CN'
      utterance.rate = 1
      utterance.onstart = () => addAlert('info', `开始朗读 ${activeMods.length} 个已激活模组`, 3000)
      utterance.onerror = () => addAlert('error', '朗读当前顺序失败')
      utterance.onend = () => addAlert('success', '已完成当前顺序朗读', 3000)
      window.speechSynthesis.speak(utterance)
    }

    document.addEventListener('toolbar:speakActiveOrder', speakActiveOrder)
    document.addEventListener('toolbar:stopSpeaking', stopSpeaking)
    return () => {
      document.removeEventListener('toolbar:speakActiveOrder', speakActiveOrder)
      document.removeEventListener('toolbar:stopSpeaking', stopSpeaking)
    }
  }, [addAlert])

  // 全局键盘快捷键
  useEffect(() => {
    function handler(e: KeyboardEvent) {
      // 允许 Ctrl+K 即使聚焦在搜索输入框中也能立即唤起全局命令面板
      if (matchesKeybinding(e, settings, 'openCommandPalette')) {
        e.preventDefault()
        toggleCommandPalette()
        return
      }

      const inInput =
        e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
      if (inInput) return

      const canToggleUpdatesView =
        useUIStore.getState().activeTab === 'updates' || useUIStore.getState().modUpdatesCount > 0
      const actions: [Parameters<typeof matchesKeybinding>[2], () => void][] = [
        ['openShareReport', openShareReport],
        ['openSettings', openSettings],
        ['openKeybindings', openKeybindings],
        ['openAbout', toggleAbout],
        ['toggleTheme', () => toggleLightDarkTheme()],
        [
          'toggleUpdatesView',
          () => {
            if (!canToggleUpdatesView) return
            setTab(useUIStore.getState().activeTab === 'updates' ? 'mods' : 'updates')
          },
        ],
        ['refresh', () => emitAppEvent('toolbar:refresh')],
        ['importMod', () => emitAppEvent('toolbar:importMod')],
        ['newOrder', () => emitAppEvent('toolbar:newOrder')],
        ['saveOrder', () => emitAppEvent('toolbar:save')],
        ['saveOrderAs', () => emitAppEvent('toolbar:saveAs')],
        ['copyOrderToClipboard', () => emitAppEvent('toolbar:copyOrderToClipboard')],
        ['copySelectedModUuids', () => emitAppEvent('toolbar:copySelectedModUuids')],
        ['compareCurrentOrder', () => emitAppEvent('toolbar:compareCurrentOrder')],
        ['importFromSave', () => emitAppEvent('toolbar:importFromSave')],
        ['importFromSaveAsNew', () => emitAppEvent('toolbar:importFromSaveAsNew')],
        ['renameSave', () => emitAppEvent('toolbar:renameSave')],
        ['importOrderFromFile', () => emitAppEvent('toolbar:importOrderFromFile')],
        ['importOrderFromZip', () => emitAppEvent('toolbar:importOrderFromZip')],
        ['exportToGame', () => emitAppEvent('toolbar:exportToGame')],
        ['exportToText', () => emitAppEvent('toolbar:exportToText')],
        ['exportToZip', () => emitAppEvent('toolbar:exportToZip')],
        ['exportToZipAs', () => emitAppEvent('toolbar:exportToZipAs')],
        [
          'refreshModUpdates',
          () => {
            setTab('updates')
            emitAppEvent('updates:check')
          },
        ],
        ['toggleFileNameDisplay', () => useUIStore.getState().toggleShowFileNames()],
        ['openModsFolder', () => emitAppEvent('toolbar:openModsFolder')],
        ['openGameFolder', () => emitAppEvent('toolbar:openGameFolder')],
        ['openLogsFolder', () => emitAppEvent('toolbar:openLogsFolder')],
        ['launchGame', () => emitAppEvent('toolbar:launchGame')],
        ['extractSelectedMods', () => emitAppEvent('toolbar:extractSelectedMods')],
        ['extractSelectedAdventure', () => emitAppEvent('toolbar:extractSelectedAdventure')],
        ['openVersionGenerator', () => emitAppEvent('toolbar:openVersionGenerator')],
        ['installScriptExtender', () => emitAppEvent('toolbar:installScriptExtender')],
        ['speakActiveOrder', () => emitAppEvent('toolbar:speakActiveOrder')],
        ['stopSpeaking', () => emitAppEvent('toolbar:stopSpeaking')],
      ]

      for (const [action, run] of actions) {
        if (matchesKeybinding(e, settings, action)) {
          e.preventDefault()
          run()
          return
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [
    settings,
    openSettings,
    openKeybindings,
    toggleAbout,
    toggleCommandPalette,
    openShareReport,
    setTab,
  ])

  return (
    <ThemeProvider>
      <div className="flex flex-col h-screen bg-background text-foreground overflow-hidden relative select-none">
        <Toolbar />
        <div className="flex-1 min-h-0">
          <MainModView />
        </div>
        <StatusBar />

        {/* 原生窗口文件拖拽接收层 & Sonner 通知栈 */}
        <WindowDropzoneOverlay />
        <Toaster />

        {/* 全局弹窗层 */}
        <LoadingOverlay />
        <ProgressModal />
        <ConfirmModal />
        <Suspense fallback={null}>
          <CommandPalette />
          <ShareReportModal />
          <AboutModal />
          <VersionGeneratorModal />
          <MissingModsModal />
          <SkippedModsModal />
          <ModHealthModal />
          <DeleteModModal />
          <StartupHealthModal
            open={startupHealthOpen}
            report={startupHealth}
            applying={startupApplying}
            repairing={startupRepairing}
            currentSettings={settings}
            onClose={() => setStartupHealthOpen(false)}
            onOpenSettings={() => {
              setStartupHealthOpen(false)
              openSettings()
            }}
            onOpenRecoveryCenter={() => {
              setStartupHealthOpen(false)
              emitAppEvent('toolbar:openRecoveryCenter')
            }}
            onApplyDetectedPaths={() => {
              void applyDetectedStartupPaths()
            }}
            onDeleteModCrashSanityCheck={() => {
              void repairModCrashSanityCheck()
            }}
          />
          <KeybindingsModal />
        </Suspense>

        {/* 偏好设置弹窗 */}
        <AppDialog
          title="偏好设置与系统集成"
          open={settingsOpen}
          onClose={closeSettings}
          width="max-w-4xl"
        >
          <Suspense fallback={<ModalLoadingState label="正在加载偏好设置..." />}>
            <SettingsView />
          </Suspense>
        </AppDialog>

        {/* 模组更新并发审计中心弹窗 */}
        <AppDialog
          title="模组更新并发审计中心"
          open={activeTab === 'updates'}
          onClose={() => setTab('mods')}
          width="max-w-4xl"
        >
          <Suspense fallback={<ModalLoadingState label="正在加载更新视图..." />}>
            <UpdatesView />
          </Suspense>
        </AppDialog>
      </div>
    </ThemeProvider>
  )

  async function assessStartupHealth(currentSettings: AppSettings) {
    let diagnostics: DiagnosticsReport | null = null
    let detectedPaths: DetectedPaths | null = null

    try {
      diagnostics = await settingsApi.runDiagnostics(currentSettings)
    } catch {
      diagnostics = null
    }

    try {
      detectedPaths = await settingsApi.autoDetectPaths(currentSettings.documentsFolderPathOverride)
    } catch {
      detectedPaths = null
    }

    return {
      diagnostics,
      detectedPaths,
      report: buildStartupHealthReport({
        settings: currentSettings,
        diagnostics,
        detectedPaths,
      }),
    }
  }

  async function applyDetectedStartupPaths() {
    const currentSettings = useSettingsStore.getState().settings
    setStartupApplying(true)
    try {
      const [detected, diagnostics] = await Promise.all([
        settingsApi.autoDetectPaths(currentSettings.documentsFolderPathOverride),
        settingsApi.runDiagnostics(currentSettings).catch(() => null),
      ])
      const report = buildStartupHealthReport({
        settings: currentSettings,
        diagnostics: diagnostics ?? startupHealth?.diagnostics ?? null,
        detectedPaths: detected,
      })

      const updates = Object.fromEntries(
        Object.entries(report.suggestedSettings).filter(([, value]) => Boolean(value)),
      ) as Partial<AppSettings>

      if (Object.keys(updates).length === 0) {
        addAlert('warning', '当前没有可自动补全的路径')
        return
      }

      await save(updates)
      const refreshedSettings = { ...useSettingsStore.getState().settings, ...updates }
      const next = await assessStartupHealth(refreshedSettings)
      setStartupHealth(next.report)
      addAlert('success', `已自动应用 ${Object.keys(updates).length} 项路径配置`, 8000)
    } catch (error) {
      addAlert('error', `自动应用路径失败：${formatError(error)}`, 10000)
    } finally {
      setStartupApplying(false)
    }
  }

  async function repairModCrashSanityCheck() {
    const report = startupHealth
    if (!report?.appDataGameFolder) {
      addAlert('warning', '当前无法推断 AppData 游戏目录，请先配置配置文件路径')
      return
    }

    setStartupRepairing(true)
    try {
      const removed = await settingsApi.deleteModCrashSanityCheck(report.appDataGameFolder)
      addAlert(
        removed ? 'success' : 'info',
        removed ? '已清理 ModCrashSanityCheck 文件夹' : '未发现 ModCrashSanityCheck，无需清理',
        8000,
      )
    } catch (error) {
      addAlert('error', `清理 ModCrashSanityCheck 失败：${formatError(error)}`, 10000)
    } finally {
      setStartupRepairing(false)
    }
  }
}

function ModalLoadingState({ label }: { label: string }) {
  return <div className="py-8 text-center text-sm text-muted-foreground">{label}</div>
}

async function applySavedProfileOrder(
  settings: AppSettings,
  setProfile: (name: string, path: string) => Promise<void>,
  applyLoadOrder: ReturnType<typeof useModStore.getState>['applyLoadOrder'],
  addAlert: ReturnType<typeof useUIStore.getState>['addAlert'],
) {
  if (!settings.profilesPath) return

  const profiles = await profileApi.getProfiles(settings.profilesPath)
  const preferred = pickPreferredProfile(profiles, settings)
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
    setProfile,
  })

  if (result.didWriteBack) {
    addAlert('warning', `已按当前模组目录修复 ${result.plan.repairedCount} 个配置文件条目`, 10000)
  }
}

function formatError(error: unknown) {
  if (error instanceof Error) return error.message
  return String(error)
}

function toggleLightDarkTheme() {
  const { settings, save } = useSettingsStore.getState()
  const currentIndex = LIGHT_DARK_THEME_ORDER.indexOf(settings.theme === 'dark' ? 'dark' : 'light')
  const nextTheme = LIGHT_DARK_THEME_ORDER[(currentIndex + 1) % LIGHT_DARK_THEME_ORDER.length]
  void save({ theme: nextTheme })
}
