import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { isOverrideMod } from '../lib/modOverrides'
import type { ModData } from '../types'

describe('modOverrides', () => {
  test('modOverrides core contract', () => {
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

    assert.equal(isOverrideMod(mod()), false)
    assert.equal(isOverrideMod(mod({ isForceLoaded: true })), true)
    assert.equal(isOverrideMod(mod({ modType: 'File Override' })), true)
  })
})
