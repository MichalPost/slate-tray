export function classifyLastDeployedOrderRestoreFailure(input: {
  error: string
  snapshotPath: string
}) {
  const normalizedError = input.error.trim().toLowerCase()

  if (isMissingSnapshotError(normalizedError)) {
    return {
      level: 'warning' as const,
      message: `最近部署顺序快照不存在：${input.snapshotPath}。可能是顺序目录被清理、移动，或最近部署记录已经过期。请先尝试“回滚最近部署”或恢复 modsettings 备份；确认当前顺序无误后，再重新导出到游戏以重建 LastExported 快照。`,
      shouldClearSession: true,
    }
  }

  if (isInvalidSnapshotError(normalizedError)) {
    return {
      level: 'warning' as const,
      message: `最近部署顺序快照已找到，但内容无法解析：${input.snapshotPath}。可能是文件被手动改坏、被其他工具覆盖，或格式已经不兼容。请先尝试“回滚最近部署”或恢复 modsettings 备份；如果当前界面顺序可信，再重新导出到游戏以重建 LastExported 快照。`,
      shouldClearSession: true,
    }
  }

  return {
    level: 'error' as const,
    message: `恢复最近部署顺序失败：${input.error}`,
    shouldClearSession: false,
  }
}

function isMissingSnapshotError(error: string) {
  return (
    error.includes('os error 2') ||
    error.includes('no such file or directory') ||
    error.includes('cannot find the file') ||
    error.includes('系统找不到指定的文件')
  )
}

function isInvalidSnapshotError(error: string) {
  return (
    error.includes('failed to parse load order file') ||
    error.includes('unsupported format') ||
    error.includes('tsv 加载顺序') ||
    error.includes('json') ||
    error.includes('parse')
  )
}
