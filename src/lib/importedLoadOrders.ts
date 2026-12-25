import type { LoadOrder } from '../types'

export interface MergeImportedLoadOrdersResult {
  orders: LoadOrder[]
  selectedIndex: number
  preferredOrder: LoadOrder | null
}

interface MergeImportedLoadOrdersOptions {
  stripFilePath?: boolean
}

export function mergeImportedLoadOrders(
  existingOrders: LoadOrder[],
  importedOrders: LoadOrder[],
  preferredSignature: string,
  options: MergeImportedLoadOrdersOptions = {},
): MergeImportedLoadOrdersResult {
  const nextOrders = [...existingOrders]
  let selectedIndex = existingOrders.length > 0 ? 0 : -1
  let preferredOrder: LoadOrder | null = null

  for (const importedOrder of importedOrders) {
    const normalized = normalizeImportedOrder(importedOrder, options)
    const existingIndex = nextOrders.findIndex(
      (order) => signatureForLoadOrder(order) === signatureForLoadOrder(normalized),
    )

    if (existingIndex >= 0) {
      if (signatureForLoadOrder(normalized) === preferredSignature) {
        selectedIndex = existingIndex
        preferredOrder = nextOrders[existingIndex]
      }
      continue
    }

    nextOrders.push(normalized)
    const appendedIndex = nextOrders.length - 1
    if (signatureForLoadOrder(normalized) === preferredSignature) {
      selectedIndex = appendedIndex
      preferredOrder = normalized
    }
  }

  if (!preferredOrder && importedOrders.length > 0) {
    const fallback = normalizeImportedOrder(importedOrders[0], options)
    const fallbackIndex = nextOrders.findIndex(
      (order) => signatureForLoadOrder(order) === signatureForLoadOrder(fallback),
    )
    if (fallbackIndex >= 0) {
      selectedIndex = fallbackIndex
      preferredOrder = nextOrders[fallbackIndex]
    }
  }

  return {
    orders: nextOrders,
    selectedIndex,
    preferredOrder,
  }
}

export function signatureForLoadOrder(order: LoadOrder) {
  return order.order.map((entry) => entry.uuid.trim().toLowerCase()).join('\n')
}

function normalizeImportedOrder(
  order: LoadOrder,
  options: MergeImportedLoadOrdersOptions,
): LoadOrder {
  return {
    ...order,
    filePath: options.stripFilePath ? undefined : order.filePath,
    isModSettings: false,
  }
}
