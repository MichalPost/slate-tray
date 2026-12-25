import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildExportPreflight } from '../stores/exportPreflight'
import type { MissingModInfo, ModData } from '../types'

describe('exportPreflight', () => {
  function mod(overrides: Partial<ModData> = {}): ModData {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      author: 'Author',
      description: '',
      version: '123',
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
    const active = mod({ uuid: '11111111-1111-1111-1111-111111111111', name: 'Main' })
    const dependency = mod({
      uuid: '22222222-2222-2222-2222-222222222222',
      name: 'Dependency',
      folder: 'DependencyFolder',
      fileName: 'Dependency.pak',
      isActive: false,
    })

    const preflight = buildExportPreflight({
      activeMods: [active],
      exportMods: [dependency, active],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, true)
    assert.equal(preflight.totalMods, 2)
    assert.deepEqual(
      preflight.autoAddedMods.map((m) => m.name),
      ['Dependency'],
    )
    assert.equal(preflight.backupPath, 'C:\\Profiles\\Public\\modsettings.lsx.<timestamp>.bak')
  })

  test('case 2', () => {
    const missing: MissingModInfo[] = [
      {
        uuid: 'missing-uuid',
        name: 'Missing dependency',
        sources: ['Main A', 'Main B'],
      },
    ]
    const preflight = buildExportPreflight({
      activeMods: [],
      exportMods: [],
      missingMods: missing,
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.deepEqual(preflight.blockers, [
      '导出列表为空，无法生成 modsettings.lsx',
      '有 1 个依赖模组缺失：Missing dependency（被 Main A、Main B 依赖）。请先补齐这些依赖，或移除依赖它们的模组后再导出',
    ])
    assert.equal(preflight.missingMods[0].sources?.join('、'), 'Main A、Main B')
  })

  test('case 3', () => {
    const invalid = mod({ uuid: 'not-a-guid', version: 'not-a-number', publishHandle: 'bad' })
    const preflight = buildExportPreflight({
      activeMods: [invalid],
      exportMods: [invalid],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.invalidEntries.length, 1)
    assert.deepEqual(preflight.invalidEntries[0].reasons, [
      'UUID 无效',
      'Version64 必须是 int64',
      'PublishHandle 必须是 uint64',
    ])
    assert.deepEqual(preflight.blockers, [
      '有 1 个模组条目无法写入 modsettings.lsx：Example（UUID 无效，Version64 必须是 int64，PublishHandle 必须是 uint64）。请先修正条目后再导出',
    ])
  })

  test('case 4', () => {
    const duplicateA = mod({
      uuid: '33333333-3333-3333-3333-333333333333',
      name: 'Duplicate A',
      fileName: 'Shared.pak',
    })
    const duplicateB = mod({
      uuid: '33333333-3333-3333-3333-333333333333',
      name: 'Duplicate B',
      fileName: 'Shared.pak',
      folder: 'OtherFolder',
    })

    const preflight = buildExportPreflight({
      activeMods: [duplicateA, duplicateB],
      exportMods: [duplicateA, duplicateB],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.duplicateUuidEntries.length, 1)
    assert.deepEqual(
      preflight.duplicateUuidEntries[0].mods.map((item) => item.name),
      ['Duplicate A', 'Duplicate B'],
    )
    assert.equal(preflight.duplicateFileEntries.length, 1)
    assert.deepEqual(
      preflight.duplicateFileEntries[0].mods.map((item) => item.fileName),
      ['Shared.pak', 'Shared.pak'],
    )
    assert.deepEqual(preflight.blockers, [
      '存在 1 组重复 UUID 模组：33333333-3333-3333-3333-333333333333 -> Duplicate A、Duplicate B。请保留每组中的一个条目',
      '存在 1 组重复文件名模组：shared.pak -> Duplicate A、Duplicate B。请先处理同名 pak 冲突',
    ])
  })

  test('case 5', () => {
    const preflight = buildExportPreflight({
      activeMods: [],
      exportMods: [mod()],
      missingMods: [],
      targetPath: '   ',
    })

    assert.equal(preflight.canExport, false)
    assert.deepEqual(preflight.blockers, ['导出目标路径不能为空'])
  })

  test('case 6', () => {
    const preflight = buildExportPreflight({
      activeMods: [],
      exportMods: [mod()],
      missingMods: [],
      targetPath: '  C:\\Profiles\\Public\\modsettings.lsx  ',
    })

    assert.equal(preflight.canExport, true)
    assert.equal(preflight.backupPath, 'C:\\Profiles\\Public\\modsettings.lsx.<timestamp>.bak')
  })

  test('case 7', () => {
    const invalidFolder = mod({
      uuid: '88888888-8888-8888-8888-888888888888',
      name: 'Nested Folder Mod',
      folder: 'Mods\\NestedFolder',
    })

    const preflight = buildExportPreflight({
      activeMods: [invalidFolder],
      exportMods: [invalidFolder],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.invalidEntries.length, 1)
    assert.deepEqual(preflight.invalidEntries[0].reasons, ['Folder 不能包含路径信息'])
    assert.deepEqual(preflight.blockers, [
      '有 1 个模组条目无法写入 modsettings.lsx：Nested Folder Mod（Folder 不能包含路径信息）。请先修正条目后再导出',
    ])
  })

  test('case 8', () => {
    const preflight = buildExportPreflight({
      activeMods: [],
      exportMods: [],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.deepEqual(preflight.blockers, ['导出列表为空，无法生成 modsettings.lsx'])
  })

  test('case 9', () => {
    const invalid = mod({
      name: '   ',
      folder: '   ',
      fileName: '   ',
    })
    const preflight = buildExportPreflight({
      activeMods: [invalid],
      exportMods: [invalid],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.invalidEntries.length, 1)
    assert.deepEqual(preflight.invalidEntries[0].reasons, [
      'Name 不能为空',
      'Folder 不能为空',
      'FileName 不能为空',
    ])
    assert.deepEqual(preflight.blockers, [
      '有 1 个模组条目无法写入 modsettings.lsx：11111111-1111-1111-1111-111111111111（Name 不能为空，Folder 不能为空，FileName 不能为空）。请先修正条目后再导出',
    ])
  })

  test('case 10', () => {
    const duplicateA = mod({
      uuid: ' 44444444-4444-4444-4444-444444444444 ',
      name: 'Case Duplicate A',
      fileName: ' Shared.PAK ',
    })
    const duplicateB = mod({
      uuid: '44444444-4444-4444-4444-444444444444',
      name: 'Case Duplicate B',
      fileName: 'shared.pak',
      folder: 'OtherFolder',
    })

    const preflight = buildExportPreflight({
      activeMods: [duplicateA, duplicateB],
      exportMods: [duplicateA, duplicateB],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.duplicateUuidEntries.length, 1)
    assert.equal(preflight.duplicateUuidEntries[0].uuid, '44444444-4444-4444-4444-444444444444')
    assert.equal(preflight.duplicateFileEntries.length, 1)
    assert.equal(preflight.duplicateFileEntries[0].fileName, 'shared.pak')
  })

  test('case 11', () => {
    const preflight = buildExportPreflight({
      activeMods: [],
      exportMods: [mod()],
      missingMods: [
        {
          uuid: '77777777-7777-7777-7777-777777777777',
          name: 'Merged dependency',
          sources: ['Main A'],
        },
        {
          uuid: ' 77777777-7777-7777-7777-777777777777 ',
          name: 'Merged dependency',
          sources: ['Main B', 'Main A'],
        },
      ],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.missingMods.length, 1)
    assert.equal(preflight.missingMods[0].sources?.join('、'), 'Main A、Main B')
    assert.deepEqual(preflight.blockers, [
      '有 1 个依赖模组缺失：Merged dependency（被 Main A、Main B 依赖）。请先补齐这些依赖，或移除依赖它们的模组后再导出',
    ])
  })

  test('case 12', () => {
    const folderClashA = mod({
      uuid: '55555555-5555-5555-5555-555555555555',
      name: 'Folder Clash A',
      folder: 'SharedFolder',
      fileName: 'Nested\\Bad.pak',
    })
    const folderClashB = mod({
      uuid: '66666666-6666-6666-6666-666666666666',
      name: 'Folder Clash B',
      folder: ' sharedfolder ',
      fileName: 'Other.pak',
    })

    const preflight = buildExportPreflight({
      activeMods: [folderClashA, folderClashB],
      exportMods: [folderClashA, folderClashB],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\modsettings.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.invalidEntries.length, 2)
    assert.equal(preflight.duplicateFolderEntries.length, 1)
    assert.equal(preflight.duplicateFolderEntries[0].folder, 'sharedfolder')
    assert.deepEqual(preflight.invalidEntries[0].reasons, [
      'Folder 与其他导出模组重复',
      'FileName 不能包含路径信息',
    ])
    assert.deepEqual(preflight.invalidEntries[1].reasons, ['Folder 与其他导出模组重复'])
    assert.deepEqual(preflight.blockers, [
      '有 2 个模组条目无法写入 modsettings.lsx：Folder Clash A（Folder 与其他导出模组重复，FileName 不能包含路径信息）；Folder Clash B（Folder 与其他导出模组重复）。请先修正条目后再导出',
      '存在 1 组重复 Folder：sharedfolder -> Folder Clash A、Folder Clash B。请先修正重复的 Folder',
    ])
  })

  test('case 13', () => {
    const preflight = buildExportPreflight({
      activeMods: [],
      exportMods: [mod()],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.backupPath, '')
    assert.deepEqual(preflight.blockers, ['导出目标路径指向目录，请选择 modsettings.lsx 文件'])
  })

  test('case 14', () => {
    const preflight = buildExportPreflight({
      activeMods: [],
      exportMods: [mod()],
      missingMods: [],
      targetPath: 'C:\\Profiles\\Public\\custom-order.lsx',
    })

    assert.equal(preflight.canExport, false)
    assert.equal(preflight.backupPath, '')
    assert.deepEqual(preflight.blockers, ['导出目标文件必须是 modsettings.lsx'])
  })
})
