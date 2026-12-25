import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import type { UpdateCheckResult } from '../api/tauri-api'
import {
  buildSourceTemplate,
  buildUpdateAuditSummary,
  describeSource,
  filterModsByUpdateState,
  hasCompatibilityRisk,
  hasNewerVersion,
  isVersionMissing,
} from '../lib/updateAudit'
import type { ModData } from '../types'

describe('updateAudit', () => {
  function mod(overrides: Partial<ModData> = {}): ModData {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      author: 'Author',
      description: '',
      version: '1.0.0',
      folder: 'Example',
      fileName: 'Example.pak',
      modType: 'Module',
      dependencies: [],
      isActive: true,
      isForceLoaded: false,
      ...overrides,
    }
  }

  function result(overrides: Partial<UpdateCheckResult> = {}): UpdateCheckResult {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      source: 'Nexus',
      status: 'reachable',
      currentVersion: '1.0.0',
      latestVersion: '1.0.0',
      ...overrides,
    }
  }

  test('case 1', () => {
    const unbound = mod({ uuid: 'unbound', name: 'Unbound' })
    const update = mod({ uuid: 'update', name: 'Has Update', nexusModId: 123 })
    const failed = mod({ uuid: 'failed', name: 'Failed', workshopId: '456', version: '' })
    const checked = mod({ uuid: 'checked', name: 'Checked', nexusModId: 789 })

    const results = [
      result({ uuid: 'update', latestVersion: '2.0.0' }),
      result({ uuid: 'failed', status: 'error', message: 'timeout' }),
      result({ uuid: 'checked', latestVersion: '1.0.0' }),
    ]

    const summary = buildUpdateAuditSummary([unbound, update, failed, checked], results)

    assert.deepEqual(summary, {
      total: 4,
      bound: 3,
      unbound: 1,
      missingVersion: 1,
      compatibilityRisk: 2,
      hasUpdate: 1,
      checkFailed: 1,
      checkedOk: 1,
    })
  })

  test('case 2', () => {
    const mods = [
      mod({ uuid: 'unbound', name: 'Unbound' }),
      mod({ uuid: 'update', name: 'Has Update', nexusModId: 123 }),
      mod({ uuid: 'failed', name: 'Failed', workshopId: '456' }),
      mod({ uuid: 'checked', name: 'Checked', nexusModId: 789 }),
    ]
    const results = [
      result({ uuid: 'update', latestVersion: '2.0.0' }),
      result({ uuid: 'failed', status: 'error', message: 'timeout' }),
      result({ uuid: 'checked', latestVersion: '1.0.0' }),
    ]

    assert.deepEqual(
      filterModsByUpdateState(mods, results, 'unbound').map((item) => item.uuid),
      ['unbound'],
    )
    assert.deepEqual(
      filterModsByUpdateState(mods, results, 'bound').map((item) => item.uuid),
      ['update', 'failed', 'checked'],
    )
    assert.deepEqual(
      filterModsByUpdateState(mods, results, 'has-update').map((item) => item.uuid),
      ['update'],
    )
    assert.deepEqual(
      filterModsByUpdateState(mods, results, 'check-failed').map((item) => item.uuid),
      ['failed'],
    )
    assert.deepEqual(
      filterModsByUpdateState(mods, results, 'checked-ok').map((item) => item.uuid),
      ['checked'],
    )
  })

  test('case 3', () => {
    const mods = [
      mod({ uuid: 'unbound', name: 'Unbound', version: '1.0.0' }),
      mod({ uuid: 'missing-version', name: 'Missing Version', nexusModId: 123, version: '' }),
      mod({ uuid: 'healthy', name: 'Healthy', nexusModId: 456, version: '2.0.0' }),
    ]

    assert.deepEqual(
      filterModsByUpdateState(mods, [], 'missing-version').map((item) => item.uuid),
      ['missing-version'],
    )
    assert.deepEqual(
      filterModsByUpdateState(mods, [], 'compatibility-risk').map((item) => item.uuid),
      ['unbound', 'missing-version'],
    )
  })

  test('case 4', () => {
    const mods = [
      mod({ uuid: 'one', name: 'One', nexusModId: 123 }),
      mod({ uuid: 'two', name: 'Two', workshopId: '456' }),
      mod({ uuid: 'three', name: 'Three' }),
    ]
    const template = buildSourceTemplate(mods)

    assert.ok(template.includes('name\tuuid\tnexus_mod_id\tsteam_workshop_id\tcurrent_source'))
    assert.ok(template.includes('One\tone\t123\t\tNexus 123'))
    assert.ok(template.includes('Two\ttwo\t\t456\tSteam 456'))
    assert.ok(template.includes('Three\tthree\t\t\t未绑定来源'))
  })

  test('case 5', () => {
    assert.equal(describeSource(mod({ nexusModId: 123 })), 'Nexus 123')
    assert.equal(describeSource(mod({ workshopId: '456' })), 'Steam 456')
    assert.equal(describeSource(mod({ nexusModId: 123, workshopId: '456' })), 'Steam 456 / Nexus 123')
    assert.equal(describeSource(mod({})), '未绑定来源')
    assert.equal(hasNewerVersion(result({ latestVersion: '2.0.0' })), true)
    assert.equal(hasNewerVersion(result({ latestVersion: '1.0.0' })), false)
    assert.equal(isVersionMissing(mod({ version: '' })), true)
    assert.equal(isVersionMissing(mod({ version: '1.0.0' })), false)
    assert.equal(hasCompatibilityRisk(mod({})), true)
    assert.equal(hasCompatibilityRisk(mod({ nexusModId: 123, version: '' })), true)
    assert.equal(hasCompatibilityRisk(mod({ nexusModId: 123, version: '1.0.0' })), false)
  })
})
