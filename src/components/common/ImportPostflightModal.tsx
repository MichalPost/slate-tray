import { AlertTriangle, CheckCircle2, ClipboardList } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'
import type { ImportPostflightResult } from '../../lib/importPostflight'

interface Props {
  open: boolean
  postflight: ImportPostflightResult | null
  refreshing?: boolean
  onClose: () => void
  onRefresh: () => void
  onAutoFixHealthIssues: () => void
  onRemoveMissingMods: () => void
  onOpenMissingMods: () => void
  onOpenSkippedMods: () => void
  onOpenModHealth: () => void
}

export function ImportPostflightModal({
  open,
  postflight,
  refreshing = false,
  onClose,
  onRefresh,
  onAutoFixHealthIssues,
  onRemoveMissingMods,
  onOpenMissingMods,
  onOpenSkippedMods,
  onOpenModHealth,
}: Props) {
  if (!open || !postflight) return null

  return (
    <Modal title="导入后处理" open={open} onClose={onClose} width="max-w-2xl">
      <div className="space-y-4 text-sm">
        <div
          className={`rounded border px-4 py-3 ${
            postflight.actions.length === 0
              ? 'border-success/30 bg-success/5'
              : 'border-warning/30 bg-warning/5'
          }`}
        >
          <div className="flex items-start gap-3">
            {postflight.actions.length === 0 ? (
              <CheckCircle2 size={18} className="text-success shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle size={18} className="text-warning shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-sm font-medium text-text">
                {postflight.actions.length === 0
                  ? '导入完成，当前没有需要立刻处理的问题'
                  : `导入完成，但还有 ${postflight.issueCount} 项后续处理建议`}
              </div>
              <p className="mt-1 text-xs text-text-faint">{postflight.summaryText}</p>
            </div>
          </div>
        </div>

        {postflight.actions.length > 0 && (
          <section className="rounded-lg border border-border-subtle bg-surface-2 p-4">
            <div className="flex items-center gap-2 text-sm text-text mb-3">
              <ClipboardList size={15} />
              建议处理顺序
            </div>
            <div className="space-y-2">
              {postflight.actions.map((action) => (
                <div
                  key={action.key}
                  className={`rounded border px-3 py-2 ${
                    action.tone === 'danger'
                      ? 'border-danger/30 bg-danger/5'
                      : action.tone === 'warning'
                        ? 'border-warning/30 bg-warning/5'
                        : 'border-info/30 bg-info/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm text-text">{action.title}</div>
                    <div className="text-xs text-text-faint">{action.count} 项</div>
                  </div>
                  <div className="mt-1 text-xs text-text-faint">{action.detail}</div>
                  <div className="mt-2">
                    <div className="flex flex-wrap gap-2">
                      {action.key === 'open-missing-mods' && (
                        <>
                          <Button size="sm" variant="primary" onClick={onRemoveMissingMods}>
                            移除缺失条目
                          </Button>
                        </>
                      )}
                      {action.key === 'open-mod-health' && (action.autoFixableCount ?? 0) > 0 && (
                        <Button size="sm" variant="primary" onClick={onAutoFixHealthIssues}>
                          自动修复可处理项
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant={action.tone === 'danger' ? 'primary' : 'ghost'}
                        onClick={() => {
                          if (action.key === 'open-missing-mods') onOpenMissingMods()
                          if (action.key === 'open-skipped-mods') onOpenSkippedMods()
                          if (action.key === 'open-mod-health') onOpenModHealth()
                        }}
                      >
                        {action.key === 'open-missing-mods'
                          ? '打开缺失模组'
                          : action.key === 'open-skipped-mods'
                            ? '打开未加载文件'
                            : '打开健康检查'}
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={onRefresh} disabled={refreshing}>
            {refreshing ? '刷新中...' : '重新检查'}
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose}>
            关闭
          </Button>
        </div>
      </div>
    </Modal>
  )
}
