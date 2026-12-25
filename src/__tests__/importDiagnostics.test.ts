import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildImportResultSummary } from '../lib/importDiagnostics'
import type { ImportOperationResult, ImportZipResult } from '../api/tauri-api'

describe('importDiagnostics', () => {
  test('case 1', () => {
    const summary = buildImportResultSummary({
      importedFileNames: ['Fresh.pak', 'Existing.pak', 'Renamed (1).pak'],
      importOperations: [
        { sourceFileName: 'Fresh.pak', finalFileName: 'Fresh.pak', operation: 'Imported' },
        { sourceFileName: 'Existing.pak', finalFileName: 'Existing.pak', operation: 'Overwritten' },
        { sourceFileName: 'Renamed.pak', finalFileName: 'Renamed (1).pak', operation: 'Renamed' },
      ],
      loadOrders: [],
      archiveJsonCount: 0,
      skippedJsonCount: 0,
    } satisfies ImportZipResult)

    assert.equal(summary.includes('新增 1'), true)
    assert.equal(summary.includes('覆盖 1'), true)
    assert.equal(summary.includes('重命名 1'), true)
  })

  test('case 2', () => {
    const summary = buildImportResultSummary({
      importedFileNames: ['A.pak'],
      importOperations: [
        { sourceFileName: 'A.pak', finalFileName: 'A.pak', operation: 'Imported' },
      ] satisfies ImportOperationResult[],
      loadOrders: [{ name: 'Shared', order: [], isModSettings: false }],
      loadOrder: { name: 'Shared', order: [], isModSettings: false },
      loadOrderFileName: 'load-order.json',
      archiveJsonCount: 2,
      skippedJsonCount: 1,
    } satisfies ImportZipResult)

    assert.equal(summary.includes('1 个加载顺序'), true)
    assert.equal(summary.includes('发现 2 个顺序 JSON'), true)
    assert.equal(summary.includes('跳过 1 个无效 JSON'), true)
  })
})
