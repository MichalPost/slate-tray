import autoSortPresetRaw from '../config/autoSortPreset.json'
import { isIgnoredDependency } from '../config/ignoredMods'
import type { ModData } from '../types'

interface PresetOrderEntry {
  UUID: string
  Name: string
}

const PRESET_ENTRIES: PresetOrderEntry[] = Array.isArray((autoSortPresetRaw as { Order?: unknown }).Order)
  ? ((autoSortPresetRaw as { Order: PresetOrderEntry[] }).Order)
  : []

// O(1) 预设排名哈希表（包含 551 个社区验证模组顺序）
const PRESET_RANK_BY_UUID = new Map<string, number>(
  PRESET_ENTRIES.map((item, idx) => [item.UUID.trim().toLowerCase(), idx]),
)

export type ModSortCategoryTier =
  | 'framework'
  | 'ui'
  | 'gameplay'
  | 'class_spell'
  | 'equipment'
  | 'cosmetic'
  | 'patch'

const TIER_BASE_SCORE: Record<ModSortCategoryTier, number> = {
  framework: 10_000,
  ui: 20_000,
  gameplay: 30_000,
  class_spell: 40_000,
  equipment: 50_000,
  cosmetic: 60_000,
  patch: 70_000,
}

export const TIER_LABELS: Record<ModSortCategoryTier, string> = {
  framework: '前置框架与核心库',
  ui: '界面与 ImpUI 扩展',
  gameplay: '玩法机制与规则调整',
  class_spell: '职业 / 子职 / 法术扩展',
  equipment: '装备 / 武器 / 物品掉落',
  cosmetic: '外观 / 捏脸 / 发型 / 骰子',
  patch: '兼容补丁与后置覆盖',
}

export function classifyModCategoryTier(mod: ModData): ModSortCategoryTier {
  const hay = `${mod.name} ${mod.folder} ${(mod.tags ?? []).join(' ')}`.toLowerCase()

  if (
    /\b(patch|compat|compatibility|fix|hotfix|override|after|addon|merge)\b|兼容|补丁|修复/.test(
      hay,
    )
  ) {
    return 'patch'
  }
  if (
    /\b(lib|library|framework|mcm|mod configuration|communitylibrary|aahzlib|volition|trips_shaders|shader|api|core)\b|前置|核心库/.test(
      hay,
    )
  ) {
    return 'framework'
  }
  if (/\b(impui|improvedui|ui|hud|better|dynamic sidebar|containers|tooltip|radial)\b|界面/.test(hay)) {
    return 'ui'
  }
  if (
    /\b(5espells|spell|spells|class|subclass|feat|feats|warlock|wizard|paladin|cleric|bard|rogue|monk|druid|sorcerer|fighter|ranger|artificer|mystra)\b|职业|子职|法术|专长/.test(
      hay,
    )
  ) {
    return 'class_spell'
  }
  if (
    /\b(head|heads|hair|hairs|face|eyes|skin|tattoo|makeup|horn|dice|dye|camp clothes|transmog|appearance|cc)\b|捏脸|发型|外观|染色|骰子/.test(
      hay,
    )
  ) {
    return 'cosmetic'
  }
  if (/\b(armor|armour|weapon|equipment|gear|ring|amulet|cloak|loot|basket|wardrobe)\b|装备|武器|服饰/.test(hay)) {
    return 'equipment'
  }
  return 'gameplay'
}

export interface SmartAutoSortResult {
  sortedMods: ModData[]
  movedCount: number
  presetMatchedCount: number
  dependencyEdgesResolved: number
  cycleUuids: string[]
  tierBreakdown: Record<ModSortCategoryTier, number>
}

/**
 * 智能一键排序引擎：
 * 1. 结合 551 项社区权威《一键排序.json》UUID 基准表 + 7 层博德之门模组分类启发式规则生成确定性基准权重；
 * 2. 基于 meta.lsx Dependencies 构建有向无环图（自动忽略官方内置依赖），执行最小堆优先级 Kahn 拓扑排序；
 * 3. 严格保证“所有前置依赖排在依赖方之前”，对存在循环依赖的节点安全保底追加并显式上报。
 */
export function runSmartAutoSort(activeMods: ModData[]): SmartAutoSortResult {
  const tierBreakdown: Record<ModSortCategoryTier, number> = {
    framework: 0,
    ui: 0,
    gameplay: 0,
    class_spell: 0,
    equipment: 0,
    cosmetic: 0,
    patch: 0,
  }

  if (activeMods.length <= 1) {
    if (activeMods[0]) {
      tierBreakdown[classifyModCategoryTier(activeMods[0])] += 1
    }
    return {
      sortedMods: [...activeMods],
      movedCount: 0,
      presetMatchedCount: activeMods.some((m) =>
        PRESET_RANK_BY_UUID.has(m.uuid.trim().toLowerCase()),
      )
        ? 1
        : 0,
      dependencyEdgesResolved: 0,
      cycleUuids: [],
      tierBreakdown,
    }
  }

  // 处理可能重复的 UUID：按首次出现参与图拓扑，同 UUID 跟随其后
  const modBuckets = new Map<string, ModData[]>()
  const uniqueKeys: string[] = []
  const rankScore = new Map<string, number>()
  const origIndex = new Map<string, number>()
  let presetMatchedCount = 0

  activeMods.forEach((mod, index) => {
    const key = mod.uuid.trim().toLowerCase()
    const tier = classifyModCategoryTier(mod)
    tierBreakdown[tier] += 1

    const existing = modBuckets.get(key)
    if (existing) {
      existing.push(mod)
      return
    }

    modBuckets.set(key, [mod])
    uniqueKeys.push(key)
    origIndex.set(key, index)

    const presetIdx = PRESET_RANK_BY_UUID.get(key)
    if (presetIdx !== undefined) {
      presetMatchedCount += 1
      // 社区预设模组拥有最高确定性顺序权重（0 .. 5000），若被其他前置依赖则由 Kahn 入度自动后推
      rankScore.set(key, presetIdx)
    } else {
      rankScore.set(key, TIER_BASE_SCORE[tier] + index)
    }
  })

  const activeSet = new Set(uniqueKeys)
  const inDegree = new Map<string, number>()
  const dependents = new Map<string, Set<string>>()
  let dependencyEdgesResolved = 0

  for (const key of uniqueKeys) {
    inDegree.set(key, 0)
    dependents.set(key, new Set())
  }

  for (const key of uniqueKeys) {
    const primaryMod = modBuckets.get(key)![0]
    for (const rawDep of primaryMod.dependencies ?? []) {
      const depKey = rawDep.trim().toLowerCase()
      if (!depKey || depKey === key || isIgnoredDependency(depKey) || !activeSet.has(depKey)) {
        continue
      }
      const depSet = dependents.get(depKey)!
      if (!depSet.has(key)) {
        depSet.add(key)
        inDegree.set(key, (inDegree.get(key) ?? 0) + 1)
        dependencyEdgesResolved += 1
      }
    }
  }

  const effectiveScore = new Map<string, number>(rankScore)
  for (let pass = 0; pass < uniqueKeys.length; pass += 1) {
    let changed = false
    for (const [depKey, targets] of dependents.entries()) {
      let best = effectiveScore.get(depKey) ?? 0
      for (const target of targets) {
        const targetScore = effectiveScore.get(target) ?? 0
        if (targetScore < best) {
          best = targetScore
        }
      }
      if (best < (effectiveScore.get(depKey) ?? 0)) {
        effectiveScore.set(depKey, best)
        changed = true
      }
    }
    if (!changed) break
  }

  const compareKeys = (a: string, b: string) => {
    const scoreDiff = (effectiveScore.get(a) ?? 0) - (effectiveScore.get(b) ?? 0)
    if (scoreDiff !== 0) return scoreDiff
    const ownDiff = (rankScore.get(a) ?? 0) - (rankScore.get(b) ?? 0)
    if (ownDiff !== 0) return ownDiff
    return (origIndex.get(a) ?? 0) - (origIndex.get(b) ?? 0)
  }

  const readyQueue = uniqueKeys.filter((k) => (inDegree.get(k) ?? 0) === 0).sort(compareKeys)
  const orderedKeys: string[] = []

  while (readyQueue.length > 0) {
    const current = readyQueue.shift()!
    orderedKeys.push(current)

    const nextTargets = dependents.get(current)
    if (!nextTargets) continue

    let inserted = false
    for (const target of nextTargets) {
      const nextDeg = (inDegree.get(target) ?? 1) - 1
      inDegree.set(target, nextDeg)
      if (nextDeg === 0) {
        readyQueue.push(target)
        inserted = true
      }
    }
    if (inserted) {
      readyQueue.sort(compareKeys)
    }
  }

  const cycleUuids: string[] = []
  if (orderedKeys.length < uniqueKeys.length) {
    const placed = new Set(orderedKeys)
    const remaining = uniqueKeys.filter((k) => !placed.has(k)).sort(compareKeys)
    for (const k of remaining) {
      cycleUuids.push(modBuckets.get(k)![0].uuid)
      orderedKeys.push(k)
    }
  }

  const sortedMods: ModData[] = []
  for (const key of orderedKeys) {
    for (const mod of modBuckets.get(key)!) {
      sortedMods.push(mod)
    }
  }

  let movedCount = 0
  for (let i = 0; i < sortedMods.length; i += 1) {
    if (sortedMods[i]?.uuid.trim().toLowerCase() !== activeMods[i]?.uuid.trim().toLowerCase()) {
      movedCount += 1
    }
  }

  return {
    sortedMods,
    movedCount,
    presetMatchedCount,
    dependencyEdgesResolved,
    cycleUuids,
    tierBreakdown,
  }
}

export function getBundledAutoSortPresetCount(): number {
  return PRESET_RANK_BY_UUID.size
}
