import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { __internal, describeRecoveryStatusDelta } from '../lib/recoveryStatusDelta'
import type { LastDeploymentSession, LoadOrder, OrderSnapshot } from '../types'

describe('recoveryStatusDelta', () => {
  function order(name: string, uuids: string[]): LoadOrder {
    return {
      name,
      isModSettings: false,
      order: uuids.map((uuid) => ({ uuid, name: uuid })),
    }
  }

  function session(overrides: Partial<LastDeploymentSession> = {}): LastDeploymentSession {
    return {
      profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
      exportedModCount: 2,
      loadOrderName: 'Campaign',
      loadOrderSignature: 'mod-a\nmod-b',
      deployedAt: 1718800000000,
      ...overrides,
    }
  }

  function snapshot(reason: string, uuids: string[]): OrderSnapshot {
    return {
      id: `${reason}-1`,
      reason,
      createdAt: 1718800000000,
      referenceName: '当前顺序',
      order: order('Snapshot', uuids),
    }
  }

  assert.equal(
    __internal.formatDeltaLabel('最近部署记录', ['mod-a', 'mod-b'], ['mod-a', 'mod-b']),
    '与最近部署记录无差异',
  )
  assert.equal(
    __internal.formatDeltaLabel('最近部署记录', ['mod-b', 'mod-a'], ['mod-a', 'mod-b']),
    '与最近部署记录模组相同，但顺序不同',
  )
  assert.equal(
    __internal.formatDeltaLabel('最近部署记录', ['mod-a'], ['mod-a', 'mod-b']),
    '与最近部署记录缺少 1 项',
  )
  assert.equal(
    __internal.formatDeltaLabel('最近部署记录', ['mod-a', 'mod-c'], ['mod-a', 'mod-b']),
    '与最近部署记录缺少 1 项，多出 1 项',
  )

  test('case 1', () => {
    const result = describeRecoveryStatusDelta({
      currentOrder: order('Current', ['mod-b', 'mod-a']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: order('LastExported', ['mod-a', 'mod-b']),
      latestSnapshot: snapshot('导入前', ['mod-a', 'mod-c']),
    })

    assert.match(result, /与最近部署记录模组相同，但顺序不同/)
    assert.match(result, /与LastExported 快照模组相同，但顺序不同/)
    assert.match(result, /与最近顺序快照缺少 1 项，多出 1 项/)
  })
})
