import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { restoreLastDeployedOrderIntoList } from '../lib/restoredDeploymentOrder'
import type { LastDeploymentSession, LoadOrder } from '../types'

describe('restoredDeploymentOrder', () => {
  function order(name: string, uuids: string[], filePath?: string): LoadOrder {
    return {
      name,
      filePath,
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

  test('case 1', () => {
    const restored = restoreLastDeployedOrderIntoList({
      session: session(),
      existingOrders: [],
      loadedOrder: order('LastExported', ['mod-a', 'mod-b'], 'C:\\Orders\\LastExported.json'),
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.equal(restored.orders.length, 1)
    assert.equal(restored.selectedIndex, 0)
    assert.equal(restored.restoredOrder.name, 'Campaign')
    assert.equal(restored.restoredOrder.filePath, 'C:\\Orders\\LastExported.json')
  })

  test('case 2', () => {
    const restored = restoreLastDeployedOrderIntoList({
      session: session(),
      existingOrders: [order('Old Snapshot', ['mod-a', 'mod-b'], 'C:\\Orders\\LastExported.json')],
      loadedOrder: order('LastExported', ['mod-a', 'mod-b'], 'C:\\Orders\\LastExported.json'),
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.equal(restored.orders.length, 1)
    assert.equal(restored.selectedIndex, 0)
    assert.equal(restored.orders[0].name, 'Campaign')
  })

  test('case 3', () => {
    const restored = restoreLastDeployedOrderIntoList({
      session: session(),
      existingOrders: [order('Imported Copy', ['mod-a', 'mod-b'])],
      loadedOrder: order('LastExported', ['mod-a', 'mod-b'], 'C:\\Orders\\LastExported.json'),
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.equal(restored.orders.length, 1)
    assert.equal(restored.selectedIndex, 0)
    assert.equal(restored.orders[0].filePath, 'C:\\Orders\\LastExported.json')
  })
})
