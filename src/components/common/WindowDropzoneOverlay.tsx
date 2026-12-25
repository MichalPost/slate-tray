import { useEffect, useState } from 'react'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { Archive, FileJson, HardDriveDownload, PackagePlus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { emitAppEvent } from '../../lib/appEvents'

export function WindowDropzoneOverlay() {
  const [draggingPaths, setDraggingPaths] = useState<string[] | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return

    let unlisten: (() => void) | undefined
    let active = true

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (!active) return
        const payload = event.payload
        if (payload.type === 'enter') {
          setDraggingPaths(payload.paths ?? [])
        } else if (payload.type === 'over') {
          setDraggingPaths((prev) => prev ?? [])
        } else if (payload.type === 'leave') {
          setDraggingPaths(null)
        } else if (payload.type === 'drop') {
          const dropped = payload.paths ?? []
          setDraggingPaths(null)
          if (dropped.length > 0) {
            emitAppEvent('toolbar:importDroppedFiles', { paths: dropped })
          }
        }
      })
      .then((fn) => {
        if (active) unlisten = fn
        else fn()
      })
      .catch(() => {})

    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  if (!draggingPaths) return null

  const extensions = Array.from(
    new Set(
      draggingPaths
        .map((p) => {
          const lower = p.toLowerCase()
          if (lower.endsWith('.tar.gz')) return '.tar.gz'
          const dot = lower.lastIndexOf('.')
          return dot !== -1 ? lower.slice(dot) : ''
        })
        .filter(Boolean),
    ),
  )

  return (
    <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-6 backdrop-blur-md animate-in fade-in-0 duration-150">
      <div className="flex max-w-lg flex-col items-center gap-4 rounded-2xl border-2 border-dashed border-primary bg-card/95 px-10 py-9 text-center shadow-2xl">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <PackagePlus className="size-7" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-foreground">
            松开鼠标以智能导入至 BG3模组管理器
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            自动识别并路由 <span className="font-mono text-foreground">.pak</span> 模组包、
            <span className="font-mono text-foreground">.zip / .7z / .rar</span> 压缩包、
            <span className="font-mono text-foreground">.lsv</span> 游戏存档顺序及{' '}
            <span className="font-mono text-foreground">.json</span> 顺序预设
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {draggingPaths.length > 0 && (
            <Badge variant="primary">准备导入 {draggingPaths.length} 个文件</Badge>
          )}
          {extensions.map((ext) => (
            <Badge key={ext} variant="outline" className="font-mono">
              {ext === '.lsv' ? (
                <HardDriveDownload className="size-3" />
              ) : ext === '.json' ? (
                <FileJson className="size-3" />
              ) : (
                <Archive className="size-3" />
              )}
              {ext}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  )
}
