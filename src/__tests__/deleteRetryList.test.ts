import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { filterRetryableDeleteMods } from '../lib/deleteRetryList'

describe('deleteRetryList', () => {
  test('case 1', () => {
    const result = filterRetryableDeleteMods({
      failedMods: [
        { uuid: 'a', name: 'A', filePath: 'C:\\Mods\\A.pak' },
        { uuid: 'b', name: 'B', filePath: 'C:\\Mods\\B.pak' },
        { uuid: 'c', name: 'C', filePath: 'C:\\Mods\\C.pak' },
      ],
      remainingMods: [
        { uuid: 'a', fileName: 'A.pak' },
        { uuid: 'c', fileName: 'OtherName.pak' },
      ],
      modsPath: 'C:\\Mods',
    })

    assert.deepEqual(
      result.map((item) => item.uuid),
      ['a', 'c'],
    )
  })

  test('case 2', () => {
    const result = filterRetryableDeleteMods({
      failedMods: [{ uuid: 'a', name: 'A', filePath: 'C:\\Mods\\A.pak' }],
      remainingMods: [],
      modsPath: 'C:\\Mods',
    })

    assert.deepEqual(result, [])
  })
})
