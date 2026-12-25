import type { LoadOrder, MissingModInfo, ModData, SkippedModInfo } from '../types'
import { buildModHealthSummary } from './modHealth'

export type ImportPostflightActionKey =
  | 'open-missing-mods'
  | 'open-skipped-mods'
  | 'open-mod-health'

export interface ImportPostflightActionItem {
  key: ImportPostflightActionKey
  tone: 'danger' | 'warning' | 'info'
  title: string
  detail: string
  count: number
  autoFixableCount?: number
  manualReviewCount?: number
}

export interface ImportPostflightResult {
  missingMods: MissingModInfo[]
  healthSummary: ReturnType<typeof buildModHealthSummary>
  shouldOpenMissingMods: boolean
  shouldOpenModHealth: boolean
  shouldOpenSkippedMods: boolean
  primaryAction: ImportPostflightActionKey | null
  issueCount: number
  actions: ImportPostflightActionItem[]
  summaryText: string
}

export interface ImportPostflightStateDecision {
  nextMissingMods: MissingModInfo[]
  shouldClearMissingMods: boolean
  shouldRetainImportedOrder: boolean
}

export interface ImportHealthFollowUpSummary {
  autoFixableCount: number
  manualReviewCount: number
  hasAutoFixableIssues: boolean
}

export function removeMissingModsFromImportedOrder(
  importedOrder: LoadOrder | null,
  missingMods: Array<Pick<MissingModInfo, 'uuid'>>,
) {
  if (!importedOrder || missingMods.length === 0) return importedOrder

  const missingUuidSet = new Set(missingMods.map((mod) => mod.uuid.trim().toLowerCase()))
  return {
    ...importedOrder,
    order: importedOrder.order.filter(
      (entry) => !missingUuidSet.has(entry.uuid.trim().toLowerCase()),
    ),
  }
}

export function decideImportPostflightState(
  result: Pick<ImportPostflightResult, 'missingMods' | 'actions'>,
): ImportPostflightStateDecision {
  return {
    nextMissingMods: result.missingMods,
    shouldClearMissingMods: result.missingMods.length === 0,
    shouldRetainImportedOrder: result.actions.length > 0,
  }
}

export function summarizeImportHealthFollowUp(
  summary: Pick<
    ImportPostflightResult['healthSummary'],
    | 'inactiveDependencies'
    | 'dependencyOrderWarnings'
    | 'circularDependencies'
    | 'duplicateUuids'
    | 'duplicateFiles'
    | 'duplicateFolders'
    | 'invalidFolders'
    | 'compatibilityRisks'
  >,
): ImportHealthFollowUpSummary {
  const autoFixableCount =
    summary.inactiveDependencies.length + summary.dependencyOrderWarnings.length
  const manualReviewCount =
    summary.circularDependencies.length +
    summary.duplicateUuids.length +
    summary.duplicateFiles.length +
    summary.duplicateFolders.length +
    summary.invalidFolders.length +
    summary.compatibilityRisks.length

  return {
    autoFixableCount,
    manualReviewCount,
    hasAutoFixableIssues: autoFixableCount > 0,
  }
}

export function buildImportPostflight(input: {
  importedOrder: LoadOrder | null
  activeMods: ModData[]
  inactiveMods: ModData[]
  adventureMods: ModData[]
  selectedAdventureModUuid: string | null
  skippedMods: SkippedModInfo[]
}): ImportPostflightResult {
  const missingMods = input.importedOrder
    ? input.importedOrder.order
        .filter((entry) => !knownUuids(input).has(entry.uuid.trim().toLowerCase()))
        .map((entry) => ({ uuid: entry.uuid, name: entry.name }))
    : []
  const healthSummary = buildModHealthSummary({
    activeMods: input.activeMods,
    inactiveMods: input.inactiveMods,
    adventureMods: input.adventureMods,
    selectedAdventureModUuid: input.selectedAdventureModUuid,
  })

  const shouldOpenMissingMods = missingMods.length > 0
  const shouldOpenModHealth =
    healthSummary.inactiveDependencies.length > 0 ||
    healthSummary.dependencyOrderWarnings.length > 0 ||
    healthSummary.circularDependencies.length > 0 ||
    healthSummary.duplicateUuids.length > 0 ||
    healthSummary.duplicateFiles.length > 0 ||
    healthSummary.duplicateFolders.length > 0 ||
    healthSummary.invalidFolders.length > 0 ||
    healthSummary.compatibilityRisks.length > 0
  const shouldOpenSkippedMods = input.skippedMods.length > 0
  const actions = buildImportPostflightActions({
    missingMods,
    healthSummary,
    skippedMods: input.skippedMods,
  })

  const parts = [
    missingMods.length > 0 ? `${missingMods.length} 个缺失模组` : '',
    healthSummary.inactiveDependencies.length > 0
      ? `${healthSummary.inactiveDependencies.length} 个未启用依赖`
      : '',
    healthSummary.dependencyOrderWarnings.length > 0
      ? `${healthSummary.dependencyOrderWarnings.length} 个顺序问题`
      : '',
    healthSummary.circularDependencies.length > 0
      ? `${healthSummary.circularDependencies.length} 组循环依赖`
      : '',
    healthSummary.duplicateUuids.length > 0
      ? `${healthSummary.duplicateUuids.length} 组重复 UUID`
      : '',
    healthSummary.duplicateFiles.length > 0
      ? `${healthSummary.duplicateFiles.length} 组重复文件`
      : '',
    healthSummary.duplicateFolders.length > 0
      ? `${healthSummary.duplicateFolders.length} 组重复 Folder`
      : '',
    healthSummary.invalidFolders.length > 0
      ? `${healthSummary.invalidFolders.length} 个非法 Folder`
      : '',
    healthSummary.compatibilityRisks.length > 0
      ? `${healthSummary.compatibilityRisks.length} 个兼容风险`
      : '',
    input.skippedMods.length > 0 ? `${input.skippedMods.length} 个模组文件未加载` : '',
  ].filter(Boolean)

  return {
    missingMods,
    healthSummary,
    shouldOpenMissingMods,
    shouldOpenModHealth,
    shouldOpenSkippedMods,
    primaryAction: actions[0]?.key ?? null,
    issueCount: actions.reduce((total, action) => total + action.count, 0),
    actions,
    summaryText: parts.length > 0 ? `导入后发现：${parts.join('，')}` : '导入后未发现明显问题',
  }
}

function knownUuids(input: {
  activeMods: ModData[]
  inactiveMods: ModData[]
  adventureMods: ModData[]
}) {
  return new Set(
    [...input.activeMods, ...input.inactiveMods, ...input.adventureMods].map((mod) =>
      mod.uuid.trim().toLowerCase(),
    ),
  )
}

function buildImportPostflightActions(input: {
  missingMods: MissingModInfo[]
  healthSummary: ReturnType<typeof buildModHealthSummary>
  skippedMods: SkippedModInfo[]
}): ImportPostflightActionItem[] {
  const actions: ImportPostflightActionItem[] = []

  if (input.missingMods.length > 0) {
    const blockedCount = input.healthSummary.modsBlockedByMissingDependencies.length
    const blockedHint =
      blockedCount > 0
        ? ` 当前还有 ${blockedCount} 个已启用模组被这些缺失前置阻断，可在健康检查里一键移除阻断项后再继续整理。`
        : ''
    actions.push({
      key: 'open-missing-mods',
      tone: 'danger',
      title: '先处理缺失模组',
      detail: `${input.missingMods.length} 个模组在导入顺序里被引用，但当前模组目录中找不到。它们不是“未启用依赖”，而是当前目录里确实缺文件；继续部署前，建议先补装、移除或改用其他顺序。${blockedHint}`,
      count: input.missingMods.length,
    })
  }

  if (input.skippedMods.length > 0) {
    actions.push({
      key: 'open-skipped-mods',
      tone: input.missingMods.length > 0 ? 'warning' : 'danger',
      title: '检查未能加载的模组文件',
      detail: `${input.skippedMods.length} 个 .pak 文件未能解析，因此不会进入当前列表。请先确认文件是否损坏、是否缺少 meta.lsx，或是否导入了错误文件。`,
      count: input.skippedMods.length,
    })
  }

  const healthIssueCount =
    input.healthSummary.inactiveDependencies.length +
    input.healthSummary.dependencyOrderWarnings.length +
    input.healthSummary.circularDependencies.length +
    input.healthSummary.duplicateUuids.length +
    input.healthSummary.duplicateFiles.length +
    input.healthSummary.duplicateFolders.length +
    input.healthSummary.invalidFolders.length +
    input.healthSummary.compatibilityRisks.length

  if (healthIssueCount > 0) {
    const detailParts = [
      input.healthSummary.inactiveDependencies.length > 0
        ? `${input.healthSummary.inactiveDependencies.length} 个未启用依赖`
        : '',
      input.healthSummary.dependencyOrderWarnings.length > 0
        ? `${input.healthSummary.dependencyOrderWarnings.length} 个顺序问题`
        : '',
      input.healthSummary.circularDependencies.length > 0
        ? `${input.healthSummary.circularDependencies.length} 组循环依赖`
        : '',
      input.healthSummary.duplicateUuids.length > 0
        ? `${input.healthSummary.duplicateUuids.length} 组重复 UUID`
        : '',
      input.healthSummary.duplicateFiles.length > 0
        ? `${input.healthSummary.duplicateFiles.length} 组重复文件`
        : '',
      input.healthSummary.duplicateFolders.length > 0
        ? `${input.healthSummary.duplicateFolders.length} 组重复 Folder`
        : '',
      input.healthSummary.invalidFolders.length > 0
        ? `${input.healthSummary.invalidFolders.length} 个非法 Folder`
        : '',
      input.healthSummary.compatibilityRisks.length > 0
        ? `${input.healthSummary.compatibilityRisks.length} 个兼容风险`
        : '',
    ].filter(Boolean)
    const followUp = summarizeImportHealthFollowUp(input.healthSummary)
    const handlingHint = [
      followUp.autoFixableCount > 0 ? `${followUp.autoFixableCount} 项可直接自动修复` : '',
      followUp.manualReviewCount > 0
        ? `${followUp.manualReviewCount} 项需要在健康检查中手动确认`
        : '',
    ]
      .filter(Boolean)
      .join('，')

    actions.push({
      key: 'open-mod-health',
      tone: input.missingMods.length > 0 || input.skippedMods.length > 0 ? 'info' : 'warning',
      title: '最后检查依赖、冲突与顺序',
      detail: `当前导入结果里还有 ${detailParts.join('，')}。${handlingHint ? `${handlingHint}；` : ''}建议在正式导出到游戏前，先打开健康检查完成最后确认。`,
      count: healthIssueCount,
      autoFixableCount: followUp.autoFixableCount,
      manualReviewCount: followUp.manualReviewCount,
    })
  }

  return actions
}
