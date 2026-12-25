import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  buildImportPostflight,
  decideImportPostflightState,
  removeMissingModsFromImportedOrder,
  summarizeImportHealthFollowUp,
} from '../lib/importPostflight'
import type { LoadOrder, ModData, SkippedModInfo } from '../types'

describe('importPostflight', () => {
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

  function loadOrder(order: LoadOrder['order']): LoadOrder {
    return {
      name: 'Imported',
      order,
      isModSettings: false,
    }
  }

  test('case 1', () => {
    const result = buildImportPostflight({
      importedOrder: loadOrder([
        { uuid: 'main', name: 'Main' },
        { uuid: 'missing', name: 'Missing' },
      ]),
      activeMods: [mod({ uuid: 'main', name: 'Main', dependencies: ['helper', 'missing-runtime'] })],
      inactiveMods: [
        mod({
          uuid: 'helper',
          name: 'Helper',
          isActive: false,
          fileName: 'Helper.pak',
          folder: 'Helper',
        }),
      ],
      adventureMods: [],
      selectedAdventureModUuid: null,
      skippedMods: [],
    })

    assert.equal(result.shouldOpenMissingMods, true)
    assert.equal(result.shouldOpenModHealth, true)
    assert.equal(result.primaryAction, 'open-missing-mods')
    assert.equal(result.missingMods.length, 1)
    assert.equal(result.healthSummary.inactiveDependencies.length, 1)
    assert.equal(result.actions.length, 2)
    assert.deepEqual(
      result.actions.map((item) => item.key),
      ['open-missing-mods', 'open-mod-health'],
    )
    assert.equal(result.actions[0].detail.includes('不是“未启用依赖”'), true)
    assert.equal(result.actions[0].detail.includes('一键移除阻断项'), true)
    assert.equal(result.actions[1].autoFixableCount, 1)
    assert.equal(result.actions[1].manualReviewCount, 0)
    assert.equal(result.actions[1].detail.includes('1 项可直接自动修复'), true)
    assert.equal(result.issueCount, 2)
    assert.equal(result.summaryText.includes('1 个缺失模组'), true)
    assert.equal(result.summaryText.includes('1 个未启用依赖'), true)
  })

  test('case 2', () => {
    const result = buildImportPostflight({
      importedOrder: loadOrder([
        { uuid: 'cycle-a', name: 'Cycle A' },
        { uuid: 'cycle-b', name: 'Cycle B' },
      ]),
      activeMods: [
        mod({
          uuid: 'cycle-a',
          name: 'Cycle A',
          fileName: 'CycleA.pak',
          folder: 'CycleA',
          dependencies: ['cycle-b'],
        }),
        mod({
          uuid: 'cycle-b',
          name: 'Cycle B',
          fileName: 'CycleB.pak',
          folder: 'CycleB',
          dependencies: ['cycle-a'],
        }),
        mod({
          uuid: 'duplicate-uuid',
          name: 'Duplicate A',
          fileName: 'Shared.pak',
          folder: 'DuplicateA',
        }),
      ],
      inactiveMods: [
        mod({
          uuid: 'duplicate-uuid',
          name: 'Duplicate B',
          isActive: false,
          fileName: 'Shared.pak',
          folder: 'OtherFolder',
        }),
      ],
      adventureMods: [],
      selectedAdventureModUuid: null,
      skippedMods: [],
    })

    assert.equal(result.shouldOpenModHealth, true)
    assert.equal(result.primaryAction, 'open-mod-health')
    assert.equal(result.healthSummary.circularDependencies.length, 1)
    assert.equal(result.healthSummary.duplicateUuids.length, 1)
    assert.equal(result.healthSummary.duplicateFiles.length, 1)
    assert.equal(result.healthSummary.dependencyOrderWarnings.length, 1)
    assert.equal(result.actions.length, 1)
    assert.equal(result.actions[0].key, 'open-mod-health')
    assert.equal(result.actions[0].count, 4)
    assert.equal(result.actions[0].autoFixableCount, 1)
    assert.equal(result.actions[0].manualReviewCount, 3)
    assert.equal(result.actions[0].detail.includes('3 项需要在健康检查中手动确认'), true)
    assert.equal(result.actions[0].detail.includes('1 项可直接自动修复'), true)
    assert.equal(result.summaryText.includes('1 个顺序问题'), true)
    assert.equal(result.summaryText.includes('1 组循环依赖'), true)
    assert.equal(result.summaryText.includes('1 组重复 UUID'), true)
    assert.equal(result.summaryText.includes('1 组重复文件'), true)
  })

  test('case 3', () => {
    const result = buildImportPostflight({
      importedOrder: null,
      activeMods: [mod({ uuid: 'main', name: 'Main' })],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
      skippedMods: [
        { fileName: 'Broken.pak', reason: 'Invalid meta.lsx' },
      ] satisfies SkippedModInfo[],
    })

    assert.equal(result.shouldOpenMissingMods, false)
    assert.equal(result.shouldOpenModHealth, false)
    assert.equal(result.shouldOpenSkippedMods, true)
    assert.equal(result.primaryAction, 'open-skipped-mods')
    assert.equal(result.actions.length, 1)
    assert.equal(result.actions[0].key, 'open-skipped-mods')
    assert.equal(result.summaryText.includes('1 个模组文件未加载'), true)
  })

  test('case 4', () => {
    const result = buildImportPostflight({
      importedOrder: loadOrder([
        { uuid: 'folder-a', name: 'Folder A' },
        { uuid: 'compat-risk', name: 'Compat Risk' },
      ]),
      activeMods: [
        mod({ uuid: 'folder-a', name: 'Folder A', folder: 'SharedFolder', fileName: 'A.pak' }),
        mod({
          uuid: 'invalid-folder',
          name: 'Invalid Folder',
          folder: 'Nested\\Folder',
          fileName: 'Invalid.pak',
        }),
        mod({
          uuid: 'compat-risk',
          name: 'Compat Risk',
          osirisModStatus: 'MODFIXER',
          version: '   ',
        }),
      ],
      inactiveMods: [
        mod({
          uuid: 'folder-b',
          name: 'Folder B',
          isActive: false,
          folder: ' sharedfolder ',
          fileName: 'B.pak',
        }),
      ],
      adventureMods: [],
      selectedAdventureModUuid: null,
      skippedMods: [],
    })

    assert.equal(result.shouldOpenModHealth, true)
    assert.equal(result.primaryAction, 'open-mod-health')
    assert.equal(result.actions.length, 1)
    assert.equal(result.actions[0].key, 'open-mod-health')
    assert.equal(result.actions[0].count, 4)
    assert.equal(result.actions[0].autoFixableCount, 0)
    assert.equal(result.actions[0].manualReviewCount, 4)
    assert.equal(result.summaryText.includes('1 组重复 Folder'), true)
    assert.equal(result.summaryText.includes('1 个非法 Folder'), true)
    assert.equal(result.summaryText.includes('2 个兼容风险'), true)
  })

  test('case 5', () => {
    const summary = summarizeImportHealthFollowUp({
      inactiveDependencies: [
        { dependent: mod({ uuid: 'main' }), missingDependencyUuids: ['helper'] },
      ],
      dependencyOrderWarnings: [
        {
          mod: mod({ uuid: 'late-mod', name: 'Late Mod' }),
          dependency: mod({ uuid: 'early-dep', name: 'Early Dep' }),
          dependencyIndex: 0,
          modIndex: 1,
        },
      ],
      circularDependencies: [[mod({ uuid: 'cycle-a' }), mod({ uuid: 'cycle-b' })]],
      duplicateUuids: [
        { uuid: 'dup', mods: [mod({ uuid: 'dup' }), mod({ uuid: 'dup', fileName: 'Other.pak' })] },
      ],
      duplicateFiles: [],
      duplicateFolders: [],
      invalidFolders: [mod({ uuid: 'invalid', folder: 'Nested\\Folder' })],
      compatibilityRisks: [
        {
          mod: mod({ uuid: 'risk', osirisModStatus: 'MODFIXER', version: '   ' }),
          reasons: ['缺少版本号'],
        },
      ],
    })

    assert.deepEqual(summary, {
      autoFixableCount: 2,
      manualReviewCount: 4,
      hasAutoFixableIssues: true,
    })
  })

  test('case 6', () => {
    const imported = loadOrder([
      { uuid: 'main', name: 'Main' },
      { uuid: 'missing-a', name: 'Missing A' },
      { uuid: 'missing-b', name: 'Missing B' },
    ])

    const trimmed = removeMissingModsFromImportedOrder(imported, [
      { uuid: ' missing-a ', name: 'Missing A' },
      { uuid: 'MISSING-B', name: 'Missing B' },
    ])

    assert(trimmed)
    assert.deepEqual(
      trimmed.order.map((entry) => entry.uuid),
      ['main'],
    )
  })

  test('case 7', () => {
    const imported = loadOrder([{ uuid: 'main', name: 'Main' }])

    assert.equal(removeMissingModsFromImportedOrder(imported, []).order.length, 1)
    assert.equal(
      removeMissingModsFromImportedOrder(null, [{ uuid: 'missing', name: 'Missing' }]),
      null,
    )
  })

  test('case 8', () => {
    const problematic = buildImportPostflight({
      importedOrder: loadOrder([
        { uuid: 'main', name: 'Main' },
        { uuid: 'missing', name: 'Missing' },
      ]),
      activeMods: [mod({ uuid: 'main', name: 'Main' })],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
      skippedMods: [],
    })

    assert.deepEqual(decideImportPostflightState(problematic), {
      nextMissingMods: [{ uuid: 'missing', name: 'Missing' }],
      shouldClearMissingMods: false,
      shouldRetainImportedOrder: true,
    })
  })

  test('case 9', () => {
    const resolved = buildImportPostflight({
      importedOrder: loadOrder([{ uuid: 'main', name: 'Main' }]),
      activeMods: [mod({ uuid: 'main', name: 'Main' })],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
      skippedMods: [],
    })

    assert.deepEqual(decideImportPostflightState(resolved), {
      nextMissingMods: [],
      shouldClearMissingMods: true,
      shouldRetainImportedOrder: false,
    })
    assert.equal(resolved.primaryAction, null)
  })
})
