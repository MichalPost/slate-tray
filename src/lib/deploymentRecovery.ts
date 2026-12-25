import type { LastDeploymentSession } from '../types'
import type { LoadOrder } from '../types'
import { signatureForLoadOrder } from './importedLoadOrders'

export function shouldClearLastDeploymentSessionAfterProfileRestore(
  session: LastDeploymentSession | null | undefined,
  restoredProfilePath: string,
) {
  if (!session) return false

  const normalizedSessionProfilePath = normalizePath(session.profilePath)
  const normalizedRestoredProfilePath = normalizePath(restoredProfilePath)

  if (!normalizedSessionProfilePath || !normalizedRestoredProfilePath) {
    return false
  }

  return normalizedSessionProfilePath === normalizedRestoredProfilePath
}

export function shouldKeepLastDeploymentSessionAfterBackupRestore(
  session: LastDeploymentSession | null | undefined,
  restoredProfilePath: string,
  restoredOrder: LoadOrder | null | undefined,
) {
  if (!session || !restoredOrder) return false
  if (!shouldClearLastDeploymentSessionAfterProfileRestore(session, restoredProfilePath)) {
    return false
  }

  const restoredSignature = signatureForLoadOrder(restoredOrder).trim().toLowerCase()
  const deployedSignature = (session.loadOrderSignature ?? '').trim().toLowerCase()
  if (!restoredSignature || !deployedSignature) {
    return false
  }

  return restoredSignature === deployedSignature
}

function normalizePath(path: string) {
  return path.trim().toLowerCase()
}
