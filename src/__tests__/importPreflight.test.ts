import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  buildImportPreflightDecision,
  buildImportPreflightSummary,
  buildPakImportPreflightSummary,
} from '../lib/importPreflight'
import type { ImportPreflightResult, PakImportPreflightResult } from '../api/tauri-api'

describe('importPreflight', () => {
  test('case 1', () => {
    const summary = buildImportPreflightSummary({
      archiveEntries: ['Mods/Fresh.pak', 'Mods/Existing.pak', 'Orders/load-order.json'],
      pakFileNames: ['Fresh.pak', 'Existing.pak'],
      conflictingPakFileNames: ['Existing.pak'],
      duplicatePakFileNames: [],
      loadOrderFileNames: ['load-order.json'],
      preferredLoadOrderFileName: 'load-order.json',
      invalidEntries: [],
    } satisfies ImportPreflightResult)

    assert.equal(summary.includes('2 个模组文件'), true)
    assert.equal(summary.includes('1 个加载顺序'), true)
    assert.equal(summary.includes('1 个文件冲突'), true)
  })

  test('case 2', () => {
    const summary = buildImportPreflightSummary({
      archiveEntries: ['Broken/readme.txt', 'Nested/Bad?.pak'],
      pakFileNames: [],
      conflictingPakFileNames: [],
      duplicatePakFileNames: [],
      loadOrderFileNames: [],
      preferredLoadOrderFileName: null,
      invalidEntries: ['Nested/Bad?.pak'],
    } satisfies ImportPreflightResult)

    assert.equal(summary.includes('0 个模组文件'), true)
    assert.equal(summary.includes('1 个无效条目'), true)
  })

  test('case 3', () => {
    const summary = buildImportPreflightSummary({
      archiveEntries: ['Mods/Same.pak', 'Nested/Same.pak', 'Orders/Alt.json', 'load-order.json'],
      pakFileNames: ['Same.pak', 'Same.pak'],
      conflictingPakFileNames: [],
      duplicatePakFileNames: ['Same.pak'],
      loadOrderFileNames: ['Alt.json', 'load-order.json'],
      preferredLoadOrderFileName: 'load-order.json',
      invalidEntries: [],
    } satisfies ImportPreflightResult)

    assert.equal(summary.includes('1 个压缩包内重复模组'), true)
    assert.equal(summary.includes('将优先采用 load-order.json'), true)
  })

  test('case 4', () => {
    const summary = buildPakImportPreflightSummary({
      fileName: 'Example.pak',
      conflictExists: true,
    } satisfies PakImportPreflightResult)

    assert.equal(summary.includes('Example.pak'), true)
    assert.equal(summary.includes('已存在'), true)
  })

  test('case 5', () => {
    const decision = buildImportPreflightDecision({
      archiveEntries: ['Docs/readme.txt', 'Broken/Bad?.pak'],
      pakFileNames: [],
      conflictingPakFileNames: [],
      duplicatePakFileNames: [],
      loadOrderFileNames: [],
      preferredLoadOrderFileName: null,
      invalidEntries: ['Broken/Bad?.pak'],
    } satisfies ImportPreflightResult)

    assert.equal(decision.canImport, false)
    assert.deepEqual(decision.blockers, [
      '压缩包中没有可导入的模组文件或加载顺序文件',
      '压缩包里的模组文件条目全部无效：Broken/Bad?.pak',
    ])
  })

  test('case 6', () => {
    const decision = buildImportPreflightDecision({
      archiveEntries: ['Mods/Fresh.pak', 'Broken/Bad?.pak', 'load-order.json'],
      pakFileNames: ['Fresh.pak'],
      conflictingPakFileNames: ['Fresh.pak'],
      duplicatePakFileNames: ['Fresh.pak'],
      loadOrderFileNames: ['load-order.json', 'alt.json'],
      preferredLoadOrderFileName: 'load-order.json',
      invalidEntries: ['Broken/Bad?.pak'],
    } satisfies ImportPreflightResult)

    assert.equal(decision.canImport, true)
    assert.deepEqual(decision.warnings, [
      '将跳过 1 个无效条目',
      '压缩包内有 1 个重复模组文件名',
      'Mods 目录中已有 1 个同名模组文件',
      '多个顺序文件中将优先采用 load-order.json',
    ])
  })
})
