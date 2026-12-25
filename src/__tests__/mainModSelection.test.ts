import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  findAdjacentVisibleUuid,
  findSelectedMod,
  indexModsByUuid,
  selectModsByUuid,
} from '../lib/mainModSelection'
import type { ModData } from '../types'

describe('mainModSelection', () => {
  function mod(overrides: Partial<ModData> = {}): ModData {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      author: 'Author',
      description: '',
      version: '1',
      folder: 'ExampleFolder',
      fileName: 'Example.pak',
      modType: 'Module',
      dependencies: [],
      isActive: true,
      isForceLoaded: false,
      ...overrides,
    }
  }

  test('case 1', () => {
    const active = [mod({ uuid: 'a' }), mod({ uuid: 'b' })]
    const inactive = [mod({ uuid: 'c', isActive: false })]

    const selected = findSelectedMod(indexModsByUuid(active), indexModsByUuid(inactive), 'b', 'c')

    assert.equal(selected?.uuid, 'b')
  })

  test('case 2', () => {
    const mods = [mod({ uuid: 'a' }), mod({ uuid: 'b' }), mod({ uuid: 'c' })]
    const selected = selectModsByUuid(mods, ['c', 'a'])

    assert.deepEqual(
      selected.map((item) => item.uuid),
      ['a', 'c'],
    )
  })

  test('case 3', () => {
    const visible = [mod({ uuid: 'a' }), mod({ uuid: 'b' }), mod({ uuid: 'c' })]

    assert.equal(findAdjacentVisibleUuid(visible, [], 'b', 1), 'c')
    assert.equal(findAdjacentVisibleUuid(visible, [], 'b', -1), 'a')
    assert.equal(findAdjacentVisibleUuid(visible, [], 'c', 1), null)
  })

  test('case 4', () => {
    const fallback = [mod({ uuid: 'x' }), mod({ uuid: 'y' })]
    assert.equal(findAdjacentVisibleUuid([], fallback, 'x', 1), 'y')
  })
})
