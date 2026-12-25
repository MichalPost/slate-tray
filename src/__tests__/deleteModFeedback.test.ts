import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildDeleteModFeedback } from '../lib/deleteModFeedback'

describe('deleteModFeedback', () => {
  test('case 1', () => {
    const result = buildDeleteModFeedback({
      deletedNames: [],
      failedNames: ['Broken Mod'],
      deletedActiveCount: 0,
      missingModsCount: 0,
    })

    assert.deepEqual(result, {
      level: 'error',
      message: '未能删除模组：Broken Mod',
      shouldKeepFailedItemsOpen: true,
      shouldWarnAboutOrderChange: false,
      shouldOpenMissingMods: false,
    })
  })

  test('case 2', () => {
    const result = buildDeleteModFeedback({
      deletedNames: ['A', 'B'],
      failedNames: ['C'],
      deletedActiveCount: 1,
      missingModsCount: 2,
    })

    assert.deepEqual(result, {
      level: 'warning',
      message: '已删除 2 个模组，但仍有 1 个删除失败，可继续重试剩余项',
      shouldKeepFailedItemsOpen: true,
      shouldWarnAboutOrderChange: true,
      shouldOpenMissingMods: true,
    })
  })

  test('case 3', () => {
    const result = buildDeleteModFeedback({
      deletedNames: ['Solo Mod'],
      failedNames: [],
      deletedActiveCount: 0,
      missingModsCount: 0,
    })

    assert.deepEqual(result, {
      level: 'success',
      message: '已删除模组文件：Solo Mod',
      shouldKeepFailedItemsOpen: false,
      shouldWarnAboutOrderChange: false,
      shouldOpenMissingMods: false,
    })
  })
})
