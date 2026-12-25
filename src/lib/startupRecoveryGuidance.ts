import type { DiagnosticItem } from '../types'

export interface StartupRecoveryGuidanceItem {
  tone: 'warning' | 'info' | 'muted'
  title: string
  detail: string
  actionKey?:
    | 'apply-detected-paths'
    | 'open-settings'
    | 'clear-mod-crash-sanity-check'
    | 'open-recovery-center'
}

export function buildStartupRecoveryGuidance(input: {
  canLoadMods: boolean
  blockingReason: string
  canAutoDetectPaths: boolean
  canDeleteModCrashSanityCheck: boolean
  missingRequiredItems: DiagnosticItem[]
  hasRecoveryOptions: boolean
}): StartupRecoveryGuidanceItem[] {
  if (input.canLoadMods) return []

  const items: StartupRecoveryGuidanceItem[] = []

  if (input.canAutoDetectPaths) {
    items.push({
      tone: 'info',
      title: '先应用自动检测到的路径',
      detail:
        '应用会尽量补全 Mods、Profiles、Data 和游戏可执行文件路径，这是恢复启动能力最快的做法。',
      actionKey: 'apply-detected-paths',
    })
  }

  const pathSpecificItems = buildPathSpecificGuidance(input.missingRequiredItems)
  if (pathSpecificItems.length > 0) {
    items.push(...pathSpecificItems)
  } else {
    items.push({
      tone: 'warning',
      title: input.canAutoDetectPaths ? '然后打开设置核对关键路径' : '先打开设置修复关键路径',
      detail: `${input.blockingReason}请优先核对 Mods 目录、Profiles 目录和游戏 Data 目录是否仍指向有效位置。`,
    })
  }

  if (input.canDeleteModCrashSanityCheck) {
    items.push({
      tone: 'muted',
      title: '如仍异常，再清理 ModCrashSanityCheck',
      detail:
        '如果路径已经正确，但游戏仍在读取旧状态或启动后立刻报错，可以再尝试清理 ModCrashSanityCheck。',
      actionKey: 'clear-mod-crash-sanity-check',
    })
  }

  if (input.hasRecoveryOptions) {
    items.push({
      tone: 'muted',
      title: input.canDeleteModCrashSanityCheck
        ? '如仍异常，可直接打开恢复中心'
        : '如果最近部署过，可优先走恢复路线',
      detail:
        '路径修好后，先检查恢复中心里的“回滚最近部署”或 modsettings 备份，再决定是否重新导入或重新导出当前顺序。',
      actionKey: 'open-recovery-center',
    })
  }

  return items
}

function buildPathSpecificGuidance(items: DiagnosticItem[]) {
  return items
    .filter((item) => item.status === 'error')
    .map((item) => {
      switch (item.id) {
        case 'mods_path':
          return {
            tone: 'warning' as const,
            title: '先修复模组目录',
            detail: `${item.message}。这是导入、扫描和部署模组的基础路径，修好前其他模组操作都不会可靠。`,
            actionKey: 'open-settings' as const,
          }
        case 'profiles_path':
          return {
            tone: 'warning' as const,
            title: '再修复 Profiles 目录',
            detail: `${item.message}。这个路径决定应用能否读取和写回 modsettings.lsx，也决定很多恢复能力是否可用。`,
            actionKey: 'open-settings' as const,
          }
        case 'game_data_path':
          return {
            tone: 'warning' as const,
            title: '补上游戏 Data 目录',
            detail: `${item.message}。缺少它时，内置模组读取和部分路径校验会不完整，建议在修好 Mods 和 Profiles 后尽快补齐。`,
            actionKey: 'open-settings' as const,
          }
        case 'game_executable_path':
          return {
            tone: 'muted' as const,
            title: '最后修复游戏可执行文件路径',
            detail: `${item.message}。这不会阻止全部模组管理能力，但会影响从管理器直接启动游戏。`,
            actionKey: 'open-settings' as const,
          }
        default:
          return {
            tone: 'warning' as const,
            title: `修复 ${item.label}`,
            detail: item.message,
            actionKey: 'open-settings' as const,
          }
      }
    })
}
