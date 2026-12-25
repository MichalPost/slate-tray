import type { MissingModInfo, ModData } from '../types'

export interface MissingModsFollowUpSummary {
  autoResolvableCount: number
  manualResolutionCount: number
  hasAutoResolvableIssues: boolean
}

export function summarizeMissingModsFollowUp(input: {
  missingMods: Array<Pick<MissingModInfo, 'uuid'>>
  inactiveMods: Array<Pick<ModData, 'uuid' | 'modType'>>
}): MissingModsFollowUpSummary {
  const inactiveByUuid = new Map(input.inactiveMods.map((mod) => [normalizeUuid(mod.uuid), mod]))
  const autoResolvable = new Set<string>()
  const manualResolution = new Set<string>()

  for (const mod of input.missingMods) {
    const normalizedUuid = normalizeUuid(mod.uuid)
    if (!normalizedUuid) continue

    const inactiveMatch = inactiveByUuid.get(normalizedUuid)
    if (
      inactiveMatch &&
      inactiveMatch.modType !== 'Builtin' &&
      inactiveMatch.modType !== 'Adventure'
    ) {
      autoResolvable.add(normalizedUuid)
      continue
    }

    manualResolution.add(normalizedUuid)
  }

  return {
    autoResolvableCount: autoResolvable.size,
    manualResolutionCount: manualResolution.size,
    hasAutoResolvableIssues: autoResolvable.size > 0,
  }
}

function normalizeUuid(uuid: string) {
  return uuid.trim().toLowerCase()
}
