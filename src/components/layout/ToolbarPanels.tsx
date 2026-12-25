import { useState } from 'react'
import { AppDialog as Modal } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { ExportPreflightSummary } from '../../stores/exportPreflight'
import type { LastDeploymentSession, ModSettingsBackupInfo, OrderSnapshot } from '../../types'
import { formatLastDeploymentSummary } from '../../lib/deploymentSession'
import { describeRecoveryCenterBackups } from '../../lib/recoveryCenterBackups'
import { buildLastDeployedRecoveryActions } from '../../lib/lastDeployedRecoveryActions'
import { Badge } from '@/components/ui/badge'

export function ExportPreflightModal({
  summary,
  exporting,
  onClose,
  onConfirm,
  onShowMissing,
  onRemoveBlockedMods,
  onOpenHealth,
  onSelectDuplicateUuid,
  onSelectDuplicateFile,
  onSelectDuplicateFolder,
  onSelectInvalidEntries,
}: {
  summary: ExportPreflightSummary | null
  exporting: boolean
  onClose: () => void
  onConfirm: () => void
  onShowMissing: () => void
  onRemoveBlockedMods: () => void
  onOpenHealth: () => void
  onSelectDuplicateUuid: () => void
  onSelectDuplicateFile: () => void
  onSelectDuplicateFolder: () => void
  onSelectInvalidEntries: () => void
}) {
  if (!summary) return null

  return (
    <Modal title="导出预检" open onClose={onClose} width="max-w-2xl">
      <div className="space-y-4 text-sm">
        {summary.blockers.length > 0 && (
          <div className="rounded border border-destructive/40 bg-destructive/10 p-3 text-destructive">
            <div className="font-medium mb-1">无法导出</div>
            <ul className="space-y-1">
              {summary.blockers.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <SummaryTile label="将写入" value={`${summary.totalMods} 个模组`} />
          <SummaryTile label="当前激活" value={`${summary.activeMods} 个模组`} />
          <SummaryTile label="自动补入" value={`${summary.autoAddedMods.length} 个模组`} />
          <SummaryTile label="缺失依赖" value={`${summary.missingMods.length} 个模组`} />
        </div>

        <div className="space-y-2">
          <PathLine label="目标文件" value={summary.targetPath} />
          <PathLine label="备份文件" value={summary.backupPath} />
        </div>

        {summary.autoAddedMods.length > 0 && (
          <ListSection
            title="自动补入的依赖"
            items={summary.autoAddedMods.map((mod) => `${mod.name} (${mod.uuid})`)}
          />
        )}

        {summary.missingMods.length > 0 && (
          <div className="space-y-2">
            <ListSection
              title="缺失依赖"
              items={summary.missingMods.map((mod) => {
                const sourceText =
                  mod.sources && mod.sources.length > 0 ? ` <- ${mod.sources.join('、')}` : ''
                return `${mod.name} (${mod.uuid})${sourceText}`
              })}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={onRemoveBlockedMods}>
                移除阻断模组
              </Button>
              <Button size="sm" variant="ghost" onClick={onShowMissing}>
                查看缺失模组
              </Button>
              <Button size="sm" variant="ghost" onClick={onOpenHealth}>
                打开健康检查
              </Button>
            </div>
          </div>
        )}

        {summary.duplicateUuidEntries.length > 0 && (
          <div className="space-y-2">
            <ListSection
              title="重复 UUID"
              items={summary.duplicateUuidEntries.map(
                (entry) =>
                  `${entry.uuid}: ${entry.mods.map((mod) => `${mod.name} (${mod.fileName || mod.folder || mod.uuid})`).join('；')}`,
              )}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={onSelectDuplicateUuid}>
                选中重复 UUID
              </Button>
              <Button size="sm" variant="ghost" onClick={onOpenHealth}>
                打开健康检查
              </Button>
            </div>
          </div>
        )}

        {summary.duplicateFileEntries.length > 0 && (
          <div className="space-y-2">
            <ListSection
              title="重复文件名"
              items={summary.duplicateFileEntries.map(
                (entry) =>
                  `${entry.fileName}: ${entry.mods.map((mod) => `${mod.name} (${mod.uuid})`).join('；')}`,
              )}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={onSelectDuplicateFile}>
                选中重复文件
              </Button>
              <Button size="sm" variant="ghost" onClick={onOpenHealth}>
                打开健康检查
              </Button>
            </div>
          </div>
        )}

        {summary.duplicateFolderEntries.length > 0 && (
          <div className="space-y-2">
            <ListSection
              title="重复 Folder"
              items={summary.duplicateFolderEntries.map(
                (entry) =>
                  `${entry.folder}: ${entry.mods.map((mod) => `${mod.name} (${mod.uuid})`).join('；')}`,
              )}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={onSelectDuplicateFolder}>
                选中重复 Folder
              </Button>
              <Button size="sm" variant="ghost" onClick={onOpenHealth}>
                打开健康检查
              </Button>
            </div>
          </div>
        )}

        {summary.invalidEntries.length > 0 && (
          <div className="space-y-2">
            <ListSection
              title="无效条目"
              items={summary.invalidEntries.map(
                (entry) => `${entry.name}: ${entry.reasons.join('，')}`,
              )}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={onSelectInvalidEntries}>
                选中无效条目
              </Button>
              <Button size="sm" variant="ghost" onClick={onOpenHealth}>
                打开健康检查
              </Button>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border/75">
          <Button size="sm" variant="ghost" onClick={onClose} disabled={exporting}>
            取消
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={onConfirm}
            disabled={!summary.canExport || exporting}
          >
            {exporting ? '导出中...' : '确认导出'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export function ModSettingsBackupsModal({
  open,
  backups,
  loading,
  profilePath,
  onClose,
  onCreate,
  onRefresh,
  onRestore,
  onReveal,
  onCopy,
}: {
  open: boolean
  backups: ModSettingsBackupInfo[]
  loading: boolean
  profilePath?: string
  onClose: () => void
  onCreate: () => void
  onRefresh: () => void
  onRestore: (backup: ModSettingsBackupInfo) => void
  onReveal: (path: string) => void
  onCopy: (path: string) => void
}) {
  if (!open) return null

  return (
    <Modal title="modsettings 备份管理" open onClose={onClose} width="max-w-3xl">
      <div className="space-y-4 text-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground/80 mb-1">当前配置文件</div>
            <div className="rounded bg-background px-2 py-1 text-xs text-muted-foreground font-mono break-all border border-border/75">
              {profilePath || '未选择'}
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button size="sm" variant="ghost" onClick={onRefresh} disabled={loading}>
              刷新
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={onCreate}
              disabled={loading || !profilePath}
            >
              新建备份
            </Button>
          </div>
        </div>

        <div className="rounded border border-border/75 overflow-hidden">
          {loading ? (
            <div className="px-3 py-6 text-center text-muted-foreground">正在读取备份...</div>
          ) : backups.length === 0 ? (
            <div className="px-3 py-6 text-center text-muted-foreground space-y-1">
              <div>当前 profile 还没有备份。</div>
              <div className="text-xs text-muted-foreground/80">
                导出或手动创建备份后，可在这里恢复最近版本或定位备份文件。
              </div>
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-border-subtle">
              {backups.map((backup) => (
                <div key={backup.filePath} className="px-3 py-2.5 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-foreground truncate">{backup.fileName}</div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground/80">
                      <span>{formatBackupTime(backup.createdAt)}</span>
                      <span>{formatBackupSize(backup.size)}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground/80 font-mono truncate">
                      {backup.filePath}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => onCopy(backup.filePath)}>
                      复制
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onReveal(backup.filePath)}>
                      定位
                    </Button>
                    <Button size="sm" variant="primary" onClick={() => onRestore(backup)}>
                      恢复
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-border/75 pt-3">
          <Button size="sm" variant="ghost" onClick={onClose}>
            关闭
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export function RecoveryCenterModal({
  open,
  profilePath,
  lastDeploymentSession,
  lastDeploymentSessionContext,
  canRollbackDeployment,
  lastDeployedOrderName,
  lastDeployedOrderStatus,
  currentOrderStatus,
  orderSnapshots,
  backups,
  backupsLoading,
  onClose,
  onOpenSettings,
  onRefreshBackups,
  onCreateBackup,
  onExportToGame,
  onOpenBackups,
  onRollbackDeployment,
  onRestoreLastDeployedOrder,
  onRestoreOrderSnapshot,
  onRestoreLatestOrderSnapshot,
  onClearOrderSnapshots,
  onRestoreBackup,
}: {
  open: boolean
  profilePath?: string
  lastDeploymentSession: LastDeploymentSession | null
  lastDeploymentSessionContext: {
    tone: 'muted' | 'warning' | 'ok'
    title: string
    detail: string
  }
  canRollbackDeployment: boolean
  lastDeployedOrderName: string
  lastDeployedOrderStatus: {
    tone: 'muted' | 'warning' | 'ok'
    title: string
    detail: string
    recoveryAction: 'none' | 'open-settings' | 'rollback-or-backup' | 'restore-last-deployed-order'
  }
  currentOrderStatus: {
    tone: 'muted' | 'warning' | 'ok'
    title: string
    detail: string
    summaryChips: string[]
    recommendedAction:
      | 'none'
      | 'restore-last-deployed-order'
      | 'restore-latest-order-snapshot'
      | 'rollback-or-backup'
      | 'rebuild-recovery-chain'
  }
  orderSnapshots: OrderSnapshot[]
  backups: ModSettingsBackupInfo[]
  backupsLoading: boolean
  onClose: () => void
  onOpenSettings: () => void
  onRefreshBackups: () => void
  onCreateBackup: () => void
  onExportToGame: () => void
  onOpenBackups: () => void
  onRollbackDeployment: () => void
  onRestoreLastDeployedOrder: () => void
  onRestoreOrderSnapshot: (snapshot: OrderSnapshot) => void
  onRestoreLatestOrderSnapshot: () => void
  onClearOrderSnapshots: () => void
  onRestoreBackup: (backup?: ModSettingsBackupInfo) => void
}) {
  const [backupsExpanded, setBackupsExpanded] = useState(false)
  if (!open) return null

  const latestBackup = backups[0]
  const latestSnapshot = orderSnapshots[0]
  const backupSection = describeRecoveryCenterBackups({
    backupsLoading,
    backups,
    expanded: backupsExpanded,
  })
  const lastDeployedActions = buildLastDeployedRecoveryActions({
    recoveryAction: lastDeployedOrderStatus.recoveryAction,
    canRollbackDeployment,
    hasBackup: Boolean(latestBackup),
    backupsLoading,
  })
  const recommendedActionLabel =
    currentOrderStatus.recommendedAction === 'restore-last-deployed-order'
      ? '建议优先恢复最近已部署顺序'
      : currentOrderStatus.recommendedAction === 'restore-latest-order-snapshot'
        ? '建议优先恢复最近快照'
        : currentOrderStatus.recommendedAction === 'rollback-or-backup'
          ? '建议优先回滚或恢复备份'
          : currentOrderStatus.recommendedAction === 'rebuild-recovery-chain'
            ? '建议优先重建恢复链'
            : ''

  return (
    <Modal title="恢复中心" open onClose={onClose} width="max-w-4xl">
      <div className="space-y-4 text-sm">
        <div className="rounded border border-border/75 bg-secondary px-3 py-2">
          <div className="text-xs text-muted-foreground/80">当前配置文件</div>
          <div className="mt-1 break-all font-mono text-xs text-muted-foreground">
            {profilePath || '未选择配置文件'}
          </div>
          <div className="mt-2 text-[11px] text-muted-foreground/80">
            当导入顺序、回写 `modsettings.lsx`、切换配置文件
            或导出到游戏后出现问题，可以按影响范围从上到下选择恢复层级。
          </div>
        </div>

        <div className="grid gap-3.5 md:grid-cols-2">
          <RecoveryCard
            title="0. 当前顺序状态"
            description="先判断你现在界面里的顺序，究竟更接近“最近部署到游戏的真实顺序”，还是更接近“最近一次界面恢复点”。这样可以减少误用恢复层级。 "
            footer={currentOrderStatus.title}
          >
            <div className="space-y-2">
              <div
                className={`rounded border px-2 py-2 text-[11px] ${
                  currentOrderStatus.tone === 'ok'
                    ? 'border-success/30 bg-success/5 text-success'
                    : currentOrderStatus.tone === 'warning'
                      ? 'border-warning/30 bg-warning/5 text-warning'
                      : 'border-border/75 bg-background text-muted-foreground/80'
                }`}
              >
                {recommendedActionLabel && (
                  <div className="mb-2">
                    <Badge variant={currentOrderStatus.tone === 'warning' ? 'warning' : 'info'}>
                      {recommendedActionLabel}
                    </Badge>
                  </div>
                )}
                {currentOrderStatus.summaryChips.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {currentOrderStatus.summaryChips.map((chip) => (
                      <Badge key={chip} variant="default">
                        {chip}
                      </Badge>
                    ))}
                  </div>
                )}
                {currentOrderStatus.detail}
              </div>
              {recommendedActionLabel && (
                <div className="text-[11px] text-muted-foreground/80">
                  当前最值得先做的动作已经放在下面的主按钮位置，处理完后再考虑其它恢复层级。
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {currentOrderStatus.recommendedAction === 'restore-last-deployed-order' && (
                  <Button size="sm" variant="primary" onClick={onRestoreLastDeployedOrder}>
                    恢复最近已部署顺序
                  </Button>
                )}
                {currentOrderStatus.recommendedAction === 'restore-latest-order-snapshot' && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={onRestoreLatestOrderSnapshot}
                    disabled={!latestSnapshot}
                  >
                    恢复最近快照
                  </Button>
                )}
                {currentOrderStatus.recommendedAction === 'rollback-or-backup' && (
                  <>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={onRollbackDeployment}
                      disabled={!canRollbackDeployment}
                    >
                      回滚最近部署
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onRestoreBackup(latestBackup)}
                      disabled={!latestBackup || backupsLoading}
                    >
                      恢复最新备份
                    </Button>
                  </>
                )}
                {currentOrderStatus.recommendedAction === 'rebuild-recovery-chain' && (
                  <>
                    <Button size="sm" variant="primary" onClick={onExportToGame}>
                      重新导出到游戏
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={onCreateBackup}
                      disabled={!profilePath}
                    >
                      先创建备份
                    </Button>
                  </>
                )}
              </div>
            </div>
          </RecoveryCard>

          <RecoveryCard
            title="1. 最近部署回滚"
            description="恢复到最近一次“导出到游戏”之前自动创建的 modsettings 备份。适合游戏内加载顺序出问题、但界面顺序本身是正确的情况。"
            footer={
              lastDeploymentSession
                ? `最近部署：${formatLastDeploymentSummary(lastDeploymentSession)}`
                : '当前没有记录到最近一次部署'
            }
          >
            <div className="space-y-2">
              <div
                className={`rounded border px-2 py-2 text-[11px] ${
                  lastDeploymentSessionContext.tone === 'ok'
                    ? 'border-success/30 bg-success/5 text-success'
                    : lastDeploymentSessionContext.tone === 'warning'
                      ? 'border-warning/30 bg-warning/5 text-warning'
                      : 'border-border/75 bg-background text-muted-foreground/80'
                }`}
              >
                <div className="font-medium">{lastDeploymentSessionContext.title}</div>
                <div className="mt-1">{lastDeploymentSessionContext.detail}</div>
              </div>
              <div className="rounded border border-border/75 bg-background px-2 py-2 text-[11px] text-muted-foreground/80">
                {lastDeploymentSession?.backupPath || '无可回滚备份路径'}
              </div>
              <Button
                size="sm"
                variant="primary"
                onClick={onRollbackDeployment}
                disabled={!canRollbackDeployment}
              >
                回滚最近部署
              </Button>
            </div>
          </RecoveryCard>

          <RecoveryCard
            title="2. modsettings 备份"
            description="恢复当前 profile 的历史 modsettings 备份。适合已经写坏 profile 文件，或想回到更早的已知稳定版本。"
            footer={
              backupsLoading
                ? '正在读取备份...'
                : latestBackup
                  ? `最新备份：${latestBackup.fileName}`
                  : '当前 profile 还没有备份'
            }
          >
            <div className="space-y-2">
              <div className="rounded border border-border/75 bg-background px-2 py-2 text-[11px] text-muted-foreground/80">
                {backupsLoading
                  ? '正在加载备份列表...'
                  : latestBackup?.filePath || '暂无可恢复的 modsettings 备份'}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => onRestoreBackup(latestBackup)}
                  disabled={!latestBackup || backupsLoading}
                >
                  恢复最新备份
                </Button>
                <Button size="sm" variant="ghost" onClick={onCreateBackup} disabled={!profilePath}>
                  新建备份
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={onRefreshBackups}
                  disabled={!profilePath || backupsLoading}
                >
                  刷新
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setBackupsExpanded((expanded) => !expanded)}
                  disabled={!backupSection.canToggleExpanded}
                >
                  {backupSection.toggleLabel}
                </Button>
                <Button size="sm" variant="ghost" onClick={onOpenBackups} disabled={!profilePath}>
                  管理全部备份
                </Button>
              </div>
            </div>
          </RecoveryCard>

          <RecoveryCard
            title="3. 顺序快照"
            description="恢复导入顺序、切换顺序或切换配置文件 之前的界面顺序状态。适合撤销刚刚的批量操作或导入结果。"
            footer={
              latestSnapshot ? `最近快照：${latestSnapshot.reason}` : '当前没有可恢复的顺序快照'
            }
          >
            <div className="space-y-2">
              <div className="rounded border border-border/75 bg-background px-2 py-2 text-[11px] text-muted-foreground/80">
                {latestSnapshot
                  ? `${latestSnapshot.referenceName} · ${new Date(latestSnapshot.createdAt).toLocaleString()}`
                  : '快照会在导入顺序、应用顺序和切换配置文件 前自动创建'}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={onRestoreLatestOrderSnapshot}
                  disabled={!latestSnapshot}
                >
                  恢复最近快照
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={onClearOrderSnapshots}
                  disabled={orderSnapshots.length === 0}
                >
                  清空快照
                </Button>
              </div>
            </div>
          </RecoveryCard>

          <RecoveryCard
            title="4. 最近已部署顺序"
            description="把最近一次真正写到游戏里的顺序重新载回界面。适合你已经在界面里做了很多试验，但想回到“游戏当前实际正在用”的那套顺序。"
            footer={lastDeployedOrderStatus.title}
          >
            <div className="space-y-2">
              <div
                className={`rounded border px-2 py-2 text-[11px] ${
                  lastDeployedOrderStatus.tone === 'ok'
                    ? 'border-success/30 bg-success/5 text-success'
                    : lastDeployedOrderStatus.tone === 'warning'
                      ? 'border-warning/30 bg-warning/5 text-warning'
                      : 'border-border/75 bg-background text-muted-foreground/80'
                }`}
              >
                <div className="font-medium">
                  {lastDeployedOrderName || '没有可恢复的最近部署顺序'}
                </div>
                <div className="mt-1">{lastDeployedOrderStatus.detail}</div>
              </div>
              {lastDeployedActions.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {lastDeployedActions.map((action) => (
                    <Button
                      key={action.key}
                      size="sm"
                      variant={action.variant}
                      disabled={action.disabled}
                      onClick={() => {
                        if (action.key === 'restore-last-deployed-order') {
                          onRestoreLastDeployedOrder()
                          return
                        }
                        if (action.key === 'rollback-deployment') {
                          onRollbackDeployment()
                          return
                        }
                        if (action.key === 'restore-latest-backup') {
                          onRestoreBackup(latestBackup)
                          return
                        }
                        if (action.key === 'open-settings') {
                          onOpenSettings()
                        }
                      }}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : (
                <Button size="sm" variant="primary" onClick={onRestoreLastDeployedOrder} disabled>
                  恢复最近已部署顺序
                </Button>
              )}
            </div>
          </RecoveryCard>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded border border-border/75 overflow-hidden">
            <div className="border-b border-border/75 bg-secondary px-3 py-2">
              <div className="text-xs font-medium text-foreground">最近顺序快照</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground/80">
                优先用于撤销最近一次导入、切换、应用顺序之类的界面状态变更。
              </div>
            </div>
            {orderSnapshots.length === 0 ? (
              <div className="px-3 py-4 text-xs text-muted-foreground/80">当前没有快照历史。</div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-border-subtle">
                {orderSnapshots.map((snapshot) => (
                  <div key={snapshot.id} className="flex items-start gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs text-foreground">{snapshot.reason}</div>
                      <div className="mt-1 text-[11px] text-muted-foreground/80">
                        {snapshot.referenceName} · {new Date(snapshot.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onRestoreOrderSnapshot(snapshot)}
                    >
                      恢复
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded border border-border/75 overflow-hidden">
            <div className="border-b border-border/75 bg-secondary px-3 py-2">
              <div className="text-xs font-medium text-foreground">最近 modsettings 备份</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground/80">
                适合恢复 profile 文件本身，通常会影响游戏真正读取到的顺序。
              </div>
            </div>
            {backupsLoading ? (
              <div className="px-3 py-4 text-xs text-muted-foreground/80">正在读取备份...</div>
            ) : backups.length === 0 ? (
              <div className="px-3 py-4 text-xs text-muted-foreground/80">
                当前 profile 还没有可恢复的备份。
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-border-subtle">
                {backupSection.visibleBackups.map((backup) => (
                  <div key={backup.filePath} className="flex items-start gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs text-foreground">{backup.fileName}</div>
                      <div className="mt-1 text-[11px] text-muted-foreground/80">
                        {formatBackupTime(backup.createdAt)} · {formatBackupSize(backup.size)}
                      </div>
                      <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground/80">
                        {backup.filePath}
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => onRestoreBackup(backup)}>
                      恢复
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end border-t border-border/75 pt-3">
          <Button size="sm" variant="ghost" onClick={onClose}>
            关闭
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function RecoveryCard({
  title,
  description,
  footer,
  children,
}: {
  title: string
  description: string
  footer: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded border border-border/75 bg-secondary p-3">
      <div className="text-xs font-medium text-foreground">{title}</div>
      <div className="mt-1 text-[11px] leading-5 text-muted-foreground/80">{description}</div>
      <div className="mt-3">{children}</div>
      <div className="mt-3 text-[11px] text-muted-foreground/80">{footer}</div>
    </div>
  )
}

function formatBackupTime(createdAt: number) {
  if (!createdAt) return '时间未知'
  return new Date(createdAt * 1000).toLocaleString()
}

function formatBackupSize(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-border/75 bg-secondary px-3 py-2">
      <div className="text-xs text-muted-foreground/80">{label}</div>
      <div className="text-sm text-foreground mt-1">{value}</div>
    </div>
  )
}

function PathLine({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground/80 mb-1">{label}</div>
      <div className="rounded bg-background px-2 py-1 text-xs text-muted-foreground font-mono break-all border border-border/75">
        {value}
      </div>
    </div>
  )
}

function ListSection({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <div className="text-xs font-medium text-muted-foreground mb-1">{title}</div>
      <div className="max-h-32 overflow-y-auto rounded border border-border/75 divide-y divide-border-subtle">
        {items.map((item) => (
          <div key={item} className="px-2 py-1.5 text-xs text-muted-foreground break-all">
            {item}
          </div>
        ))}
      </div>
    </div>
  )
}
