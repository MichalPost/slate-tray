import { Loader2 } from 'lucide-react'
import { useUIStore } from '../../stores/uiStore'

export function LoadingOverlay() {
  const isLoading = useUIStore((s) => s.isLoading)
  const loadingMessage = useUIStore((s) => s.loadingMessage)

  if (!isLoading) return null

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-[2px] animate-in fade-in-0 duration-150"
    >
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-5 py-3.5 text-card-foreground shadow-2xl">
        <Loader2 className="size-5 animate-spin text-primary shrink-0" />
        <span className="text-xs font-medium tracking-tight">
          {loadingMessage || '正在处理，请稍候...'}
        </span>
      </div>
    </div>
  )
}
