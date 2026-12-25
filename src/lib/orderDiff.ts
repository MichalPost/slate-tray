import type { LoadOrder, ModData } from '../types'

export interface LoadOrderDiffEntry {
  uuid: string
  name: string
  position: number
}

export interface LoadOrderMovedEntry {
  uuid: string
  name: string
  currentPosition: number
  targetPosition: number
}

export interface LoadOrderDiffSummary {
  currentCount: number
  targetCount: number
  sharedCount: number
  unchangedCount: number
  onlyCurrent: LoadOrderDiffEntry[]
  onlyTarget: LoadOrderDiffEntry[]
  moved: LoadOrderMovedEntry[]
}

export interface LoadOrderDiffRecommendation {
  tone: 'success' | 'info' | 'warning' | 'danger'
  title: string
  detail: string
  primarySelection?: 'onlyCurrent' | 'onlyTarget' | 'moved' | 'currentActionable'
}

export function buildLoadOrderDiff(activeMods: ModData[], compareOrder: LoadOrder | null) {
  if (!compareOrder) return null

  const currentEntries = activeMods.map((mod, index) => ({
    uuid: mod.uuid,
    name: mod.name,
    position: index + 1,
    normalizedUuid: normalizeUuid(mod.uuid),
  }))
  const targetEntries = compareOrder.order.map((entry, index) => ({
    uuid: entry.uuid,
    name: entry.name,
    position: index + 1,
    normalizedUuid: normalizeUuid(entry.uuid),
  }))

  const currentByUuid = new Map(currentEntries.map((entry) => [entry.normalizedUuid, entry]))
  const targetByUuid = new Map(targetEntries.map((entry) => [entry.normalizedUuid, entry]))

  const onlyCurrent = currentEntries.filter((entry) => !targetByUuid.has(entry.normalizedUuid))
  const onlyTarget = targetEntries.filter((entry) => !currentByUuid.has(entry.normalizedUuid))
  const moved = currentEntries
    .filter((entry) => targetByUuid.has(entry.normalizedUuid))
    .map((entry) => ({
      uuid: entry.uuid,
      name: entry.name,
      currentPosition: entry.position,
      targetPosition: targetByUuid.get(entry.normalizedUuid)!.position,
    }))
    .filter((entry) => entry.currentPosition !== entry.targetPosition)
  const sharedCount = currentEntries.length - onlyCurrent.length
  const unchangedCount = sharedCount - moved.length

  return {
    currentCount: currentEntries.length,
    targetCount: targetEntries.length,
    sharedCount,
    unchangedCount,
    onlyCurrent,
    onlyTarget,
    moved,
  } satisfies LoadOrderDiffSummary
}

export function formatLoadOrderDiffReport(orderName: string, summary: LoadOrderDiffSummary) {
  return [
    `顺序对比报告 · ${orderName}`,
    '',
    `当前激活顺序: ${summary.currentCount} 个`,
    `目标已保存顺序: ${summary.targetCount} 个`,
    `两边共有: ${summary.sharedCount} 个`,
    `位置一致: ${summary.unchangedCount} 个`,
    `仅当前有: ${summary.onlyCurrent.length} 个`,
    `仅目标有: ${summary.onlyTarget.length} 个`,
    `位置变化: ${summary.moved.length} 个`,
    '',
    '仅当前激活顺序有',
    ...formatSection(
      summary.onlyCurrent,
      (entry) => `${entry.position}. ${entry.name} (${entry.uuid})`,
    ),
    '',
    '仅目标已保存顺序有',
    ...formatSection(
      summary.onlyTarget,
      (entry) => `${entry.position}. ${entry.name} (${entry.uuid})`,
    ),
    '',
    '位置发生变化',
    ...formatSection(
      summary.moved,
      (entry) => `${entry.name}: 当前 ${entry.currentPosition} -> 目标 ${entry.targetPosition}`,
    ),
  ].join('\n')
}

export function describeLoadOrderDiff(summary: LoadOrderDiffSummary): LoadOrderDiffRecommendation {
  if (
    summary.onlyCurrent.length === 0 &&
    summary.onlyTarget.length === 0 &&
    summary.moved.length === 0
  ) {
    return {
      tone: 'success',
      title: '当前激活顺序已经与目标顺序一致',
      detail: `共有 ${summary.sharedCount} 个模组已对齐，不需要额外调整。`,
    }
  }

  if (summary.onlyTarget.length > 0) {
    return {
      tone: 'danger',
      title: '目标顺序里有当前未激活或未安装的模组',
      detail: `目标里有 ${summary.onlyTarget.length} 个模组当前不在激活列表中。请先确认这些模组是否已安装，再决定是补装、启用还是改用别的顺序。`,
      primarySelection: 'onlyTarget',
    }
  }

  if (summary.onlyCurrent.length > 0 && summary.moved.length > 0) {
    return {
      tone: 'warning',
      title: '当前顺序同时存在额外模组和位置漂移',
      detail: `有 ${summary.onlyCurrent.length} 个模组只存在于当前顺序，另有 ${summary.moved.length} 个共有模组位置不同。建议先选中当前需处理项，再决定保留还是回退。`,
      primarySelection: 'currentActionable',
    }
  }

  if (summary.onlyCurrent.length > 0) {
    return {
      tone: 'warning',
      title: '当前顺序里有目标顺序没有的额外模组',
      detail: `有 ${summary.onlyCurrent.length} 个模组只存在于当前顺序。通常说明你后来加了模组，或当前顺序已经偏离这套已保存方案。`,
      primarySelection: 'onlyCurrent',
    }
  }

  return {
    tone: 'info',
    title: '共有模组的顺序发生了变化',
    detail: `共有 ${summary.sharedCount} 个模组在两边都存在，其中 ${summary.moved.length} 个位置不同。可直接选中这些模组并按目标顺序核对。`,
    primarySelection: 'moved',
  }
}

export function collectLoadOrderDiffSelection(
  summary: LoadOrderDiffSummary,
  section: 'onlyCurrent' | 'onlyTarget' | 'moved' | 'currentActionable',
) {
  if (section === 'currentActionable') {
    return Array.from(
      new Set([
        ...summary.onlyCurrent.map((entry) => entry.uuid),
        ...summary.moved.map((entry) => entry.uuid),
      ]),
    )
  }

  return summary[section].map((entry) => entry.uuid)
}

function formatSection<T>(items: T[], formatter: (item: T) => string) {
  if (items.length === 0) {
    return ['- 无']
  }
  return items.map((item) => `- ${formatter(item)}`)
}

function normalizeUuid(uuid: string) {
  return uuid.trim().toLowerCase()
}
