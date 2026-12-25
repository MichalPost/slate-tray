import assert from 'node:assert/strict'
import { describe, test } from 'bun:test'
import { decodeVersion64, encodeVersion64, formatVersion64Human } from '../lib/version64'
import {
  classifyModCategoryTier,
  getBundledAutoSortPresetCount,
  runSmartAutoSort,
} from '../lib/autoSortEngine'
import {
  DEFAULT_GUSTAVX_ENTRY,
  ensureBaseCampaignInWriteEntries,
} from '../lib/modSettingsCampaignGuard'
import { findObsoleteModFixerMods } from '../lib/modHealth'
import type { ModData } from '../types'

function makeMod(overrides: Partial<ModData>): ModData {
  return {
    uuid: '11111111-1111-1111-1111-111111111111',
    name: 'Test Mod',
    author: 'Tester',
    description: '',
    version: '36028797018963968',
    folder: 'TestMod',
    fileName: 'TestMod.pak',
    modType: 'Module',
    dependencies: [],
    isActive: true,
    isForceLoaded: false,
    ...overrides,
  }
}

describe('BG3ModManager v2.1 核心引擎单测套件', () => {
  test('Version64 精确 7/8/16/31 位无损编解码（修复旧版 4/4/8/16 位截断 Bug）', () => {
    const v1 = encodeVersion64(1, 0, 0, 0)
    assert.equal(v1.ok, true)
    assert.equal(v1.value, '36028797018963968')

    // Patch 8 GustavX 真实大版本号反解
    const gustav = decodeVersion64('145241946983074840')
    assert.equal(gustav.ok, true)
    assert.equal(gustav.partsText, '4.8.400.6917144')

    // Shared 真实大版本号反解
    const shared = decodeVersion64('36029297386049870')
    assert.equal(shared.ok, true)
    assert.equal(shared.partsText, '1.0.233.3395918')

    assert.equal(formatVersion64Human('145241946983074840'), '4.8.400.6917144')
  })

  test('551 项社区权威《一键排序》预设 + 优先级 Kahn 拓扑依赖排序与环路免疫', () => {
    assert.equal(getBundledAutoSortPresetCount() >= 500, true)

    const aahz = makeMod({
      uuid: '5d1bd6cb-6361-45ef-b20c-d997acfba822',
      name: 'AahzLib',
    })
    const mcm = makeMod({
      uuid: '755a8a72-407f-4f0d-9a33-274ac0f0b53d',
      name: 'Mod Configuration Menu',
      dependencies: ['custom-pre-lib-uuid'],
    })
    const customPreLib = makeMod({
      uuid: 'custom-pre-lib-uuid',
      name: 'Custom Core PreLib',
    })
    const cosmeticHair = makeMod({
      uuid: 'hair-pack-uuid',
      name: 'Tav Hair Salon Pack',
    })
    const compatPatch = makeMod({
      uuid: 'compat-patch-uuid',
      name: '5eSpells Compatibility Patch',
    })

    assert.equal(classifyModCategoryTier(cosmeticHair), 'cosmetic')
    assert.equal(classifyModCategoryTier(compatPatch), 'patch')

    const sorted = runSmartAutoSort([compatPatch, cosmeticHair, aahz, mcm, customPreLib])
    const names = sorted.sortedMods.map((m) => m.name)
    // customPreLib 被 MCM 依赖，因此必须拓扑前置在 MCM 之前；MCM 在预设中排在 AahzLib 之前；外观在兼容补丁之前
    assert.equal(names.indexOf('Custom Core PreLib') < names.indexOf('Mod Configuration Menu'), true)
    assert.equal(names.indexOf('Mod Configuration Menu') < names.indexOf('AahzLib'), true)
    assert.equal(names.indexOf('Tav Hair Salon Pack') < names.indexOf('5eSpells Compatibility Patch'), true)

    // 环路测试：不得栈溢出且保留全部节点
    const cycleA = makeMod({ uuid: 'cycle-a', name: 'Cycle A', dependencies: ['cycle-b'] })
    const cycleB = makeMod({ uuid: 'cycle-b', name: 'Cycle B', dependencies: ['cycle-a'] })
    const cycleRes = runSmartAutoSort([cycleA, cycleB])
    assert.equal(cycleRes.sortedMods.length, 2)
    assert.equal(cycleRes.cycleUuids.length, 2)
  })

  test('Patch 7/8 modsettings.lsx GustavX 基础战役首节点强制守护与 ModFixer 废弃识别', () => {
    const userMod = {
      uuid: '755a8a72-407f-4f0d-9a33-274ac0f0b53d',
      name: 'Mod Configuration Menu',
      folder: 'BG3MCM',
      version: '36028797018963968',
      md5: '',
      publishHandle: '0',
    }
    const guarded = ensureBaseCampaignInWriteEntries([userMod], true)
    assert.equal(guarded.length, 2)
    assert.equal(guarded[0]?.uuid, DEFAULT_GUSTAVX_ENTRY.uuid)

    // 已有 GustavX 时不重复插入
    const idempotent = ensureBaseCampaignInWriteEntries(guarded, true)
    assert.equal(idempotent.length, 2)

    const modFixerList = findObsoleteModFixerMods([
      makeMod({ uuid: '1', osirisModStatus: 'SCRIPTS' }),
      makeMod({ uuid: '2', name: 'Legacy ModFixer', osirisModStatus: 'MODFIXER' }),
    ])
    assert.equal(modFixerList.length, 1)
    assert.equal(modFixerList[0]?.name, 'Legacy ModFixer')
  })
})
