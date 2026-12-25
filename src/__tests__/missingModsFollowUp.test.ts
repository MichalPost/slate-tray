import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { summarizeMissingModsFollowUp } from '../lib/missingModsFollowUp'
import type { MissingModInfo, ModData } from '../types'

describe('missingModsFollowUp', () => {
  function missing(uuid: string): MissingModInfo {
    return {
      uuid,
      name: uuid,
    }
  }

  function inactive(uuid: string, modType = 'Module'): Pick<ModData, 'uuid' | 'modType'> {
    return {
      uuid,
      modType,
    }
  }

  test('case 1', () => {
    const result = summarizeMissingModsFollowUp({
      missingMods: [missing(' library '), missing('missing-runtime'), missing('LIBRARY')],
      inactiveMods: [inactive('library')],
    })

    assert.deepEqual(result, {
      autoResolvableCount: 1,
      manualResolutionCount: 1,
      hasAutoResolvableIssues: true,
    })
  })

  test('case 2', () => {
    const result = summarizeMissingModsFollowUp({
      missingMods: [missing('builtin-dep'), missing('adventure-dep')],
      inactiveMods: [inactive('builtin-dep', 'Builtin'), inactive('adventure-dep', 'Adventure')],
    })

    assert.deepEqual(result, {
      autoResolvableCount: 0,
      manualResolutionCount: 2,
      hasAutoResolvableIssues: false,
    })
  })
})
