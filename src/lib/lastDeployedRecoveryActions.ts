export function buildLastDeployedRecoveryActions(input: {
  recoveryAction: 'none' | 'open-settings' | 'rollback-or-backup' | 'restore-last-deployed-order'
  canRollbackDeployment: boolean
  hasBackup: boolean
  backupsLoading: boolean
}) {
  switch (input.recoveryAction) {
    case 'restore-last-deployed-order':
      return [
        {
          key: 'restore-last-deployed-order' as const,
          label: '恢复最近已部署顺序',
          variant: 'primary' as const,
          disabled: false,
        },
      ]
    case 'open-settings':
      return [
        {
          key: 'open-settings' as const,
          label: '打开设置修复路径',
          variant: 'ghost' as const,
          disabled: false,
        },
      ]
    case 'rollback-or-backup':
      if (input.canRollbackDeployment) {
        return [
          {
            key: 'rollback-deployment' as const,
            label: '先回滚最近部署',
            variant: 'primary' as const,
            disabled: false,
          },
          {
            key: 'restore-latest-backup' as const,
            label: '或恢复最新备份',
            variant: 'ghost' as const,
            disabled: !input.hasBackup || input.backupsLoading,
          },
        ]
      }

      if (input.hasBackup) {
        return [
          {
            key: 'restore-latest-backup' as const,
            label: '恢复最新备份',
            variant: 'primary' as const,
            disabled: input.backupsLoading,
          },
        ]
      }

      return []
    case 'none':
    default:
      return []
  }
}
