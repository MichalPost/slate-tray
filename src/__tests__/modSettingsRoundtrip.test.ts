import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  buildModSettingsSyncPlan,
  pickPreferredProfile,
  createLoadOrderFromReconciledModSettings,
  syncProfileModSettings,
  type RawModSettingsEntry,
} from '../lib/modSettingsOrder'
import type { ModData } from '../types'

describe('modSettingsRoundtrip', () => {
  function mod(overrides: Partial<ModData> = {}): ModData {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      author: 'Author',
      description: '',
      version: '123',
      folder: 'ExampleFolder',
      fileName: 'Example.pak',
      modType: 'Module',
      dependencies: [],
      isActive: true,
      isForceLoaded: false,
      ...overrides,
    }
  }

  function entry(overrides: Partial<RawModSettingsEntry> = {}): RawModSettingsEntry {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      folder: 'ExampleFolder',
      ...overrides,
    }
  }

  test('case 1', () => {
    const mods = [
      mod({
        uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        name: 'Main Mod',
        folder: 'MainFolder',
        version: '456',
        md5: 'abc',
        publishHandle: '789',
      }),
    ]
    const parsed = [
      entry({
        uuid: 'outdated-uuid',
        name: 'Main Mod',
        folder: 'MainFolder',
      }),
    ]

    const plan = buildModSettingsSyncPlan(parsed, mods)

    assert.equal(plan.repairedCount, 1)
    assert.deepEqual(plan.loadOrder.order, [
      { uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', name: 'Main Mod' },
    ])
    assert.deepEqual(plan.writeBackMods, [
      {
        uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        name: 'Main Mod',
        folder: 'MainFolder',
        version: '456',
        md5: 'abc',
        publishHandle: '789',
      },
    ])
  })

  test('case 2', () => {
    const mods = [
      mod({
        uuid: '11111111-1111-1111-1111-111111111111',
        name: 'Keep Me',
        folder: 'KeepFolder',
      }),
    ]
    const parsed = [
      entry({
        uuid: 'missing-uuid',
        name: 'Missing Mod',
        folder: 'MissingFolder',
      }),
      entry({
        uuid: '11111111-1111-1111-1111-111111111111',
        name: 'Keep Me',
        folder: 'KeepFolder',
      }),
    ]

    const plan = buildModSettingsSyncPlan(parsed, mods)
    const loadOrder = createLoadOrderFromReconciledModSettings(
      'Public',
      'C:\\Profiles\\Public\\modsettings.lsx',
      plan,
    )

    assert.equal(plan.repairedCount, 0)
    assert.deepEqual(plan.unresolved, [
      {
        uuid: 'missing-uuid',
        name: 'Missing Mod',
        folder: 'MissingFolder',
      },
    ])
    assert.deepEqual(loadOrder, {
      name: 'Public (modsettings)',
      filePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      order: [{ uuid: '11111111-1111-1111-1111-111111111111', name: 'Keep Me' }],
      isModSettings: true,
    })
  })

  test('case 3', () => {
    const preferred = pickPreferredProfile(
      [
        ['Alpha', 'C:\\Profiles\\Alpha\\modsettings.lsx'],
        ['Public', 'C:\\Profiles\\Public\\modsettings.lsx'],
      ],
      {
        currentProfileName: 'Missing',
        currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      },
    )

    assert.deepEqual(preferred, ['Public', 'C:\\Profiles\\Public\\modsettings.lsx'])
  })

  test('case 4', async () => {
    const applied: Array<{ name: string; order: Array<{ uuid: string; name: string }> }> = []
    const selectedProfiles: Array<[string, string]> = []
    const writes: unknown[] = []
    const savedOrderNames: string[] = []

    const result = await syncProfileModSettings({
      profileName: 'Public',
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      profilesPath: 'C:\\Profiles',
      mods: [
        mod({
          uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          name: 'Synced Mod',
          folder: 'SyncedFolder',
          version: '1',
        }),
      ],
      setProfile: async (name, path) => {
        selectedProfiles.push([name, path])
      },
      parseModSettings: async () => [
        entry({
          uuid: 'stale-uuid',
          name: 'Synced Mod',
          folder: 'SyncedFolder',
        }),
      ],
      writeModSettings: async (_filePath, _profilesPath, mods) => {
        writes.push(mods)
        return true
      },
      applyLoadOrder: (order) => {
        applied.push({ name: order.name, order: order.order })
      },
      markCurrentOrderSaved: (name) => {
        savedOrderNames.push(name)
      },
    })

    assert.equal(result.didWriteBack, true)
    assert.deepEqual(selectedProfiles, [['Public', 'C:\\Profiles\\Public\\modsettings.lsx']])
    assert.deepEqual(applied, [
      {
        name: 'Public (modsettings)',
        order: [{ uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', name: 'Synced Mod' }],
      },
    ])
    assert.deepEqual(savedOrderNames, ['Public (modsettings)'])
    assert.equal(writes.length, 1)
  })
})
