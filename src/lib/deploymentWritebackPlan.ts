import { buildLastDeploymentSession } from './deploymentSession'
import { signatureForLoadOrder } from './importedLoadOrders'
import type { LastDeploymentSession, LoadOrder, ModData } from '../types'

export interface DeploymentWritebackPlan {
  snapshotPath: string
  lastExportedOrder: LoadOrder
  session: LastDeploymentSession
}

export function buildDeploymentWritebackPlan(input: {
  currentProfilePath: string
  currentOrderName: string
  exportMods: ModData[]
  currentOrder: LoadOrder
}): DeploymentWritebackPlan {
  const normalizedOrderName = input.currentOrderName.trim() || '当前顺序'
  const lastExportedOrder: LoadOrder = {
    name: 'LastExported',
    filePath: input.currentProfilePath,
    isModSettings: false,
    order: input.exportMods.map((mod) => ({
      uuid: mod.uuid,
      name: mod.name,
      fileName: mod.fileName,
      folder: mod.folder,
      version: mod.version,
      author: mod.author,
    })),
  }

  return {
    snapshotPath: input.currentProfilePath,
    lastExportedOrder,
    session: buildLastDeploymentSession({
      profilePath: input.currentProfilePath,
      backupPath: '',
      exportedModCount: input.exportMods.length,
      loadOrderName: normalizedOrderName,
      loadOrderSignature: signatureForLoadOrder(input.currentOrder) || undefined,
      deployedAt: Date.now(),
    }),
  }
}
