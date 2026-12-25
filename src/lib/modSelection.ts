import type { ModData } from '../types'

export function buildSelectionByUuids(input: {
  activeMods: ModData[]
  inactiveMods: ModData[]
  uuids: string[]
}) {
  const wanted = new Set(input.uuids)
  const activeSelection = input.activeMods
    .filter((mod) => wanted.has(mod.uuid))
    .map((mod) => mod.uuid)
  const inactiveSelection = input.inactiveMods
    .filter((mod) => wanted.has(mod.uuid))
    .map((mod) => mod.uuid)

  return {
    activeSelection,
    inactiveSelection,
  }
}
