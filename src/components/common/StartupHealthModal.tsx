import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  FolderSearch,
  Settings2,
  ShieldAlert,
  Wrench,
} from 'lucide-react'
import { Button, Badge } from './index'
import { Modal } from './Modal'
import type { StartupHealthReport } from '../../lib/startupHealth'
import { buildStartupRecoveryGuidance } from '../../lib/startupRecoveryGuidance'
import type { AppSettings } from '../../types'

interface Props {
  open: boolean
  report: StartupHealthReport | null
  applying: boolean
  repairing: boolean
  onClose: () => void
  onOpenSettings: () => void
  onOpenRecoveryCenter: () => void
  onApplyDetectedPaths: () => void
  onDeleteModCrashSanityCheck: () => void
  currentSettings: AppSettings
}

export function StartupHealthModal({
  open,
  report,
  applying,
  repairing,
  onClose,
  onOpenSettings,
  onOpenRecoveryCenter,
  onApplyDetectedPaths,
  onDeleteModCrashSanityCheck,
  currentSettings,
}: Props) {
  if (!report) return null

  const suggestedEntries = Object.entries(report.suggestedSettings)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => ({
      key,
      label: formatSettingLabel(key),
      value: value!,
      currentValue: currentSettings[key as keyof AppSettings] as string,
    }))
    .filter((entry) => entry.value !== entry.currentValue)
  const hasRecoveryOptions = Boolean(
    currentSettings.lastDeploymentSession ||
    (currentSettings.profilesPath.trim() && currentSettings.currentProfilePath.trim()),
  )
  const recoveryGuidance = buildStartupRecoveryGuidance({
    canLoadMods: report.canLoadMods,
    blockingReason: report.blockingReason,
    canAutoDetectPaths: report.canAutoDetectPaths,
    canDeleteModCrashSanityCheck: report.canDeleteModCrashSanityCheck,
    missingRequiredItems: report.missingRequiredItems,
    hasRecoveryOptions,
  })

  return (
    <Modal
      title={report.canLoadMods ? '启动环境检查' : '需要先修复启动环境'}
      open={open}
      onClose={onClose}
      width="max-w-3xl"
    >
      <div className="space-y-4">
        <div
          className={`rounded-lg border px-4 py-3 ${
            report.status === 'error'
              ? 'border-danger/40 bg-danger/5'
              : report.status === 'warning'
                ? 'border-warning/40 bg-warning/5'
                : 'border-success/40 bg-success/5'
          }`}
        >
          <div className="flex items-start gap-3">
            {report.status === 'error' ? (
              <ShieldAlert size={18} className="text-danger shrink-0 mt-0.5" />
            ) : report.status === 'warning' ? (
              <CircleAlert size={18} className="text-warning shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 size={18} className="text-success shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-sm font-medium text-text">{report.summary}</div>
              {report.blockingReason && (
                <p className="text-xs text-text-faint mt-1">{report.blockingReason}</p>
              )}
            </div>
          </div>
        </div>

        {suggestedEntries.length > 0 && (
          <section className="rounded-lg border border-border-subtle bg-surface-2 p-4">
            <div className="flex items-center gap-2 text-sm text-text mb-3">
              <FolderSearch size={15} />
              检测到可直接应用的路径
            </div>
            <div className="space-y-2">
              {suggestedEntries.map((entry) => (
                <div
                  key={entry.key}
                  className="rounded border border-border-subtle bg-surface px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-text-muted">{entry.label}</span>
                    <Badge variant="info">可自动补全</Badge>
                  </div>
                  <div className="text-xs font-mono text-text mt-1 break-all">{entry.value}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {(report.missingRequiredItems.length > 0 || report.warningItems.length > 0) && (
          <section className="rounded-lg border border-border-subtle bg-surface-2 p-4">
            <div className="flex items-center gap-2 text-sm text-text mb-3">
              <AlertTriangle size={15} />
              当前问题与建议
            </div>
            <div className="space-y-2">
              {report.missingRequiredItems.map((item) => (
                <DiagnosticCard
                  key={item.id}
                  status="error"
                  label={item.label}
                  message={item.message}
                  path={item.path}
                />
              ))}
              {report.warningItems.map((item) => (
                <DiagnosticCard
                  key={item.id}
                  status="warning"
                  label={item.label}
                  message={item.message}
                  path={item.path}
                />
              ))}
            </div>
          </section>
        )}

        {recoveryGuidance.length > 0 && (
          <section className="rounded-lg border border-border-subtle bg-surface-2 p-4">
            <div className="flex items-center gap-2 text-sm text-text mb-3">
              <Wrench size={15} />
              建议修复顺序
            </div>
            <div className="space-y-2">
              {recoveryGuidance.map((item) => (
                <div
                  key={item.title}
                  className={`rounded border px-3 py-2 ${
                    item.tone === 'warning'
                      ? 'border-warning/30 bg-warning/5'
                      : item.tone === 'info'
                        ? 'border-info/30 bg-info/5'
                        : 'border-border-subtle bg-surface'
                  }`}
                >
                  <div className="text-sm text-text">{item.title}</div>
                  <div className="mt-1 text-xs text-text-faint">{item.detail}</div>
                  {item.actionKey && (
                    <div className="mt-2">
                      {(() => {
                        const actionKey = item.actionKey
                        return (
                          <Button
                            size="sm"
                            variant={actionKey === 'open-settings' ? 'ghost' : 'secondary'}
                            onClick={() =>
                              handleGuidanceAction(actionKey, {
                                onOpenSettings,
                                onOpenRecoveryCenter,
                                onApplyDetectedPaths,
                                onDeleteModCrashSanityCheck,
                              })
                            }
                            disabled={
                              (actionKey === 'apply-detected-paths' &&
                                (applying || suggestedEntries.length === 0)) ||
                              (actionKey === 'clear-mod-crash-sanity-check' &&
                                (repairing || !report.canDeleteModCrashSanityCheck))
                            }
                          >
                            {formatGuidanceActionLabel(actionKey, applying, repairing)}
                          </Button>
                        )
                      })()}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-wrap justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={onOpenSettings}>
              <Settings2 size={13} />
              打开设置
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={onApplyDetectedPaths}
              disabled={applying || suggestedEntries.length === 0}
            >
              <Wrench size={13} />
              {applying ? '应用中...' : '应用检测到的路径'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={onDeleteModCrashSanityCheck}
              disabled={repairing || !report.canDeleteModCrashSanityCheck}
              title={report.appDataGameFolder || '需要先配置 Profiles 或 AppData 覆盖路径'}
            >
              <ShieldAlert size={13} />
              {repairing ? '清理中...' : '清理 ModCrashSanityCheck'}
            </Button>
          </div>
          <Button size="sm" onClick={onClose}>
            {report.canLoadMods ? '继续进入管理器' : '稍后手动修复'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function handleGuidanceAction(
  actionKey:
    | 'apply-detected-paths'
    | 'open-settings'
    | 'clear-mod-crash-sanity-check'
    | 'open-recovery-center',
  handlers: {
    onOpenSettings: () => void
    onOpenRecoveryCenter: () => void
    onApplyDetectedPaths: () => void
    onDeleteModCrashSanityCheck: () => void
  },
) {
  switch (actionKey) {
    case 'apply-detected-paths':
      handlers.onApplyDetectedPaths()
      return
    case 'clear-mod-crash-sanity-check':
      handlers.onDeleteModCrashSanityCheck()
      return
    case 'open-recovery-center':
      handlers.onOpenRecoveryCenter()
      return
    case 'open-settings':
    default:
      handlers.onOpenSettings()
  }
}

function formatGuidanceActionLabel(
  actionKey:
    | 'apply-detected-paths'
    | 'open-settings'
    | 'clear-mod-crash-sanity-check'
    | 'open-recovery-center',
  applying: boolean,
  repairing: boolean,
) {
  switch (actionKey) {
    case 'apply-detected-paths':
      return applying ? '应用中...' : '立即应用'
    case 'clear-mod-crash-sanity-check':
      return repairing ? '清理中...' : '立即清理'
    case 'open-recovery-center':
      return '打开恢复中心'
    case 'open-settings':
    default:
      return '打开设置'
  }
}

function DiagnosticCard({
  status,
  label,
  message,
  path,
}: {
  status: 'error' | 'warning'
  label: string
  message: string
  path?: string
}) {
  return (
    <div
      className={`rounded border px-3 py-2 ${
        status === 'error' ? 'border-danger/30 bg-danger/5' : 'border-warning/30 bg-warning/5'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-text">{label}</span>
        <Badge variant={status === 'error' ? 'error' : 'warning'}>
          {status === 'error' ? '阻塞' : '建议'}
        </Badge>
      </div>
      <div className="text-xs text-text-faint mt-1">{message}</div>
      {path && <div className="text-xs font-mono text-text-muted mt-1 break-all">{path}</div>}
    </div>
  )
}

function formatSettingLabel(key: string) {
  switch (key) {
    case 'gameDataPath':
      return '游戏 Data 目录'
    case 'gameExecutablePath':
      return '游戏可执行文件'
    case 'modsPath':
      return '模组目录'
    case 'profilesPath':
      return 'Profiles 目录'
    default:
      return key
  }
}
