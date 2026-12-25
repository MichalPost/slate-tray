import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildZipExportPreflight, buildZipExportSelection } from '../lib/zipExport'
import type { ModData } from '../types'

describe('zipExport', () => {
  function mod(overrides: Partial<ModData> = {}): ModData {
    return {
      uuid: '00000000-0000-0000-0000-000000000000',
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
    const active = mod({
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Active',
      fileName: 'Active.pak',
    })
    const adventure = mod({
      uuid: '22222222-2222-2222-2222-222222222222',
      name: 'Adventure',
      fileName: 'Adventure.pak',
      modType: 'Adventure',
    })
    const forceLoaded = mod({
      uuid: '33333333-3333-3333-3333-333333333333',
      name: 'Force',
      fileName: 'Force.pak',
      isForceLoaded: true,
      isActive: false,
    })
    const merged = mod({
      uuid: '44444444-4444-4444-4444-444444444444',
      name: 'Merged Force',
      fileName: 'Merged.pak',
      isForceLoaded: true,
      isActive: false,
    })
    const builtin = mod({
      uuid: '55555555-5555-5555-5555-555555555555',
      name: 'Builtin',
      modType: 'Builtin',
      isForceLoaded: true,
    })

    const selection = buildZipExportSelection({
      activeMods: [active],
      adventureMods: [adventure],
      selectedAdventureModUuid: adventure.uuid,
      allMods: [active, adventure, forceLoaded, merged, builtin],
      orderName: 'Archive Order',
    })

    assert.deepEqual(
      selection.mods.map((item) => item.name),
      ['Adventure', 'Active', 'Force'],
    )
    assert.equal(selection.loadOrder.name, 'Archive Order')
    assert.deepEqual(
      selection.loadOrder.order.map((item) => item.fileName),
      ['Adventure.pak', 'Active.pak', 'Force.pak'],
    )
  })

  test('case 2', () => {
    const activeForce = mod({
      uuid: '66666666-6666-6666-6666-666666666666',
      name: 'Already Active Force',
      fileName: 'AlreadyActiveForce.pak',
      isForceLoaded: true,
    })

    const selection = buildZipExportSelection({
      activeMods: [activeForce],
      adventureMods: [],
      selectedAdventureModUuid: null,
      allMods: [activeForce],
      orderName: 'No Duplicates',
    })

    assert.deepEqual(
      selection.mods.map((item) => item.uuid),
      [activeForce.uuid],
    )
  })

  test('case 3', () => {
    const active = mod({
      uuid: '77777777-7777-7777-7777-777777777777',
      name: 'Active',
      fileName: 'Active.pak',
    })
    const fileOverride = mod({
      uuid: '88888888-8888-8888-8888-888888888888',
      name: 'Override By Type',
      fileName: 'OverrideByType.pak',
      modType: 'File Override',
      isForceLoaded: false,
      isActive: false,
    })

    const selection = buildZipExportSelection({
      activeMods: [active],
      adventureMods: [],
      selectedAdventureModUuid: null,
      allMods: [active, fileOverride],
      orderName: 'Typed Override',
    })

    assert.deepEqual(
      selection.mods.map((item) => item.name),
      ['Active'],
    )
  })

  test('case 4', () => {
    const projectMod = mod({
      uuid: '99999999-9999-9999-9999-999999999999',
      name: 'Project Mod',
      isEditorMod: true,
      fileName: '',
      folder: '',
    })

    const selection = buildZipExportSelection({
      activeMods: [projectMod],
      adventureMods: [],
      selectedAdventureModUuid: null,
      allMods: [projectMod],
      orderName: 'Project Export',
    })

    const preflight = buildZipExportPreflight({
      selection,
      gameDataPath: '',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.projectModCount, 1)
    assert.equal(preflight.invalidEntries.length, 1)
    assert.deepEqual(preflight.invalidEntries[0].reasons, [
      '导出项目模组需要先配置游戏 Data 目录',
      '项目模组缺少 Folder，无法构建临时 pak',
    ])
  })

  test('case 5', () => {
    const archiveMod = mod({
      uuid: 'aaaaaaaa-9999-9999-9999-999999999999',
      name: 'Broken Archive',
      fileName: '   ',
      isEditorMod: false,
    })

    const selection = buildZipExportSelection({
      activeMods: [archiveMod],
      adventureMods: [],
      selectedAdventureModUuid: null,
      allMods: [archiveMod],
      orderName: 'Broken Archive Export',
    })

    const preflight = buildZipExportPreflight({
      selection,
      gameDataPath: 'D:\\BG3\\Data',
    })

    assert.equal(preflight.canExport, false)
    assert.deepEqual(preflight.invalidEntries[0].reasons, ['模组文件名为空，无法写入压缩包'])
  })
})
