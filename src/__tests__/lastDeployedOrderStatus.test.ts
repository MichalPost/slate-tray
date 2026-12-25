import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { describeLastDeployedOrderStatus } from '../lib/lastDeployedOrderStatus'
import type { LastDeploymentSession } from '../types'

describe('lastDeployedOrderStatus', () => {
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

  test('case 1', () => {
    const result = describeLastDeployedOrderStatus({
      session: null,
      loadOrderPath: 'C:\\Orders',
      snapshotSignature: '',
    })

    assert.deepEqual(result, {
      tone: 'muted',
      title: '当前还没有最近部署记录',
      detail: '请先把当前顺序导出到游戏，应用才会记录“最近已部署顺序”并生成 LastExported 快照。',
      recoveryAction: 'none',
    })
  })

  test('case 2', () => {
    const result = describeLastDeployedOrderStatus({
      session: session(),
      loadOrderPath: '',
      snapshotSignature: '',
    })

    assert.deepEqual(result, {
      tone: 'warning',
      title: '已记录最近部署，但未配置顺序目录',
      detail:
        '无法定位 LastExported.json。请先配置加载顺序目录，或重新导出到游戏以重建最近部署快照。',
      recoveryAction: 'open-settings',
    })
  })

  test('case 3', () => {
    const result = describeLastDeployedOrderStatus({
      session: session(),
      loadOrderPath: 'C:\\Orders',
      snapshotSignature: '',
    })

    assert.deepEqual(result, {
      tone: 'warning',
      title: '最近部署快照缺失',
      detail:
        '已记录最近部署顺序“Campaign”，但当前没有找到可匹配的 LastExported 快照。可先尝试回滚最近部署或恢复 modsettings 备份，然后重新导出到游戏重建快照。',
      recoveryAction: 'rollback-or-backup',
    })
  })

  test('case 4', () => {
    const result = describeLastDeployedOrderStatus({
      session: session(),
      loadOrderPath: 'C:\\Orders',
      snapshotSignature: 'mod-a\nmod-c',
    })

    assert.deepEqual(result, {
      tone: 'warning',
      title: '最近部署快照与记录不一致',
      detail:
        '已找到 LastExported 快照，但它和最近部署记录“Campaign”不一致。为避免恢复到错误顺序，建议先回滚最近部署或恢复 modsettings 备份，再重新导出到游戏重建快照。',
      recoveryAction: 'rollback-or-backup',
    })
  })

  test('case 5', () => {
    const result = describeLastDeployedOrderStatus({
      session: session(),
      loadOrderPath: 'C:\\Orders',
      snapshotSignature: 'mod-a\nmod-b',
    })

    assert.deepEqual(result, {
      tone: 'ok',
      title: '最近部署顺序可恢复',
      detail:
        '已找到与最近部署记录“Campaign”一致的 LastExported 快照，可安全恢复到游戏当前实际使用的顺序。',
      recoveryAction: 'restore-last-deployed-order',
    })
  })

  test('case 6', () => {
    const result = describeLastDeployedOrderStatus({
      session: session({
        loadOrderSignature: '  MOD-A  \n\n mod-b  ',
      }),
      loadOrderPath: 'C:\\Orders\\',
      snapshotSignature: 'mod-a\nmod-b',
    })

    assert.deepEqual(result, {
      tone: 'ok',
      title: '最近部署顺序可恢复',
      detail:
        '已找到与最近部署记录“Campaign”一致的 LastExported 快照，可安全恢复到游戏当前实际使用的顺序。',
      recoveryAction: 'restore-last-deployed-order',
    })
  })

  test('case 7', () => {
    const result = describeLastDeployedOrderStatus({
      session: session({
        deployedAt: Date.now() + 60_000,
      }),
      loadOrderPath: 'C:\\Orders',
      snapshotSignature: 'mod-a\nmod-b',
    })

    assert.equal(result.tone, 'ok')
    assert.match(result.title, /仍可恢复/)
    assert.match(result.detail, /回滚备份已不可直接使用/)
    assert.equal(result.recoveryAction, 'restore-last-deployed-order')
  })

  test('case 8', () => {
    const result = describeLastDeployedOrderStatus({
      session: session({
        backupPath: '',
      }),
      loadOrderPath: 'C:\\Orders',
      snapshotSignature: 'mod-a\nmod-b',
    })

    assert.equal(result.tone, 'ok')
    assert.match(result.title, /仍可恢复/)
    assert.equal(result.recoveryAction, 'restore-last-deployed-order')
  })

  test('case 9', () => {
    const result = describeLastDeployedOrderStatus({
      session: session({
        profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      }),
      loadOrderPath: 'C:\\Orders',
      snapshotSignature: 'mod-a\nmod-b',
      currentProfilePath: 'C:\\Profiles\\Honour\\modsettings.lsx',
    })

    assert.deepEqual(result, {
      tone: 'warning',
      title: '最近部署记录属于其他 profile',
      detail:
        '当前选中的 profile 与最近部署记录不一致。为避免把其他 profile 的已部署顺序误载回当前界面，已禁用“恢复最近已部署顺序”；如需恢复，请先切换回对应 profile。',
      recoveryAction: 'none',
    })
  })

  test('case 10', () => {
    const result = describeLastDeployedOrderStatus({
      session: session({
        loadOrderSignature: '   ',
        backupPath: '',
      }),
      loadOrderPath: 'C:\\Orders',
      snapshotSignature: 'mod-a\nmod-b',
    })

    assert.equal(result.tone, 'warning')
    assert.match(result.title, /缺少顺序签名/)
    assert.equal(result.recoveryAction, 'rollback-or-backup')
  })
})
