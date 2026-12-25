import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { describeBlockedModsFollowUp } from '../lib/modHealthFollowUp'

describe('modHealthFollowUp', () => {
  test('modHealthFollowUp core contract', () => {
    assert.deepEqual(
      describeBlockedModsFollowUp({
        removedCount: 0,
        remainingMissingCount: 2,
      }),
      {
        level: 'warning',
        message: '当前没有可直接移除的阻断模组',
        shouldOpenMissingMods: false,
      },
    )

    assert.deepEqual(
      describeBlockedModsFollowUp({
        removedCount: 3,
        remainingMissingCount: 2,
      }),
      {
        level: 'warning',
        message: '已移除 3 个阻断模组，但仍有 2 个缺失依赖需要继续处理',
        shouldOpenMissingMods: true,
      },
    )

    assert.deepEqual(
      describeBlockedModsFollowUp({
        removedCount: 2,
        remainingMissingCount: 0,
      }),
      {
        level: 'success',
        message: '已移除 2 个被缺失依赖阻断的模组',
        shouldOpenMissingMods: false,
      },
    )
  })
})
