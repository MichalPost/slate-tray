import type { MissingModInfo, ModData } from '../types'

export interface ExportPreflightInvalidEntry {
  uuid: string
  name: string
  reasons: string[]
}

export interface ExportPreflightSummary {
  canExport: boolean
  targetPath: string
  backupPath: string
  totalMods: number
  activeMods: number
  autoAddedMods: ModData[]
  missingMods: MissingModInfo[]
  invalidEntries: ExportPreflightInvalidEntry[]
  duplicateUuidEntries: Array<{
    uuid: string
    mods: Array<Pick<ModData, 'uuid' | 'name' | 'fileName' | 'folder'>>
  }>
  duplicateFileEntries: Array<{
    fileName: string
    mods: Array<Pick<ModData, 'uuid' | 'name' | 'fileName' | 'folder'>>
  }>
  duplicateFolderEntries: Array<{
    folder: string
    mods: Array<Pick<ModData, 'uuid' | 'name' | 'fileName' | 'folder'>>
  }>
  blockers: string[]
}

interface BuildExportPreflightInput {
  activeMods: ModData[]
  exportMods: ModData[]
  missingMods: MissingModInfo[]
  targetPath: string
}

export function buildExportPreflight(input: BuildExportPreflightInput): ExportPreflightSummary {
  const normalizedTargetPath = input.targetPath.trim()
  const activeUuids = new Set(
    input.activeMods.map((mod) => normalizeUuid(mod.uuid)).filter(Boolean),
  )
  const autoAddedMods = input.exportMods.filter((mod) => !activeUuids.has(normalizeUuid(mod.uuid)))
  const mergedMissingMods = mergeMissingMods(input.missingMods)
  const duplicateUuidEntries = findDuplicateUuidEntries(input.exportMods)
  const duplicateFileEntries = findDuplicateFileEntries(input.exportMods)
  const duplicateFolderEntries = findDuplicateFolderEntries(input.exportMods)
  const duplicateFolderKeys = new Set(duplicateFolderEntries.map((entry) => entry.folder))
  const invalidEntries = input.exportMods
    .map((mod) => validateExportEntry(mod, duplicateFolderKeys))
    .filter((entry): entry is ExportPreflightInvalidEntry => entry.reasons.length > 0)
  const targetPathError = validateTargetPath(normalizedTargetPath)

  const blockers: string[] = []
  if (targetPathError) {
    blockers.push(targetPathError)
  }
  if (input.exportMods.length === 0) {
    blockers.push('导出列表为空，无法生成 modsettings.lsx')
  }
  if (mergedMissingMods.length > 0) {
    blockers.push(buildMissingModsBlocker(mergedMissingMods))
  }
  if (invalidEntries.length > 0) {
    blockers.push(buildInvalidEntriesBlocker(invalidEntries))
  }
  if (duplicateUuidEntries.length > 0) {
    blockers.push(buildDuplicateUuidBlocker(duplicateUuidEntries))
  }
  if (duplicateFileEntries.length > 0) {
    blockers.push(buildDuplicateFileBlocker(duplicateFileEntries))
  }
  if (duplicateFolderEntries.length > 0) {
    blockers.push(buildDuplicateFolderBlocker(duplicateFolderEntries))
  }

  return {
    canExport: blockers.length === 0,
    targetPath: input.targetPath,
    backupPath: targetPathError ? '' : `${normalizedTargetPath}.<timestamp>.bak`,
    totalMods: input.exportMods.length,
    activeMods: input.activeMods.length,
    autoAddedMods,
    missingMods: mergedMissingMods,
    invalidEntries,
    duplicateUuidEntries,
    duplicateFileEntries,
    duplicateFolderEntries,
    blockers,
  }
}

function findDuplicateUuidEntries(mods: ModData[]) {
  const grouped = new Map<string, ModData[]>()
  for (const mod of mods) {
    const key = normalizeUuid(mod.uuid)
    if (!key) continue
    const bucket = grouped.get(key); if (bucket) bucket.push(mod); else grouped.set(key, [mod])
  }

  return Array.from(grouped.entries())
    .filter(([, items]) => items.length > 1)
    .map(([uuid, items]) => ({
      uuid,
      mods: items.map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
        fileName: mod.fileName,
        folder: mod.folder,
      })),
    }))
}

function findDuplicateFileEntries(mods: ModData[]) {
  const grouped = new Map<string, ModData[]>()
  for (const mod of mods) {
    const key = normalizeFileName(mod.fileName)
    if (!key) continue
    const bucket = grouped.get(key); if (bucket) bucket.push(mod); else grouped.set(key, [mod])
  }

  return Array.from(grouped.entries())
    .filter(([, items]) => items.length > 1)
    .map(([fileName, items]) => ({
      fileName,
      mods: items.map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
        fileName: mod.fileName,
        folder: mod.folder,
      })),
    }))
}

function findDuplicateFolderEntries(mods: ModData[]) {
  const grouped = new Map<string, ModData[]>()
  for (const mod of mods) {
    const key = normalizeFolder(mod.folder)
    if (!key) continue
    const bucket = grouped.get(key); if (bucket) bucket.push(mod); else grouped.set(key, [mod])
  }

  return Array.from(grouped.entries())
    .filter(([, items]) => items.length > 1)
    .map(([folder, items]) => ({
      folder,
      mods: items.map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
        fileName: mod.fileName,
        folder: mod.folder,
      })),
    }))
}

function validateExportEntry(
  mod: ModData,
  duplicateFolderKeys: Set<string>,
): ExportPreflightInvalidEntry {
  const reasons: string[] = []
  if (!isGuid(mod.uuid)) reasons.push('UUID 无效')
  if (!mod.name.trim()) reasons.push('Name 不能为空')
  if (!mod.folder.trim()) reasons.push('Folder 不能为空')
  if (mod.folder.trim() && hasPathSegments(mod.folder)) reasons.push('Folder 不能包含路径信息')
  if (mod.folder.trim() && duplicateFolderKeys.has(normalizeFolder(mod.folder)))
    reasons.push('Folder 与其他导出模组重复')
  if (!mod.fileName.trim()) reasons.push('FileName 不能为空')
  if (mod.fileName.trim() && hasPathSegments(mod.fileName))
    reasons.push('FileName 不能包含路径信息')
  if (!isInt64(mod.version)) reasons.push('Version64 必须是 int64')
  if (mod.publishHandle && !isUint64(mod.publishHandle)) reasons.push('PublishHandle 必须是 uint64')

  return { uuid: mod.uuid, name: getModLabel(mod), reasons }
}

function validateTargetPath(path: string) {
  if (!path) return '导出目标路径不能为空'
  if (/[\\/]$/.test(path)) return '导出目标路径指向目录，请选择 modsettings.lsx 文件'
  if (!/[\\/]modsettings\.lsx$/i.test(`\\${path.replace(/\//g, '\\')}`)) {
    return '导出目标文件必须是 modsettings.lsx'
  }
  return ''
}

function buildMissingModsBlocker(missingMods: MissingModInfo[]) {
  const details = missingMods
    .slice(0, 3)
    .map((mod) => {
      const sourceText =
        mod.sources && mod.sources.length > 0 ? `（被 ${mod.sources.join('、')} 依赖）` : ''
      return `${getMissingModLabel(mod)}${sourceText}`
    })
    .join('；')

  return `有 ${missingMods.length} 个依赖模组缺失：${details}。请先补齐这些依赖，或移除依赖它们的模组后再导出`
}

function buildInvalidEntriesBlocker(entries: ExportPreflightInvalidEntry[]) {
  const details = entries
    .slice(0, 3)
    .map((entry) => `${entry.name}（${entry.reasons.join('，')}）`)
    .join('；')

  return `有 ${entries.length} 个模组条目无法写入 modsettings.lsx：${details}。请先修正条目后再导出`
}

function buildDuplicateUuidBlocker(entries: ExportPreflightSummary['duplicateUuidEntries']) {
  const details = entries
    .slice(0, 3)
    .map((entry) => `${entry.uuid} -> ${entry.mods.map((mod) => getModLabel(mod)).join('、')}`)
    .join('；')

  return `存在 ${entries.length} 组重复 UUID 模组：${details}。请保留每组中的一个条目`
}

function buildDuplicateFileBlocker(entries: ExportPreflightSummary['duplicateFileEntries']) {
  const details = entries
    .slice(0, 3)
    .map((entry) => `${entry.fileName} -> ${entry.mods.map((mod) => getModLabel(mod)).join('、')}`)
    .join('；')

  return `存在 ${entries.length} 组重复文件名模组：${details}。请先处理同名 pak 冲突`
}

function buildDuplicateFolderBlocker(entries: ExportPreflightSummary['duplicateFolderEntries']) {
  const details = entries
    .slice(0, 3)
    .map((entry) => `${entry.folder} -> ${entry.mods.map((mod) => getModLabel(mod)).join('、')}`)
    .join('；')

  return `存在 ${entries.length} 组重复 Folder：${details}。请先修正重复的 Folder`
}

function mergeMissingMods(missingMods: MissingModInfo[]) {
  const merged = new Map<string, MissingModInfo>()

  for (const mod of missingMods) {
    const key = normalizeUuid(mod.uuid)
    if (!key) continue

    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, {
        uuid: mod.uuid.trim() || mod.uuid,
        name: mod.name.trim() || mod.uuid.trim() || mod.uuid,
        sources: dedupeStrings(mod.sources),
      })
      continue
    }

    if (!existing.name.trim() && mod.name.trim()) {
      existing.name = mod.name.trim()
    }

    existing.sources = dedupeStrings([...(existing.sources ?? []), ...(mod.sources ?? [])])
  }

  return Array.from(merged.values())
}

function dedupeStrings(values: string[] | undefined) {
  if (!values) return undefined

  const result: string[] = []
  const seen = new Set<string>()
  for (const value of values) {
    const normalized = value.trim()
    if (!normalized) continue
    const key = normalized.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(normalized)
  }

  return result.length > 0 ? result : undefined
}

function getMissingModLabel(mod: MissingModInfo) {
  const name = mod.name.trim()
  if (name) return name
  return mod.uuid.trim() || mod.uuid
}

function getModLabel(mod: Pick<ModData, 'uuid' | 'name' | 'fileName'>) {
  const name = mod.name.trim()
  if (name) return name
  const fileName = mod.fileName.trim()
  if (fileName) return fileName
  return mod.uuid.trim() || mod.uuid
}

function normalizeUuid(value: string) {
  return value.trim().toLowerCase()
}

function normalizeFileName(value: string) {
  return value.trim().toLowerCase()
}

function normalizeFolder(value: string) {
  return value.trim().toLowerCase()
}

function hasPathSegments(value: string) {
  return /[\\/]/.test(value.trim())
}

function isGuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
}

function isInt64(value: string) {
  if (!/^-?\d+$/.test(value.trim())) return false
  const parsed = BigInt(value)
  return parsed >= -9223372036854775808n && parsed <= 9223372036854775807n
}

function isUint64(value: string) {
  if (!/^\d+$/.test(value.trim())) return false
  const parsed = BigInt(value)
  return parsed <= 18446744073709551615n
}
