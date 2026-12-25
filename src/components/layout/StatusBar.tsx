import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  BellDot,
  Copy,
  FilterX,
  History,
  ScrollText,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { formatLastDeploymentSummary } from '../../lib/deploymentSession'
import { describeLastDeployedOrderStatus } from '../../lib/lastDeployedOrderStatus'
import { buildModHealthSummary, getModHealthIssueCount } from '../../lib/modHealth'
import { signatureForLoadOrder } from '../../lib/importedLoadOrders'
import { isOverrideMod } from '../../lib/modOverrides'
import { formatLogTimestamp } from '../../lib/uiLogs'

export function StatusBar() {
  const {
    activeMods,
    inactiveMods,
    missingMods,
    skippedMods,
    activeFilter,
    inactiveFilter,
    adventureMods,
    selectedAdventureModUuid,
    loadOrders,
    setActiveFilter,
    setInactiveFilter,
    lastOrderSnapshot,
    orderSnapshots,
    restoreLastOrderSnapshot,
    restoreOrderSnapshot,
    clearOrderSnapshots,
  } = useModStore()
  const { currentProfile, settings } = useSettingsStore()
  const {
    selectedActiveMods,
    selectedInactiveMods,
    openMissingMods,
    openSkippedMods,
    openModHealth,
    isLoading,
    loadingMessage,
    modUpdatesCount,
    addAlert,
    setTab,
    logs,
    openLogs,
  } = useUIStore()

  const total = activeMods.length + inactiveMods.length
  const hasActiveFilter = activeFilter.trim().length > 0
  const hasInactiveFilter = inactiveFilter.trim().length > 0
  const overrides = activeMods.filter(isOverrideMod).length
  const healthSummary = buildModHealthSummary({
    activeMods,
    inactiveMods,
    adventureMods,
    selectedAdventureModUuid,
  })
  const healthIssueCount = getModHealthIssueCount(healthSummary)
  const lastExportedSnapshotPath = settings.loadOrderPath
    ? `${settings.loadOrderPath}\\LastExported.json`.toLowerCase()
    : ''
  const lastExportedSnapshotOrder = loadOrders.find(
    (order) => order.filePath?.toLowerCase() === lastExportedSnapshotPath,
  )
  const lastExportedSnapshotSignature = lastExportedSnapshotOrder
    ? signatureForLoadOrder(lastExportedSnapshotOrder)
    : ''
  const lastDeployedOrderStatus = describeLastDeployedOrderStatus({
    session: settings.lastDeploymentSession,
    loadOrderPath: settings.loadOrderPath,
    snapshotSignature: lastExportedSnapshotSignature,
    currentProfilePath: currentProfile,
  })

  const activeSelected = activeMods.filter((m) => selectedActiveMods.includes(m.uuid)).length
  const inactiveSelected = inactiveMods.filter((m) => selectedInactiveMods.includes(m.uuid)).length
  const latestLog = logs[logs.length - 1]
  const [snapshotMenuOpen, setSnapshotMenuOpen] = useState(false)
  const snapshotButtonRef = useRef<HTMLButtonElement>(null)
  const [snapshotMenuPos, setSnapshotMenuPos] = useState({ top: 0, right: 0 })

  useEffect(() => {
    if (!snapshotMenuOpen) return

    const handlePointerDown = (event: MouseEvent) => {
      if (snapshotButtonRef.current?.contains(event.target as Node)) return
      const dropdown = document.getElementById('order-snapshot-dropdown')
      if (dropdown && !dropdown.contains(event.target as Node)) {
        setSnapshotMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [snapshotMenuOpen])

  useEffect(() => {
    if (!snapshotMenuOpen || !snapshotButtonRef.current) return
    const rect = snapshotButtonRef.current.getBoundingClientRect()
    setSnapshotMenuPos({
      top: rect.top - 4,
      right: window.innerWidth - rect.right,
    })
  }, [snapshotMenuOpen])

  async function copyCurrentProfile() {
    if (!currentProfile) return
    try {
      await writeText(currentProfile)
      addAlert('success', '已复制当前配置文件名')
    } catch {
      addAlert('warning', '复制配置文件名失败')
    }
  }

  function clearFilters() {
    setActiveFilter('')
    setInactiveFilter('')
    addAlert('success', '已清空筛选')
  }

  function restoreSnapshot() {
    const restored = restoreLastOrderSnapshot()
    if (!restored) {
      addAlert('warning', '当前没有可恢复的顺序快照')
      return
    }
    addAlert('success', `已恢复快照：${lastOrderSnapshot?.reason || '最近一次顺序快照'}`, 9000)
  }

  function restoreSnapshotById(snapshotId: string, reason: string) {
    const restored = restoreOrderSnapshot(snapshotId)
    if (!restored) {
      addAlert('warning', '选中的顺序快照已不可用')
      return
    }
    setSnapshotMenuOpen(false)
    addAlert('success', `已恢复快照：${reason}`, 9000)
  }

  async function clearSnapshotHistory() {
    const confirmed = await useUIStore.getState().requestConfirm({
      title: '清空顺序快照',
      message: '这会移除最近保存的顺序恢复点列表，但不会改动当前已激活顺序。是否继续？',
      confirmText: '清空快照',
      cancelText: '取消',
      danger: true,
    })
    if (confirmed !== 'confirm') return

    clearOrderSnapshots()
    setSnapshotMenuOpen(false)
    addAlert('success', '已清空顺序快照历史')
  }

  const snapshotDropdown =
    snapshotMenuOpen &&
    createPortal(
      <>
        <div className="fixed inset-0 z-[60]" onClick={() => setSnapshotMenuOpen(false)} />
        <div
          id="order-snapshot-dropdown"
          className="fixed z-[70] w-80 rounded border border-border bg-surface shadow-xl"
          style={{
            top: `${snapshotMenuPos.top}px`,
            right: `${snapshotMenuPos.right}px`,
            transform: 'translateY(-100%)',
          }}
        >
          <div className="border-b border-border-subtle px-3 py-2">
            <div className="text-xs font-medium text-text">最近顺序快照</div>
            <div className="mt-0.5 text-[11px] text-text-faint">
              连续导入、切换顺序或切换 profile 之后，可以从这里恢复较早的状态。
            </div>
          </div>
          <div className="max-h-72 overflow-y-auto">
            {orderSnapshots.length === 0 ? (
              <div className="px-3 py-3 text-xs text-text-faint">当前还没有可恢复的顺序快照。</div>
            ) : (
              orderSnapshots.map((snapshot) => (
                <button
                  key={snapshot.id}
                  type="button"
                  onClick={() => restoreSnapshotById(snapshot.id, snapshot.reason)}
                  className="flex w-full items-start gap-2 border-b border-border-subtle px-3 py-2 text-left hover:bg-surface-2 transition-colors"
                >
                  <History size={12} className="mt-0.5 shrink-0 text-warning" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs text-text">{snapshot.reason}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-text-faint">
                      {snapshot.referenceName} · {new Date(snapshot.createdAt).toLocaleString()}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-[11px] text-text-faint">最多保留最近 8 个恢复点</span>
            <button
              type="button"
              onClick={() => void clearSnapshotHistory()}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-danger hover:bg-danger/10 transition-colors"
            >
              <Trash2 size={11} />
              清空历史
            </button>
          </div>
        </div>
      </>,
      document.body,
    )

  return (
    <div className="flex items-center flex-wrap gap-x-4 gap-y-0.5 px-3 py-1 bg-bg-subtle border-t border-border-subtle text-xs text-text-faint shrink-0 min-w-0 overflow-hidden">
      {isLoading ? (
        <span className="text-accent animate-pulse">{loadingMessage || '加载中...'}</span>
      ) : (
        <>
          <span>
            已激活：<span className="text-text">{activeMods.length}</span>
            {activeSelected > 0 && (
              <span className="text-accent ml-1">(已选 {activeSelected})</span>
            )}
          </span>
          <span>
            未激活：<span className="text-text">{inactiveMods.length}</span>
            {inactiveSelected > 0 && (
              <span className="text-accent ml-1">(已选 {inactiveSelected})</span>
            )}
          </span>
          <span>
            总计：<span className="text-text">{total}</span>
          </span>
          {adventureMods.length > 0 && (
            <span>
              战役：<span className="text-text">{adventureMods.length}</span>
            </span>
          )}
          {overrides > 0 && (
            <span>
              Overrides：<span className="text-accent">{overrides}</span>
            </span>
          )}
          <button
            type="button"
            onClick={openModHealth}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors ${
              healthIssueCount > 0
                ? 'text-warning hover:bg-warning/10'
                : 'text-success hover:bg-success/10'
            }`}
            title="打开模组健康检查"
          >
            <ShieldCheck size={11} />
            健康：
            <span className={healthIssueCount > 0 ? 'text-warning' : 'text-success'}>
              {healthIssueCount}
            </span>
          </button>
          {modUpdatesCount > 0 && (
            <button
              type="button"
              onClick={() => setTab('updates')}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-info hover:bg-info/10 transition-colors"
              title="打开模组更新视图"
            >
              <BellDot size={11} />
              更新来源：<span className="text-info">{modUpdatesCount}</span>
            </button>
          )}
          {(hasActiveFilter || hasInactiveFilter) && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-warning hover:bg-warning/10 transition-colors"
              title="清空当前筛选"
            >
              <FilterX size={11} />
              已启用筛选
            </button>
          )}
        </>
      )}

      <div className="flex-1" />

      {missingMods.length > 0 && (
        <button
          onClick={openMissingMods}
          className="flex items-center gap-1 text-warning hover:text-warning/80 transition-colors"
        >
          <AlertTriangle size={12} />
          {missingMods.length} 个缺失模组
        </button>
      )}

      {skippedMods.length > 0 && (
        <button
          onClick={openSkippedMods}
          className="flex items-center gap-1 text-warning hover:text-warning/80 transition-colors"
        >
          <AlertTriangle size={12} />
          {skippedMods.length} 个模组文件未加载
        </button>
      )}

      {currentProfile && (
        <button
          type="button"
          onClick={() => void copyCurrentProfile()}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-surface-2 transition-colors"
          title="复制当前配置文件名"
        >
          <Copy size={11} />
          配置文件：<span className="text-text">{currentProfile}</span>
        </button>
      )}

      {settings.lastDeploymentSession && (
        <span
          className={`rounded px-1.5 py-0.5 ${
            lastDeployedOrderStatus.tone === 'ok'
              ? 'bg-success/10 text-success'
              : lastDeployedOrderStatus.tone === 'warning'
                ? 'bg-warning/10 text-warning'
                : 'bg-info/10 text-info'
          }`}
          title={`${formatLastDeploymentSummary(settings.lastDeploymentSession)}\n${lastDeployedOrderStatus.detail}\n${settings.lastDeploymentSession.backupPath}`}
        >
          最近部署：{lastDeployedOrderStatus.title}
        </span>
      )}

      {lastOrderSnapshot && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={restoreSnapshot}
            className="rounded bg-warning/10 px-1.5 py-0.5 text-warning hover:bg-warning/15 transition-colors"
            title={`${lastOrderSnapshot.referenceName} · ${new Date(lastOrderSnapshot.createdAt).toLocaleString()}`}
          >
            顺序快照：{lastOrderSnapshot.reason}
          </button>
          {orderSnapshots.length > 1 && (
            <button
              ref={snapshotButtonRef}
              type="button"
              onClick={() => setSnapshotMenuOpen((open) => !open)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-warning hover:bg-warning/10 transition-colors"
              title="查看最近顺序快照历史"
            >
              <History size={11} />
              {orderSnapshots.length}
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={openLogs}
        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-surface-2 transition-colors min-w-0"
        title="打开应用日志"
      >
        <ScrollText size={11} />
        <span>
          日志：<span className="text-text">{logs.length}</span>
        </span>
        {latestLog && (
          <span className="max-w-64 truncate text-text-faint">
            [{formatLogTimestamp(latestLog.timestamp)}] {latestLog.message}
          </span>
        )}
      </button>
      {snapshotDropdown}
    </div>
  )
}
