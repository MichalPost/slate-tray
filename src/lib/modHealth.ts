import type { ModData } from '../types'
import { isOverrideMod } from './modOverrides'

export interface MissingDependencyWarning {
  dependencyUuid: string
  sourceModUuid: string
  sourceModName: string
}

export interface InactiveDependencyWarning {
  dependencyUuid: string
  dependencyName: string
  sourceModUuid: string
  sourceModName: string
}

export interface BlockedByMissingDependencyWarning {
  uuid: string
  name: string
  missingDependencyUuids: string[]
}

export interface CircularDependencyWarning {
  modUuids: string[]
}

export interface DuplicateNameWarning {
  normalizedName: string
  mods: Array<{
    uuid: string
    name: string
  }>
}

export interface DuplicateUuidWarning {
  normalizedUuid: string
  mods: Array<{
    uuid: string
    name: string
    fileName: string
  }>
}

export interface DuplicateFileWarning {
  normalizedFileName: string
  mods: Array<{
    uuid: string
    name: string
    fileName: string
    folder: string
  }>
}

export interface DuplicateFolderWarning {
  normalizedFolder: string
  mods: Array<{
    uuid: string
    name: string
    fileName: string
    folder: string
  }>
}

export interface InvalidFolderWarning {
  uuid: string
  name: string
  folder: string
}

export interface DependencyOrderWarning {
  modUuid: string
  modName: string
  dependencyUuid: string
  dependencyName: string
}

export interface CompatibilityRiskWarning {
  uuid: string
  name: string
  reason: 'extender-unbound' | 'extender-missing-version' | 'source-bound-missing-version'
}

export interface ModHealthActionItem {
  key: string
  title: string
  detail: string
  action:
    | 'autoFixDependencies'
    | 'removeBlockedMods'
    | 'fixDependencyOrder'
    | 'selectDuplicateUuid'
    | 'selectDuplicateFile'
    | 'selectDuplicateFolder'
    | 'selectInvalidFolder'
    | 'deleteDuplicateUuid'
    | 'deleteDuplicateFile'
    | 'deleteDuplicateFolder'
    | 'openUpdatesView'
    | 'installMissingDependencies'
  tone: 'info' | 'warning' | 'danger'
}

export interface ModHealthSummary {
  missingDependencies: MissingDependencyWarning[]
  modsBlockedByMissingDependencies: BlockedByMissingDependencyWarning[]
  inactiveDependencies: InactiveDependencyWarning[]
  circularDependencies: CircularDependencyWarning[]
  duplicateNames: DuplicateNameWarning[]
  duplicateUuids: DuplicateUuidWarning[]
  duplicateFiles: DuplicateFileWarning[]
  duplicateFolders: DuplicateFolderWarning[]
  invalidFolders: InvalidFolderWarning[]
  modsRequiringScriptExtender: ModData[]
  compatibilityRisks: CompatibilityRiskWarning[]
  forceLoadedActive: ModData[]
  dependencyOrderWarnings: DependencyOrderWarning[]
}

export interface DependencySortResult {
  sortedMods: ModData[]
  movedCount: number
  unresolvedCycleUuids: string[]
}

export interface DependencyAutoFixPlan {
  modsToActivate: ModData[]
  sortedActiveMods: ModData[]
  missingDependencyCount: number
  inactiveDependencyCount: number
  unresolvedCycleUuids: string[]
}

export function buildModHealthSummary(input: {
  activeMods: ModData[]
  inactiveMods: ModData[]
  adventureMods: ModData[]
  selectedAdventureModUuid: string | null
}): ModHealthSummary {
  const selectedAdventureUuid = normalizeUuid(input.selectedAdventureModUuid ?? '')
  const allKnownMods = [...input.activeMods, ...input.inactiveMods, ...input.adventureMods]
  const knownDependencyUuids = new Set([
    ...input.activeMods.map((mod) => normalizeUuid(mod.uuid)),
    ...input.inactiveMods.map((mod) => normalizeUuid(mod.uuid)),
    ...input.adventureMods
      .map((mod) => normalizeUuid(mod.uuid))
      .filter((uuid) => uuid === selectedAdventureUuid),
  ])
  const activeModByUuid = new Map(input.activeMods.map((mod) => [normalizeUuid(mod.uuid), mod]))
  const inactiveByUuid = new Map(input.inactiveMods.map((mod) => [normalizeUuid(mod.uuid), mod]))

  return {
    missingDependencies: findMissingDependencies(input.activeMods, knownDependencyUuids),
    modsBlockedByMissingDependencies: findModsBlockedByMissingDependencies(
      input.activeMods,
      knownDependencyUuids,
    ),
    inactiveDependencies: findInactiveDependencies(input.activeMods, inactiveByUuid),
    circularDependencies: findCircularDependencies(input.activeMods),
    duplicateNames: findDuplicateNames(allKnownMods),
    duplicateUuids: findDuplicateUuids(allKnownMods),
    duplicateFiles: findDuplicateFiles(allKnownMods),
    duplicateFolders: findDuplicateFolders(allKnownMods),
    invalidFolders: findInvalidFolders(allKnownMods),
    modsRequiringScriptExtender: input.activeMods.filter(requiresScriptExtender),
    compatibilityRisks: findCompatibilityRisks(input.activeMods),
    forceLoadedActive: input.activeMods.filter(isOverrideMod),
    dependencyOrderWarnings: findDependencyOrderWarnings(input.activeMods, activeModByUuid),
  }
}

export function sortModsByDependencies(activeMods: ModData[]): DependencySortResult {
  const byUuid = new Map(activeMods.map((mod) => [normalizeUuid(mod.uuid), mod]))
  const originalIndex = new Map(activeMods.map((mod, index) => [normalizeUuid(mod.uuid), index]))
  const graph = new Map<string, string[]>()

  for (const mod of activeMods) {
    graph.set(
      normalizeUuid(mod.uuid),
      dependencyUuids(mod)
        .map(normalizeUuid)
        .filter((dependencyUuid) => byUuid.has(dependencyUuid)),
    )
  }

  const sortedUuids: string[] = []
  const unresolvedCycleUuids = new Set<string>()
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const stack: string[] = []

  function visit(uuid: string) {
    if (visiting.has(uuid)) {
      const cycle = stack.slice(stack.indexOf(uuid))
      cycle.forEach((item) => unresolvedCycleUuids.add(item))
      return
    }
    if (visited.has(uuid)) return

    visiting.add(uuid)
    stack.push(uuid)

    const dependencies = [...(graph.get(uuid) ?? [])].sort(
      (a, b) => (originalIndex.get(a) ?? 0) - (originalIndex.get(b) ?? 0),
    )
    for (const dependencyUuid of dependencies) {
      visit(dependencyUuid)
    }

    stack.pop()
    visiting.delete(uuid)
    visited.add(uuid)
    sortedUuids.push(uuid)
  }

  activeMods.map((mod) => normalizeUuid(mod.uuid)).forEach(visit)
  const sortedMods = sortedUuids
    .map((uuid) => byUuid.get(uuid))
    .filter((mod): mod is ModData => Boolean(mod))

  return {
    sortedMods,
    movedCount: sortedMods.filter((mod, index) => mod.uuid !== activeMods[index]?.uuid).length,
    unresolvedCycleUuids: Array.from(unresolvedCycleUuids),
  }
}

export function buildDependencyAutoFixPlan(input: {
  activeMods: ModData[]
  inactiveMods: ModData[]
  adventureMods: ModData[]
  selectedAdventureModUuid: string | null
}): DependencyAutoFixPlan {
  const selectedAdventureUuid = normalizeUuid(input.selectedAdventureModUuid ?? '')
  const knownByUuid = new Map(
    [
      ...input.activeMods,
      ...input.inactiveMods,
      ...input.adventureMods.filter((mod) => normalizeUuid(mod.uuid) === selectedAdventureUuid),
    ].map((mod) => [normalizeUuid(mod.uuid), mod]),
  )
  const activeByUuid = new Map(input.activeMods.map((mod) => [normalizeUuid(mod.uuid), mod]))
  const modsToActivate: ModData[] = []
  const scheduled = new Set<string>()
  const missingDependencies = new Set<string>()

  function scheduleDependencies(mod: ModData) {
    for (const dependencyUuid of dependencyUuids(mod)) {
      const normalizedDependencyUuid = normalizeUuid(dependencyUuid)
      if (!normalizedDependencyUuid || activeByUuid.has(normalizedDependencyUuid)) continue

      const dependency = knownByUuid.get(normalizedDependencyUuid)
      if (!dependency) {
        missingDependencies.add(normalizedDependencyUuid)
        continue
      }

      if (dependency.modType === 'Builtin' || dependency.modType === 'Adventure') {
        continue
      }

      if (scheduled.has(normalizedDependencyUuid)) continue

      scheduled.add(normalizedDependencyUuid)
      activeByUuid.set(normalizedDependencyUuid, dependency)
      modsToActivate.push(dependency)
      scheduleDependencies(dependency)
    }
  }

  input.activeMods.forEach(scheduleDependencies)

  const nextActiveMods = [...input.activeMods, ...modsToActivate].map((mod) => ({
    ...mod,
    isActive: true,
  }))
  const sorted = sortModsByDependencies(nextActiveMods)
  const summary = buildModHealthSummary({
    activeMods: nextActiveMods,
    inactiveMods: input.inactiveMods.filter((mod) => !scheduled.has(normalizeUuid(mod.uuid))),
    adventureMods: input.adventureMods,
    selectedAdventureModUuid: input.selectedAdventureModUuid,
  })

  return {
    modsToActivate,
    sortedActiveMods: sorted.sortedMods,
    missingDependencyCount: Math.max(summary.missingDependencies.length, missingDependencies.size),
    inactiveDependencyCount: modsToActivate.length,
    unresolvedCycleUuids: sorted.unresolvedCycleUuids,
  }
}

export function buildModHealthActionItems(summary: ModHealthSummary): ModHealthActionItem[] {
  const items: ModHealthActionItem[] = []
  const hasInactiveDependencies = summary.inactiveDependencies.length > 0
  const hasDependencyOrderWarnings = summary.dependencyOrderWarnings.length > 0
  const hasCycles = summary.circularDependencies.length > 0

  if (summary.missingDependencies.length > 0) {
    items.push({
      key: 'install-missing-dependencies',
      title: '先处理缺失依赖',
      detail: `${summary.missingDependencies.length} 个依赖尚未安装。自动修复只能启用已安装依赖，未安装前置需要先补装或停用对应模组。`,
      action: 'installMissingDependencies',
      tone: 'danger',
    })
    if (summary.modsBlockedByMissingDependencies.length > 0) {
      items.push({
        key: 'remove-blocked-mods',
        title: '先移除被缺失依赖阻断的模组',
        detail: `${summary.modsBlockedByMissingDependencies.length} 个已启用模组因为缺少前置而无法正常部署。可先一键移除这些阻断项，保住剩余顺序继续整理。`,
        action: 'removeBlockedMods',
        tone: 'warning',
      })
    }
  }

  if (summary.duplicateUuids.length > 0) {
    items.push({
      key: 'select-duplicate-uuid',
      title: '处理重复 UUID',
      detail: `${summary.duplicateUuids.length} 组模组共享 UUID，容易导致加载和导出结果异常。建议先一键选中冲突项再批量删除或核对版本。`,
      action: 'selectDuplicateUuid',
      tone: 'danger',
    })
    items.push({
      key: 'delete-duplicate-uuid',
      title: '直接删除重复 UUID 冲突',
      detail: `如果这些冲突模组是旧版本、重复包或误导入副本，可直接发起批量删除，减少在列表里来回查找。`,
      action: 'deleteDuplicateUuid',
      tone: 'danger',
    })
  }

  if (summary.duplicateFiles.length > 0) {
    items.push({
      key: 'select-duplicate-file',
      title: '处理重复文件',
      detail: `${summary.duplicateFiles.length} 组模组共享同名 .pak，部署到 Mods 目录时会直接互相覆盖。建议先一键选中冲突项。`,
      action: 'selectDuplicateFile',
      tone: 'danger',
    })
    items.push({
      key: 'delete-duplicate-file',
      title: '直接删除重复文件冲突',
      detail: `如果冲突来自重复安装或保留旧包，可直接从健康检查里发起批量删除，避免部署时继续互相覆盖。`,
      action: 'deleteDuplicateFile',
      tone: 'danger',
    })
  }

  if (summary.duplicateFolders.length > 0) {
    items.push({
      key: 'duplicate-folder-warning',
      title: '处理重复 Folder',
      detail: `${summary.duplicateFolders.length} 组模组共享同一个 Folder，导出或回写 modsettings 时会让游戏把它们识别成同一目录来源。建议先保留每组中的一个。`,
      action: 'selectDuplicateFolder',
      tone: 'danger',
    })
    items.push({
      key: 'delete-duplicate-folder',
      title: '直接删除重复 Folder 冲突',
      detail: `如果这些冲突来自重复安装、旧版本残留或误导入副本，可直接批量删除对应模组文件，减少导出前来回筛查。`,
      action: 'deleteDuplicateFolder',
      tone: 'danger',
    })
  }

  if (summary.invalidFolders.length > 0) {
    items.push({
      key: 'invalid-folder-warning',
      title: '修正非法 Folder',
      detail: `${summary.invalidFolders.length} 个模组的 Folder 包含路径分隔符或无效路径结构，导出到 profile 时容易产生错误条目。建议先一键选中这些模组，修正元数据或删除错误包后再导出。`,
      action: 'selectInvalidFolder',
      tone: 'danger',
    })
  }

  if (summary.compatibilityRisks.length > 0) {
    items.push({
      key: 'compatibility-risk-warning',
      title: '检查版本与来源绑定',
      detail: `${summary.compatibilityRisks.length} 个激活模组缺少版本或来源绑定信息，后续排查兼容性、确认更新来源或处理 Script Extender 问题时会更困难。建议优先补齐版本信息或来源链接。`,
      action: 'openUpdatesView',
      tone: 'warning',
    })
  }

  if (hasInactiveDependencies) {
    items.push({
      key: 'auto-fix-dependencies',
      title: '自动启用已安装依赖',
      detail: hasDependencyOrderWarnings
        ? `${summary.inactiveDependencies.length} 个依赖已经安装但未启用，且有 ${summary.dependencyOrderWarnings.length} 个顺序问题，可一键启用并按依赖关系重排。`
        : `${summary.inactiveDependencies.length} 个依赖已经安装但未启用，可一键启用并按依赖关系重排。`,
      action: 'autoFixDependencies',
      tone: hasCycles ? 'warning' : 'info',
    })
  }

  if (hasDependencyOrderWarnings && !hasInactiveDependencies) {
    items.push({
      key: 'fix-dependency-order',
      title: '修复依赖顺序',
      detail: hasCycles
        ? `${summary.dependencyOrderWarnings.length} 个模组位于依赖前面，且当前存在循环依赖；自动排序前请先手动拆开循环链路。`
        : `${summary.dependencyOrderWarnings.length} 个模组位于依赖前面，建议导出前先调整顺序。`,
      action: 'fixDependencyOrder',
      tone: hasCycles ? 'warning' : 'info',
    })
  }

  return items
}

export function getModHealthIssueCount(summary: ModHealthSummary) {
  return (
    summary.missingDependencies.length +
    summary.inactiveDependencies.length +
    summary.dependencyOrderWarnings.length +
    summary.circularDependencies.length +
    summary.duplicateNames.length +
    summary.duplicateUuids.length +
    summary.duplicateFiles.length +
    summary.duplicateFolders.length +
    summary.invalidFolders.length +
    summary.compatibilityRisks.length
  )
}

function findModsBlockedByMissingDependencies(activeMods: ModData[], knownModUuids: Set<string>) {
  const blocked = new Map<string, BlockedByMissingDependencyWarning>()

  for (const mod of activeMods) {
    const missingDependencyUuids = uniqueDependencyUuids(mod).filter(
      (dependencyUuid) => !knownModUuids.has(normalizeUuid(dependencyUuid)),
    )

    if (missingDependencyUuids.length === 0) continue

    blocked.set(normalizeUuid(mod.uuid), {
      uuid: mod.uuid,
      name: mod.name,
      missingDependencyUuids,
    })
  }

  return Array.from(blocked.values())
}

function findMissingDependencies(activeMods: ModData[], knownModUuids: Set<string>) {
  const warnings: MissingDependencyWarning[] = []

  for (const mod of activeMods) {
    for (const dependencyUuid of uniqueDependencyUuids(mod)) {
      const normalizedDependencyUuid = normalizeUuid(dependencyUuid)
      if (knownModUuids.has(normalizedDependencyUuid)) continue
      warnings.push({
        dependencyUuid,
        sourceModUuid: mod.uuid,
        sourceModName: mod.name,
      })
    }
  }

  return warnings
}

function findInactiveDependencies(activeMods: ModData[], inactiveByUuid: Map<string, ModData>) {
  const warnings: InactiveDependencyWarning[] = []

  for (const mod of activeMods) {
    for (const dependencyUuid of uniqueDependencyUuids(mod)) {
      const dependency = inactiveByUuid.get(normalizeUuid(dependencyUuid))
      if (!dependency) continue
      warnings.push({
        dependencyUuid: dependency.uuid,
        dependencyName: dependency.name,
        sourceModUuid: mod.uuid,
        sourceModName: mod.name,
      })
    }
  }

  return warnings
}

function findDependencyOrderWarnings(activeMods: ModData[], activeModByUuid: Map<string, ModData>) {
  const activeIndexByUuid = new Map(
    activeMods.map((mod, index) => [normalizeUuid(mod.uuid), index]),
  )
  const warnings: DependencyOrderWarning[] = []

  activeMods.forEach((mod, modIndex) => {
    for (const dependencyUuid of uniqueDependencyUuids(mod)) {
      const normalizedDependencyUuid = normalizeUuid(dependencyUuid)
      const dependencyIndex = activeIndexByUuid.get(normalizedDependencyUuid)
      const dependencyMod = activeModByUuid.get(normalizedDependencyUuid)

      if (
        dependencyIndex === undefined ||
        dependencyMod === undefined ||
        dependencyIndex <= modIndex
      )
        continue

      warnings.push({
        modUuid: mod.uuid,
        modName: mod.name,
        dependencyUuid: dependencyMod.uuid,
        dependencyName: dependencyMod.name,
      })
    }
  })

  return warnings
}

function findCircularDependencies(activeMods: ModData[]) {
  const activeUuidSet = new Set(activeMods.map((mod) => normalizeUuid(mod.uuid)))
  const graph = new Map<string, string[]>()
  const originalUuidByNormalized = new Map(
    activeMods.map((mod) => [normalizeUuid(mod.uuid), mod.uuid]),
  )

  for (const mod of activeMods) {
    graph.set(
      normalizeUuid(mod.uuid),
      dependencyUuids(mod)
        .map(normalizeUuid)
        .filter((dependencyUuid) => activeUuidSet.has(dependencyUuid)),
    )
  }

  const cycles: CircularDependencyWarning[] = []
  const cycleKeys = new Set<string>()
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const stack: string[] = []

  function visit(uuid: string) {
    if (visiting.has(uuid)) {
      const cycle = stack.slice(stack.indexOf(uuid))
      const key = cycleKey(cycle)
      if (!cycleKeys.has(key)) {
        cycleKeys.add(key)
        cycles.push({
          modUuids: cycle.map((item) => originalUuidByNormalized.get(item) ?? item),
        })
      }
      return
    }

    if (visited.has(uuid)) return

    visiting.add(uuid)
    stack.push(uuid)

    for (const dependencyUuid of graph.get(uuid) ?? []) {
      visit(dependencyUuid)
    }

    stack.pop()
    visiting.delete(uuid)
    visited.add(uuid)
  }

  for (const mod of activeMods) {
    visit(normalizeUuid(mod.uuid))
  }

  return cycles
}

function findDuplicateNames(mods: ModData[]) {
  const groups = new Map<string, ModData[]>()

  for (const mod of mods) {
    const normalizedName = normalizeName(mod.name)
    if (!normalizedName) continue
    groups.set(normalizedName, [...(groups.get(normalizedName) ?? []), mod])
  }

  return Array.from(groups.entries())
    .filter(([, items]) => items.length > 1)
    .map(([normalizedName, items]) => ({
      normalizedName,
      mods: items.map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
      })),
    }))
}

function findDuplicateUuids(mods: ModData[]) {
  const groups = new Map<string, ModData[]>()

  for (const mod of mods) {
    const normalizedUuid = normalizeUuid(mod.uuid)
    if (!normalizedUuid) continue
    groups.set(normalizedUuid, [...(groups.get(normalizedUuid) ?? []), mod])
  }

  return Array.from(groups.entries())
    .filter(([, items]) => items.length > 1)
    .map(([normalizedUuid, items]) => ({
      normalizedUuid,
      mods: items.map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
        fileName: mod.fileName,
      })),
    }))
}

function findDuplicateFiles(mods: ModData[]) {
  const groups = new Map<string, ModData[]>()

  for (const mod of mods) {
    const normalizedFileName = mod.fileName.trim().toLowerCase()
    if (!normalizedFileName) continue
    groups.set(normalizedFileName, [...(groups.get(normalizedFileName) ?? []), mod])
  }

  return Array.from(groups.entries())
    .filter(([, items]) => items.length > 1)
    .map(([normalizedFileName, items]) => ({
      normalizedFileName,
      mods: items.map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
        fileName: mod.fileName,
        folder: mod.folder,
      })),
    }))
}

function findDuplicateFolders(mods: ModData[]) {
  const groups = new Map<string, ModData[]>()

  for (const mod of mods) {
    const normalizedFolder = normalizeFolder(mod.folder)
    if (!normalizedFolder) continue
    groups.set(normalizedFolder, [...(groups.get(normalizedFolder) ?? []), mod])
  }

  return Array.from(groups.entries())
    .filter(([, items]) => items.length > 1)
    .map(([normalizedFolder, items]) => ({
      normalizedFolder,
      mods: items.map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
        fileName: mod.fileName,
        folder: mod.folder,
      })),
    }))
}

function findInvalidFolders(mods: ModData[]) {
  return mods
    .filter((mod) => {
      const folder = mod.folder.trim()
      return folder.length > 0 && hasPathSegments(folder)
    })
    .map((mod) => ({
      uuid: mod.uuid,
      name: mod.name,
      folder: mod.folder,
    }))
}

function findCompatibilityRisks(activeMods: ModData[]) {
  return activeMods.flatMap((mod) => {
    const risks: CompatibilityRiskWarning[] = []
    const needsExtender = requiresScriptExtender(mod)
    const hasBoundSource = Boolean(mod.workshopId || mod.nexusModId)
    const hasVersion = Boolean(mod.version.trim())

    if (needsExtender && !hasBoundSource) {
      risks.push({
        uuid: mod.uuid,
        name: mod.name,
        reason: 'extender-unbound',
      })
    }

    if (needsExtender && !hasVersion) {
      risks.push({
        uuid: mod.uuid,
        name: mod.name,
        reason: 'extender-missing-version',
      })
    }

    if (!needsExtender && hasBoundSource && !hasVersion) {
      risks.push({
        uuid: mod.uuid,
        name: mod.name,
        reason: 'source-bound-missing-version',
      })
    }

    return risks
  })
}

function requiresScriptExtender(mod: ModData) {
  return mod.osirisModStatus === 'SCRIPTS' || mod.osirisModStatus === 'MODFIXER'
}

function dependencyUuids(mod: ModData) {
  return mod.dependencies.map((dependencyUuid) => dependencyUuid.trim()).filter(Boolean)
}

function uniqueDependencyUuids(mod: ModData) {
  const seen = new Set<string>()

  return dependencyUuids(mod).filter((dependencyUuid) => {
    const normalizedDependencyUuid = normalizeUuid(dependencyUuid)
    if (!normalizedDependencyUuid || seen.has(normalizedDependencyUuid)) return false
    seen.add(normalizedDependencyUuid)
    return true
  })
}

function normalizeUuid(uuid: string) {
  return uuid.trim().toLowerCase()
}

function normalizeName(name: string) {
  return name.trim().toLowerCase()
}

function normalizeFolder(folder: string) {
  return folder.trim().toLowerCase()
}

function hasPathSegments(value: string) {
  return /[\\/]/.test(value.trim())
}

function cycleKey(cycle: string[]) {
  if (cycle.length === 0) return ''

  const rotations = cycle.map((_, index) =>
    [...cycle.slice(index), ...cycle.slice(0, index)].join('>'),
  )

  return rotations.sort()[0]
}


/**
 * Patch 7 / Patch 8 废弃 ModFixer 检测：
 * 拉瑞安已在 Patch 7+ 原生内置剧情重编译机制，残留独立或内嵌 ModFixer (ForceRecompile.txt / NRD_KillStory)
 * 极易引发对话卡死、存档损坏或脚本冲突，需与正常 Script Extender (SCRIPTS) 严格区分提示。
 */
export function findObsoleteModFixerMods(mods: ModData[]): ModData[] {
  return mods.filter((mod) => mod.osirisModStatus === 'MODFIXER')
}
