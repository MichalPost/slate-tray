import { mergeImportedLoadOrders, signatureForLoadOrder } from './importedLoadOrders'
import type { LastDeploymentSession, LoadOrder } from '../types'

export interface RestoreLastDeployedOrderResult {
  orders: LoadOrder[]
  selectedIndex: number
  restoredOrder: LoadOrder
}

export function restoreLastDeployedOrderIntoList(input: {
  session: LastDeploymentSession
  existingOrders: LoadOrder[]
  loadedOrder: LoadOrder
  snapshotPath: string
}): RestoreLastDeployedOrderResult {
  const restoredOrder: LoadOrder = {
    ...input.loadedOrder,
    name: input.session.loadOrderName || input.loadedOrder.name || 'LastExported',
    filePath: input.snapshotPath,
    isModSettings: false,
  }
  const existingWithoutSnapshot = input.existingOrders.filter(
    (order) => order.filePath?.toLowerCase() !== input.snapshotPath.toLowerCase(),
  )
  const matchingExistingIndex = existingWithoutSnapshot.findIndex(
    (order) => signatureForLoadOrder(order) === signatureForLoadOrder(restoredOrder),
  )

  const merged =
    matchingExistingIndex >= 0
      ? {
          orders: existingWithoutSnapshot.map((order, index) =>
            index === matchingExistingIndex ? restoredOrder : order,
          ),
          selectedIndex: matchingExistingIndex,
          preferredOrder: restoredOrder,
        }
      : mergeImportedLoadOrders(
          existingWithoutSnapshot,
          [restoredOrder],
          input.session.loadOrderSignature || signatureForLoadOrder(restoredOrder),
          { stripFilePath: false },
        )

  return {
    orders: merged.orders,
    selectedIndex: merged.selectedIndex,
    restoredOrder,
  }
}
