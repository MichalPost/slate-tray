import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { validateLastDeployedSnapshot } from '../lib/lastDeployedSnapshotValidation'
import type { LastDeploymentSession, LoadOrder } from '../types'

describe('lastDeployedSnapshotValidation', () => {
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

  function order(uuids: string[]): LoadOrder {
    return {
      name: 'LastExported',
      isModSettings: false,
      order: uuids.map((uuid) => ({ uuid, name: uuid })),
    }
  }

  test('case 1', () => {
    const result = validateLastDeployedSnapshot({
      session: session(),
      loadedOrder: order(['mod-a', 'mod-b']),
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.deepEqual(result, {
      ok: true,
    })
  })

  test('case 2', () => {
    const result = validateLastDeployedSnapshot({
      session: session(),
      loadedOrder: order(['mod-a', 'mod-c']),
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.deepEqual(result, {
      ok: false,
      level: 'warning',
      message:
        '最近部署顺序快照与最近部署记录不一致：C:\\Orders\\LastExported.json。说明 LastExported 快照可能已被其他导入、手动编辑或旧文件覆盖。为避免恢复到错误顺序，已停止本次恢复。请先尝试“回滚最近部署”或恢复 modsettings 备份；确认当前顺序可信后，再重新导出到游戏以重建最近部署快照。',
      shouldClearSession: true,
    })
  })

  test('case 3', () => {
    const result = validateLastDeployedSnapshot({
      session: session(),
      loadedOrder: order([]),
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.equal(result.shouldClearSession, true)
    }
  })
})
