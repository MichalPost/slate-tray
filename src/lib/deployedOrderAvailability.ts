import type { LastDeploymentSession } from '../types'

export function canRestoreLastDeployedOrder(
  session: LastDeploymentSession | null | undefined,
  loadOrderPath: string,
  lastExportedSnapshotSignature: string,
) {
  if (!session) return false
  if (!loadOrderPath.trim()) return false
  if (!lastExportedSnapshotSignature.trim()) return false

  return (
    session.loadOrderName.trim().length > 0 &&
    (session.loadOrderSignature?.trim().length ?? 0) > 0 &&
    session.loadOrderSignature!.trim().toLowerCase() ===
      lastExportedSnapshotSignature.trim().toLowerCase()
  )
}
