import assert from 'node:assert/strict'
import { DEFAULT_KEYBINDINGS } from '../src/config/keybindings'
import { migrateSettings } from '../src/lib/settingsMigration'
import { defaultSettings } from '../src/stores/settingsStore'

{
  const migrated = migrateSettings(defaultSettings, {
    LaunchThroughSteam: true,
    gameLaunchParams: '-continueGame',
  })

  assert.equal(migrated.launchType, 'Steam')
  assert.equal(migrated.gameLaunchParams, '-continueGame')
}

{
  const migrated = migrateSettings(defaultSettings, {
    launchThroughSteam: true,
    launchType: 'Exe',
  })

  assert.equal(migrated.launchType, 'Steam')
}

{
  const migrated = migrateSettings(defaultSettings, {
    keybindings: { refresh: 'F5' },
    extenderSettings: { developerMode: true },
  })

  assert.equal(migrated.keybindings.refresh, 'F5')
  assert.equal(migrated.keybindings.openSettings, DEFAULT_KEYBINDINGS.openSettings)
  assert.equal(migrated.extenderSettings.developerMode, true)
  assert.equal(
    migrated.extenderSettings.enableAchievements,
    defaultSettings.extenderSettings.enableAchievements,
  )
}

{
  const migrated = migrateSettings(defaultSettings, {
    lastImportDirectoryPath: 'C:\\Mods',
  })

  assert.equal(migrated.lastImportDirectoryPath, 'C:\\Mods')
  assert.equal(migrated.lastLoadedOrderFilePath, defaultSettings.lastLoadedOrderFilePath)
  assert.equal(migrated.lastExtractOutputPath, defaultSettings.lastExtractOutputPath)
  assert.equal(migrated.lastDeploymentSession, null)
  assert.deepEqual(migrated.loadOrderPresetMeta, {})
}

{
  const migrated = migrateSettings(defaultSettings, {
    theme: 'dark',
    keybindings: { refresh: 'Ctrl+R' },
    extenderUpdaterSettings: { disableUpdates: true },
  })

  assert.equal(migrated.theme, 'dark')
  assert.equal(migrated.keybindings.refresh, 'Ctrl+R')
  assert.equal(migrated.keybindings.openSettings, DEFAULT_KEYBINDINGS.openSettings)
  assert.equal(migrated.extenderUpdaterSettings.disableUpdates, true)
  assert.equal(
    migrated.extenderUpdaterSettings.updateChannel,
    defaultSettings.extenderUpdaterSettings.updateChannel,
  )
}

{
  const migrated = migrateSettings(defaultSettings, {
    lastDeploymentSession: {
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 12,
      loadOrderName: 'Campaign',
      loadOrderSignature: 'mod-a\nmod-b',
      deployedAt: 1718800000000,
    },
  })

  assert.deepEqual(migrated.lastDeploymentSession, {
    profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
    backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
    exportedModCount: 12,
    loadOrderName: 'Campaign',
    loadOrderSignature: 'mod-a\nmod-b',
    deployedAt: 1718800000000,
  })
}

{
  const migrated = migrateSettings(defaultSettings, {
    loadOrderPresetMeta: {
      'c:\\orders\\campaign.json': {
        starred: true,
        note: '四人联机',
        lastUsedAt: 1718800000000,
      },
    },
  })

  assert.deepEqual(migrated.loadOrderPresetMeta, {
    'c:\\orders\\campaign.json': {
      starred: true,
      note: '四人联机',
      lastUsedAt: 1718800000000,
    },
  })
}
