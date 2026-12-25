import type { ImportOperationResult, ImportZipResult } from '../api/tauri-api'

export function buildImportResultSummary(
  result: Pick<
    ImportZipResult,
    | 'importedFileNames'
    | 'importOperations'
    | 'loadOrders'
    | 'loadOrder'
    | 'loadOrderFileName'
    | 'archiveJsonCount'
    | 'skippedJsonCount'
  >,
) {
  const imported = countOperations(result.importOperations, 'Imported')
  const overwritten = countOperations(result.importOperations, 'Overwritten')
  const renamed = countOperations(result.importOperations, 'Renamed')

  const parts = [`已导入 ${result.importedFileNames.length} 个模组文件`]
  const operationParts = [
    imported > 0 ? `新增 ${imported}` : '',
    overwritten > 0 ? `覆盖 ${overwritten}` : '',
    renamed > 0 ? `重命名 ${renamed}` : '',
  ].filter(Boolean)

  if (operationParts.length > 0) {
    parts.push(`（${operationParts.join('，')}）`)
  }

  const orderCount = result.loadOrders.length || (result.loadOrder ? 1 : 0)
  if (orderCount > 0) {
    const source = result.loadOrderFileName ? `（${result.loadOrderFileName}）` : ''
    parts.push(`${orderCount} 个加载顺序${source}`)
  }
  if (result.archiveJsonCount > 1) {
    parts.push(`发现 ${result.archiveJsonCount} 个顺序 JSON，已应用 1 个`)
  }
  if (result.skippedJsonCount > 0) {
    parts.push(`跳过 ${result.skippedJsonCount} 个无效 JSON`)
  }

  return parts.join('，')
}

function countOperations(
  items: ImportOperationResult[],
  operation: ImportOperationResult['operation'],
) {
  return items.filter((item) => item.operation === operation).length
}
