import { useState } from 'react'
import { Activity, CheckCircle2, CircleAlert, CircleX, Copy, ExternalLink, X } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Input, Button, Badge } from '../common'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'
import type { DiagnosticItem, DiagnosticsReport, DiagnosticStatus } from '../../types'

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${value ? 'bg-accent' : 'bg-surface-2'}`}
    >
      <div
        className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${value ? 'translate-x-4' : 'translate-x-0.5'}`}
      />
    </button>
  )
}

function Row({
  label,
  desc,
  children,
}: {
  label: string
  desc?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-border-subtle gap-4">
      <div className="flex-1 min-w-0">
        <div className="text-sm text-text">{label}</div>
        {desc && <div className="text-xs text-text-faint mt-0.5">{desc}</div>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  )
}

const LAUNCH_PARAM_PRESETS = [
  { name: '-continueGame', desc: '自动加载上次存档' },
  { name: '-storylog 1', desc: '启用 story 日志' },
  { name: '--logPath ""', desc: '指定 story 日志目录' },
  { name: '--cpuLimit x', desc: '限制 CPU 线程数' },
]

export function AdvancedSettings() {
  const { settings, save } = useSettingsStore()
  const { addAlert, requestConfirm } = useUIStore()
  const [diagnostics, setDiagnostics] = useState<DiagnosticsReport | null>(null)
  const [runningDiagnostics, setRunningDiagnostics] = useState(false)

  function addLaunchParam(param: string) {
    const current = settings.gameLaunchParams || ''
    if (!current.includes(param)) {
      save({ gameLaunchParams: current ? `${current} ${param}` : param })
    }
  }

  async function runDiagnostics() {
    setRunningDiagnostics(true)
    try {
      const report = await settingsApi.runDiagnostics(settings)
      setDiagnostics(report)
      if (report.status === 'error') {
        addAlert('error', '诊断完成：发现必须修复的问题')
      } else if (report.status === 'warning') {
        addAlert('warning', '诊断完成：有建议处理的警告')
      } else {
        addAlert('success', '诊断完成：关键路径正常')
      }
    } catch (e: any) {
      addAlert('error', `运行诊断失败：${e}`)
    } finally {
      setRunningDiagnostics(false)
    }
  }

  return (
    <div className="space-y-0 pb-4">
      <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">
        高级设置
      </h3>

      <Row label="模组开发者模式" desc="启用开发者功能，如右键菜单中复制模组 UUID">
        <Toggle value={settings.debugModeEnabled} onChange={(v) => save({ debugModeEnabled: v })} />
      </Row>

      <Row label="启用模组管理器日志" desc="自动将日志保存到 _Logs 文件夹">
        <Toggle value={settings.logEnabled} onChange={(v) => save({ logEnabled: v })} />
      </Row>

      <div className="py-3 border-b border-border-subtle">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="min-w-0">
            <div className="text-sm text-text">环境诊断</div>
            <div className="text-xs text-text-faint mt-0.5">
              检查路径、Profiles、加载顺序目录和 Script Extender 状态
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={runDiagnostics}
            disabled={runningDiagnostics}
          >
            <Activity size={13} className={runningDiagnostics ? 'animate-pulse' : ''} />
            {runningDiagnostics ? '诊断中...' : '运行诊断'}
          </Button>
        </div>
        {diagnostics && <DiagnosticsPanel report={diagnostics} onAlert={addAlert} />}
      </div>

      <div className="py-3 border-b border-border-subtle">
        <div className="text-sm text-text mb-1">游戏启动参数</div>
        <div className="text-xs text-text-faint mb-2">传递给游戏可执行文件的额外参数</div>
        <div className="flex gap-2 items-center">
          <Input
            label=""
            value={settings.gameLaunchParams}
            onChange={(e) => save({ gameLaunchParams: e.target.value })}
            placeholder="例如：-continueGame -storylog 1"
          />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => save({ gameLaunchParams: '' })}
            title="清除参数"
          >
            <X size={13} />
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {LAUNCH_PARAM_PRESETS.map((p) => (
            <button
              key={p.name}
              onClick={() => addLaunchParam(p.name)}
              title={p.desc}
              className="px-2 py-0.5 text-xs bg-surface-2 border border-border rounded hover:bg-border text-text-muted transition-colors font-mono"
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="py-3">
        <div className="text-sm text-text-muted mb-2">实验性</div>
        <Button
          size="sm"
          variant="danger"
          onClick={async () => {
            const choice = await requestConfirm({
              title: '删除本地模组缓存',
              message: '确定要删除本地模组缓存吗？此操作不可撤销。',
              confirmText: '删除缓存',
              cancelText: '取消',
              danger: true,
            })
            if (choice !== 'confirm') return

            try {
              const removed = await settingsApi.clearAppCache()
              addAlert('success', `已删除 ${removed} 个缓存项目`)
            } catch (e: any) {
              addAlert('error', `删除缓存失败：${e}`)
            }
          }}
        >
          删除缓存
        </Button>
        <p className="text-xs text-text-faint mt-1">删除模组管理器 Data 文件夹中的本地模组缓存</p>
      </div>
    </div>
  )
}

function DiagnosticsPanel({
  report,
  onAlert,
}: {
  report: DiagnosticsReport
  onAlert: ReturnType<typeof useUIStore.getState>['addAlert']
}) {
  async function copyReport() {
    try {
      await writeText(formatDiagnosticsReport(report))
      onAlert('success', '已复制诊断报告')
    } catch {
      onAlert('warning', '复制诊断报告失败')
    }
  }

  return (
    <div className="mt-2 rounded border border-border-subtle bg-surface-2 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border-subtle">
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <StatusIcon status={report.status} />
          <span>总体状态</span>
          <StatusBadge status={report.status} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-text-faint">{formatGeneratedAt(report.generatedAt)}</span>
          <Button size="sm" variant="ghost" onClick={copyReport}>
            <Copy size={12} />
            复制报告
          </Button>
        </div>
      </div>
      <div className="divide-y divide-border-subtle">
        {report.items.map((item) => (
          <DiagnosticRow key={item.id} item={item} onAlert={onAlert} />
        ))}
      </div>
    </div>
  )
}

function DiagnosticRow({
  item,
  onAlert,
}: {
  item: DiagnosticItem
  onAlert: ReturnType<typeof useUIStore.getState>['addAlert']
}) {
  async function copyPath() {
    if (!item.path) return
    try {
      await writeText(item.path)
      onAlert('success', '已复制诊断路径')
    } catch {
      onAlert('warning', '复制诊断路径失败')
    }
  }

  return (
    <div className="px-3 py-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <StatusIcon status={item.status} />
            <span className="text-sm text-text truncate">{item.label}</span>
          </div>
          <div className="text-xs text-text-faint mt-1">{item.message}</div>
          {item.path && (
            <div className="text-xs text-text-muted font-mono mt-1 truncate">{item.path}</div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {item.path && (
            <>
              <Button size="sm" variant="ghost" onClick={() => openDiagnosticPath(item.path!)}>
                <ExternalLink size={12} />
              </Button>
              <Button size="sm" variant="ghost" onClick={copyPath}>
                <Copy size={12} />
              </Button>
            </>
          )}
          <StatusBadge status={item.status} />
        </div>
      </div>
    </div>
  )
}

function StatusIcon({ status }: { status: DiagnosticStatus }) {
  if (status === 'pass') return <CheckCircle2 size={14} className="text-success shrink-0" />
  if (status === 'warning') return <CircleAlert size={14} className="text-warning shrink-0" />
  return <CircleX size={14} className="text-danger shrink-0" />
}

function StatusBadge({ status }: { status: DiagnosticStatus }) {
  if (status === 'pass') return <Badge variant="success">通过</Badge>
  if (status === 'warning') return <Badge variant="warning">警告</Badge>
  return <Badge variant="error">错误</Badge>
}

function formatGeneratedAt(value: string) {
  const seconds = Number(value)
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  return new Date(seconds * 1000).toLocaleString()
}

function openDiagnosticPath(path: string) {
  if (looksLikeFilePath(path)) {
    void settingsApi.revealFile(path)
    return
  }
  void settingsApi.openFolder(path)
}

function looksLikeFilePath(path: string) {
  const fileName = path.split(/[\\/]/).pop() ?? ''
  return /\.[A-Za-z0-9]{2,8}$/.test(fileName)
}

function formatDiagnosticsReport(report: DiagnosticsReport) {
  return [
    'BG3 Mod Manager 环境诊断报告',
    `生成时间：${formatGeneratedAt(report.generatedAt) || report.generatedAt}`,
    `总体状态：${formatStatus(report.status)}`,
    '',
    ...report.items.map((item) =>
      [
        `[${formatStatus(item.status)}] ${item.label}`,
        item.message,
        item.path ? `路径：${item.path}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    ),
  ].join('\n\n')
}

function formatStatus(status: DiagnosticStatus) {
  if (status === 'pass') return '通过'
  if (status === 'warning') return '警告'
  return '错误'
}
