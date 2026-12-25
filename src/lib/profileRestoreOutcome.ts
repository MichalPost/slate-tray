export type ProfileRestoreFollowUpIssue = 'profile-order' | 'saved-orders' | 'backup-list'

export function buildProfileRestoreOutcome(input: {
  successMessage: string
  followUpIssues: ProfileRestoreFollowUpIssue[]
}) {
  if (input.followUpIssues.length === 0) {
    return {
      level: 'success' as const,
      message: input.successMessage,
    }
  }

  const hasProfileOrderIssue = input.followUpIssues.includes('profile-order')
  const hasSavedOrdersIssue = input.followUpIssues.includes('saved-orders')
  const hasBackupListIssue = input.followUpIssues.includes('backup-list')

  if (hasProfileOrderIssue && hasSavedOrdersIssue && hasBackupListIssue) {
    return {
      level: 'warning' as const,
      message: `${input.successMessage}，但当前顺序未能自动刷新，已保存顺序列表未能自动刷新，且备份列表未能自动刷新。请手动重新读取当前 Profile，手动刷新顺序列表或重新打开应用内顺序目录，并重新打开恢复中心或手动刷新备份列表。`,
    }
  }

  if (hasProfileOrderIssue && hasSavedOrdersIssue) {
    return {
      level: 'warning' as const,
      message: `${input.successMessage}，但当前顺序未能自动刷新，且已保存顺序列表未能自动刷新。请手动重新读取当前 Profile，并手动刷新顺序列表或重新打开应用内顺序目录。`,
    }
  }

  if (hasProfileOrderIssue && hasBackupListIssue) {
    return {
      level: 'warning' as const,
      message: `${input.successMessage}，但当前顺序未能自动刷新，且备份列表未能自动刷新。请手动重新读取当前 Profile，并重新打开恢复中心或手动刷新备份列表。`,
    }
  }

  if (hasSavedOrdersIssue && hasBackupListIssue) {
    return {
      level: 'warning' as const,
      message: `${input.successMessage}，但已保存顺序列表未能自动刷新，且备份列表未能自动刷新。请手动刷新顺序列表或重新打开应用内顺序目录，并重新打开恢复中心或手动刷新备份列表。`,
    }
  }

  if (hasProfileOrderIssue) {
    return {
      level: 'warning' as const,
      message: `${input.successMessage}，但当前顺序未能自动刷新。请手动重新读取当前 Profile。`,
    }
  }

  if (hasSavedOrdersIssue) {
    return {
      level: 'warning' as const,
      message: `${input.successMessage}，但已保存顺序列表未能自动刷新。请手动刷新顺序列表或重新打开应用内顺序目录。`,
    }
  }

  return {
    level: 'warning' as const,
    message: `${input.successMessage}，但备份列表未能自动刷新。请重新打开恢复中心或手动刷新备份列表。`,
  }
}
