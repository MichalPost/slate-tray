import type { ModData } from '../types'

export function indexModsByUuid(mods: ModData[]) {
  return new Map(mods.map((mod) => [mod.uuid, mod]))
}

export function selectModsByUuid(mods: ModData[], selectedUuids: string[]) {
  if (selectedUuids.length === 0 || mods.length === 0) return []

  const selectedSet = new Set(selectedUuids)
  return mods.filter((mod) => selectedSet.has(mod.uuid))
}

export function findSelectedMod(
  activeModsByUuid: Map<string, ModData>,
  inactiveModsByUuid: Map<string, ModData>,
  selectedActiveUuid: string | null,
  selectedInactiveUuid: string | null,
) {
  if (selectedActiveUuid) {
    const active = activeModsByUuid.get(selectedActiveUuid)
    if (active) return active
  }

  if (selectedInactiveUuid) {
    const inactive = inactiveModsByUuid.get(selectedInactiveUuid)
    if (inactive) return inactive
  }

  return null
}

export function findAdjacentVisibleUuid(
  visibleMods: ModData[],
  fallbackMods: ModData[],
  selectedUuid: string | null,
  direction: 1 | -1,
) {
  if (!selectedUuid) return null

  const source = visibleMods.length > 0 ? visibleMods : fallbackMods
  if (source.length === 0) return null

  const currentIndex = source.findIndex((mod) => mod.uuid === selectedUuid)
  if (currentIndex === -1) return null

  return source[currentIndex + direction]?.uuid ?? null
}
