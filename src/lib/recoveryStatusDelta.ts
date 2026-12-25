import type { LastDeploymentSession, LoadOrder, OrderSnapshot } from '../types'

export function describeRecoveryStatusDelta(input: {
  currentOrder: LoadOrder | null | undefined
  lastDeploymentSession: LastDeploymentSession | null | undefined
  lastDeployedSnapshotOrder: LoadOrder | null | undefined
  latestSnapshot: OrderSnapshot | null | undefined
}) {
  const current = input.currentOrder?.order.map((entry) => entry.uuid.trim().toLowerCase()) ?? []
  const deployed =
    input.lastDeploymentSession?.loadOrderSignature
      ?.split('\n')
      .map((line) => line.trim().toLowerCase())
      .filter(Boolean) ?? []
  const snapshot =
    input.latestSnapshot?.order.order.map((entry) => entry.uuid.trim().toLowerCase()) ?? []
  const lastExported =
    input.lastDeployedSnapshotOrder?.order.map((entry) => entry.uuid.trim().toLowerCase()) ?? []

  const parts: string[] = []
  if (deployed.length > 0) {
    parts.push(formatDeltaLabel('最近部署记录', current, deployed))
  }
  if (lastExported.length > 0) {
    parts.push(formatDeltaLabel('LastExported 快照', current, lastExported))
  }
  if (snapshot.length > 0) {
    parts.push(formatDeltaLabel('最近顺序快照', current, snapshot))
  }

  return parts.join('；')
}

function formatDeltaLabel(label: string, current: string[], target: string[]) {
  if (current.length === 0 && target.length === 0) {
    return `与${label}无差异`
  }

  const currentSet = new Set(current)
  const targetSet = new Set(target)
  const missingFromCurrent = target.filter((uuid) => !currentSet.has(uuid))
  const extraInCurrent = current.filter((uuid) => !targetSet.has(uuid))
  const sameMembers = missingFromCurrent.length === 0 && extraInCurrent.length === 0
  const sameOrder = sameMembers && current.join('\n') === target.join('\n')

  if (sameOrder) {
    return `与${label}无差异`
  }

  if (sameMembers) {
    return `与${label}模组相同，但顺序不同`
  }

  const parts: string[] = []
  if (missingFromCurrent.length > 0) {
    parts.push(`缺少 ${missingFromCurrent.length} 项`)
  }
  if (extraInCurrent.length > 0) {
    parts.push(`多出 ${extraInCurrent.length} 项`)
  }

  return `与${label}${parts.join('，')}`
}

export const __internal = {
  formatDeltaLabel,
}
