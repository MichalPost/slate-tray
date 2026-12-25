import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  shouldClearLastDeploymentSessionAfterProfileRestore,
  shouldKeepLastDeploymentSessionAfterBackupRestore,
} from '../lib/deploymentRecovery'
import type { LastDeploymentSession } from '../types'

describe('deploymentRecovery', () => {
  test('deploymentRecovery core contract', () => {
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

    assert.equal(
      shouldClearLastDeploymentSessionAfterProfileRestore(
        session(),
        'C:\\Profiles\\Public\\modsettings.lsx',
      ),
      true,
    )

    assert.equal(
      shouldClearLastDeploymentSessionAfterProfileRestore(
        session(),
        '  C:\\Profiles\\Public\\modsettings.lsx  ',
      ),
      true,
    )

    assert.equal(
      shouldClearLastDeploymentSessionAfterProfileRestore(
        session(),
        'C:\\Profiles\\Other\\modsettings.lsx',
      ),
      false,
    )

    assert.equal(shouldClearLastDeploymentSessionAfterProfileRestore(session(), ''), false)

    assert.equal(
      shouldClearLastDeploymentSessionAfterProfileRestore(
        session({ profilePath: '' }),
        'C:\\Profiles\\Public\\modsettings.lsx',
      ),
      false,
    )

    assert.equal(
      shouldClearLastDeploymentSessionAfterProfileRestore(
        null,
        'C:\\Profiles\\Public\\modsettings.lsx',
      ),
      false,
    )

    assert.equal(
      shouldKeepLastDeploymentSessionAfterBackupRestore(
        session(),
        'C:\\Profiles\\Public\\modsettings.lsx',
        {
          name: 'Public (modsettings)',
          filePath: 'C:\\Profiles\\Public\\modsettings.lsx',
          isModSettings: true,
          order: [
            { uuid: 'mod-a', name: 'A' },
            { uuid: 'mod-b', name: 'B' },
            { uuid: 'mod-c', name: 'C' },
          ],
        },
      ),
      true,
    )

    assert.equal(
      shouldKeepLastDeploymentSessionAfterBackupRestore(
        session(),
        'C:\\Profiles\\Public\\modsettings.lsx',
        {
          name: 'Public (modsettings)',
          filePath: 'C:\\Profiles\\Public\\modsettings.lsx',
          isModSettings: true,
          order: [
            { uuid: 'mod-a', name: 'A' },
            { uuid: 'mod-x', name: 'X' },
          ],
        },
      ),
      false,
    )

    assert.equal(
      shouldKeepLastDeploymentSessionAfterBackupRestore(
        session(),
        'C:\\Profiles\\Other\\modsettings.lsx',
        {
          name: 'Other (modsettings)',
          filePath: 'C:\\Profiles\\Other\\modsettings.lsx',
          isModSettings: true,
          order: [
            { uuid: 'mod-a', name: 'A' },
            { uuid: 'mod-b', name: 'B' },
            { uuid: 'mod-c', name: 'C' },
          ],
        },
      ),
      false,
    )
  })
})
