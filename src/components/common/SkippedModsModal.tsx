import { AlertTriangle, Copy, FolderOpen } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Modal } from './Modal'
import { Button } from './Button'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { settingsApi } from '../../api/tauri-api'
import { buildSkippedModsDiagnostics } from '../../lib/skippedModsDiagnostics'

export function SkippedModsModal() {
  const { skippedMods, clearSkippedMods } = useModStore()
  const { skippedModsOpen, closeSkippedMods, addAlert } = useUIStore()
  const { settings } = useSettingsStore()
  const diagnostics = buildSkippedModsDiagnostics(skippedMods)

  return (
    <Modal
      title="未能加载的模组文件"
      open={skippedModsOpen}
      onClose={closeSkippedMods}
      width="max-w-xl"
    >
      <div className="space-y-3">
        <div className="flex items-start gap-2 text-sm text-warning">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>{diagnostics.summary}</span>
        </div>

        <div className="max-h-80 overflow-y-auto rounded border border-border-subtle divide-y divide-border-subtle">
          {skippedMods.map((item) => (
            <div key={item.fileName} className="px-3 py-2">
              <div className="text-sm text-text font-mono truncate">{item.fileName}</div>
              <div className="text-xs text-text-faint mt-1 break-words">{item.reason}</div>
            </div>
          ))}
        </div>

        <div className="rounded border border-border-subtle bg-surface-2 px-3 py-3">
          <div className="text-xs font-medium text-text">建议排查</div>
          <div className="mt-2 space-y-1">
            {diagnostics.suggestions.map((item) => (
              <div key={item} className="text-xs text-text-faint">
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void writeText(diagnostics.report)
                .then(() => addAlert('success', '已复制未加载文件报告'))
                .catch(() => addAlert('error', '复制未加载文件报告失败'))
            }}
            disabled={skippedMods.length === 0}
          >
            <Copy size={13} />
            复制报告
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (!settings.modsPath) return
              void settingsApi
                .openFolder(settings.modsPath)
                .catch(() => addAlert('error', '打开模组目录失败'))
            }}
            disabled={!settings.modsPath}
          >
            <FolderOpen size={13} />
            打开模组目录
          </Button>
          <Button size="sm" variant="ghost" onClick={closeSkippedMods}>
            关闭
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
        </div>
      </div>
    </Modal>
  )
}
