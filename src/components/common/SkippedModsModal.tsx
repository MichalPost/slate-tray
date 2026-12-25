import { useMemo } from 'react'
import { AlertTriangle, Copy, FolderOpen } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AppDialog as Modal } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { settingsApi } from '../../api/tauri-api'
import { buildSkippedModsDiagnostics } from '../../lib/skippedModsDiagnostics'

export function SkippedModsModal() {
  const { skippedMods, clearSkippedMods } = useModStore()
  const { skippedModsOpen, closeSkippedMods, addAlert } = useUIStore()
  const { settings } = useSettingsStore()

  const diagnostics = useMemo(
    () => buildSkippedModsDiagnostics(skippedMods),
    [skippedMods],
  )

  return (
    <Modal
      title="未能解析的模组文件诊断"
      open={skippedModsOpen}
      onClose={closeSkippedMods}
      width="max-w-xl"
      footer={
        <>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void writeText(diagnostics.report)
                .then(() => addAlert('success', '已复制未加载文件诊断报告'))
                .catch(() => addAlert('error', '复制诊断报告失败'))
            }}
            disabled={skippedMods.length === 0}
          >
            <Copy className="size-3.5" /> 复制报告
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (!settings.modsPath) return
              void settingsApi
                .openFolder(settings.modsPath)
                .catch(() => addAlert('error', '打开模组目录失败'))
            }}
            disabled={!settings.modsPath}
          >
            <FolderOpen className="size-3.5" /> 打开模组目录
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              document.dispatchEvent(new CustomEvent('import-postflight:skipped-mods-cleared'))
              clearSkippedMods()
              closeSkippedMods()
            }}
          >
            清除提示
          </Button>
          <Button size="sm" variant="primary" onClick={closeSkippedMods}>
            关闭
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Alert variant="warning">
          <AlertTriangle className="size-4" />
          <AlertDescription>{diagnostics.summary}</AlertDescription>
        </Alert>

        <ScrollArea className="max-h-72 rounded-lg border border-border bg-muted/25">
          <div className="divide-y divide-border/60">
            {skippedMods.map((item) => (
              <div key={item.fileName} className="px-3.5 py-2.5 space-y-1">
                <div className="font-mono text-xs font-semibold text-foreground truncate">
                  {item.fileName}
                </div>
                <div className="text-[11px] text-muted-foreground break-words">{item.reason}</div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
          <div className="text-xs font-semibold text-foreground">建议排查步骤</div>
          {diagnostics.suggestions.map((item) => (
            <div key={item} className="text-xs text-muted-foreground leading-relaxed">
              • {item}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
