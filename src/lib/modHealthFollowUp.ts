export function describeBlockedModsFollowUp(input: {
  removedCount: number
  remainingMissingCount: number
}) {
  if (input.removedCount === 0) {
    return {
      level: 'warning' as const,
      message: '当前没有可直接移除的阻断模组',
      shouldOpenMissingMods: false,
    }
  }

  if (input.remainingMissingCount > 0) {
    return {
      level: 'warning' as const,
      message: `已移除 ${input.removedCount} 个阻断模组，但仍有 ${input.remainingMissingCount} 个缺失依赖需要继续处理`,
      shouldOpenMissingMods: true,
    }
  }

  return {
    level: 'success' as const,
    message: `已移除 ${input.removedCount} 个被缺失依赖阻断的模组`,
    shouldOpenMissingMods: false,
  }
}
