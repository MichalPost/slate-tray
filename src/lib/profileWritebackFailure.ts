export type ProfileWritebackFailureStage = 'backup' | 'write' | 'follow-up'

export class ProfileWritebackError extends Error {
  stage: ProfileWritebackFailureStage
  backupPath: string
  originalMessage: string

  constructor(input: {
    stage: ProfileWritebackFailureStage
    backupPath?: string
    originalMessage: string
  }) {
    super(input.originalMessage)
    this.name = 'ProfileWritebackError'
    this.stage = input.stage
    this.backupPath = input.backupPath ?? ''
    this.originalMessage = input.originalMessage
  }
}

export function describeProfileWritebackFailure(input: { actionLabel: string; error: unknown }) {
  const actionLabel = input.actionLabel.trim()

  if (!(input.error instanceof ProfileWritebackError)) {
    return {
      level: 'error' as const,
      message: `${actionLabel}失败：${String(input.error)}`,
      shouldOpenRecoveryCenter: false,
      shouldOpenBackups: false,
      followUpAction: 'none' as const,
    }
  }

  if (input.error.stage === 'backup') {
    return {
      level: 'error' as const,
      message: `${actionLabel}失败：未能先创建写回前备份。请先检查当前 Profile 路径、权限或磁盘状态后再重试。原始错误：${input.error.originalMessage}`,
      shouldOpenRecoveryCenter: false,
      shouldOpenBackups: false,
      followUpAction: 'none' as const,
    }
  }

  if (input.error.stage === 'write') {
    const backupHint = input.error.backupPath
      ? ` 已创建的写回前备份：${input.error.backupPath}。`
      : ''
    return {
      level: 'error' as const,
      message: `${actionLabel}失败，但写回前备份已经创建。${backupHint}建议先直接打开 modsettings 备份列表恢复到刚才的状态，再决定是否进入恢复中心继续排查。原始错误：${input.error.originalMessage}`,
      shouldOpenRecoveryCenter: false,
      shouldOpenBackups: true,
      followUpAction: 'open-backups' as const,
    }
  }

  return {
    level: 'warning' as const,
    message: `${actionLabel}已完成，但后续同步没有全部成功。写回前备份已经创建；如需撤销或核对当前状态，可直接打开恢复中心。原始错误：${input.error.originalMessage}`,
    shouldOpenRecoveryCenter: true,
    shouldOpenBackups: false,
    followUpAction: 'open-recovery-center' as const,
  }
}
