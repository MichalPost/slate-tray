import { useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useUIStore } from '../../stores/uiStore'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { modApi } from '../../api/tauri-api'
import { buildDeleteModFeedback } from '../../lib/deleteModFeedback'
import { filterRetryableDeleteMods } from '../../lib/deleteRetryList'

export function DeleteModModal() {
  const {
    deleteConfirmOpen,
    deleteConfirmMods,
    closeDeleteConfirm,
    openDeleteConfirm,
    openMissingMods,
    addAlert,
    setLoading,
  } = useUIStore()
  const { removeMod, activeMods, loadMods } = useModStore()
  const { settings } = useSettingsStore()
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    if (deleting || deleteConfirmMods.length === 0) return
    setDeleting(true)
    const deletedNames: string[] = []
    const failedTargets: typeof deleteConfirmMods = []
    const activeNames = activeMods
      .filter((mod) => deleteConfirmMods.some((target) => target.uuid === mod.uuid))
      .map((mod) => mod.name)

    setLoading(true, `正在删除 ${deleteConfirmMods.length} 个模组文件...`)
    try {
      for (const target of deleteConfirmMods) {
        try {
          await modApi.deleteModFile(target.filePath, settings.modsPath)
          removeMod(target.uuid)
          deletedNames.push(target.name)
        } catch {
          failedTargets.push(target)
        }
      }

      let reloadError: string | undefined
      if (deletedNames.length > 0 && settings.modsPath) {
        try {
          await loadMods(settings.modsPath, settings.gameDataPath)
        } catch (e) {
          reloadError = e instanceof Error ? e.message : String(e)
        }
      }

      const { missingMods, allMods } = useModStore.getState()
      const deletedActiveCount = activeNames.filter((name) => deletedNames.includes(name)).length
      const feedback = buildDeleteModFeedback({
        deletedNames,
        failedNames: failedTargets.map((item) => item.name),
        deletedActiveCount,
        missingModsCount: missingMods.length,
      })

      addAlert(feedback.level, feedback.message, feedback.level === 'error' ? 9000 : 6000)
      if (reloadError) {
        addAlert('warning', `删除后刷新模组列表失败：${reloadError}`, 8000)
      }
      if (feedback.shouldWarnAboutOrderChange) {
        addAlert('info', '已从当前激活顺序移除被删除的模组，请重新导出到游戏以同步 modsettings.lsx', 7000)
      }

      if (feedback.shouldOpenMissingMods) {
        openMissingMods()
      }

      if (feedback.shouldKeepFailedItemsOpen && failedTargets.length > 0) {
        const retryableMods = filterRetryableDeleteMods({
          failedMods: failedTargets,
          remainingMods: allMods,
          modsPath: settings.modsPath,
        })

        if (retryableMods.length > 0) {
          openDeleteConfirm(retryableMods)
          return
        }
      }

      closeDeleteConfirm()
    } finally {
      setLoading(false)
      setDeleting(false)
    }
  }

  const isBatch = deleteConfirmMods.length > 1
  const previewNames = deleteConfirmMods.slice(0, 3).map((m) => m.name).join('、')
  const suffix = deleteConfirmMods.length > 3 ? ` 等 ${deleteConfirmMods.length} 个模组` : ''

  return (
    <AlertDialog
      open={deleteConfirmOpen && deleteConfirmMods.length > 0}
      onOpenChange={(open) => {
        if (!open && !deleting) closeDeleteConfirm()
      }}
    >
      <AlertDialogContent className="max-w-lg">
        <AlertDialogHeader>
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-destructive/35 bg-destructive/12 text-destructive">
              <Trash2 size={18} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <AlertDialogTitle className="flex items-center gap-2">
                <span>确认永久删除模组文件</span>
                <Badge variant="error">{deleteConfirmMods.length} 项</Badge>
              </AlertDialogTitle>
              <AlertDialogDescription>
                {isBatch
                  ? `即将从磁盘永久移除 ${previewNames}${suffix} 的 .pak 文件。`
                  : `即将从磁盘永久移除「${deleteConfirmMods[0]?.name ?? ''}」对应的 .pak 文件。`}
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>

        <ScrollArea className="max-h-44 rounded-lg border border-border bg-muted/35 p-2.5">
          <div className="space-y-2">
            {deleteConfirmMods.map((item) => (
              <div
                key={`${item.uuid}-${item.filePath}`}
                className="rounded-md border border-border/70 bg-card px-3 py-2 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground truncate">{item.name}</span>
                  {item.reason && <Badge variant="warning">{item.reason}</Badge>}
                </div>
                <div className="font-mono text-[11px] text-muted-foreground break-all">
                  {item.filePath}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <Alert variant="destructive">
          <AlertDescription>
            此操作会直接删除本地磁盘上的 .pak 文件且不可通过回收站撤销；若仅需停用模组，请将其移回右侧「未激活模组」列表。
          </AlertDescription>
        </Alert>

        <AlertDialogFooter>
          <Button size="sm" variant="outline" onClick={closeDeleteConfirm} disabled={deleting}>
            取消
          </Button>
          <Button size="sm" variant="danger" onClick={() => void handleDelete()} disabled={deleting}>
            {deleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
            {deleting ? '正在删除...' : isBatch ? `永久删除 (${deleteConfirmMods.length})` : '永久删除'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
