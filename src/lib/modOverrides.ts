import type { ModData } from '../types'

export function isOverrideMod(mod: Pick<ModData, 'isForceLoaded' | 'modType'>) {
  return mod.isForceLoaded || mod.modType === 'File Override'
}
