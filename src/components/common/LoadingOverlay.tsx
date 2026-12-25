import { useUIStore } from '../../stores/uiStore'

export function LoadingOverlay() {
  const { isLoading, loadingMessage } = useUIStore()
  if (!isLoading) return null
  return (
    <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center z-50 gap-3">
      <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      {loadingMessage && <p className="text-text-muted text-sm">{loadingMessage}</p>}
    </div>
  )
}
