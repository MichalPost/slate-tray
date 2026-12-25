import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { describeRecoveryCenterCurrentState } from '../lib/recoveryCenterCurrentState'
import type { LastDeploymentSession, LoadOrder, OrderSnapshot } from '../types'

describe('recoveryCenterCurrentState', () => {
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

  test('case 1', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Campaign', ['mod-a', 'mod-b']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: order('LastExported', ['mod-a', 'mod-b']),
      latestSnapshot: snapshot('导入前', ['mod-a', 'mod-c']),
      hasUnsavedOrderChanges: false,
    })

    assert.equal(result.tone, 'ok')
    assert.equal(result.recommendedAction, 'restore-latest-order-snapshot')
    assert.match(result.title, /游戏实际顺序一致/)
    assert.deepEqual(result.summaryChips, ['已贴近最近部署顺序', '已偏离最近快照'])
  })

  test('case 2', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Working Copy', ['mod-a', 'mod-c']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: order('LastExported', ['mod-a', 'mod-b']),
      latestSnapshot: snapshot('应用顺序前', ['mod-a', 'mod-c']),
      hasUnsavedOrderChanges: true,
    })

    assert.equal(result.tone, 'warning')
    assert.equal(result.recommendedAction, 'restore-last-deployed-order')
    assert.match(result.detail, /不同于最近一次真正部署到游戏的顺序/)
    assert.match(result.detail, /与最近部署记录缺少 1 项，多出 1 项/)
    assert.deepEqual(result.summaryChips, ['已偏离最近部署顺序', '已贴近最近快照'])
  })

  test('case 3', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Broken', ['mod-a', 'mod-d']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: order('LastExported', ['mod-a', 'mod-b']),
      latestSnapshot: snapshot('导入前', ['mod-a', 'mod-c']),
      hasUnsavedOrderChanges: true,
    })

    assert.equal(result.tone, 'warning')
    assert.equal(result.recommendedAction, 'restore-latest-order-snapshot')
    assert.match(result.detail, /先恢复最近顺序快照/)
    assert.match(result.detail, /与最近顺序快照缺少 1 项，多出 1 项/)
  })

  test('case 4', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Current', ['mod-a', 'mod-b']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: null,
      latestSnapshot: null,
      hasUnsavedOrderChanges: false,
    })

    assert.equal(result.tone, 'warning')
    assert.equal(result.recommendedAction, 'rebuild-recovery-chain')
    assert.match(result.detail, /大概率仍接近最近一次真正写到游戏的顺序/)
    assert.match(result.detail, /重建恢复链/)
    assert.deepEqual(result.summaryChips, ['已贴近最近部署顺序', '游戏侧锚点不完整'])
  })

  test('case 5', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Current', ['mod-a', 'mod-b']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: null,
      latestSnapshot: snapshot('部署后快照', ['mod-a', 'mod-b']),
      hasUnsavedOrderChanges: false,
    })

    assert.equal(result.tone, 'warning')
    assert.equal(result.recommendedAction, 'restore-latest-order-snapshot')
    assert.match(result.title, /最近部署记录一致/)
    assert.match(result.detail, /重新导出到游戏/)
  })

  test('case 6', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Working Copy', ['mod-a', 'mod-b']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: null,
      latestSnapshot: snapshot('导入前', ['mod-a', 'mod-c']),
      hasUnsavedOrderChanges: true,
    })

    assert.equal(result.tone, 'warning')
    assert.equal(result.recommendedAction, 'restore-latest-order-snapshot')
    assert.match(result.detail, /大概率仍接近最近一次真正写到游戏的顺序/)
    assert.match(result.detail, /优先恢复最近顺序快照/)
  })

  test('case 7', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Current', ['mod-a', 'mod-b']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: null,
      latestSnapshot: snapshot('其他快照', ['mod-x', 'mod-y']),
      hasUnsavedOrderChanges: false,
    })

    assert.equal(result.tone, 'warning')
    assert.equal(result.recommendedAction, 'restore-latest-order-snapshot')
    assert.match(result.detail, /优先恢复最近顺序快照/)
    assert.match(result.detail, /重新导出到游戏重建恢复链/)
  })

  test('case 8', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Current', ['mod-a', 'mod-b']),
      lastDeploymentSession: session(),
      lastDeployedSnapshotOrder: null,
      latestSnapshot: null,
      hasUnsavedOrderChanges: true,
    })

    assert.equal(result.tone, 'warning')
    assert.equal(result.recommendedAction, 'rebuild-recovery-chain')
    assert.match(result.detail, /最近顺序快照当前都不可用/)
    assert.match(result.detail, /先创建一份备份并重新导出到游戏/)
  })

  test('case 9', () => {
    const result = describeRecoveryCenterCurrentState({
      currentOrder: order('Current', ['mod-a', 'mod-b']),
      lastDeploymentSession: null,
      lastDeployedSnapshotOrder: null,
      latestSnapshot: snapshot('导入前', ['mod-a', 'mod-b']),
      hasUnsavedOrderChanges: false,
    })

    assert.equal(result.tone, 'ok')
    assert.equal(result.recommendedAction, 'none')
    assert.match(result.title, /最近快照一致/)
  })
})
