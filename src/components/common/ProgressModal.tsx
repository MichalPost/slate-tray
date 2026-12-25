import { Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import { useUIStore } from '../../stores/uiStore'

export function ProgressModal() {
  const progress = useUIStore((s) => s.progress)
  const cancelProgress = useUIStore((s) => s.cancelProgress)

  const rawPct = Number.isFinite(progress.value) ? Math.round(progress.value * 100) : 0
  const pct = Math.max(0, Math.min(100, rawPct))

  return (
    <Dialog open={progress.active} onOpenChange={() => {}}>
      <DialogContent hideCloseButton className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin text-primary" />
            {progress.title || '正在执行任务'}
          </DialogTitle>
          <DialogDescription>
            {progress.message || '请保持窗口开启，等待文件系统与 Sidecar 完成操作'}
          </DialogDescription>
        </DialogHeader>
        <div className="px-5 py-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground truncate pr-2">任务进度</span>
            <span className="font-mono font-semibold tabular-nums text-foreground">{pct}%</span>
          </div>
          <Progress value={pct} />
        </div>
        {progress.canCancel && (
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={cancelProgress}>
              取消任务
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
