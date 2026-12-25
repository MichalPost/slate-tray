import { signatureForLoadOrder } from './importedLoadOrders'
import type { LastDeploymentSession, LoadOrder } from '../types'

export function validateLastDeployedSnapshot(input: {
  session: LastDeploymentSession
  loadedOrder: LoadOrder
  snapshotPath: string
}) {
  const loadedSignature = signatureForLoadOrder(input.loadedOrder).trim().toLowerCase()
  const expectedSignature = input.session.loadOrderSignature?.trim().toLowerCase() || ''

  if (loadedSignature && expectedSignature && loadedSignature === expectedSignature) {
    return {
      ok: true as const,
    }
  }

  return {
    ok: false as const,
    level: 'warning' as const,
    message: `最近部署顺序快照与最近部署记录不一致：${input.snapshotPath}。说明 LastExported 快照可能已被其他导入、手动编辑或旧文件覆盖。为避免恢复到错误顺序，已停止本次恢复。请先尝试“回滚最近部署”或恢复 modsettings 备份；确认当前顺序可信后，再重新导出到游戏以重建最近部署快照。`,
    shouldClearSession: true,
  }
}
