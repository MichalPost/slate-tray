import type { AppSettings, LoadOrder, ModData } from '../types'

export type RawModSettingsEntry = {
  uuid?: string
  UUID?: string
  name?: string
  Name?: string
  folder?: string
  Folder?: string
}

export interface ReconciledModSettingsOrder {
  order: Array<{ uuid: string; name: string }>
  matchedMods: ModData[]
  repairedCount: number
  unresolved: Array<{ uuid: string; name: string; folder: string }>
}

export function reconcileModSettingsOrder(
  entries: RawModSettingsEntry[],
  mods: ModData[],
): ReconciledModSettingsOrder {
  const byUuid = new Map(mods.map((mod) => [mod.uuid.toLowerCase(), mod]))
  const byName = new Map<string, ModData[]>()

  for (const mod of mods) {
    const key = mod.name.trim().toLowerCase()
    const list = byName.get(key)
    if (list) list.push(mod)
    else byName.set(key, [mod])
  }

  const order: Array<{ uuid: string; name: string }> = []
  const matchedMods: ModData[] = []
  const unresolved: Array<{ uuid: string; name: string; folder: string }> = []
  let repairedCount = 0

  for (const entry of entries) {
    const uuid = (entry.uuid ?? entry.UUID ?? '').trim()
    const name = (entry.name ?? entry.Name ?? '').trim()
    const folder = (entry.folder ?? entry.Folder ?? '').trim()
    const uuidKey = uuid.toLowerCase()

    let matched = byUuid.get(uuidKey)
    if (!matched && name) {
      const candidates = byName.get(name.toLowerCase()) ?? []
      if (folder) {
        const folderMatches = candidates.filter(
          (mod) => mod.folder.trim().toLowerCase() === folder.toLowerCase(),
        )
        if (folderMatches.length === 1) {
          matched = folderMatches[0]
        }
      }

      if (!matched && candidates.length === 1) {
        matched = candidates[0]
      }
    }

    if (!matched) {
      unresolved.push({ uuid, name, folder })
      continue
    }

    if (matched.uuid.toLowerCase() !== uuidKey) {
      repairedCount += 1
    }

    order.push({ uuid: matched.uuid, name: matched.name })
    matchedMods.push(matched)
  }

  return { order, matchedMods, repairedCount, unresolved }
}

export interface ModSettingsWriteBackEntry {
  uuid: string
  name: string
  folder: string
  version: string
  md5: string
  publishHandle: string
}

export interface ModSettingsSyncPlan extends ReconciledModSettingsOrder {
  writeBackMods: ModSettingsWriteBackEntry[]
  shouldWriteBack: boolean
  hasEntries: boolean
  loadOrder: {
    order: Array<{ uuid: string; name: string }>
    isModSettings: true
  }
}

export function buildModSettingsSyncPlan(
  entries: RawModSettingsEntry[],
  mods: ModData[],
): ModSettingsSyncPlan {
  const reconciled = reconcileModSettingsOrder(entries, mods)
  const writeBackMods = buildModSettingsWriteBackEntries(reconciled.matchedMods)

  return {
    ...reconciled,
    writeBackMods,
    shouldWriteBack: reconciled.repairedCount > 0 && writeBackMods.length > 0,
    hasEntries: entries.length > 0,
    loadOrder: {
      order: reconciled.order,
      isModSettings: true,
    },
  }
}

export function buildModSettingsWriteBackEntries(mods: ModData[]): ModSettingsWriteBackEntry[] {
  return mods.map((mod) => ({
    uuid: mod.uuid,
    name: mod.name,
    folder: mod.folder,
    version: mod.version,
    md5: mod.md5 ?? '',
    publishHandle: mod.publishHandle ?? '',
  }))
}

export function createLoadOrderFromReconciledModSettings(
  profileName: string,
  filePath: string,
  plan: Pick<ModSettingsSyncPlan, 'loadOrder'>,
): LoadOrder {
  return {
    name: `${profileName} (modsettings)`,
    filePath,
    order: plan.loadOrder.order,
    isModSettings: plan.loadOrder.isModSettings,
  }
}

export interface SyncProfileModSettingsParams {
  profileName: string
  profilePath: string
  profilesPath: string
  mods: ModData[]
  parseModSettings: (filePath: string, profilesPath: string) => Promise<RawModSettingsEntry[]>
  writeModSettings: (
    filePath: string,
    profilesPath: string,
    mods: ModSettingsWriteBackEntry[],
  ) => Promise<unknown>
  applyLoadOrder: (order: LoadOrder) => void
  markCurrentOrderSaved?: (name: string) => void
  setProfile?: (name: string, path: string) => Promise<void> | void
}

export interface SyncProfileModSettingsResult {
  plan: ModSettingsSyncPlan
  loadOrder: LoadOrder
  didWriteBack: boolean
}

export function pickPreferredProfile(
  profiles: Array<[string, string]>,
  settings: Pick<AppSettings, 'currentProfileName' | 'currentProfilePath'>,
) {
  return (
    profiles.find(([, path]) => path === settings.currentProfilePath) ??
    profiles.find(([name]) => name === settings.currentProfileName) ??
    profiles.find(([name]) => name === 'Public') ??
    profiles[0]
  )
}

export async function syncProfileModSettings(
  params: SyncProfileModSettingsParams,
): Promise<SyncProfileModSettingsResult> {
  const {
    profileName,
    profilePath,
    profilesPath,
    mods,
    parseModSettings,
    writeModSettings,
    applyLoadOrder,
    markCurrentOrderSaved,
    setProfile,
  } = params

  if (setProfile) {
    await setProfile(profileName, profilePath)
  }

  const entries = await parseModSettings(profilePath, profilesPath)
  const plan = buildModSettingsSyncPlan(entries, mods)
  const loadOrder = createLoadOrderFromReconciledModSettings(profileName, profilePath, plan)

  if (plan.shouldWriteBack) {
    await writeModSettings(profilePath, profilesPath, plan.writeBackMods)
  }

  applyLoadOrder(loadOrder)
  markCurrentOrderSaved?.(loadOrder.name)

  return {
    plan,
    loadOrder,
    didWriteBack: plan.shouldWriteBack,
  }
}
