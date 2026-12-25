import { create } from 'zustand'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { ProgressState, ScanPakConflictsResult } from '../types'
import { useSettingsStore } from './settingsStore'

type Tab = 'mods' | 'updates'
type AlertType = 'info' | 'success' | 'warning' | 'error'
export type LogLevel = AlertType
export type ConfirmChoice = 'confirm' | 'cancel' | 'alternate'

export interface ConfirmOptions {
  title: string
  message: ReactNode
  confirmText?: string
  cancelText?: string
  alternateText?: string
  danger?: boolean
}

interface Alert {
  type: AlertType
  message: string
  id: number
  timeout?: number
}

export interface LogEntry {
  id: number
  timestamp: number
  level: LogLevel
  message: string
  details?: string
}

interface DeleteConfirmItem {
  uuid: string
  name: string
  filePath: string
  detail?: string
  reason?: string
}

interface ConfirmRequest extends ConfirmOptions {
  id: number
  resolve: (choice: ConfirmChoice) => void
}

interface UIStore {
  activeTab: Tab
  settingsOpen: boolean
  aboutOpen: boolean
  versionGeneratorOpen: boolean
  keybindingsOpen: boolean
  commandPaletteOpen: boolean
  shareReportOpen: boolean
  missingModsOpen: boolean
  skippedModsOpen: boolean
  modHealthOpen: boolean
  deleteConfirmOpen: boolean
  deleteConfirmMods: DeleteConfirmItem[]
  logsOpen: boolean
  logs: LogEntry[]
  alerts: Alert[]
  isLoading: boolean
  loadingMessage: string
  progress: ProgressState
  selectedActiveMod: string | null
  selectedInactiveMod: string | null
  selectedActiveMods: string[]
  selectedInactiveMods: string[]
  showFileNames: boolean
  modUpdatesCount: number
  confirmRequest: ConfirmRequest | null
  pakConflictsResult: ScanPakConflictsResult | null
  pakConflictsScanning: boolean

  setTab: (tab: Tab) => void
  openSettings: () => void
  closeSettings: () => void
  openAbout: () => void
  toggleAbout: () => void
  closeAbout: () => void
  openVersionGenerator: () => void
  toggleVersionGenerator: () => void
  closeVersionGenerator: () => void
  openKeybindings: () => void
  closeKeybindings: () => void
  openCommandPalette: () => void
  closeCommandPalette: () => void
  toggleCommandPalette: () => void
  openShareReport: () => void
  closeShareReport: () => void
  openMissingMods: () => void
  closeMissingMods: () => void
  openSkippedMods: () => void
  closeSkippedMods: () => void
  openModHealth: () => void
  closeModHealth: () => void
  openDeleteConfirm: (mods: DeleteConfirmItem | DeleteConfirmItem[]) => void
  closeDeleteConfirm: () => void
  openLogs: () => void
  closeLogs: () => void
  toggleLogs: () => void
  addLog: (level: LogLevel, message: string, details?: string) => void
  clearLogs: () => void
  addAlert: (type: AlertType, message: string, timeout?: number) => void
  removeAlert: (id: number) => void
  setLoading: (loading: boolean, message?: string) => void
  setProgress: (p: Partial<ProgressState>) => void
  cancelProgress: () => void
  resetProgress: () => void
  setPakConflictsResult: (res: ScanPakConflictsResult | null) => void
  setPakConflictsScanning: (busy: boolean) => void
  selectActiveMod: (uuid: string | null) => void
  selectInactiveMod: (uuid: string | null) => void
  setSelectedActiveMods: (uuids: string[], primary?: string | null) => void
  setSelectedInactiveMods: (uuids: string[], primary?: string | null) => void
  syncSelectedMods: (activeUuids: string[], inactiveUuids: string[]) => void
  toggleShowFileNames: () => void
  setModUpdatesCount: (count: number) => void
  requestConfirm: (options: ConfirmOptions) => Promise<ConfirmChoice>
  resolveConfirm: (choice: ConfirmChoice) => void
}

const defaultProgress: ProgressState = {
  active: false,
  title: '',
  message: '',
  value: 0,
  canCancel: false,
}

const MAX_LOG_ENTRIES = 200
let nextUIEventId = Date.now()

function createUIEventId() {
  nextUIEventId += 1
  return nextUIEventId
}

function syncSelection(
  currentSelection: string[],
  currentPrimary: string | null,
  availableUuids: string[],
) {
  const available = new Set(availableUuids)
  const nextSelection = currentSelection.filter((uuid) => available.has(uuid))
  const nextPrimary =
    currentPrimary && available.has(currentPrimary) ? currentPrimary : (nextSelection[0] ?? null)

  return {
    nextSelection,
    nextPrimary,
  }
}

export const useUIStore = create<UIStore>((set) => ({
  activeTab: 'mods',
  settingsOpen: false,
  aboutOpen: false,
  versionGeneratorOpen: false,
  keybindingsOpen: false,
  commandPaletteOpen: false,
  shareReportOpen: false,
  missingModsOpen: false,
  skippedModsOpen: false,
  modHealthOpen: false,
  deleteConfirmOpen: false,
  deleteConfirmMods: [],
  logsOpen: false,
  logs: [],
  alerts: [],
  isLoading: false,
  loadingMessage: '',
  progress: defaultProgress,
  selectedActiveMod: null,
  selectedInactiveMod: null,
  selectedActiveMods: [],
  selectedInactiveMods: [],
  showFileNames: false,
  modUpdatesCount: 0,
  confirmRequest: null,
  pakConflictsResult: null,
  pakConflictsScanning: false,

  setTab: (tab) => set({ activeTab: tab }),
  openSettings: () => set({ settingsOpen: true }),
  closeSettings: () => set({ settingsOpen: false }),
  openAbout: () => set({ aboutOpen: true }),
  toggleAbout: () => set((s) => ({ aboutOpen: !s.aboutOpen })),
  closeAbout: () => set({ aboutOpen: false }),
  openVersionGenerator: () => set({ versionGeneratorOpen: true }),
  toggleVersionGenerator: () => set((s) => ({ versionGeneratorOpen: !s.versionGeneratorOpen })),
  closeVersionGenerator: () => set({ versionGeneratorOpen: false }),
  openKeybindings: () => set({ keybindingsOpen: true }),
  closeKeybindings: () => set({ keybindingsOpen: false }),
  openCommandPalette: () => set({ commandPaletteOpen: true }),
  closeCommandPalette: () => set({ commandPaletteOpen: false }),
  toggleCommandPalette: () => set((s) => ({ commandPaletteOpen: !s.commandPaletteOpen })),
  openShareReport: () => set({ shareReportOpen: true }),
  closeShareReport: () => set({ shareReportOpen: false }),
  openMissingMods: () => set({ missingModsOpen: true }),
  closeMissingMods: () => set({ missingModsOpen: false }),
  openSkippedMods: () => set({ skippedModsOpen: true }),
  closeSkippedMods: () => set({ skippedModsOpen: false }),
  openModHealth: () => set({ modHealthOpen: true }),
  closeModHealth: () => set({ modHealthOpen: false }),
  openDeleteConfirm: (mods) =>
    set({
      deleteConfirmOpen: true,
      deleteConfirmMods: Array.isArray(mods) ? mods : [mods],
    }),
  closeDeleteConfirm: () => set({ deleteConfirmOpen: false, deleteConfirmMods: [] }),
  openLogs: () => set({ logsOpen: true }),
  closeLogs: () => set({ logsOpen: false }),
  toggleLogs: () => set((s) => ({ logsOpen: !s.logsOpen })),
  addLog: (level, message, details) =>
    set((s) => ({
      logs: [
        ...s.logs,
        {
          id: createUIEventId(),
          timestamp: Date.now(),
          level,
          message,
          details,
        },
      ].slice(-MAX_LOG_ENTRIES),
    })),
  clearLogs: () => set({ logs: [] }),

  addAlert: (type, message, timeout = 5000) => {
    const id = createUIEventId()
    useUIStore.getState().addLog(type, message)
    set((s) => ({ alerts: [...s.alerts, { type, message, id, timeout }] }))

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const duration = timeout > 0 ? timeout : 5000
      if (type === 'success') toast.success(message, { duration })
      else if (type === 'error') toast.error(message, { duration })
      else if (type === 'warning') toast.warning(message, { duration })
      else toast.info(message, { duration })
    }

    if (timeout > 0) {
      setTimeout(() => {
        set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) }))
      }, timeout)
    }
  },
  removeAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
  setLoading: (isLoading, loadingMessage = '') => set({ isLoading, loadingMessage }),
  setProgress: (p) => set((s) => ({ progress: { ...s.progress, ...p } })),
  cancelProgress: () => {
    const cb = useUIStore.getState().progress.onCancel
    set({ progress: defaultProgress })
    if (typeof cb === 'function') {
      try {
        cb()
      } catch {
        // Ignore cancellation listener errors
      }
    }
  },
  resetProgress: () => set({ progress: defaultProgress }),
  setPakConflictsResult: (pakConflictsResult) => set({ pakConflictsResult }),
  setPakConflictsScanning: (pakConflictsScanning) => set({ pakConflictsScanning }),
  selectActiveMod: (uuid) =>
    set({
      selectedActiveMod: uuid,
      selectedActiveMods: uuid ? [uuid] : [],
    }),
  selectInactiveMod: (uuid) =>
    set({
      selectedInactiveMod: uuid,
      selectedInactiveMods: uuid ? [uuid] : [],
    }),
  setSelectedActiveMods: (uuids, primary = uuids[0] ?? null) =>
    set({
      selectedActiveMods: uuids,
      selectedActiveMod: primary,
    }),
  setSelectedInactiveMods: (uuids, primary = uuids[0] ?? null) =>
    set({
      selectedInactiveMods: uuids,
      selectedInactiveMod: primary,
    }),
  syncSelectedMods: (activeUuids, inactiveUuids) =>
    set((state) => {
      const activeSelection = syncSelection(
        state.selectedActiveMods,
        state.selectedActiveMod,
        activeUuids,
      )
      const inactiveSelection = syncSelection(
        state.selectedInactiveMods,
        state.selectedInactiveMod,
        inactiveUuids,
      )

      return {
        selectedActiveMods: activeSelection.nextSelection,
        selectedActiveMod: activeSelection.nextPrimary,
        selectedInactiveMods: inactiveSelection.nextSelection,
        selectedInactiveMod: inactiveSelection.nextPrimary,
      }
    }),
  toggleShowFileNames: () => {
    const next = !useSettingsStore.getState().settings.showFileNames
    set({ showFileNames: next })
    void useSettingsStore.getState().save({ showFileNames: next })
  },
  setModUpdatesCount: (count) => set({ modUpdatesCount: count }),
  requestConfirm: (options) =>
    new Promise<ConfirmChoice>((resolve) => {
      set((state) => {
        state.confirmRequest?.resolve('cancel')
        return {
          confirmRequest: {
            ...options,
            id: Date.now(),
            resolve,
          },
        }
      })
    }),
  resolveConfirm: (choice) =>
    set((state) => {
      state.confirmRequest?.resolve(choice)
      return { confirmRequest: null }
    }),
}))

useSettingsStore.subscribe((state) => {
  const nextShowFileNames = state.settings.showFileNames
  if (useUIStore.getState().showFileNames !== nextShowFileNames) {
    useUIStore.setState({ showFileNames: nextShowFileNames })
  }
})
