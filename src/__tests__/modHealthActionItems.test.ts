import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildModHealthActionItems, type ModHealthSummary } from '../lib/modHealth'

describe('modHealthActionItems', () => {
  function summary(overrides: Partial<ModHealthSummary> = {}): ModHealthSummary {
    return {
      missingDependencies: [],
      modsBlockedByMissingDependencies: [],
      inactiveDependencies: [],
      circularDependencies: [],
      duplicateNames: [],
      duplicateUuids: [],
      duplicateFiles: [],
      duplicateFolders: [],
      invalidFolders: [],
      modsRequiringScriptExtender: [],
      compatibilityRisks: [],
      forceLoadedActive: [],
      dependencyOrderWarnings: [],
      ...overrides,
    }
  }

  test('case 1', () => {
    const items = buildModHealthActionItems(
      summary({
        duplicateUuids: [
          {
            normalizedUuid: 'dup',
            mods: [
              { uuid: 'a', name: 'A', fileName: 'A.pak' },
              { uuid: 'b', name: 'B', fileName: 'B.pak' },
            ],
          },
        ],
        duplicateFiles: [
          {
            normalizedFileName: 'shared.pak',
            mods: [
              { uuid: 'a', name: 'A', fileName: 'Shared.pak', folder: 'A' },
              { uuid: 'b', name: 'B', fileName: 'Shared.pak', folder: 'B' },
            ],
          },
        ],
      }),
    )

    assert.equal(
      items.some((item) => item.action === 'selectDuplicateUuid'),
      true,
    )
    assert.equal(
      items.some((item) => item.action === 'deleteDuplicateUuid'),
      true,
    )
    assert.equal(
      items.some((item) => item.action === 'selectDuplicateFile'),
      true,
    )
    assert.equal(
      items.some((item) => item.action === 'deleteDuplicateFile'),
      true,
    )
  })

  test('case 2', () => {
    const items = buildModHealthActionItems(
      summary({
        duplicateFolders: [
          {
            normalizedFolder: 'shared-folder',
            mods: [
              { uuid: 'a', name: 'A', fileName: 'A.pak', folder: 'Shared-Folder' },
              { uuid: 'b', name: 'B', fileName: 'B.pak', folder: 'shared-folder' },
            ],
          },
        ],
        invalidFolders: [
          {
            uuid: 'c',
            name: 'C',
            folder: 'Nested\\Folder',
          },
        ],
      }),
    )

    assert.equal(
      items.some((item) => item.key === 'duplicate-folder-warning'),
      true,
    )
    assert.equal(
      items.some((item) => item.action === 'selectDuplicateFolder'),
      true,
    )
    assert.equal(
      items.some((item) => item.action === 'deleteDuplicateFolder'),
      true,
    )
    assert.equal(
      items.some((item) => item.key === 'invalid-folder-warning'),
      true,
    )
    assert.equal(
      items.some((item) => item.action === 'selectInvalidFolder'),
      true,
    )
    assert.equal(
      items.some(
        (item) =>
          item.action === 'installMissingDependencies' && item.key === 'invalid-folder-warning',
      ),
      false,
    )
  })

  test('case 3', () => {
    const items = buildModHealthActionItems(
      summary({
        compatibilityRisks: [
          {
            uuid: 'a',
            name: 'Risky',
            reason: 'extender-unbound',
          },
        ],
      }),
    )

    assert.equal(
      items.some((item) => item.key === 'compatibility-risk-warning'),
      true,
    )
    assert.equal(
      items.some((item) => item.action === 'openUpdatesView'),
      true,
    )
  })

  test('case 4', () => {
    const items = buildModHealthActionItems(
      summary({
        missingDependencies: [
          {
            dependencyUuid: 'missing',
            sourceModUuid: 'root',
            sourceModName: 'Root',
          },
        ],
        modsBlockedByMissingDependencies: [
          {
            uuid: 'root',
            name: 'Root',
            missingDependencyUuids: ['missing'],
          },
        ],
      }),
    )

    assert.equal(items[0]?.action, 'installMissingDependencies')
    assert.equal(items[1]?.action, 'removeBlockedMods')
  })

  test('case 5', () => {
    const items = buildModHealthActionItems(
      summary({
        inactiveDependencies: [
          {
            dependencyUuid: 'inactive',
            dependencyName: 'Inactive',
            sourceModUuid: 'root',
            sourceModName: 'Root',
          },
        ],
        dependencyOrderWarnings: [
          {
            modUuid: 'root',
            modName: 'Root',
            dependencyUuid: 'inactive',
            dependencyName: 'Inactive',
          },
        ],
      }),
    )

    assert.deepEqual(
      items.map((item) => item.action),
      ['autoFixDependencies'],
    )
    assert.match(items[0]?.detail ?? '', /重排/)
  })

  test('case 6', () => {
    const items = buildModHealthActionItems(
      summary({
        dependencyOrderWarnings: [
          {
            modUuid: 'root',
            modName: 'Root',
            dependencyUuid: 'dep',
            dependencyName: 'Dependency',
          },
        ],
        circularDependencies: [
          {
            modUuids: ['root', 'dep'],
          },
        ],
        duplicateUuids: [
          {
            normalizedUuid: 'dup',
            mods: [
              { uuid: 'a', name: 'A', fileName: 'A.pak' },
              { uuid: 'b', name: 'B', fileName: 'B.pak' },
            ],
          },
        ],
      }),
    )

    assert.deepEqual(
      items.map((item) => item.action),
      ['selectDuplicateUuid', 'deleteDuplicateUuid', 'fixDependencyOrder'],
    )
    assert.equal(items[2]?.tone, 'warning')
  })
})
