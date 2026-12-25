import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  buildStartupHealthReport,
  buildSuggestedSettingsFromDetectedPaths,
  deriveAppDataGameFolder,
} from '../lib/startupHealth'
import { defaultSettings } from '../stores/settingsStore'
import type { DiagnosticsReport } from '../types'

describe('startupHealth', () => {
  test('case 1', () => {
    const suggested = buildSuggestedSettingsFromDetectedPaths({
      gamePath: 'C:\\Games\\BG3',
      modsPath: 'C:\\Users\\Test\\AppData\\Local\\Larian Studios\\Baldur\\Mods',
      profilesPath: 'C:\\Users\\Test\\AppData\\Local\\Larian Studios\\Baldur\\PlayerProfiles',
    })

    assert.equal(suggested.gameDataPath, 'C:\\Games\\BG3\\Data')
    assert.equal(suggested.gameExecutablePath, 'C:\\Games\\BG3\\bin\\bg3.exe')
    assert.equal(suggested.modsPath, 'C:\\Users\\Test\\AppData\\Local\\Larian Studios\\Baldur\\Mods')
    assert.equal(
      suggested.profilesPath,
      'C:\\Users\\Test\\AppData\\Local\\Larian Studios\\Baldur\\PlayerProfiles',
    )
  })

  test('case 2', () => {
    const appDataPath = deriveAppDataGameFolder({
      profilesPath: 'C:\\Users\\Test\\AppData\\Local\\Larian Studios\\Baldur\\PlayerProfiles',
      documentsFolderPathOverride: '',
    })

    assert.equal(appDataPath, 'C:\\Users\\Test\\AppData\\Local\\Larian Studios\\Baldur')
  })

  test('case 3', () => {
    const appDataPath = deriveAppDataGameFolder({
      profilesPath: '',
      documentsFolderPathOverride: 'D:\\PortableDocs',
    })

    assert.equal(appDataPath, "D:\\PortableDocs\\Larian Studios\\Baldur's Gate 3")
  })

  test('case 4', () => {
    const diagnostics: DiagnosticsReport = {
      status: 'error',
      generatedAt: '1',
      items: [
        {
          id: 'mods_path',
          label: '模组目录',
          status: 'error',
          message: '未配置 Mods 目录',
        },
        {
          id: 'profiles_path',
          label: 'Profiles 目录',
          status: 'warning',
          message: '未配置 Profiles',
        },
      ],
    }

    const report = buildStartupHealthReport({
      settings: defaultSettings,
      diagnostics,
      detectedPaths: {
        modsPath: 'C:\\Mods',
      },
    })

    assert.equal(report.canLoadMods, false)
    assert.equal(report.status, 'error')
    assert.equal(report.canAutoDetectPaths, true)
    assert.equal(report.missingRequiredItems.length, 1)
    assert.equal(report.warningItems.length, 1)
    assert.equal(report.summary.includes('检测到可自动补全的路径'), true)
  })

  test('case 5', () => {
    const diagnostics: DiagnosticsReport = {
      status: 'warning',
      generatedAt: '1',
      items: [
        {
          id: 'profiles_path',
          label: 'Profiles 目录',
          status: 'warning',
          message: '未配置 Profiles',
        },
      ],
    }

    const report = buildStartupHealthReport({
      settings: {
        ...defaultSettings,
        modsPath: 'C:\\Mods',
      },
      diagnostics,
      detectedPaths: null,
    })

    assert.equal(report.canLoadMods, true)
    assert.equal(report.status, 'warning')
    assert.equal(report.blockingReason, '')
  })
})
