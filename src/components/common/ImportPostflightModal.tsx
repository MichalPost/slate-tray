import { AlertTriangle, RefreshCw, Sparkles } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AppDialog as Modal } from '@/components/ui/dialog'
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
  return (
    <Modal
      title="导入后检与健康引导"
      open={open && Boolean(postflight)}
      onClose={onClose}
      width="max-w-2xl"
      footer={
        <>
          <Button size="sm" variant="outline" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? '重新检查中...' : '重新扫描'}
          </Button>
          <Button size="sm" variant="primary" onClick={onClose}>
            完成并关闭
          </Button>
        </>
      }
    >
      {postflight && (
        <div className="space-y-3.5">
          <Alert variant={postflight.actions.some((a) => a.tone === 'danger') ? 'destructive' : 'warning'}>
            <AlertTriangle className="size-4" />
            <AlertTitle>{postflight.summaryText}</AlertTitle>
            <AlertDescription>共检测到 {postflight.issueCount} 项待确认事项，建议按下方顺序逐项处理后再导出到游戏。</AlertDescription>
          </Alert>

          <div className="space-y-2.5">
            {postflight.actions.map((action) => (
              <Card key={action.key} className="p-3.5 gap-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">{action.title}</span>
                      <Badge variant={action.tone === 'danger' ? 'error' : 'warning'}>
                        {action.count} 项
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{action.detail}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {action.key === 'open-mod-health' && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={onAutoFixHealthIssues}
                        disabled={refreshing}
                      >
                        <Sparkles className="size-3.5" /> 一键修复依赖顺序
                      </Button>
                    )}
                    {action.key === 'open-missing-mods' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={onRemoveMissingMods}
                        disabled={refreshing}
                      >
                        移除缺失条目
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={refreshing}
                      onClick={() => {
                        if (action.key === 'open-missing-mods') onOpenMissingMods()
                        else if (action.key === 'open-skipped-mods') onOpenSkippedMods()
                        else onOpenModHealth()
                      }}
                    >
                      {action.key === 'open-missing-mods'
                        ? '查看缺失模组'
                        : action.key === 'open-skipped-mods'
                          ? '查看未加载文件'
                          : '打开健康检查'}
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}
