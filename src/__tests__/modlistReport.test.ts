import assert from 'node:assert/strict'
import { describe, test } from 'bun:test'
import { generateModlistReport, redactWindowsUserPaths } from '../lib/modlistReport'
import type { ModData } from '../types'

function sampleMod(overrides: Partial<ModData> = {}): ModData {
  return {
    uuid: 'fb5f528d-4d48-4bf2-a668-2274d3cfba96',
    name: '5eSpells',
    author: 'Celes',
    description: 'D&D 5e Spells expansion',
    version: '36028797018963968',
    folder: '5eSpells',
    fileName: '5eSpells.pak',
    modType: 'Add-on',
    dependencies: [],
    isActive: true,
    isForceLoaded: false,
    nexusModId: 125,
    ...overrides,
  }
}

describe('modlistReport', () => {
  test('redacts Windows usernames from local paths', () => {
    const raw =
      'C:\\Users\\Alice\\AppData\\Local\\Larian Studios\\Baldur\'s Gate 3\\Mods and C:\\Users\\Alice\\Documents\\Orders'
    const safe = redactWindowsUserPaths(raw)
    assert.equal(safe.includes('Alice'), false)
    assert.equal(safe.includes('%LOCALAPPDATA%'), true)
    assert.equal(safe.includes('%USERPROFILE%\\Documents'), true)
  })

  test('generates Markdown, BBCode, and JSON troubleshooting reports', () => {
    const ctx = {
      activeMods: [
        sampleMod(),
        sampleMod({
          uuid: '99999999-1111-2222-3333-444444444444',
          name: 'ImprovedUI',
          fileName: 'ImprovedUI.pak',
          modType: 'File Override',
          isForceLoaded: true,
          nexusModId: 366,
        }),
      ],
      appVersion: '3.0.0',
      gameVersion: '4.1.1.6917',
      scriptExtenderInstalled: true,
      profileName: 'Public',
      orderName: '荣誉四人联机',
      generatedAtIso: '2026-12-25T12:00:00Z',
    }

    const md = generateModlistReport('markdown', ctx)
    assert.equal(md.includes('[5eSpells](https://www.nexusmods.com/baldursgate3/mods/125)'), true)
    assert.equal(md.includes('`1.0.0.0`'), true)
    assert.equal(md.includes('## 覆盖模组 (1)'), true)

    const bb = generateModlistReport('bbcode', ctx)
    assert.equal(bb.includes('[url=https://www.nexusmods.com/baldursgate3/mods/125]5eSpells[/url]'), true)
    assert.equal(bb.includes('[spoiler=覆盖模组 Overrides (1)]'), true)

    const jsonText = generateModlistReport('json', ctx)
    const parsed = JSON.parse(jsonText)
    assert.equal(parsed.counts.loadOrderMods, 1)
    assert.equal(parsed.counts.overrideMods, 1)
    assert.equal(parsed.mods[0].version, '1.0.0.0')
  })
})
