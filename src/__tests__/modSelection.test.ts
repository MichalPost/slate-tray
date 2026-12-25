import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildSelectionByUuids } from '../lib/modSelection'
import type { ModData } from '../types'

describe('modSelection', () => {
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

  test('case 1', () => {
    const result = buildSelectionByUuids({
      activeMods: [mod({ uuid: 'a' }), mod({ uuid: 'b' })],
      inactiveMods: [mod({ uuid: 'c', isActive: false }), mod({ uuid: 'd', isActive: false })],
      uuids: ['d', 'a', 'x'],
    })

    assert.deepEqual(result.activeSelection, ['a'])
    assert.deepEqual(result.inactiveSelection, ['d'])
  })
})
