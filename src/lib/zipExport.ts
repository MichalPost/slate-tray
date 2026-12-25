import type { LoadOrder, ModData } from '../types'
import { isOverrideMod } from './modOverrides'

export interface ZipExportSelection {
  mods: ModData[]
  loadOrder: LoadOrder
}

export interface ZipExportInvalidEntry {
  uuid: string
  name: string
  reasons: string[]
}

export interface ZipExportPreflightSummary {
  canExport: boolean
  selectedModCount: number
  projectModCount: number
  invalidEntries: ZipExportInvalidEntry[]
  blockers: string[]
}

export function buildZipExportSelection(input: {
  activeMods: ModData[]
  adventureMods: ModData[]
  selectedAdventureModUuid: string | null
  allMods: ModData[]
  orderName: string
}): ZipExportSelection {
  const selectedAdventure = input.selectedAdventureModUuid
    ? input.adventureMods.find((mod) => mod.uuid === input.selectedAdventureModUuid)
    : input.adventureMods[0]
  const forceLoadedMods = input.allMods.filter(isArchiveForceLoadedMod)
  const mods = uniqueMods([
    ...(selectedAdventure ? [selectedAdventure] : []),
    ...input.activeMods,
    ...forceLoadedMods,
  ]).filter((mod) => mod.modType !== 'Builtin')

  return {
    mods,
    loadOrder: {
      name: input.orderName,
      isModSettings: false,
      order: mods.map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
        fileName: mod.fileName,
        folder: mod.folder,
        version: mod.version,
        author: mod.author,
      })),
    },
  }
}

export function buildZipExportPreflight(input: {
  selection: ZipExportSelection
  gameDataPath: string
}): ZipExportPreflightSummary {
  const projectMods = input.selection.mods.filter((mod) => mod.isEditorMod)
  const invalidEntries = input.selection.mods
    .map((mod) => validateZipExportEntry(mod, input.gameDataPath))
    .filter((entry): entry is ZipExportInvalidEntry => entry.reasons.length > 0)
  const blockers: string[] = []

  if (input.selection.mods.length === 0) {
    blockers.push('当前没有可导出的模组')
  }

  if (invalidEntries.length > 0) {
    blockers.push(buildZipExportInvalidEntriesBlocker(invalidEntries))
  }

  return {
    canExport: blockers.length === 0,
    selectedModCount: input.selection.mods.length,
    projectModCount: projectMods.length,
    invalidEntries,
    blockers,
  }
}

function isArchiveForceLoadedMod(mod: ModData) {
  if (!isOverrideMod(mod)) return false
  if (mod.modType === 'Builtin') return false
  return !isMergedForceLoadedMod(mod)
}

function isMergedForceLoadedMod(mod: ModData) {
  return (
    mod.modType === 'File Override' ||
    mod.fileName.toLowerCase().includes('merged') ||
    mod.name.toLowerCase().includes('merged')
  )
}

function uniqueMods(mods: ModData[]) {
  const seen = new Set<string>()
  const out: ModData[] = []
  for (const mod of mods) {
    const key = mod.uuid.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(mod)
  }
  return out
}

function validateZipExportEntry(mod: ModData, gameDataPath: string): ZipExportInvalidEntry {
  const reasons: string[] = []

  if (mod.isEditorMod) {
    if (!gameDataPath.trim()) reasons.push('导出项目模组需要先配置游戏 Data 目录')
    if (!mod.folder.trim()) reasons.push('项目模组缺少 Folder，无法构建临时 pak')
  } else if (!mod.fileName.trim()) {
    reasons.push('模组文件名为空，无法写入压缩包')
  }

  return {
    uuid: mod.uuid,
    name: getModLabel(mod),
    reasons,
  }
}

function buildZipExportInvalidEntriesBlocker(entries: ZipExportInvalidEntry[]) {
  const details = entries
    .slice(0, 3)
    .map((entry) => `${entry.name}（${entry.reasons.join('，')}）`)
    .join('；')

  return `有 ${entries.length} 个模组无法导出到压缩包：${details}。请先修正这些条目后再导出`
}

function getModLabel(mod: Pick<ModData, 'uuid' | 'name' | 'fileName'>) {
  const name = mod.name.trim()
  if (name) return name
  const fileName = mod.fileName.trim()
  if (fileName) return fileName
  return mod.uuid.trim() || mod.uuid
}
