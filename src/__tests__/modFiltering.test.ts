import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  buildFilteredModSections,
  hasFilterToken,
  toggleFilterToken,
} from '../lib/modFiltering'
import type { ModData } from '../types'

describe('modFiltering', () => {
  function mod(overrides: Partial<ModData> = {}): ModData {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      author: 'Author',
      description: '',
      version: '1',
      folder: 'ExampleFolder',
      fileName: 'Example.pak',
      modType: 'Module',
      dependencies: [],
      isActive: true,
      isForceLoaded: false,
      ...overrides,
    }
  }

  test('case 1', () => {
    const sections = buildFilteredModSections({
      mods: [
        mod({ uuid: 'normal', name: 'Alpha', author: 'One' }),
        mod({ uuid: 'override', name: 'Beta', modType: 'File Override' }),
        mod({ uuid: 'scripts', name: 'Gamma', osirisModStatus: 'SCRIPTS' }),
      ],
      filter: '@scripts true alpha',
      showFileNames: false,
      sortable: false,
      sortKey: null,
      sortDir: 'asc',
    })

    assert.deepEqual(
      sections.filteredNormal.map((item) => item.uuid),
      [],
    )
    assert.deepEqual(
      sections.filteredOverrides.map((item) => item.uuid),
      [],
    )
    assert.equal(sections.hiddenCount, 3)
  })

  test('case 2', () => {
    const sections = buildFilteredModSections({
      mods: [
        mod({ uuid: 'normal', name: 'Alpha', author: 'One' }),
        mod({ uuid: 'override', name: 'Beta', modType: 'File Override' }),
        mod({ uuid: 'scripts', name: 'Gamma', osirisModStatus: 'SCRIPTS' }),
      ],
      filter: '@scripts true',
      showFileNames: false,
      sortable: false,
      sortKey: 'name',
      sortDir: 'desc',
    })

    assert.deepEqual(
      sections.filteredNormal.map((item) => item.uuid),
      ['scripts'],
    )
    assert.deepEqual(
      sections.filteredOverrides.map((item) => item.uuid),
      [],
    )
    assert.equal(sections.hiddenCount, 2)
  })

  test('case 3', () => {
    assert.equal(hasFilterToken('@scripts true foo', '@scripts'), true)
    assert.equal(toggleFilterToken('@scripts true foo', '@scripts'), 'foo')
    assert.equal(toggleFilterToken('foo', '@scripts true'), 'foo @scripts true')
  })
})
