import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { DEFAULT_KEYBINDINGS } from '../config/keybindings'
import { migrateSettings } from '../lib/settingsMigration'
import { defaultSettings } from '../stores/settingsStore'

describe('settingsMigration', () => {
  test('case 1', () => {
    const migrated = migrateSettings(defaultSettings, {
      LaunchThroughSteam: true,
      gameLaunchParams: '-continueGame',
    })

    assert.equal(migrated.launchType, 'Steam')
    assert.equal(migrated.gameLaunchParams, '-continueGame')
  })

  test('case 2', () => {
    const migrated = migrateSettings(defaultSettings, {
      launchThroughSteam: true,
      launchType: 'Exe',
    })

    assert.equal(migrated.launchType, 'Steam')
  })

  test('case 3', () => {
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
  })

  test('case 4', () => {
    const migrated = migrateSettings(defaultSettings, {
      lastImportDirectoryPath: 'C:\\Mods',
    })

    assert.equal(migrated.lastImportDirectoryPath, 'C:\\Mods')
    assert.equal(migrated.lastLoadedOrderFilePath, defaultSettings.lastLoadedOrderFilePath)
    assert.equal(migrated.lastExtractOutputPath, defaultSettings.lastExtractOutputPath)
    assert.equal(migrated.lastDeploymentSession, null)
    assert.deepEqual(migrated.loadOrderPresetMeta, {})
  })

  test('case 5', () => {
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
  })

  test('case 6', () => {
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
  })

  test('case 7', () => {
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
  })
})
