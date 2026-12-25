import assert from 'node:assert/strict'
import { summarizeMissingModsFollowUp } from '../src/lib/missingModsFollowUp'
import type { MissingModInfo, ModData } from '../src/types'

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

{
  const result = summarizeMissingModsFollowUp({
    missingMods: [missing(' library '), missing('missing-runtime'), missing('LIBRARY')],
    inactiveMods: [inactive('library')],
  })

  assert.deepEqual(result, {
    autoResolvableCount: 1,
    manualResolutionCount: 1,
    hasAutoResolvableIssues: true,
  })
}

{
  const result = summarizeMissingModsFollowUp({
    missingMods: [missing('builtin-dep'), missing('adventure-dep')],
    inactiveMods: [inactive('builtin-dep', 'Builtin'), inactive('adventure-dep', 'Adventure')],
  })

  assert.deepEqual(result, {
    autoResolvableCount: 0,
    manualResolutionCount: 2,
    hasAutoResolvableIssues: false,
  })
}
