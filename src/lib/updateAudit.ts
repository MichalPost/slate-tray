import semver from 'semver'
import type { UpdateCheckResult } from '../api/tauri-api'
import type { ModData, ModSourceOverride } from '../types'
import { formatVersion64Human } from './version64'

export type UpdateQuickFilter =
  | 'all'
  | 'unbound'
  | 'bound'
  | 'missing-version'
  | 'compatibility-risk'
  | 'has-update'
  | 'check-failed'
  | 'checked-ok'

export interface UpdateAuditSummary {
  total: number
  bound: number
  unbound: number
  missingVersion: number
  compatibilityRisk: number
  hasUpdate: number
  checkFailed: number
  checkedOk: number
}

export function applySourceOverride(overrides: Record<string, ModSourceOverride>) {
  return (mod: ModData): ModData => {
    const override = overrides[mod.uuid] ?? overrides[mod.uuid.trim().toLowerCase()]
    if (!override) return mod
    return {
      ...mod,
      nexusModId: override.nexusModId ?? mod.nexusModId,
      workshopId: override.workshopId ?? mod.workshopId,
    }
  }
}

export function buildUpdateAuditSummary(
  mods: ModData[],
  results: UpdateCheckResult[],
): UpdateAuditSummary {
  const resultByUuid = new Map(results.map((result) => [result.uuid.trim().toLowerCase(), result]))
  let bound = 0
  let unbound = 0
  let missingVersion = 0
  let compatibilityRisk = 0
  let hasUpdate = 0
  let checkFailed = 0
  let checkedOk = 0

  for (const mod of mods) {
    const result = resultByUuid.get(mod.uuid.trim().toLowerCase())
    if (isSourceBound(mod)) {
      bound += 1
    } else {
      unbound += 1
    }

    if (isVersionMissing(mod)) {
      missingVersion += 1
    }

    if (hasCompatibilityRisk(mod)) {
      compatibilityRisk += 1
    }

    if (hasNewerVersion(result)) {
      hasUpdate += 1
    } else if (result?.status === 'error') {
      checkFailed += 1
    } else if (result?.status === 'reachable') {
      checkedOk += 1
    }
  }

  return {
    total: mods.length,
    bound,
    unbound,
    missingVersion,
    compatibilityRisk,
    hasUpdate,
    checkFailed,
    checkedOk,
  }
}

export function filterModsByUpdateState(
  mods: ModData[],
  results: UpdateCheckResult[],
  quickFilter: UpdateQuickFilter,
) {
  if (quickFilter === 'all') return mods

  const resultByUuid = new Map(results.map((result) => [result.uuid.trim().toLowerCase(), result]))
  return mods.filter((mod) => {
    const result = resultByUuid.get(mod.uuid.trim().toLowerCase())
    switch (quickFilter) {
      case 'unbound':
        return !isSourceBound(mod)
      case 'bound':
        return isSourceBound(mod)
      case 'missing-version':
        return isVersionMissing(mod)
      case 'compatibility-risk':
        return hasCompatibilityRisk(mod)
      case 'has-update':
        return hasNewerVersion(result)
      case 'check-failed':
        return result?.status === 'error'
      case 'checked-ok':
        return result?.status === 'reachable' && !hasNewerVersion(result)
      default:
        return true
    }
  })
}

export function buildSourceTemplate(mods: ModData[]) {
  const lines = [
    'name\tuuid\tnexus_mod_id\tsteam_workshop_id\tcurrent_source',
    ...mods.map((mod) =>
      [
        mod.name,
        mod.uuid,
        mod.nexusModId ? String(mod.nexusModId) : '',
        mod.workshopId ?? '',
        describeSource(mod),
      ].join('\t'),
    ),
  ]

  return lines.join('\n')
}

export function matchesUpdateFilter(mod: ModData, filter: string) {
  const value = filter.trim().toLowerCase()
  if (!value) return true
  return [
    mod.name,
    mod.author,
    mod.version,
    mod.lastUpdated,
    mod.uuid,
    mod.folder,
    mod.workshopId,
    mod.nexusModId ? String(mod.nexusModId) : '',
    ...(mod.tags ?? []),
    describeSource(mod),
  ]
    .join('\n')
    .toLowerCase()
    .includes(value)
}

export function describeSource(mod: ModData) {
  if (mod.workshopId && mod.nexusModId) return `Steam ${mod.workshopId} / Nexus ${mod.nexusModId}`
  if (mod.workshopId) return `Steam ${mod.workshopId}`
  if (mod.nexusModId) return `Nexus ${mod.nexusModId}`
  return '未绑定来源'
}

export function hasNewerVersion(result: UpdateCheckResult | undefined): boolean {
  if (!result || result.status !== 'reachable' || !result.latestVersion) return false
  const humanCurrent = formatVersion64Human(result.currentVersion)
  const humanLatest = formatVersion64Human(result.latestVersion)

  const currentSem = semver.coerce(humanCurrent)
  const latestSem = semver.coerce(humanLatest)
  if (currentSem && latestSem) {
    const cmp = semver.compare(latestSem, currentSem)
    if (cmp !== 0) return cmp > 0
    // If Major.Minor.Patch match, check 4th BG3 build segment if present
    const curBuild = extractFourthSegment(humanCurrent)
    const latBuild = extractFourthSegment(humanLatest)
    if (curBuild !== null && latBuild !== null) {
      return latBuild > curBuild
    }
    return false
  }

  return normalizeVersionText(humanLatest) !== normalizeVersionText(humanCurrent)
}

export function isSourceBound(mod: ModData) {
  return Boolean(mod.workshopId || mod.nexusModId)
}

export function isVersionMissing(mod: ModData) {
  return !mod.version?.trim()
}

export function hasCompatibilityRisk(mod: ModData) {
  return !isSourceBound(mod) || isVersionMissing(mod)
}

function extractFourthSegment(ver: string): number | null {
  const parts = ver.trim().replace(/^[vV]/, '').split('.')
  if (parts.length >= 4) {
    const n = Number.parseInt(parts[3] ?? '', 10)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function normalizeVersionText(value: string) {
  return value.trim().replace(/^[vV]/, '').toLowerCase()
}
