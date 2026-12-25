import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { resolveExportOrder } from '../stores/modStore'
import { defaultSettings, useSettingsStore } from '../stores/settingsStore'
import type { ModData } from '../types'

describe('modStoreResolveExportOrder', () => {
  function mod(overrides: Partial<ModData> = {}): ModData {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      author: 'Author',
      description: '',
      version: '1',
      folder: 'Example',
      fileName: 'Example.pak',
      modType: 'Module',
      dependencies: [],
      isActive: true,
      isForceLoaded: false,
      ...overrides,
    }
  }

  useSettingsStore.setState({
    settings: {
      ...defaultSettings,
      autoAddDependenciesWhenExporting: true,
    },
  })

  test('case 1', () => {
    const first = mod({
      uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      name: 'Main A',
      dependencies: ['cccccccc-cccc-cccc-cccc-cccccccccccc'],
    })
    const second = mod({
      uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      name: 'Main B',
      dependencies: ['cccccccc-cccc-cccc-cccc-cccccccccccc'],
    })

    const result = resolveExportOrder({
      activeMods: [first, second],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.equal(result.missing.length, 1)
    assert.deepEqual(result.missing[0], {
      uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      name: 'Main A 的依赖',
      sources: ['Main A', 'Main B'],
    })
  })
})
