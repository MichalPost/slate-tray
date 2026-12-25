import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { canRestoreLastDeployedOrder } from '../lib/deployedOrderAvailability'
import type { LastDeploymentSession } from '../types'

describe('deployedOrderAvailability', () => {
  test('deployedOrderAvailability core contract', () => {
    function session(overrides: Partial<LastDeploymentSession> = {}): LastDeploymentSession {
      return {
        profilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        backupPath: 'C:\\Profiles\\Public\\modsettings.lsx.123.bak',
        exportedModCount: 3,
        loadOrderName: 'Campaign',
        loadOrderSignature: 'mod-a\nmod-b\nmod-c',
        deployedAt: 1718800000000,
        ...overrides,
      }
    }

    assert.equal(canRestoreLastDeployedOrder(session(), 'C:\\Orders', 'mod-a\nmod-b\nmod-c'), true)

    assert.equal(
      canRestoreLastDeployedOrder(session({ loadOrderName: '' }), 'C:\\Orders', 'mod-a\nmod-b\nmod-c'),
      false,
    )

    assert.equal(
      canRestoreLastDeployedOrder(
        session({ loadOrderSignature: undefined }),
        'C:\\Orders',
        'mod-a\nmod-b\nmod-c',
      ),
      false,
    )

    assert.equal(canRestoreLastDeployedOrder(session(), '', 'mod-a\nmod-b\nmod-c'), false)

    assert.equal(canRestoreLastDeployedOrder(session(), 'C:\\Orders', ''), false)

    assert.equal(canRestoreLastDeployedOrder(session(), 'C:\\Orders', 'mod-a\nmod-b\nother'), false)

    assert.equal(canRestoreLastDeployedOrder(null, 'C:\\Orders', 'mod-a\nmod-b\nmod-c'), false)
  })
})
