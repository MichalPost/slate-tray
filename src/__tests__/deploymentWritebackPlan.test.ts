import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildDeploymentWritebackPlan } from '../lib/deploymentWritebackPlan'
import type { LoadOrder, ModData } from '../types'

describe('deploymentWritebackPlan', () => {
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

  function order(name: string, uuids: string[]): LoadOrder {
    return {
      name,
      isModSettings: false,
      order: uuids.map((uuid) => ({ uuid, name: uuid })),
    }
  }

  test('case 1', () => {
    const result = buildDeploymentWritebackPlan({
      currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      currentOrderName: 'Campaign',
      exportMods: [mod({ uuid: 'mod-b', name: 'B' }), mod({ uuid: 'mod-a', name: 'A' })],
      currentOrder: order('Campaign', ['mod-b', 'mod-a']),
    })

    assert.equal(result.snapshotPath, 'C:\\Profiles\\Public\\modsettings.lsx')
    assert.equal(result.lastExportedOrder.name, 'LastExported')
    assert.equal(result.lastExportedOrder.order.map((entry) => entry.uuid).join('\n'), 'mod-b\nmod-a')
    assert.equal(result.session.loadOrderName, 'Campaign')
    assert.equal(result.session.loadOrderSignature, 'mod-b\nmod-a')
    assert.equal(result.session.exportedModCount, 2)
  })

  test('case 2', () => {
    const result = buildDeploymentWritebackPlan({
      currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      currentOrderName: '  Current Order  ',
      exportMods: [],
      currentOrder: order('Ignored', []),
    })

    assert.equal(result.session.loadOrderName, 'Current Order')
    assert.equal(result.session.loadOrderSignature, undefined)
    assert.equal(result.lastExportedOrder.order.length, 0)
  })
})
