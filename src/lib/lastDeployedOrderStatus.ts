import { isLastDeploymentSessionForProfile } from './deploymentSession'
import type { LastDeploymentSession } from '../types'
import { canRollbackLastDeployment } from './deploymentSession'

export function describeLastDeployedOrderStatus(input: {
  session: LastDeploymentSession | null | undefined
  loadOrderPath: string
  snapshotSignature: string
  currentProfilePath?: string | null
}) {
  if (!input.session) {
    return {
      tone: 'muted' as const,
      title: '当前还没有最近部署记录',
      detail: '请先把当前顺序导出到游戏，应用才会记录“最近已部署顺序”并生成 LastExported 快照。',
      recoveryAction: 'none' as const,
    }
  }

  if (!input.loadOrderPath.trim()) {
    return {
      tone: 'warning' as const,
      title: '已记录最近部署，但未配置顺序目录',
      detail:
        '无法定位 LastExported.json。请先配置加载顺序目录，或重新导出到游戏以重建最近部署快照。',
      recoveryAction: 'open-settings' as const,
    }
  }

  if (
    input.currentProfilePath?.trim() &&
    !isLastDeploymentSessionForProfile(input.session, input.currentProfilePath)
  ) {
    return {
      tone: 'warning' as const,
      title: '最近部署记录属于其他 profile',
      detail:
        '当前选中的 profile 与最近部署记录不一致。为避免把其他 profile 的已部署顺序误载回当前界面，已禁用“恢复最近已部署顺序”；如需恢复，请先切换回对应 profile。',
      recoveryAction: 'none' as const,
    }
  }

  const loadOrderName = input.session.loadOrderName.trim() || '当前顺序'
  const expectedSignature = normalizeLoadOrderSignature(input.session.loadOrderSignature)
  const snapshotSignature = normalizeLoadOrderSignature(input.snapshotSignature)
  const canRollbackDeployment = canRollbackLastDeployment(input.session)

  if (!snapshotSignature) {
    return {
      tone: 'warning' as const,
      title: '最近部署快照缺失',
      detail: `已记录最近部署顺序“${loadOrderName}”，但当前没有找到可匹配的 LastExported 快照。可先尝试回滚最近部署或恢复 modsettings 备份，然后重新导出到游戏重建快照。`,
      recoveryAction: 'rollback-or-backup' as const,
    }
  }

  if (!expectedSignature) {
    return {
      tone: 'warning' as const,
      title: '最近部署记录缺少顺序签名',
      detail: canRollbackDeployment
        ? `已找到 LastExported 快照，但最近部署记录“${loadOrderName}”没有保存可核验的顺序签名。为避免恢复到错误顺序，建议先回滚最近部署或恢复 modsettings 备份，再重新导出到游戏重建最近部署记录。`
        : `已找到 LastExported 快照，但最近部署记录“${loadOrderName}”没有保存可核验的顺序签名，暂时不能安全把它当作“最近已部署顺序”。建议先恢复 modsettings 备份或确认当前顺序可信后，再重新导出到游戏重建最近部署记录。`,
      recoveryAction: 'rollback-or-backup' as const,
    }
  }

  if (snapshotSignature !== expectedSignature) {
    return {
      tone: 'warning' as const,
      title: '最近部署快照与记录不一致',
      detail: `已找到 LastExported 快照，但它和最近部署记录“${loadOrderName}”不一致。为避免恢复到错误顺序，建议先回滚最近部署或恢复 modsettings 备份，再重新导出到游戏重建快照。`,
      recoveryAction: 'rollback-or-backup' as const,
    }
  }

  return {
    tone: 'ok' as const,
    title: canRollbackDeployment ? '最近部署顺序可恢复' : '最近部署顺序仍可恢复',
    detail: canRollbackDeployment
      ? `已找到与最近部署记录“${loadOrderName}”一致的 LastExported 快照，可安全恢复到游戏当前实际使用的顺序。`
      : `虽然最近部署记录的回滚备份已不可直接使用，但仍找到了与“${loadOrderName}”一致的 LastExported 快照，因此依然可以把最近实际部署到游戏的顺序安全载回界面。`,
    recoveryAction: 'restore-last-deployed-order' as const,
  }
}

function normalizeLoadOrderSignature(signature: string | undefined) {
  return (
    signature
      ?.split('\n')
      .map((line) => line.trim().toLowerCase())
      .filter(Boolean)
      .join('\n') || ''
  )
}
