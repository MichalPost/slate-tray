import { useState } from 'react'
import { Activity, CheckCircle2, CircleAlert, Copy, FolderOpen, Loader2, ShieldAlert, Trash2 } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { SettingItem } from './GeneralSettings'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'
import type { DiagnosticsReport } from '../../types'

export function AdvancedSettings() {
  const { settings, save } = useSettingsStore()
  const { addAlert, requestConfirm } = useUIStore()
  const [report, setReport] = useState<DiagnosticsReport | null>(null)
  const [running, setRunning] = useState(false)

  async function handleRunDiagnostics() {
    setRunning(true)
    try {
      const res = await settingsApi.runDiagnostics(settings)
      setReport(res)
      addAlert(
        res.status === 'pass' ? 'success' : res.status === 'warning' ? 'warning' : 'error',
        `系统环境诊断完成：状态 ${res.status.toUpperCase()}`,
      )
    } catch (err) {
      addAlert('error', `诊断失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setRunning(false)
    }
  }

  async function handleClearCache() {
    const choice = await requestConfirm({
      title: '确认清理应用缓存',
      message: '将清理临时解包缓存与更新器缓存文件（不会删除任何已安装的 .pak 模组或加载顺序）。',
      confirmText: '立即清理',
      danger: true,
    })
    if (choice !== 'confirm') return
    try {
      const count = await settingsApi.clearAppCache()
      addAlert('success', `已清理 ${count} 个临时缓存项`)
    } catch (err) {
      addAlert('error', `清理缓存失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>调试模式与缓存维护</CardTitle>
          <CardDescription>开启调试选项可解锁更多引擎级命令行参数与详细诊断日志</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border/60">
          <SettingItem
            title="启用高级调试模式 (Debug Mode)"
            description="在「游戏启动」页签中展示所有引擎内部调试启动参数预设"
          >
            <Switch
              checked={settings.debugModeEnabled}
              onCheckedChange={(v) => void save({ debugModeEnabled: v })}
            />
          </SettingItem>
          <SettingItem
            title="启用详尽操作审计日志记录"
            description="在运行日志控制台中保留完整的导入/导出与恢复链路明细"
          >
            <Switch
              checked={settings.logEnabled}
              onCheckedChange={(v) => void save({ logEnabled: v })}
            />
          </SettingItem>
          <SettingItem
            title="清理应用本地临时缓存"
            description="释放临时归档校验与缓存目录占用的磁盘空间"
          >
            <Button size="xs" variant="danger" onClick={() => void handleClearCache()}>
              <Trash2 className="size-3" /> 清理临时缓存
            </Button>
          </SettingItem>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>全链路环境健康自检</CardTitle>
            <CardDescription>逐项核验 Data、bin、Mods、PlayerProfiles、Orders 与 DWrite.dll 读写状态</CardDescription>
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={running}
            onClick={() => void handleRunDiagnostics()}
          >
            {running ? <Loader2 className="size-3.5 animate-spin" /> : <Activity className="size-3.5" />}
            {running ? '诊断中...' : '运行完整诊断'}
          </Button>
        </CardHeader>
        {report && (
          <CardContent className="space-y-2">
            {report.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    {item.status === 'pass' ? (
                      <CheckCircle2 className="size-3.5 text-success shrink-0" />
                    ) : item.status === 'warning' ? (
                      <CircleAlert className="size-3.5 text-warning shrink-0" />
                    ) : (
                      <ShieldAlert className="size-3.5 text-destructive shrink-0" />
                    )}
                    <span className="font-semibold text-foreground">{item.label}</span>
                    <Badge
                      variant={
                        item.status === 'pass'
                          ? 'success'
                          : item.status === 'warning'
                            ? 'warning'
                            : 'error'
                      }
                    >
                      {item.status === 'pass' ? '正常' : item.status === 'warning' ? '警告' : '异常'}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground pl-5">{item.message}</div>
                  {item.path && (
                    <div className="font-mono text-[11px] text-muted-foreground/85 pl-5 break-all">
                      {item.path}
                    </div>
                  )}
                </div>

                {item.path && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title="复制路径"
                      onClick={() =>
                        void writeText(item.path!)
                          .then(() => addAlert('success', '已复制诊断项路径'))
                          .catch(() => {})
                      }
                    >
                      <Copy className="size-3" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title="打开或定位路径"
                      onClick={() => {
                        const p = item.path!
                        if (/\.(exe|dll|lsx|json|pak)$/i.test(p)) {
                          void settingsApi.revealFile(p).catch(() => {})
                        } else {
                          void settingsApi.openFolder(p).catch(() => {})
                        }
                      }}
                    >
                      <FolderOpen className="size-3" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        )}
      </Card>
    </div>
  )
}
