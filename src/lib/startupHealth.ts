import type { AppSettings, DetectedPaths, DiagnosticItem, DiagnosticsReport } from '../types'
import {
  defaultPathways,
  gameDataPathFromInstallRoot,
  gameExecutablePathFromInstallRoot,
} from '../config/appResources'

export interface StartupSuggestedSettings {
  gameDataPath?: string
  gameExecutablePath?: string
  modsPath?: string
  profilesPath?: string
}

export interface StartupHealthReport {
  status: 'pass' | 'warning' | 'error'
  canLoadMods: boolean
  summary: string
  blockingReason: string
  diagnostics: DiagnosticsReport | null
  missingRequiredItems: DiagnosticItem[]
  warningItems: DiagnosticItem[]
  suggestedSettings: StartupSuggestedSettings
  canAutoDetectPaths: boolean
  canDeleteModCrashSanityCheck: boolean
  appDataGameFolder: string
}

export function buildSuggestedSettingsFromDetectedPaths(
  detected: DetectedPaths,
): StartupSuggestedSettings {
  const settings: StartupSuggestedSettings = {}

  if (detected.gamePath) {
    settings.gameDataPath = detected.gameDataPath ?? gameDataPathFromInstallRoot(detected.gamePath)
    settings.gameExecutablePath =
      detected.gameExecutablePath ?? gameExecutablePathFromInstallRoot(detected.gamePath)
  } else {
    if (detected.gameDataPath) settings.gameDataPath = detected.gameDataPath
    if (detected.gameExecutablePath) settings.gameExecutablePath = detected.gameExecutablePath
  }

  if (detected.modsPath) settings.modsPath = detected.modsPath
  if (detected.profilesPath) settings.profilesPath = detected.profilesPath

  return settings
}

export function deriveAppDataGameFolder(
  settings: Pick<AppSettings, 'profilesPath' | 'documentsFolderPathOverride'>,
) {
  const profilesPath = settings.profilesPath.trim()
  if (profilesPath) {
    const trimmed = profilesPath.replace(/[\\/]+$/, '')
    if (/[\\/]PlayerProfiles$/i.test(trimmed)) {
      return trimmed.replace(/[\\/]PlayerProfiles$/i, '')
    }
  }

  const overridePath = settings.documentsFolderPathOverride.trim()
  if (overridePath) {
    return joinWindowsPath(overridePath, defaultPathways.documentsGameFolder)
  }

  return ''
}

export function buildStartupHealthReport(input: {
  settings: AppSettings
  diagnostics: DiagnosticsReport | null
  detectedPaths: DetectedPaths | null
}): StartupHealthReport {
  const diagnostics = input.diagnostics
  const missingRequiredItems = diagnostics
    ? diagnostics.items.filter((item) => item.status === 'error')
    : []
  const warningItems = diagnostics
    ? diagnostics.items.filter((item) => item.status === 'warning')
    : []
  const suggestedSettings = buildSuggestedSettingsFromDetectedPaths(input.detectedPaths ?? {})
  const canAutoDetectPaths = Object.keys(suggestedSettings).length > 0
  const appDataGameFolder = deriveAppDataGameFolder(input.settings)
  const canDeleteModCrashSanityCheck = Boolean(appDataGameFolder)

  const blockingReason = resolveBlockingReason(input.settings, missingRequiredItems)
  const canLoadMods = !blockingReason
  const status = blockingReason
    ? 'error'
    : diagnostics?.status === 'warning'
      ? 'warning'
      : diagnostics?.status === 'error'
        ? 'error'
        : 'pass'

  const summaryParts = [
    canLoadMods ? '启动所需路径已基本就绪' : blockingReason,
    warningItems.length > 0 ? `${warningItems.length} 个建议处理项` : '',
    canAutoDetectPaths ? '检测到可自动补全的路径' : '',
  ].filter(Boolean)

  return {
    status,
    canLoadMods,
    summary: summaryParts.join('；') || '启动环境正常',
    blockingReason,
    diagnostics,
    missingRequiredItems,
    warningItems,
    suggestedSettings,
    canAutoDetectPaths,
    canDeleteModCrashSanityCheck,
    appDataGameFolder,
  }
}

function resolveBlockingReason(settings: AppSettings, missingRequiredItems: DiagnosticItem[]) {
  if (!settings.modsPath.trim()) {
    return '尚未配置模组目录，当前无法扫描、导入或部署模组。'
  }

  const modsPathItem = missingRequiredItems.find((item) => item.id === 'mods_path')
  if (modsPathItem) {
    return '当前模组目录不可用，无法扫描、导入或部署模组。'
  }

  return ''
}

function joinWindowsPath(root: string, child: string) {
  const trimmedRoot = root.replace(/[\\/]+$/, '')
  const trimmedChild = child.replace(/^[\\/]+/, '')
  return `${trimmedRoot}\\${trimmedChild}`
}
