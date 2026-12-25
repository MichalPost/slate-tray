import { Copy, ListX, ScrollText } from 'lucide-react'
import type { LogEntry } from '../../stores/uiStore'
import { Modal } from './Modal'
import { formatLogTimestamp } from '../../lib/uiLogs'

const levelStyles: Record<LogEntry['level'], string> = {
  info: 'border-info/30 bg-info/8 text-info',
  success: 'border-success/30 bg-success/8 text-success',
  warning: 'border-warning/30 bg-warning/8 text-warning',
  error: 'border-danger/30 bg-danger/8 text-danger',
}

const levelLabels: Record<LogEntry['level'], string> = {
  info: '信息',
  success: '成功',
  warning: '警告',
  error: '错误',
}

export function LogPanel({
  open,
  logs,
  onClose,
  onClear,
  onCopy,
}: {
  open: boolean
  logs: LogEntry[]
  onClose: () => void
  onClear: () => void
  onCopy: () => void
}) {
  return (
    <Modal title="应用日志" open={open} onClose={onClose} width="max-w-4xl">
      <div className="space-y-4 text-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-text-faint">
            会话内最近 {logs.length} 条日志，可用于回看扫描、导出、导入、恢复备份和错误提示。
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCopy}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Copy size={13} />
              复制日志
            </button>
            <button
              type="button"
              onClick={onClear}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ListX size={13} />
              清空
            </button>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="flex min-h-52 flex-col items-center justify-center gap-3 rounded border border-dashed border-border-subtle bg-bg-subtle/60 text-text-faint">
            <ScrollText size={28} />
            <div>当前会话还没有日志。</div>
          </div>
        ) : (
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {[...logs].reverse().map((log) => (
              <div
                key={log.id}
                className="rounded border border-border-subtle bg-bg-subtle/70 px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono text-[11px] text-text-faint">
                    {formatLogTimestamp(log.timestamp)}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[11px] ${levelStyles[log.level]}`}
                  >
                    {levelLabels[log.level]}
                  </span>
                  <span className="text-sm text-text">{log.message}</span>
                </div>
                {log.details && (
                  <pre className="mt-2 whitespace-pre-wrap break-all rounded bg-bg px-2 py-1.5 font-mono text-[11px] text-text-muted">
                    {log.details}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
