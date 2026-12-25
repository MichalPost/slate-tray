import assert from 'node:assert/strict'
import { describe, test } from 'bun:test'
import { buildFilteredModSections } from '../lib/modFiltering'
import { hasNewerVersion } from '../lib/updateAudit'
import type { ModData } from '../types'

function makeMod(overrides: Partial<ModData>): ModData {
  return {
    uuid: '11111111-1111-1111-1111-111111111111',
    name: '5eSpells',
    author: 'Celes',
    description: '',
    version: '36028797018963968',
    folder: '5eSpells',
    fileName: '5eSpells.pak',
    modType: 'Add-on',
    dependencies: [],
    isActive: true,
    isForceLoaded: false,
    ...overrides,
  }
}

describe('fuzzyAndSemver', () => {
  test('Fuse.js typo-tolerant fuzzy search finds mod when exact substring misses', () => {
    const mods = [
      makeMod({ uuid: 'u1', name: 'ImprovedUI Assets', folder: 'ImprovedUIAssets' }),
      makeMod({ uuid: 'u2', name: '5eSpells', folder: '5eSpells' }),
    ]
    const res = buildFilteredModSections({
      mods,
      filter: 'ImprovdUI',
      sortKey: null,
      sortDir: 'asc',
    })
    assert.equal(res.isFuzzyFallback, true)
    assert.deepEqual(res.filteredNormal.map((m) => m.uuid), ['u1'])
  })

  test('SemVer + Version64 avoids false update flag when 36028797018963968 (1.0.0.0) equals 1.0.0', () => {
    assert.equal(
      hasNewerVersion({
        uuid: 'u1',
        name: '5eSpells',
        source: 'Nexus',
        status: 'reachable',
        currentVersion: '36028797018963968',
        latestVersion: '1.0.0',
      }),
      false,
    )

    assert.equal(
      hasNewerVersion({
        uuid: 'u1',
        name: '5eSpells',
        source: 'Nexus',
        status: 'reachable',
        currentVersion: '36028797018963968',
        latestVersion: '1.2.0',
      }),
      true,
    )
  })
})
