import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  buildModHealthActionItems,
  buildModHealthSummary,
  sortModsByDependencies,
  buildDependencyAutoFixPlan,
} from '../lib/modHealth'
import type { ModData } from '../types'

describe('modHealth', () => {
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

  test('case 1', () => {
    const summary = buildModHealthSummary({
      activeMods: [
        mod({ uuid: 'root', name: 'Root', dependencies: ['missing', 'inactive'] }),
        mod({ uuid: 'uuid-a', name: 'UUID A', fileName: 'Same.pak' }),
      ],
      inactiveMods: [
        mod({ uuid: 'inactive', name: 'Inactive Dependency', isActive: false }),
        mod({ uuid: 'uuid-a', name: 'UUID B', fileName: 'Other.pak', isActive: false }),
        mod({ uuid: 'uuid-c', name: 'File Duplicate', fileName: 'Same.pak', isActive: false }),
      ],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    const actions = buildModHealthActionItems(summary)

    assert.deepEqual(
      actions.map((item) => item.action),
      [
        'installMissingDependencies',
        'removeBlockedMods',
        'selectDuplicateUuid',
        'deleteDuplicateUuid',
        'selectDuplicateFile',
        'deleteDuplicateFile',
        'selectDuplicateFolder',
        'deleteDuplicateFolder',
        'autoFixDependencies',
      ],
    )
  })

  test('case 2', () => {
    const active = mod({
      uuid: 'active',
      name: 'Needs Missing',
      dependencies: ['inactive-dependency', '', '   ', 'adventure-dependency', 'missing-dependency'],
    })
    const inactiveDependency = mod({
      uuid: 'inactive-dependency',
      name: 'Inactive Dependency',
      isActive: false,
    })
    const adventureDependency = mod({
      uuid: 'adventure-dependency',
      name: 'Adventure Dependency',
      modType: 'Adventure',
    })
    const summary = buildModHealthSummary({
      activeMods: [active],
      inactiveMods: [inactiveDependency],
      adventureMods: [adventureDependency],
      selectedAdventureModUuid: adventureDependency.uuid,
    })

    assert.deepEqual(summary.missingDependencies, [
      {
        dependencyUuid: 'missing-dependency',
        sourceModUuid: 'active',
        sourceModName: 'Needs Missing',
      },
    ])
    assert.deepEqual(summary.modsBlockedByMissingDependencies, [
      {
        uuid: 'active',
        name: 'Needs Missing',
        missingDependencyUuids: ['missing-dependency'],
      },
    ])
    assert.deepEqual(summary.inactiveDependencies, [
      {
        dependencyUuid: 'inactive-dependency',
        dependencyName: 'Inactive Dependency',
        sourceModUuid: 'active',
        sourceModName: 'Needs Missing',
      },
    ])
  })

  test('case 3', () => {
    const active = mod({
      uuid: 'active',
      name: 'Needs Different Adventure',
      dependencies: ['adventure-dependency'],
    })
    const selectedAdventure = mod({
      uuid: 'selected-adventure',
      name: 'Selected Adventure',
      modType: 'Adventure',
    })
    const requiredAdventure = mod({
      uuid: 'adventure-dependency',
      name: 'Required Adventure',
      modType: 'Adventure',
    })
    const summary = buildModHealthSummary({
      activeMods: [active],
      inactiveMods: [],
      adventureMods: [selectedAdventure, requiredAdventure],
      selectedAdventureModUuid: selectedAdventure.uuid,
    })

    assert.deepEqual(summary.missingDependencies, [
      {
        dependencyUuid: 'adventure-dependency',
        sourceModUuid: 'active',
        sourceModName: 'Needs Different Adventure',
      },
    ])
    assert.deepEqual(summary.modsBlockedByMissingDependencies, [
      {
        uuid: 'active',
        name: 'Needs Different Adventure',
        missingDependencyUuids: ['adventure-dependency'],
      },
    ])
  })

  test('case 4', () => {
    const modA = mod({ uuid: 'a', name: 'A', dependencies: ['b'] })
    const modB = mod({ uuid: 'b', name: 'B', dependencies: ['a'] })
    const summary = buildModHealthSummary({
      activeMods: [modA, modB],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.equal(summary.circularDependencies.length, 1)
    assert.deepEqual(new Set(summary.circularDependencies[0].modUuids), new Set(['a', 'b']))
  })

  test('case 5', () => {
    const dependent = mod({ uuid: 'dependent', name: 'Dependent', dependencies: ['dependency'] })
    const dependency = mod({ uuid: 'dependency', name: 'Dependency' })
    const summary = buildModHealthSummary({
      activeMods: [dependent, dependency],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.deepEqual(summary.dependencyOrderWarnings, [
      {
        modUuid: 'dependent',
        modName: 'Dependent',
        dependencyUuid: 'dependency',
        dependencyName: 'Dependency',
      },
    ])
  })

  test('case 6', () => {
    const ordered = mod({
      uuid: 'ordered',
      name: 'Ordered',
      dependencies: [' dependency ', 'DEPENDENCY', 'dependency'],
    })
    const missing = mod({
      uuid: 'missing-consumer',
      name: 'Missing Consumer',
      dependencies: ['missing', ' MISSING '],
    })
    const inactiveConsumer = mod({
      uuid: 'inactive-consumer',
      name: 'Inactive Consumer',
      dependencies: ['inactive', ' INACTIVE '],
    })
    const dependency = mod({ uuid: 'dependency', name: 'Dependency' })
    const inactiveDependency = mod({ uuid: 'inactive', name: 'Inactive', isActive: false })
    const summary = buildModHealthSummary({
      activeMods: [ordered, missing, inactiveConsumer, dependency],
      inactiveMods: [inactiveDependency],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.deepEqual(summary.missingDependencies, [
      {
        dependencyUuid: 'missing',
        sourceModUuid: 'missing-consumer',
        sourceModName: 'Missing Consumer',
      },
    ])
    assert.deepEqual(summary.inactiveDependencies, [
      {
        dependencyUuid: 'inactive',
        dependencyName: 'Inactive',
        sourceModUuid: 'inactive-consumer',
        sourceModName: 'Inactive Consumer',
      },
    ])
    assert.deepEqual(summary.dependencyOrderWarnings, [
      {
        modUuid: 'ordered',
        modName: 'Ordered',
        dependencyUuid: 'dependency',
        dependencyName: 'Dependency',
      },
    ])
  })

  test('case 7', () => {
    const first = mod({ uuid: 'first', name: ' Same Name ' })
    const second = mod({ uuid: 'second', name: 'same name', isActive: false })
    const se = mod({ uuid: 'se', name: 'Needs SE', osirisModStatus: 'SCRIPTS' })
    const override = mod({ uuid: 'override', name: 'Override', isForceLoaded: true })
    const summary = buildModHealthSummary({
      activeMods: [first, se, override],
      inactiveMods: [second],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.equal(summary.duplicateNames.length, 1)
    assert.deepEqual(
      summary.duplicateNames[0].mods.map((item) => item.uuid),
      ['first', 'second'],
    )
    assert.deepEqual(
      summary.modsRequiringScriptExtender.map((item) => item.uuid),
      ['se'],
    )
    assert.deepEqual(summary.compatibilityRisks, [
      {
        uuid: 'se',
        name: 'Needs SE',
        reason: 'extender-unbound',
      },
    ])
    assert.deepEqual(
      summary.forceLoadedActive.map((item) => item.uuid),
      ['override'],
    )
  })

  test('case 8', () => {
    const extenderNoVersion = mod({
      uuid: 'se-no-version',
      name: 'SE No Version',
      osirisModStatus: 'MODFIXER',
      version: '   ',
    })
    const boundNoVersion = mod({
      uuid: 'bound-no-version',
      name: 'Bound No Version',
      nexusModId: 42,
      version: '',
    })
    const summary = buildModHealthSummary({
      activeMods: [extenderNoVersion, boundNoVersion],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.deepEqual(summary.compatibilityRisks, [
      {
        uuid: 'se-no-version',
        name: 'SE No Version',
        reason: 'extender-unbound',
      },
      {
        uuid: 'se-no-version',
        name: 'SE No Version',
        reason: 'extender-missing-version',
      },
      {
        uuid: 'bound-no-version',
        name: 'Bound No Version',
        reason: 'source-bound-missing-version',
      },
    ])
  })

  test('case 9', () => {
    const first = mod({ uuid: 'duplicate-uuid', name: 'First UUID' })
    const second = mod({
      uuid: 'duplicate-uuid',
      name: 'Second UUID',
      isActive: false,
      fileName: 'Second.pak',
    })
    const summary = buildModHealthSummary({
      activeMods: [first],
      inactiveMods: [second],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.equal(summary.duplicateUuids.length, 1)
    assert.deepEqual(
      summary.duplicateUuids[0].mods.map((item) => item.name),
      ['First UUID', 'Second UUID'],
    )
  })

  test('case 10', () => {
    const first = mod({
      uuid: 'file-a',
      name: 'First File',
      fileName: 'Shared.pak',
      folder: 'FolderA',
    })
    const second = mod({
      uuid: 'file-b',
      name: 'Second File',
      isActive: false,
      fileName: 'Shared.pak',
      folder: 'FolderB',
    })
    const summary = buildModHealthSummary({
      activeMods: [first],
      inactiveMods: [second],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.equal(summary.duplicateFiles.length, 1)
    assert.deepEqual(
      summary.duplicateFiles[0].mods.map((item) => item.folder),
      ['FolderA', 'FolderB'],
    )
  })

  test('case 11', () => {
    const first = mod({
      uuid: 'folder-a',
      name: 'First Folder',
      folder: 'SharedFolder',
      fileName: 'A.pak',
    })
    const second = mod({
      uuid: 'folder-b',
      name: 'Second Folder',
      isActive: false,
      folder: ' sharedfolder ',
      fileName: 'B.pak',
    })
    const invalid = mod({
      uuid: 'folder-c',
      name: 'Invalid Folder',
      folder: 'Nested\\Folder',
      fileName: 'C.pak',
    })
    const summary = buildModHealthSummary({
      activeMods: [first, invalid],
      inactiveMods: [second],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.equal(summary.duplicateFolders.length, 1)
    assert.deepEqual(
      summary.duplicateFolders[0].mods.map((item) => item.uuid),
      ['folder-a', 'folder-b'],
    )
    assert.deepEqual(summary.invalidFolders, [
      {
        uuid: 'folder-c',
        name: 'Invalid Folder',
        folder: 'Nested\\Folder',
      },
    ])
  })

  test('case 12', () => {
    const typedOverride = mod({
      uuid: 'typed-override',
      name: 'Typed Override',
      modType: 'File Override',
      isForceLoaded: false,
    })
    const summary = buildModHealthSummary({
      activeMods: [typedOverride],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.deepEqual(
      summary.forceLoadedActive.map((item) => item.uuid),
      ['typed-override'],
    )
  })

  test('case 13', () => {
    const consumer = mod({ uuid: 'consumer', name: 'Consumer', dependencies: ['library'] })
    const unrelated = mod({ uuid: 'unrelated', name: 'Unrelated' })
    const library = mod({ uuid: 'library', name: 'Library' })
    const result = sortModsByDependencies([consumer, unrelated, library])

    assert.deepEqual(
      result.sortedMods.map((item) => item.uuid),
      ['library', 'consumer', 'unrelated'],
    )
    assert.equal(result.movedCount, 3)
    assert.deepEqual(result.unresolvedCycleUuids, [])
  })

  test('case 14', () => {
    const modA = mod({ uuid: 'a', name: 'A', dependencies: ['b'] })
    const modB = mod({ uuid: 'b', name: 'B', dependencies: ['a'] })
    const result = sortModsByDependencies([modA, modB])

    assert.deepEqual(new Set(result.sortedMods.map((item) => item.uuid)), new Set(['a', 'b']))
    assert.deepEqual(new Set(result.unresolvedCycleUuids), new Set(['a', 'b']))
  })

  test('case 15', () => {
    const consumer = mod({ uuid: 'consumer', name: 'Consumer', dependencies: ['library'] })
    const library = mod({ uuid: 'library', name: 'Library', isActive: false })
    const result = buildDependencyAutoFixPlan({
      activeMods: [consumer],
      inactiveMods: [library],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.deepEqual(
      result.modsToActivate.map((item) => item.uuid),
      ['library'],
    )
    assert.deepEqual(
      result.sortedActiveMods.map((item) => item.uuid),
      ['library', 'consumer'],
    )
    assert.equal(result.missingDependencyCount, 0)
    assert.equal(result.inactiveDependencyCount, 1)
    assert.deepEqual(result.unresolvedCycleUuids, [])
  })

  test('case 16', () => {
    const consumer = mod({ uuid: 'consumer', name: 'Consumer', dependencies: ['library'] })
    const library = mod({
      uuid: 'library',
      name: 'Library',
      dependencies: ['patch'],
      isActive: false,
    })
    const patch = mod({ uuid: 'patch', name: 'Patch', isActive: false })
    const result = buildDependencyAutoFixPlan({
      activeMods: [consumer],
      inactiveMods: [library, patch],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.deepEqual(
      result.modsToActivate.map((item) => item.uuid),
      ['library', 'patch'],
    )
    assert.deepEqual(
      result.sortedActiveMods.map((item) => item.uuid),
      ['patch', 'library', 'consumer'],
    )
    assert.equal(result.missingDependencyCount, 0)
    assert.equal(result.inactiveDependencyCount, 2)
  })

  test('case 17', () => {
    const consumer = mod({ uuid: 'consumer', name: 'Consumer', dependencies: ['missing'] })
    const result = buildDependencyAutoFixPlan({
      activeMods: [consumer],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
    })

    assert.equal(result.modsToActivate.length, 0)
    assert.equal(result.missingDependencyCount, 1)
    assert.deepEqual(
      result.sortedActiveMods.map((item) => item.uuid),
      ['consumer'],
    )
  })
})
