export interface ModData {
  uuid: string
  name: string
  author: string
  description: string
  version: string
  folder: string
  fileName: string
  modType: string
  dependencies: string[]
  isActive: boolean
  isForceLoaded: boolean
  isEditorMod?: boolean
  workshopId?: string
  nexusModId?: number
  lastUpdated?: string
  tags?: string[]
  osirisModStatus?: 'NONE' | 'SCRIPTS' | 'MODFIXER'
  md5?: string
  publishHandle?: string
  filePath?: string
  sourcePath?: string
}

export interface Bg3InfoModMetadata {
  uuid: string
  name: string
  folder: string
  author: string
  description: string
  version: string
  created?: string
  group?: string
  md5?: string
}

export interface NxmDownloadProgressPayload {
  modId: number
  fileId: number
  downloadedBytes: number
  totalBytes?: number | null
  phase: 'connecting' | 'downloading' | 'extracting' | string
}

export interface ModsFsChangedPayload {
  modsPath: string
  changedFiles: string[]
}

export interface ModSourceOverride {
  nexusModId?: number
  workshopId?: string
}

export interface LoadOrderEntry {
  uuid: string
  name: string
  fileName?: string
  folder?: string
  version?: string
  author?: string
}

export interface LoadOrder {
  name: string
  filePath?: string
  order: LoadOrderEntry[]
  isModSettings: boolean
}

export interface LoadOrderPresetMeta {
  starred: boolean
  note: string
  lastUsedAt: number | null
}

export interface ProfileInfo {
  name: string
  modSettingsPath: string
}

export interface ProfileCommandResult {
  name: string
  modSettingsPath: string
}

export interface ModSettingsBackupInfo {
  fileName: string
  filePath: string
  createdAt: number
  size: number
}

export interface MissingModInfo {
  uuid: string
  name: string
  sources?: string[]
}

export type LaunchGameType = 'Exe' | 'Steam' | 'Custom'
export type GameLaunchWindowAction = 'None' | 'Minimize' | 'Close'
export type ExtenderUpdateChannel = 'Release' | 'Nightly'

export interface ScriptExtenderSettings {
  developerMode: boolean
  customProfile: string
  createConsole: boolean
  logFailedCompile: boolean
  enableLogging: boolean
  logCompile: boolean
  logDirectory: string
  logRuntime: boolean
  disableLauncher: boolean
  disableStoryMerge: boolean
  disableStoryPatching: boolean
  disableModValidation: boolean
  enableAchievements: boolean
  enableExtensions: boolean
  sendCrashReports: boolean
  enableDebugger: boolean
  debuggerPort: number
  dumpNetworkStrings: boolean
  debuggerFlags: number
  enableLuaDebugger: boolean
  luaBuiltinResourceDirectory: string
  clearOnReset: boolean
  defaultToClientConsole: boolean
  showPerfWarnings: boolean
  insanityCheck: boolean
  exportDefaultExtenderSettings: boolean
}

export interface ScriptExtenderUpdaterSettings {
  updateChannel: ExtenderUpdateChannel
  targetVersion: string
  targetResourceDigest: string
  disableUpdates: boolean
  ipv4Only: boolean
  debug: boolean
  manifestUrl: string
  manifestName: string
  cachePath: string
  validateSignature: boolean
}

export interface ScriptExtenderUpdateVersionInfo {
  buildDate: number
  digest: string
  minGameVersion: string
  notice: string
  url: string
  version: string
  signature: string
}

export interface ScriptExtenderUpdateManifestInfo {
  manifestMinorVersion: number
  manifestVersion: number
  noMatchingVersionNotice: string
  versions: ScriptExtenderUpdateVersionInfo[]
}

export interface AppSettings {
  // Paths
  gameDataPath: string
  gameExecutablePath: string
  modsPath: string
  profilesPath: string
  loadOrderPath: string
  documentsFolderPathOverride: string
  currentProfileName: string
  currentProfilePath: string

  // Launch
  launchType: LaunchGameType
  launchDX11: boolean
  customLaunchAction: string
  customLaunchArgs: string
  gameLaunchParams: string
  gameStoryLogEnabled: boolean
  disableLauncherTelemetry: boolean
  disableLauncherModWarnings: boolean
  actionOnGameLaunch: GameLaunchWindowAction

  // Behavior
  autoAddDependenciesWhenExporting: boolean
  shiftListFocusOnSwap: boolean
  disableMissingModWarnings: boolean
  deleteModCrashSanityCheck: boolean
  enableColorblindSupport: boolean
  debugModeEnabled: boolean
  saveWindowLocation: boolean
  logEnabled: boolean
  lastImportDirectoryPath: string
  lastLoadedOrderFilePath: string
  lastExtractOutputPath: string
  lastDeploymentSession: LastDeploymentSession | null
  loadOrderPresetMeta: Record<string, LoadOrderPresetMeta>

  // Appearance & Desktop System Plugins
  theme: 'light' | 'dark' | 'slate' | 'rose-gold' | 'forest' | 'ocean' | 'midnight' | 'system'
  showFileNames: boolean
  keybindings: Record<string, string>
  autostartEnabled?: boolean
  minimizeToTray?: boolean
  globalLaunchShortcut?: string
  enableSystemNotifications?: boolean
  autoWatchModsDirectory?: boolean
  modSettingsSchemaMode?: ModSettingsSchemaMode
  modUserMeta?: Record<string, ModUserMetadata>

  // NexusMods & Workshop
  nexusModsApiKey: string
  nexusEnabled: boolean
  workshopEnabled: boolean
  modSourceOverrides: Record<string, ModSourceOverride>

  // Script Extender
  extenderSettings: ScriptExtenderSettings
  extenderUpdaterSettings: ScriptExtenderUpdaterSettings
}

export interface DetectedPaths {
  gamePath?: string
  gameDataPath?: string
  gameExecutablePath?: string
  steamPath?: string
  modsPath?: string
  profilesPath?: string
}

export interface StorePathway {
  appId: string
  registry32: string
  registry64: string
  rootFolderName: string
  exePath: string
}

export interface DefaultPathways {
  steam: StorePathway
  gog: StorePathway
  documentsGameFolder: string
  appDataGameFolder: string
  gameDataFolder: string
}

export interface AppFeatures {
  scriptExtender: boolean
  nexusMods: boolean
  workshop: boolean
}

export interface AppResources {
  defaultPathways: DefaultPathways
  appFeatures: AppFeatures
}

export interface SkippedModInfo {
  fileName: string
  reason: string
}

export interface LoadModsResult {
  mods: ModData[]
  skipped: SkippedModInfo[]
}

export interface ScriptExtenderInstallStatus {
  installed: boolean
  binPath?: string
  installedPath?: string
  detectedFiles: string[]
  message: string
}

export interface ScriptExtenderInstallResult {
  installed: boolean
  binPath: string
  installedPath: string
  releaseTag: string
  assetName: string
  message: string
}

export interface ScriptExtenderConfigExportResult {
  settingsPath: string
  updaterConfigPath: string
  message: string
}

export interface LastDeploymentSession {
  profilePath: string
  backupPath: string
  exportedModCount: number
  loadOrderName: string
  loadOrderSignature?: string
  deployedAt: number
}

export interface OrderSnapshot {
  id: string
  reason: string
  createdAt: number
  referenceName: string
  order: LoadOrder
}

export type DiagnosticStatus = 'pass' | 'warning' | 'error'

export interface DiagnosticItem {
  id: string
  label: string
  status: DiagnosticStatus
  message: string
  path?: string
}

export interface DiagnosticsReport {
  status: DiagnosticStatus
  generatedAt: string
  items: DiagnosticItem[]
}

export type ModSettingsSchemaMode = 'patch7_8' | 'patch6'

export interface ModUserMetadata {
  note?: string
  customTags?: string[]
  allowInLoadOrder?: boolean
}

export interface PakFileConflictEntry {
  virtualPath: string
  pakFileNames: string[]
  winnerPakFileName: string
}

export interface ScanPakConflictsResult {
  scannedPakCount: number
  conflictFileCount: number
  conflicts: PakFileConflictEntry[]
}

export interface NexusUserValidationResult {
  valid: boolean
  name: string
  isPremium: boolean
  dailyRemaining?: string
  hourlyRemaining?: string
  message: string
}

export interface ProgressState {
  active: boolean
  title: string
  message: string
  value: number // 0-1
  canCancel: boolean
  onCancel?: (() => void) | null
}
