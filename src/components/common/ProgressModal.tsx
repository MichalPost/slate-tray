import { X } from 'lucide-react'
import { useUIStore } from '../../stores/uiStore'

export function ProgressModal() {
  const { progress, resetProgress } = useUIStore()
  if (!progress.active) return null

  const pct = Math.round(progress.value * 100)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" />
      <div className="relative bg-surface border border-border rounded-lg shadow-2xl w-full max-w-md mx-4 p-6">
        <h3 className="text-base font-semibold text-text mb-1">{progress.title || '处理中...'}</h3>
        {progress.message && (
          <p className="text-sm text-text-muted mb-4 truncate">{progress.message}</p>
        )}
        <div className="w-full bg-surface-2 rounded-full h-2 mb-2">
          <div
            className="bg-accent h-2 rounded-full transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between mt-3">
          <span className="text-xs text-text-faint">{pct}%</span>
          {progress.canCancel && (
            <button
              onClick={resetProgress}
              className="flex items-center gap-1 px-3 py-1 text-xs bg-surface-2 hover:bg-border text-text rounded transition-colors"
            >
              <X size={12} /> 取消
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
