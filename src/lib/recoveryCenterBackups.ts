import type { ModSettingsBackupInfo } from '../types'

export function describeRecoveryCenterBackups(input: {
  backupsLoading: boolean
  backups: ModSettingsBackupInfo[]
  expanded: boolean
}) {
  if (input.backupsLoading) {
    return {
      canToggleExpanded: false,
      toggleLabel: '展开最近备份',
      visibleBackups: [] as ModSettingsBackupInfo[],
      emptyMessage: '正在读取备份...',
    }
  }

  if (input.backups.length === 0) {
    return {
      canToggleExpanded: false,
      toggleLabel: '展开最近备份',
      visibleBackups: [] as ModSettingsBackupInfo[],
      emptyMessage: '当前 profile 还没有可恢复的备份。',
    }
  }

  return {
    canToggleExpanded: input.backups.length > 1,
    toggleLabel: input.expanded ? '收起最近备份' : '展开最近备份',
    visibleBackups: input.expanded ? input.backups.slice(0, 6) : input.backups.slice(0, 1),
    emptyMessage: '',
  }
}
