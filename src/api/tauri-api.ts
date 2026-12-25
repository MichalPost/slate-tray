import { invoke } from '@tauri-apps/api/core'
import type { ModSettingsWriteBackEntry, RawModSettingsEntry } from '../lib/modSettingsOrder'
import type {
  AppSettings,
  AppResources,
  Bg3InfoModMetadata,
  DetectedPaths,
  DiagnosticsReport,
  LoadModsResult,
  LoadOrder,
  ModSettingsBackupInfo,
  ModData,
  NexusUserValidationResult,
  ProfileCommandResult,
  ScanPakConflictsResult,
  ScriptExtenderConfigExportResult,
  ScriptExtenderInstallResult,
  ScriptExtenderInstallStatus,
  ScriptExtenderUpdateManifestInfo,
  ScriptExtenderSettings,
  ScriptExtenderUpdaterSettings,
} from '../types'

export interface UpdateCheckResult {
  uuid: string
  name: string
  source: string
  status: 'reachable' | 'error' | 'unsupported'
  currentVersion: string
  latestVersion?: string
  url?: string
  message?: string
}

export interface ImportOperationResult {
  sourceFileName: string
  finalFileName: string
  operation: 'Imported' | 'Overwritten' | 'Renamed'
}

export interface ImportPreflightResult {
  archiveEntries: string[]
  pakFileNames: string[]
  conflictingPakFileNames: string[]
  duplicatePakFileNames: string[]
  loadOrderFileNames: string[]
  preferredLoadOrderFileName: string | null
  invalidEntries: string[]
  infoMetadata?: Bg3InfoModMetadata[]
  inferredNexusModId?: number | null
}

export interface PakImportPreflightResult {
  fileName: string
  conflictExists: boolean
}

export interface ImportZipResult {
  importedFileNames: string[]
  importOperations: ImportOperationResult[]
  loadOrder?: LoadOrder | null
  loadOrders: LoadOrder[]
  loadOrderFileName?: string | null
  archiveJsonCount: number
  skippedJsonCount: number
  infoMetadata?: Bg3InfoModMetadata[]
  inferredNexusModId?: number | null
}

export interface NxmImportResult {
  nexusModId: number
  nexusFileId: number
  mirrorName: string
  importedFileNames: string[]
  importResult: ImportZipResult
}

export const modApi = {
  loadMods: (modsPath: string, gameDataPath: string) =>
    invoke<LoadModsResult>('load_mods', { modsPath, gameDataPath }),
  scanPakConflicts: (modsPath: string, activePakFiles?: string[]) =>
    invoke<ScanPakConflictsResult>('scan_pak_conflicts', { modsPath, activePakFiles }),
  checkBg3Running: () => invoke<boolean>('check_bg3_running'),
  openModFolder: (modsPath: string) => invoke<void>('open_mod_folder', { modsPath }),
  openGameFolder: (gameExePath: string) => invoke<void>('open_game_folder', { gameExePath }),
  openLogsFolder: (logsPath: string) => invoke<void>('open_logs_folder', { logsPath }),
  launchGame: (exePath: string) => invoke<void>('launch_game', { exePath }),
  launchGameWithOptions: (settings: AppSettings) =>
    invoke<void>('launch_game_with_options', {
      options: {
        launchType: settings.launchType,
        gameExecutablePath: settings.gameExecutablePath,
        launchDx11: settings.launchDX11,
        customLaunchAction: settings.customLaunchAction,
        customLaunchArgs: settings.customLaunchArgs,
        gameLaunchParams: settings.gameLaunchParams,
        gameStoryLogEnabled: settings.gameStoryLogEnabled,
        actionOnGameLaunch: settings.actionOnGameLaunch,
      },
    }),
  deleteModFile: (filePath: string, modsPath?: string) =>
    invoke<void>('delete_mod_file', { filePath, modsPath }),
  extractMod: (pakPath: string, outputDir: string, overwrite = false) =>
    invoke<void>('extract_mod', { pakPath, outputDir, overwrite }),
  importModFromFile: (
    filePath: string,
    modsPath: string,
    conflictPolicy?: 'Fail' | 'Overwrite' | 'Rename',
  ) => invoke<string>('import_mod_from_file', { filePath, modsPath, conflictPolicy }),
  inspectImportPak: (filePath: string, modsPath: string) =>
    invoke<PakImportPreflightResult>('inspect_import_pak', { filePath, modsPath }),
  inspectImportArchive: (zipPath: string, modsPath: string) =>
    invoke<ImportPreflightResult>('inspect_import_archive', { zipPath, modsPath }),
  buildEditorProjectPak: (gameDataPath: string, modFolder: string, outputPath: string) =>
    invoke<string>('build_editor_project_pak', { gameDataPath, modFolder, outputPath }),
  exportOrderToZip: (
    outputPath: string,
    pakFileNames: string[],
    modsPath: string,
    loadOrder?: LoadOrder,
  ) => invoke<number>('export_order_to_zip', { outputPath, pakFileNames, modsPath, loadOrder }),
  importOrderFromZip: (
    zipPath: string,
    modsPath: string,
    conflictPolicy?: 'Fail' | 'Overwrite' | 'Rename',
  ) => invoke<ImportZipResult>('import_order_from_zip', { zipPath, modsPath, conflictPolicy }),
  downloadNxmMod: (
    nxmUrl: string,
    modsPath: string,
    apiKey: string,
    conflictPolicy?: 'Fail' | 'Overwrite' | 'Rename',
  ) => invoke<NxmImportResult>('download_nxm_mod', { nxmUrl, modsPath, apiKey, conflictPolicy }),
  exportOrderToText: (orderText: string, filePath: string) =>
    invoke<void>('export_order_to_text', { orderText, filePath }),
  scanLoadOrders: (ordersDir: string) => invoke<LoadOrder[]>('scan_load_orders', { ordersDir }),
  deleteLoadOrderFile: (filePath: string, ordersDir: string) =>
    invoke<void>('delete_load_order_file', { filePath, ordersDir }),
  renameLoadOrderFile: (oldPath: string, newPath: string, ordersDir: string) =>
    invoke<void>('rename_load_order_file', { oldPath, newPath, ordersDir }),
  checkModUpdates: (mods: ModData[], settings?: AppSettings) =>
    invoke<UpdateCheckResult[]>('check_mod_updates', {
      mods: mods.map((m) => ({
        uuid: m.uuid,
        name: m.name,
        version: m.version,
        workshopId: m.workshopId,
        nexusModId: m.nexusModId,
      })),
      options: settings
        ? {
            nexusApiKey: settings.nexusModsApiKey,
            nexusEnabled: settings.nexusEnabled,
            workshopEnabled: settings.workshopEnabled,
          }
        : undefined,
    }),
}

export const profileApi = {
  getProfiles: (profilesPath: string) =>
    invoke<[string, string][]>('get_profiles', { profilesPath }),
  createProfile: (profilesPath: string, profileName: string) =>
    invoke<ProfileCommandResult>('create_profile', { profilesPath, profileName }),
  copyProfile: (profilesPath: string, sourceProfileName: string, targetProfileName: string) =>
    invoke<ProfileCommandResult>('copy_profile', {
      profilesPath,
      sourceProfileName,
      targetProfileName,
    }),
  renameProfile: (profilesPath: string, sourceProfileName: string, targetProfileName: string) =>
    invoke<ProfileCommandResult>('rename_profile', {
      profilesPath,
      sourceProfileName,
      targetProfileName,
    }),
  deleteProfile: (profilesPath: string, profileName: string) =>
    invoke<void>('delete_profile', { profilesPath, profileName }),
  parseModSettings: (filePath: string, profilesPath: string) =>
    invoke<RawModSettingsEntry[]>('parse_mod_settings', { filePath, profilesPath }),
  writeModSettings: (
    filePath: string,
    profilesPath: string,
    mods: ModSettingsWriteBackEntry[],
    schemaMode?: 'patch7_8' | 'patch6',
    gameDataPath?: string,
  ) =>
    invoke<boolean>('write_mod_settings', {
      filePath,
      profilesPath,
      mods,
      schemaMode,
      gameDataPath,
    }),
  backupModSettings: (filePath: string, profilesPath: string) =>
    invoke<string>('backup_mod_settings', { filePath, profilesPath }),
  listModSettingsBackups: (filePath: string, profilesPath: string) =>
    invoke<ModSettingsBackupInfo[]>('list_mod_settings_backups', { filePath, profilesPath }),
  restoreModSettingsBackup: (filePath: string, profilesPath: string, backupPath?: string) =>
    invoke<string>('restore_mod_settings_backup', { filePath, profilesPath, backupPath }),
  saveLoadOrder: (order: LoadOrder, filePath: string) =>
    invoke<void>('save_load_order', { order, filePath }),
  loadLoadOrder: (filePath: string) => invoke<LoadOrder>('load_load_order', { filePath }),
  importOrderFromSave: (saveFilePath: string) =>
    invoke<RawModSettingsEntry[]>('import_order_from_save', { saveFilePath }),
  renameSave: (saveFilePath: string, outputPath: string) =>
    invoke<string>('rename_save', { saveFilePath, outputPath }),
}

export const settingsApi = {
  autoDetectPaths: (documentsFolderPathOverride?: string) =>
    invoke<DetectedPaths>('auto_detect_paths', { documentsFolderPathOverride }),
  getAppConfig: () => invoke<AppResources>('get_app_config'),
  openUrl: (url: string) => invoke<void>('open_url', { url }),
  openFolder: (folderPath: string) => invoke<void>('open_folder', { folderPath }),
  openFile: (filePath: string) => invoke<void>('open_file', { filePath }),
  revealFile: (filePath: string) => invoke<void>('reveal_file', { filePath }),
  deleteModCrashSanityCheck: (appDataGameFolder: string) =>
    invoke<boolean>('delete_mod_crash_sanity_check', { appDataGameFolder }),
  updateLauncherPreferences: (
    appDataLarianFolder: string,
    enableTelemetry: boolean,
    enableModWarnings: boolean,
    force = false,
  ) =>
    invoke<boolean>('update_launcher_preferences', {
      appDataLarianFolder,
      enableTelemetry,
      enableModWarnings,
      force,
    }),
  getAppVersion: () => invoke<string>('get_app_version'),
  getDefaultLoadOrderPath: () => invoke<string>('get_default_load_order_path'),
  getWorkshopPath: () => invoke<string>('get_workshop_path'),
  getExecutableVersion: (executablePath: string) =>
    invoke<string>('get_executable_version', { executablePath }),
  computeFileSha256: (filePath: string) =>
    invoke<string>('compute_file_sha256', { filePath }),
  watchModsDirectory: (modsPath: string) =>
    invoke<boolean>('watch_mods_directory', { modsPath }),
  unwatchModsDirectory: () => invoke<void>('unwatch_mods_directory'),
  clearAppCache: () => invoke<number>('clear_app_cache'),
  runDiagnostics: (settings: AppSettings) =>
    invoke<DiagnosticsReport>('run_diagnostics', {
      request: {
        gameDataPath: settings.gameDataPath,
        gameExecutablePath: settings.gameExecutablePath,
        modsPath: settings.modsPath,
        profilesPath: settings.profilesPath,
        loadOrderPath: settings.loadOrderPath,
        extenderLogDirectory: settings.extenderSettings.logDirectory,
      },
    }),
  checkScriptExtenderInstallation: (gameExecutablePath: string, gameDataPath?: string) =>
    invoke<ScriptExtenderInstallStatus>('check_script_extender_installation', {
      gameExecutablePath,
      gameDataPath,
    }),
  installScriptExtender: (gameExecutablePath: string, gameDataPath?: string) =>
    invoke<ScriptExtenderInstallResult>('install_script_extender', {
      gameExecutablePath,
      gameDataPath,
    }),
  fetchScriptExtenderUpdates: (
    updateChannel: 'Release' | 'Nightly',
    customManifestUrl?: string,
  ) =>
    invoke<ScriptExtenderUpdateManifestInfo>('fetch_script_extender_updates', {
      updateChannel,
      customManifestUrl,
    }),
  validateNexusApiKey: (apiKey: string) =>
    invoke<NexusUserValidationResult>('validate_nexus_api_key', { apiKey }),
  setTrayMinimizePreference: (enabled: boolean) =>
    invoke<void>('set_tray_minimize_preference', { enabled }),
  exportScriptExtenderConfig: (
    gameExecutablePath: string,
    gameDataPath: string | undefined,
    profilePath: string | undefined,
    extenderSettings: ScriptExtenderSettings,
    updaterSettings: ScriptExtenderUpdaterSettings,
  ) =>
    invoke<ScriptExtenderConfigExportResult>('export_script_extender_config', {
      gameExecutablePath,
      gameDataPath,
      profilePath,
      extenderSettings,
      updaterSettings,
    }),
}
