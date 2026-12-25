import type { AppSettings } from '../types'

export type PersistedAppSettings = Partial<AppSettings> & {
  LaunchThroughSteam?: boolean
  launchThroughSteam?: boolean
}

export function migrateSettings(defaults: AppSettings, saved: PersistedAppSettings): AppSettings {
  const legacySteamLaunch = saved.LaunchThroughSteam === true || saved.launchThroughSteam === true
  return {
    ...defaults,
    ...saved,
    launchType: legacySteamLaunch ? 'Steam' : (saved.launchType ?? defaults.launchType),
    keybindings: { ...defaults.keybindings, ...saved.keybindings },
    lastDeploymentSession: saved.lastDeploymentSession ?? defaults.lastDeploymentSession,
    loadOrderPresetMeta: { ...defaults.loadOrderPresetMeta, ...saved.loadOrderPresetMeta },
    modSourceOverrides: { ...saved.modSourceOverrides },
    extenderSettings: { ...defaults.extenderSettings, ...saved.extenderSettings },
    extenderUpdaterSettings: {
      ...defaults.extenderUpdaterSettings,
      ...saved.extenderUpdaterSettings,
    },
  }
}
