import type { ImportPreflightResult, PakImportPreflightResult } from '../api/tauri-api'

export interface ImportPreflightDecision {
  canImport: boolean
  blockers: string[]
  warnings: string[]
}

export function buildImportPreflightSummary(result: ImportPreflightResult) {
  const parts = [
    `${result.pakFileNames.length} 个模组文件`,
    `${result.loadOrderFileNames.length} 个加载顺序`,
  ]

  if (result.conflictingPakFileNames.length > 0) {
    parts.push(`${result.conflictingPakFileNames.length} 个文件冲突`)
  }

  if (result.duplicatePakFileNames.length > 0) {
    parts.push(`${result.duplicatePakFileNames.length} 个压缩包内重复模组`)
  }

  if (result.invalidEntries.length > 0) {
    parts.push(`${result.invalidEntries.length} 个无效条目`)
  }

  if (result.loadOrderFileNames.length > 1 && result.preferredLoadOrderFileName) {
    parts.push(`将优先采用 ${result.preferredLoadOrderFileName}`)
  }

  return parts.join('，')
}

export function buildPakImportPreflightSummary(result: PakImportPreflightResult) {
  return result.conflictExists
    ? `${result.fileName} 已存在于 Mods 目录中，导入时需要选择覆盖或重命名`
    : `${result.fileName} 可直接导入`
}

export function buildImportPreflightDecision(
  result: ImportPreflightResult,
): ImportPreflightDecision {
  const blockers: string[] = []
  const warnings: string[] = []

  if (result.pakFileNames.length === 0 && result.loadOrderFileNames.length === 0) {
    blockers.push('压缩包中没有可导入的模组文件或加载顺序文件')
  }

  if (result.pakFileNames.length === 0 && result.invalidEntries.length > 0) {
    blockers.push(`压缩包里的模组文件条目全部无效：${result.invalidEntries.slice(0, 3).join('、')}`)
  } else if (result.invalidEntries.length > 0) {
    warnings.push(`将跳过 ${result.invalidEntries.length} 个无效条目`)
  }

  if (result.duplicatePakFileNames.length > 0) {
    warnings.push(`压缩包内有 ${result.duplicatePakFileNames.length} 个重复模组文件名`)
  }

  if (result.conflictingPakFileNames.length > 0) {
    warnings.push(`Mods 目录中已有 ${result.conflictingPakFileNames.length} 个同名模组文件`)
  }

  if (result.loadOrderFileNames.length > 1 && result.preferredLoadOrderFileName) {
    warnings.push(`多个顺序文件中将优先采用 ${result.preferredLoadOrderFileName}`)
  }

  return {
    canImport: blockers.length === 0,
    blockers,
    warnings,
  }
}
