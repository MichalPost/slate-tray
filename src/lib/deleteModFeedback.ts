interface DeleteModFeedbackInput {
  deletedNames: string[]
  failedNames: string[]
  deletedActiveCount: number
  missingModsCount?: number
}

export function buildDeleteModFeedback(input: DeleteModFeedbackInput) {
  const { deletedNames, failedNames, deletedActiveCount, missingModsCount = 0 } = input
  const deletedCount = deletedNames.length
  const failedCount = failedNames.length
  const shouldOpenMissingMods = deletedActiveCount > 0 && missingModsCount > 0

  if (deletedCount === 0 && failedCount > 0) {
    return {
      level: 'error' as const,
      message:
        failedCount === 1
          ? `未能删除模组：${failedNames[0]}`
          : `未能删除 ${failedCount} 个模组，请检查占用或文件权限后重试`,
      shouldKeepFailedItemsOpen: true,
      shouldWarnAboutOrderChange: false,
      shouldOpenMissingMods: false,
    }
  }

  if (deletedCount > 0 && failedCount > 0) {
    return {
      level: 'warning' as const,
      message: `已删除 ${deletedCount} 个模组，但仍有 ${failedCount} 个删除失败，可继续重试剩余项`,
      shouldKeepFailedItemsOpen: true,
      shouldWarnAboutOrderChange: deletedActiveCount > 0,
      shouldOpenMissingMods,
    }
  }

  return {
    level: 'success' as const,
    message:
      deletedCount === 1
        ? `已删除模组文件：${deletedNames[0]}`
        : `已删除 ${deletedCount} 个模组文件`,
    shouldKeepFailedItemsOpen: false,
    shouldWarnAboutOrderChange: deletedActiveCount > 0,
    shouldOpenMissingMods,
  }
}
