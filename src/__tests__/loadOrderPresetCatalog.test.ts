import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  buildLoadOrderPresetCatalog,
  compareLoadOrders,
  getLoadOrderPresetMeta,
} from '../lib/loadOrderPresetCatalog'
import type { LoadOrder, LoadOrderPresetMeta } from '../types'

describe('loadOrderPresetCatalog', () => {
  function order(name: string, filePath?: string, modCount = 0): LoadOrder {
    return {
      name,
      filePath,
      isModSettings: false,
      order: Array.from({ length: modCount }, (_, index) => ({
        uuid: `${name}-${index}`,
        name: `${name} Mod ${index + 1}`,
      })),
    }
  }

  test('case 1', () => {
    const a = order('A', 'C:\\Orders\\A.json')
    const b = order('B', 'C:\\Orders\\B.json')
    const metaByPath: Record<string, LoadOrderPresetMeta> = {
      'c:\\orders\\a.json': { starred: false, note: '', lastUsedAt: 10 },
      'c:\\orders\\b.json': { starred: true, note: '', lastUsedAt: 1 },
    }

    assert.equal(compareLoadOrders(a, b, 0, 1, metaByPath) > 0, true)
  })

  test('case 2', () => {
    const one = order('One', 'C:\\Orders\\One.json', 2)
    const two = order('Two', 'C:\\Orders\\Two.json', 5)
    const three = order('Three', 'C:\\Orders\\Three.json', 1)
    const metaByPath: Record<string, LoadOrderPresetMeta> = {
      'c:\\orders\\one.json': { starred: true, note: 'Boss setup', lastUsedAt: 50 },
      'c:\\orders\\two.json': { starred: false, note: 'Speed run', lastUsedAt: 100 },
      'c:\\orders\\three.json': { starred: false, note: '', lastUsedAt: null },
    }

    const sections = buildLoadOrderPresetCatalog([three, two, one], metaByPath)

    assert.deepEqual(
      sections.map((section) => [section.key, section.items.map((item) => item.order.name)]),
      [
        ['starred', ['One']],
        ['recent', ['Two']],
        ['other', ['Three']],
      ],
    )
  })

  test('case 3', () => {
    const loadOrders = [
      order('Balanced Party', 'C:\\Orders\\Balanced.json', 4),
      order('Solo Run', 'C:\\Orders\\Solo.json', 1),
    ]
    const metaByPath: Record<string, LoadOrderPresetMeta> = {
      'c:\\orders\\balanced.json': { starred: false, note: 'Late game team', lastUsedAt: 20 },
      'c:\\orders\\solo.json': { starred: false, note: '', lastUsedAt: null },
    }

    const byName = buildLoadOrderPresetCatalog(loadOrders, metaByPath, 'solo')
    const byNote = buildLoadOrderPresetCatalog(loadOrders, metaByPath, 'late game')
    const byCount = buildLoadOrderPresetCatalog(loadOrders, metaByPath, '4')

    assert.deepEqual(
      byName.flatMap((section) => section.items.map((item) => item.order.name)),
      ['Solo Run'],
    )
    assert.deepEqual(
      byNote.flatMap((section) => section.items.map((item) => item.order.name)),
      ['Balanced Party'],
    )
    assert.deepEqual(
      byCount.flatMap((section) => section.items.map((item) => item.order.name)),
      ['Balanced Party'],
    )
  })

  test('case 4', () => {
    const meta = getLoadOrderPresetMeta(order('Loose'), {})
    assert.deepEqual(meta, { starred: false, note: '', lastUsedAt: null })
  })
})
