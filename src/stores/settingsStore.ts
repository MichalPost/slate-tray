import { create } from 'zustand'
import { LazyStore } from '@tauri-apps/plugin-store'
import type {
  AppSettings,
  LastDeploymentSession,
  LoadOrderPresetMeta,
  ModUserMetadata,
  ScriptExtenderSettings,
  ScriptExtenderUpdaterSettings,
} from '../types'
import { DEFAULT_KEYBINDINGS } from '../config/keybindings'
import { settingsApi } from '../api/tauri-api'
import { migrateSettings } from '../lib/settingsMigration'
import { appFeatures } from '../config/appResources'

const store = new LazyStore('settings.json')
const STORAGE_KEY = 'bg3mm_app_settings'
const SETTINGS_STORE_KEY = 'app_settings'

function isTauriRuntime() {
  return (
    typeof window !== 'undefined' &&
    typeof (window as any).__TAURI_INTERNALS__?.invoke === 'function'
  )
}

type LegacySettingsStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type TauriSettingsStore = Pick<LazyStore, 'get' | 'set' | 'save'>

interface SettingsPersistence {
  load: () => Promise<AppSettings | null>
  save: (settings: AppSettings) => Promise<void>
}

interface SettingsPersistenceOptions {
  isTauriRuntime?: boolean
  legacyStorage?: LegacySettingsStorage | null
  tauriStore?: TauriSettingsStore
}

const defaultExtenderSettings: ScriptExtenderSettings = {
  developerMode: false,
  customProfile: '',
  createConsole: false,
  logFailedCompile: false,
  enableLogging: false,
  logCompile: false,
  logDirectory: '',
  logRuntime: false,
  disableLauncher: false,
  disableStoryMerge: false,
  disableStoryPatching: false,
  disableModValidation: true,
  enableAchievements: true,
  enableExtensions: true,
  sendCrashReports: true,
  enableDebugger: false,
  debuggerPort: 9999,
  dumpNetworkStrings: false,
  debuggerFlags: 0,
  enableLuaDebugger: false,
  luaBuiltinResourceDirectory: '',
  clearOnReset: false,
  defaultToClientConsole: false,
  showPerfWarnings: false,
  insanityCheck: false,
  exportDefaultExtenderSettings: false,
}

const defaultExtenderUpdaterSettings: ScriptExtenderUpdaterSettings = {
  updateChannel: 'Release',
  targetVersion: '',
  targetResourceDigest: '',
  disableUpdates: false,
  ipv4Only: false,
  debug: false,
  manifestUrl: '',
  manifestName: '',
  cachePath: '',
  validateSignature: false,
}

export const defaultSettings: AppSettings = {
  // Paths
  gameDataPath: '',
  gameExecutablePath: '',
  modsPath: '',
  profilesPath: '',
  loadOrderPath: 'Orders',
  documentsFolderPathOverride: '',
  currentProfileName: '',
  currentProfilePath: '',

  // Launch
  launchType: 'Exe',
  launchDX11: false,
  customLaunchAction: '',
  customLaunchArgs: '',
  gameLaunchParams: '',
  gameStoryLogEnabled: false,
  disableLauncherTelemetry: false,
  disableLauncherModWarnings: false,
  actionOnGameLaunch: 'None',

  // Behavior
  autoAddDependenciesWhenExporting: true,
  shiftListFocusOnSwap: true,
  disableMissingModWarnings: false,
  deleteModCrashSanityCheck: true,
  enableColorblindSupport: false,
  debugModeEnabled: false,
  saveWindowLocation: false,
  logEnabled: false,
  lastImportDirectoryPath: '',
  lastLoadedOrderFilePath: '',
  lastExtractOutputPath: '',
  lastDeploymentSession: null,
  loadOrderPresetMeta: {},

  // Appearance & Desktop System Plugins
  theme: 'dark',
  showFileNames: false,
  keybindings: DEFAULT_KEYBINDINGS,
  autostartEnabled: false,
  minimizeToTray: true,
  globalLaunchShortcut: '',
  enableSystemNotifications: true,
  autoWatchModsDirectory: true,
  modSettingsSchemaMode: 'patch7_8',
  modUserMeta: {},

  // NexusMods
  nexusModsApiKey: '',
  nexusEnabled: appFeatures.nexusMods,
  workshopEnabled: appFeatures.workshop,
  modSourceOverrides: {},

  // Script Extender
  extenderSettings: defaultExtenderSettings,
  extenderUpdaterSettings: defaultExtenderUpdaterSettings,
}

interface SettingsStore {
  settings: AppSettings
  currentProfile: string
  currentProfilePath: string
  load: () => Promise<void>
  save: (partial: Partial<AppSettings>) => Promise<void>
  saveExtender: (partial: Partial<ScriptExtenderSettings>) => Promise<void>
  saveExtenderUpdater: (partial: Partial<ScriptExtenderUpdaterSettings>) => Promise<void>
  saveLastDeploymentSession: (session: LastDeploymentSession | null) => Promise<void>
  saveLoadOrderPresetMeta: (filePath: string, meta: Partial<LoadOrderPresetMeta>) => Promise<void>
  removeLoadOrderPresetMeta: (filePath: string) => Promise<void>
  setProfile: (name: string, path: string) => Promise<void>
  updateModUserMeta: (uuid: string, meta: Partial<ModUserMetadata>) => Promise<void>
}

function getLegacyStorage() {
  if (typeof window === 'undefined') return null
  return window.localStorage
}

function readLegacySettings(storage: LegacySettingsStorage | null) {
  if (!storage) return null

  try {
    const raw = storage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as AppSettings) : null
  } catch {
    return null
  }
}

function clearLegacySettings(storage: LegacySettingsStorage | null) {
  storage?.removeItem(STORAGE_KEY)
}

export function createSettingsPersistence({
  isTauriRuntime: tauriRuntime = isTauriRuntime(),
  legacyStorage = getLegacyStorage(),
  tauriStore = store,
}: SettingsPersistenceOptions = {}): SettingsPersistence {
  if (!tauriRuntime) {
    return {
      load: async () => readLegacySettings(legacyStorage),
      save: async (settings) => {
        legacyStorage?.setItem(STORAGE_KEY, JSON.stringify(settings))
      },
    }
  }

  return {
    load: async () => {
      let saved: AppSettings | null = null

      try {
        saved = (await tauriStore.get<AppSettings>(SETTINGS_STORE_KEY)) ?? null
      } catch {
        return null
      }

      if (saved) {
        clearLegacySettings(legacyStorage)
        return saved
      }

      const legacySettings = readLegacySettings(legacyStorage)
      if (!legacySettings) return null

      try {
        await tauriStore.set(SETTINGS_STORE_KEY, legacySettings)
        await tauriStore.save()
        clearLegacySettings(legacyStorage)
      } catch {
        return null
      }

      return legacySettings
    },
    save: async (settings) => {
      try {
        await tauriStore.set(SETTINGS_STORE_KEY, settings)
        await tauriStore.save()
        clearLegacySettings(legacyStorage)
      } catch {
        // Keep the in-memory state authoritative for this session.
      }
    },
  }
}

const settingsPersistence = createSettingsPersistence()

async function loadSavedSettings() {
  try {
    return await settingsPersistence.load()
  } catch {
    return null
  }
}

// 串行化异步落盘队列：彻底消除高频开关连续写入导致旧配置覆盖新配置的竞态条件
let saveSettingsQueue: Promise<void> = Promise.resolve()

async function saveSettings(settings: AppSettings) {
  saveSettingsQueue = saveSettingsQueue
    .catch(() => {})
    .then(async () => {
      try {
        await settingsPersistence.save(settings)
      } catch {
        // Best-effort persistence only.
      }
    })
  return saveSettingsQueue
}

async function normalizeSettings(settings: AppSettings): Promise<AppSettings> {
  const needsDefaultOrderPath =
    !settings.loadOrderPath.trim() || settings.loadOrderPath.trim() === 'Orders'
  if (!needsDefaultOrderPath || !isTauriRuntime()) return settings

  try {
    return { ...settings, loadOrderPath: await settingsApi.getDefaultLoadOrderPath() }
  } catch {
    return settings
  }
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: defaultSettings,
  currentProfile: '',
  currentProfilePath: '',

  load: async () => {
    const saved = await loadSavedSettings()
    if (saved) {
      const settings = await normalizeSettings(migrateSettings(defaultSettings, saved))
      set({
        settings,
        currentProfile: settings.currentProfileName,
        currentProfilePath: settings.currentProfilePath,
      })
      await saveSettings(settings)
    } else {
      const settings = await normalizeSettings(defaultSettings)
      set({ settings })
      await saveSettings(settings)
    }
  },

  save: async (partial) => {
    const current = get().settings
    const next: AppSettings = {
      ...current,
      ...partial,
      extenderSettings: partial.extenderSettings
        ? { ...current.extenderSettings, ...partial.extenderSettings }
        : current.extenderSettings,
      extenderUpdaterSettings: partial.extenderUpdaterSettings
        ? { ...current.extenderUpdaterSettings, ...partial.extenderUpdaterSettings }
        : current.extenderUpdaterSettings,
    }
    set({
      settings: next,
      currentProfile: next.currentProfileName,
      currentProfilePath: next.currentProfilePath,
    })
    if (partial.minimizeToTray !== undefined && isTauriRuntime()) {
      void settingsApi.setTrayMinimizePreference(Boolean(next.minimizeToTray)).catch(() => {})
    }
    await saveSettings(next)
  },

  saveExtender: async (partial) => {
    const next = {
      ...get().settings,
      extenderSettings: { ...get().settings.extenderSettings, ...partial },
    }
    set({ settings: next })
    await saveSettings(next)
  },

  saveExtenderUpdater: async (partial) => {
    const next = {
      ...get().settings,
      extenderUpdaterSettings: { ...get().settings.extenderUpdaterSettings, ...partial },
    }
    set({ settings: next })
    await saveSettings(next)
  },

  saveLastDeploymentSession: async (session) => {
    const next = { ...get().settings, lastDeploymentSession: session }
    set({ settings: next })
    await saveSettings(next)
  },

  saveLoadOrderPresetMeta: async (filePath, meta) => {
    const key = filePath.trim().toLowerCase()
    if (!key) return

    const current = get().settings.loadOrderPresetMeta[key] ?? {
      starred: false,
      note: '',
      lastUsedAt: null,
    }
    const next = {
      ...get().settings,
      loadOrderPresetMeta: {
        ...get().settings.loadOrderPresetMeta,
        [key]: {
          starred: meta.starred ?? current.starred,
          note: meta.note ?? current.note,
          lastUsedAt: meta.lastUsedAt ?? current.lastUsedAt,
        },
      },
    }
    set({ settings: next })
    await saveSettings(next)
  },

  removeLoadOrderPresetMeta: async (filePath) => {
    const key = filePath.trim().toLowerCase()
    if (!key) return

    const { [key]: _removed, ...rest } = get().settings.loadOrderPresetMeta
    const next = {
      ...get().settings,
      loadOrderPresetMeta: rest,
    }
    set({ settings: next })
    await saveSettings(next)
  },

  setProfile: async (name, path) => {
    const next = { ...get().settings, currentProfileName: name, currentProfilePath: path }
    set({ settings: next, currentProfile: name, currentProfilePath: path })
    await saveSettings(next)
  },

  updateModUserMeta: async (uuid, meta) => {
    const key = uuid.trim().toLowerCase()
    if (!key) return
    const currentMap = get().settings.modUserMeta ?? {}
    const existing = currentMap[key] ?? {}
    const updated: ModUserMetadata = {
      ...existing,
      ...meta,
    }
    const next = {
      ...get().settings,
      modUserMeta: {
        ...currentMap,
        [key]: updated,
      },
    }
    set({ settings: next })
    await saveSettings(next)
  },
}))
