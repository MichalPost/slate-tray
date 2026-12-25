import { useMemo, useState } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Copy, Info, Search, Trash2 } from 'lucide-react'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AppDialog as Modal } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import type { LogEntry, LogLevel } from '../../stores/uiStore'
import { formatLogTimestamp } from '../../lib/uiLogs'
import { cn } from '@/lib/utils'

interface LogPanelProps {
  open: boolean
  logs: LogEntry[]
  onClose: () => void
  onClear: () => void
  onCopy: () => void
}

const LEVEL_META: Record<
  LogLevel,
  { label: string; variant: 'info' | 'success' | 'warning' | 'error'; icon: typeof Info }
> = {
  info: { label: '信息', variant: 'info', icon: Info },
  success: { label: '成功', variant: 'success', icon: CheckCircle2 },
  warning: { label: '警告', variant: 'warning', icon: AlertTriangle },
  error: { label: '错误', variant: 'error', icon: AlertCircle },
}

export function LogPanel({ open, logs, onClose, onClear, onCopy }: LogPanelProps) {
  const [query, setQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState<'all' | LogLevel>('all')

  const filteredLogs = useMemo(() => {
    if (!open) return []
    const q = query.trim().toLowerCase()
    const out: LogEntry[] = []
    for (let i = logs.length - 1; i >= 0; i -= 1) {
      const item = logs[i]
      if (levelFilter !== 'all' && item.level !== levelFilter) continue
      if (
        q &&
        !item.message.toLowerCase().includes(q) &&
        !(item.details ?? '').toLowerCase().includes(q)
      ) {
        continue
      }
      out.push(item)
    }
    return out
  }, [open, logs, query, levelFilter])

  return (
    <Modal
      title="运行与操作日志"
      description={`当前会话记录 ${logs.length} 条事件（按时间倒序展示）`}
      open={open}
      onClose={onClose}
      width="max-w-3xl"
      footer={
        <>
          <Button size="sm" variant="outline" onClick={onCopy} disabled={logs.length === 0}>
            <Copy className="size-3.5" /> 复制全部日志
          </Button>
          <Button size="sm" variant="danger" onClick={onClear} disabled={logs.length === 0}>
            <Trash2 className="size-3.5" /> 清空日志
          </Button>
          <Button size="sm" variant="primary" onClick={onClose}>
            关闭
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[14rem]">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索日志关键字、路径或错误栈..."
              className="pl-8"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {(['all', 'info', 'success', 'warning', 'error'] as const).map((lvl) => (
              <Button
                key={lvl}
                size="xs"
                variant={levelFilter === lvl ? 'primary' : 'outline'}
                onClick={() => setLevelFilter(lvl)}
              >
                {lvl === 'all' ? '全部' : LEVEL_META[lvl].label}
              </Button>
            ))}
          </div>
        </div>

        <ScrollArea className="h-[52vh] rounded-lg border border-border bg-muted/25">
          {filteredLogs.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
              {logs.length === 0 ? '当前暂无操作日志' : '没有匹配筛选条件的日志条目'}
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {filteredLogs.map((log) => {
                const meta = LEVEL_META[log.level]
                const Icon = meta.icon
                return (
                  <div
                    key={log.id}
                    className={cn(
                      'px-3.5 py-2.5 text-xs transition-colors hover:bg-muted/40',
                      log.level === 'error' && 'bg-destructive/5',
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <Icon className="mt-0.5 size-3.5 shrink-0 opacity-85" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-foreground break-words">
                            {log.message}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge variant={meta.variant}>{meta.label}</Badge>
                            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                              {formatLogTimestamp(log.timestamp)}
                            </span>
                          </div>
                        </div>
                        {log.details && (
                          <pre className="mt-1 overflow-x-auto rounded-md border border-border/70 bg-background/70 p-2 font-mono text-[11px] text-muted-foreground whitespace-pre-wrap break-all">
                            {log.details}
                          </pre>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea>
      </div>
    </Modal>
  )
}
