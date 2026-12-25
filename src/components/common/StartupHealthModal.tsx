import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  FolderSearch,
  Settings2,
  ShieldAlert,
  Wrench,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { AppDialog as Modal } from '@/components/ui/dialog'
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
      title={report.canLoadMods ? '启动环境自检' : '启动环境修复向导'}
      open={open}
      onClose={onClose}
      width="max-w-3xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={onOpenSettings}>
              <Settings2 className="size-3.5" /> 打开设置
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={onApplyDetectedPaths}
              disabled={applying || suggestedEntries.length === 0}
            >
              <Wrench className="size-3.5" />
              {applying ? '应用中...' : '一键应用检测路径'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onDeleteModCrashSanityCheck}
              disabled={repairing || !report.canDeleteModCrashSanityCheck}
            >
              <ShieldAlert className="size-3.5" />
              {repairing ? '清理中...' : '清理启动崩溃安全检查锁'}
            </Button>
          </div>
          <Button size="sm" variant="primary" onClick={onClose}>
            {report.canLoadMods ? '进入管理器' : '稍后手动配置'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Alert
          variant={
            report.status === 'error'
              ? 'destructive'
              : report.status === 'warning'
                ? 'warning'
                : 'success'
          }
        >
          {report.status === 'error' ? (
            <ShieldAlert className="size-4" />
          ) : report.status === 'warning' ? (
            <CircleAlert className="size-4" />
          ) : (
            <CheckCircle2 className="size-4" />
          )}
          <AlertTitle>{report.summary}</AlertTitle>
          {report.blockingReason && <AlertDescription>{report.blockingReason}</AlertDescription>}
        </Alert>

        {suggestedEntries.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xs">
                <FolderSearch className="size-4 text-primary" /> 检测到可直接自动补全的游戏路径
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {suggestedEntries.map((entry) => (
                <div
                  key={entry.key}
                  className="rounded-md border border-border bg-muted/35 px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">{entry.label}</span>
                    <Badge variant="info">注册表已定位</Badge>
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground break-all">
                    {entry.value}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {(report.missingRequiredItems.length > 0 || report.warningItems.length > 0) && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xs">
                <AlertTriangle className="size-4 text-warning" /> 待处理诊断项
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {report.missingRequiredItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-md border border-destructive/35 bg-destructive/8 px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">{item.label}</span>
                    <Badge variant="error">阻塞</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">{item.message}</div>
                  {item.path && (
                    <div className="font-mono text-[11px] text-muted-foreground break-all">
                      {item.path}
                    </div>
                  )}
                </div>
              ))}
              {report.warningItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-md border border-warning/35 bg-warning/8 px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">{item.label}</span>
                    <Badge variant="warning">建议</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">{item.message}</div>
                  {item.path && (
                    <div className="font-mono text-[11px] text-muted-foreground break-all">
                      {item.path}
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {recoveryGuidance.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xs">
                <Wrench className="size-4 text-primary" /> 推荐修复流程
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {recoveryGuidance.map((item) => (
                <div
                  key={item.title}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs font-semibold text-foreground">{item.title}</div>
                    <div className="text-[11px] text-muted-foreground">{item.detail}</div>
                  </div>
                  {item.actionKey && (
                    <Button
                      size="xs"
                      variant="secondary"
                      disabled={
                        (item.actionKey === 'apply-detected-paths' &&
                          (applying || suggestedEntries.length === 0)) ||
                        (item.actionKey === 'clear-mod-crash-sanity-check' &&
                          (repairing || !report.canDeleteModCrashSanityCheck))
                      }
                      onClick={() => {
                        if (item.actionKey === 'apply-detected-paths') onApplyDetectedPaths()
                        else if (item.actionKey === 'clear-mod-crash-sanity-check')
                          onDeleteModCrashSanityCheck()
                        else if (item.actionKey === 'open-recovery-center') onOpenRecoveryCenter()
                        else onOpenSettings()
                      }}
                    >
                      {item.actionKey === 'apply-detected-paths'
                        ? '立即应用'
                        : item.actionKey === 'clear-mod-crash-sanity-check'
                          ? '立即清理'
                          : item.actionKey === 'open-recovery-center'
                            ? '恢复中心'
                            : '前往设置'}
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </Modal>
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
      return '配置文件 (Profiles) 目录'
    default:
      return key
  }
}
