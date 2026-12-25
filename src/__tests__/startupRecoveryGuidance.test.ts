import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildStartupRecoveryGuidance } from '../lib/startupRecoveryGuidance'
import type { DiagnosticItem } from '../types'

describe('startupRecoveryGuidance', () => {
  function item(overrides: Partial<DiagnosticItem>): DiagnosticItem {
    return {
      id: 'mods_path',
      label: '模组目录',
      status: 'error',
      message: '未配置 Mods 目录，无法导入或扫描 .pak 模组',
      ...overrides,
    }
  }

  test('case 1', () => {
    const guidance = buildStartupRecoveryGuidance({
      canLoadMods: false,
      blockingReason: '尚未配置模组目录，当前无法扫描、导入或部署模组。',
      canAutoDetectPaths: true,
      canDeleteModCrashSanityCheck: true,
      missingRequiredItems: [item({ id: 'mods_path', label: '模组目录' })],
      hasRecoveryOptions: true,
    })

    assert.deepEqual(
      guidance.map((item) => item.title),
      [
        '先应用自动检测到的路径',
        '先修复模组目录',
        '如仍异常，再清理 ModCrashSanityCheck',
        '如仍异常，可直接打开恢复中心',
      ],
    )
    assert.deepEqual(
      guidance.map((item) => item.actionKey),
      [
        'apply-detected-paths',
        'open-settings',
        'clear-mod-crash-sanity-check',
        'open-recovery-center',
      ],
    )
  })

  test('case 2', () => {
    const guidance = buildStartupRecoveryGuidance({
      canLoadMods: false,
      blockingReason: '当前模组目录不可用，无法扫描、导入或部署模组。',
      canAutoDetectPaths: false,
      canDeleteModCrashSanityCheck: false,
      missingRequiredItems: [
        item({ id: 'mods_path', label: '模组目录', message: '路径不存在：C:\\Mods' }),
      ],
      hasRecoveryOptions: true,
    })

    assert.deepEqual(guidance, [
      {
        actionKey: 'open-settings',
        tone: 'warning',
        title: '先修复模组目录',
        detail:
          '路径不存在：C:\\Mods。这是导入、扫描和部署模组的基础路径，修好前其他模组操作都不会可靠。',
      },
      {
        actionKey: 'open-recovery-center',
        tone: 'muted',
        title: '如果最近部署过，可优先走恢复路线',
        detail:
          '路径修好后，先检查恢复中心里的“回滚最近部署”或 modsettings 备份，再决定是否重新导入或重新导出当前顺序。',
      },
    ])
  })

  test('case 3', () => {
    const guidance = buildStartupRecoveryGuidance({
      canLoadMods: true,
      blockingReason: '',
      canAutoDetectPaths: false,
      canDeleteModCrashSanityCheck: true,
      missingRequiredItems: [],
      hasRecoveryOptions: false,
    })

    assert.deepEqual(guidance, [])
  })

  test('case 4', () => {
    const guidance = buildStartupRecoveryGuidance({
      canLoadMods: false,
      blockingReason: '尚未配置模组目录，当前无法扫描、导入或部署模组。',
      canAutoDetectPaths: false,
      canDeleteModCrashSanityCheck: true,
      missingRequiredItems: [
        item({ id: 'mods_path', label: '模组目录', message: '路径不存在：C:\\Mods' }),
        item({
          id: 'profiles_path',
          label: 'Profiles 目录',
          message: '未配置 PlayerProfiles 目录，无法读取或写入 modsettings.lsx',
        }),
      ],
      hasRecoveryOptions: false,
    })

    assert.equal(guidance[0].title, '先修复模组目录')
    assert.equal(guidance[0].detail.includes('导入、扫描和部署'), true)
    assert.equal(guidance[0].actionKey, 'open-settings')
    assert.equal(guidance[1].title, '再修复 Profiles 目录')
    assert.equal(guidance[1].detail.includes('modsettings.lsx'), true)
    assert.equal(guidance[1].actionKey, 'open-settings')
  })

  test('case 5', () => {
    const guidance = buildStartupRecoveryGuidance({
      canLoadMods: false,
      blockingReason: '当前模组目录不可用，无法扫描、导入或部署模组。',
      canAutoDetectPaths: false,
      canDeleteModCrashSanityCheck: true,
      missingRequiredItems: [
        item({ id: 'mods_path', label: '模组目录', message: '路径不存在：C:\\Mods' }),
      ],
      hasRecoveryOptions: true,
    })

    assert.equal(guidance[guidance.length - 1].title, '如仍异常，可直接打开恢复中心')
    assert.equal(guidance[guidance.length - 1].actionKey, 'open-recovery-center')
  })
})
