import { signatureForLoadOrder } from './importedLoadOrders'
import type { LastDeploymentSession, LoadOrder, OrderSnapshot } from '../types'
import { describeRecoveryStatusDelta } from './recoveryStatusDelta'

export function describeRecoveryCenterCurrentState(input: {
  currentOrder: LoadOrder | null | undefined
  lastDeploymentSession: LastDeploymentSession | null | undefined
  lastDeployedSnapshotOrder: LoadOrder | null | undefined
  latestSnapshot: OrderSnapshot | null | undefined
  hasUnsavedOrderChanges: boolean
}) {
  const currentSignature = input.currentOrder ? signatureForLoadOrder(input.currentOrder) : ''
  const deployedSignature =
    input.lastDeploymentSession?.loadOrderSignature?.trim().toLowerCase() || ''
  const lastExportedSignature = input.lastDeployedSnapshotOrder
    ? signatureForLoadOrder(input.lastDeployedSnapshotOrder)
    : ''
  const latestSnapshotSignature = input.latestSnapshot
    ? signatureForLoadOrder(input.latestSnapshot.order)
    : ''
  const deltaSummary = describeRecoveryStatusDelta(input)

  if (!currentSignature) {
    return {
      tone: 'muted' as const,
      title: '当前还没有可分析的界面顺序',
      detail: '请先导入、应用或创建一套顺序，恢复中心才可以判断当前界面状态和恢复锚点之间的关系。',
      summaryChips: [] as string[],
      recommendedAction: 'none' as const,
    }
  }

  const matchesLastDeployed = Boolean(deployedSignature) && currentSignature === deployedSignature
  const matchesLastExportedSnapshot =
    Boolean(lastExportedSignature) && currentSignature === lastExportedSignature
  const matchesLatestSnapshot =
    Boolean(latestSnapshotSignature) && currentSignature === latestSnapshotSignature
  const deployedAvailable = Boolean(
    deployedSignature && lastExportedSignature && deployedSignature === lastExportedSignature,
  )
  const matchesDeploymentRecordWithoutSnapshot = matchesLastDeployed && !deployedAvailable
  const summaryChips = buildRecoverySummaryChips({
    deployedAvailable,
    hasDeploymentRecord: Boolean(deployedSignature),
    hasSnapshot: Boolean(latestSnapshotSignature),
    matchesLastDeployed,
    matchesLatestSnapshot,
  })

  if (matchesLastDeployed && matchesLastExportedSnapshot) {
    return {
      tone: 'ok' as const,
      title: input.hasUnsavedOrderChanges
        ? '当前界面顺序与游戏实际顺序一致，但有未保存改动'
        : '当前界面顺序与游戏实际顺序一致',
      detail: input.hasUnsavedOrderChanges
        ? `你现在看到的界面顺序已经和最近一次真正部署到游戏的顺序一致。若只是想把这些新改动撤回，可恢复最近顺序快照。${deltaSummary ? ` ${deltaSummary}。` : ''}`
        : `你现在看到的界面顺序已经和最近一次真正部署到游戏的顺序一致。通常不需要恢复“最近已部署顺序”，除非你之后又做了实验性修改。${deltaSummary ? ` ${deltaSummary}。` : ''}`,
      summaryChips,
      recommendedAction: matchesLatestSnapshot
        ? ('none' as const)
        : ('restore-latest-order-snapshot' as const),
    }
  }

  if (matchesDeploymentRecordWithoutSnapshot) {
    const canRestoreLatestSnapshot = Boolean(latestSnapshotSignature)
    return {
      tone: 'warning' as const,
      title: '当前界面顺序看起来与最近部署记录一致',
      detail: matchesLatestSnapshot
        ? '当前界面顺序同时和最近顺序快照一致，看起来仍停留在最近一次部署后的状态；但 LastExported 快照当前不可用，所以还缺少一个更强的游戏侧核验锚点。若要重建更可靠的恢复链，建议在确认无误后重新导出到游戏。'
        : canRestoreLatestSnapshot
          ? `当前界面顺序和最近部署记录中的签名一致，说明它大概率仍接近最近一次真正写到游戏的顺序；但 LastExported 快照当前不可用，所以暂时不能把它当作“已强验证”的游戏侧锚点。若只是想撤销刚刚的界面操作，优先恢复最近顺序快照；若确认当前顺序正确，可重新导出到游戏重建恢复链。${deltaSummary ? ` ${deltaSummary}。` : ''}`
          : `当前界面顺序和最近部署记录中的签名一致，说明它大概率仍接近最近一次真正写到游戏的顺序；但 LastExported 快照和最近顺序快照当前都不可用，所以恢复链还不够完整。若确认当前顺序正确，建议先创建一份备份并重新导出到游戏，尽快重建恢复链。${deltaSummary ? ` ${deltaSummary}。` : ''}`,
      summaryChips,
      recommendedAction: canRestoreLatestSnapshot
        ? ('restore-latest-order-snapshot' as const)
        : ('rebuild-recovery-chain' as const),
    }
  }

  if (matchesLatestSnapshot && deployedAvailable && !matchesLastDeployed) {
    return {
      tone: 'warning' as const,
      title: '当前界面顺序已偏离游戏实际顺序',
      detail: `当前界面顺序仍和最近一次界面快照一致，但它已经不同于最近一次真正部署到游戏的顺序。如果你想回到“游戏当前实际正在用”的顺序，优先恢复最近已部署顺序。${deltaSummary ? ` ${deltaSummary}。` : ''}`,
      summaryChips,
      recommendedAction: 'restore-last-deployed-order' as const,
    }
  }

  if (!matchesLatestSnapshot && Boolean(latestSnapshotSignature)) {
    return {
      tone: 'warning' as const,
      title: '当前界面顺序已经偏离最近恢复点',
      detail:
        deployedAvailable && !matchesLastDeployed
          ? `当前界面顺序既不同于最近顺序快照，也不同于最近一次真正部署到游戏的顺序。若只是想撤销刚才的操作，先恢复最近顺序快照通常更稳妥。${deltaSummary ? ` ${deltaSummary}。` : ''}`
          : `当前界面顺序已经不同于最近顺序快照。若问题发生在刚才的导入、应用或批量调整之后，先恢复最近顺序快照通常是最直接的撤销方式。${deltaSummary ? ` ${deltaSummary}。` : ''}`,
      summaryChips,
      recommendedAction: 'restore-latest-order-snapshot' as const,
    }
  }

  if (deployedAvailable && !matchesLastDeployed) {
    return {
      tone: 'warning' as const,
      title: '当前界面顺序与最近部署顺序不一致',
      detail: `最近部署记录和 LastExported 快照都可用，但当前界面顺序已经偏离它们。若你想回到游戏当前正在使用的顺序，可以直接恢复最近已部署顺序。${deltaSummary ? ` ${deltaSummary}。` : ''}`,
      summaryChips,
      recommendedAction: 'restore-last-deployed-order' as const,
    }
  }

  if (input.lastDeploymentSession && !deployedAvailable) {
    return {
      tone: 'warning' as const,
      title: '当前界面顺序缺少可信的游戏侧锚点',
      detail:
        '应用记录过最近部署，但 LastExported 快照当前不可用于确认“游戏实际顺序”。此时更适合先使用 modsettings 备份或部署回滚来恢复可信状态。',
      summaryChips,
      recommendedAction: 'rollback-or-backup' as const,
    }
  }

  if (matchesLatestSnapshot) {
    return {
      tone: 'ok' as const,
      title: input.hasUnsavedOrderChanges
        ? '当前界面顺序与最近快照一致，但仍有未保存改动'
        : '当前界面顺序与最近快照一致',
      detail:
        '当前界面顺序仍停留在最近一次自动保存的恢复点上。若只是想撤销更早之前的问题，可继续使用快照或备份层级恢复。',
      summaryChips,
      recommendedAction: 'none' as const,
    }
  }

  return {
    tone: 'muted' as const,
    title: '当前界面顺序暂无更强恢复锚点',
    detail:
      '目前只能根据界面当前顺序和已有快照来恢复。建议先保存一份顺序、创建 modsettings 备份，或导出到游戏以建立更完整的恢复链路。',
    summaryChips,
    recommendedAction: 'none' as const,
  }
}

function buildRecoverySummaryChips(input: {
  deployedAvailable: boolean
  hasDeploymentRecord: boolean
  hasSnapshot: boolean
  matchesLastDeployed: boolean
  matchesLatestSnapshot: boolean
}) {
  const chips: string[] = []

  if (input.hasDeploymentRecord) {
    chips.push(input.matchesLastDeployed ? '已贴近最近部署顺序' : '已偏离最近部署顺序')
  }

  if (input.hasSnapshot) {
    chips.push(input.matchesLatestSnapshot ? '已贴近最近快照' : '已偏离最近快照')
  }

  if (input.hasDeploymentRecord && !input.deployedAvailable) {
    chips.push('游戏侧锚点不完整')
  }

  return chips
}
