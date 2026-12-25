import { useEffect, useState } from 'react'
import { Copy, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { AppDialog as Modal } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'

export function AboutModal() {
  const { aboutOpen, closeAbout, addAlert } = useUIStore()
  const [version, setVersion] = useState('2.1.0')

  useEffect(() => {
    if (!aboutOpen) return
    let cancelled = false
    settingsApi
      .getAppVersion()
      .then((v) => {
        if (!cancelled && v) setVersion(v)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [aboutOpen])

  return (
    <Modal
      title="关于 BG3模组管理器"
      open={aboutOpen}
      onClose={closeAbout}
      width="max-w-lg"
      footer={
        <>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void writeText(`BG3模组管理器 v${version} (Tauri 2.12 + React 19.3 + Rust 2024 + LSLib Sidecar)`)
                .then(() => addAlert('success', '已复制版本诊断信息'))
                .catch(() => {})
            }}
          >
            <Copy className="size-3.5" /> 复制版本信息
          </Button>
          <Button size="sm" variant="primary" onClick={closeAbout}>
            关闭
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4 rounded-xl border border-border bg-muted/35 p-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-primary/35 bg-primary/15 text-primary font-extrabold text-lg shadow-inner">
            BG3
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-foreground">BG3模组管理器</h3>
              <Badge variant="primary">v{version}</Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              面向《博德之门 3》Patch 7 / Patch 8 的高性能原生桌面模组编排、冲突透视与快照恢复工作台。
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-lg border border-border/80 bg-card p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <Sparkles className="size-3.5 text-primary" /> 现代前端引擎
            </div>
            <div className="text-[11px] text-muted-foreground">
              React 19.3 · TypeScript 6.0 · Tailwind CSS 4.3 · shadcn/ui (Radix 1.9) · Geist
            </div>
          </div>
          <div className="rounded-lg border border-border/80 bg-card p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <ShieldCheck className="size-3.5 text-success" /> 桌面内核与解包器
            </div>
            <div className="text-[11px] text-muted-foreground">
              Tauri 2.12 · Rust Edition 2024 · Tokio 1.54 · Norbyte LSLib .NET Sidecar
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="xs"
            variant="outline"
            onClick={() =>
              void settingsApi.openUrl('https://github.com/LaughingLeader/BG3ModManager').catch(() => {})
            }
          >
            <ExternalLink className="size-3" /> 上游 BG3ModManager 参考项目
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void settingsApi.openUrl('https://github.com/Norbyte/bg3se').catch(() => {})}
          >
            <ExternalLink className="size-3" /> Norbyte BG3 Script Extender
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void settingsApi.openUrl('https://github.com/Norbyte/lslib').catch(() => {})}
          >
            <ExternalLink className="size-3" /> Norbyte LSLib
          </Button>
        </div>
      </div>
    </Modal>
  )
}
