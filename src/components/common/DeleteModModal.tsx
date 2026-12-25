import { Trash2 } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'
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
  const isBatch = deleteConfirmMods.length > 1
  const firstMod = deleteConfirmMods[0]

  async function handleDelete() {
    if (deleteConfirmMods.length === 0) return
    const activeUuidSet = new Set(activeMods.map((mod) => mod.uuid))
    const deletedNames: string[] = []
    const failedMods: typeof deleteConfirmMods = []
    let deletedActiveCount = 0
    for (const mod of deleteConfirmMods) {
      try {
        await modApi.deleteModFile(mod.filePath, settings.modsPath)
        removeMod(mod.uuid)
        deletedNames.push(mod.name)
        if (activeUuidSet.has(mod.uuid)) {
          deletedActiveCount += 1
        }
      } catch (e: any) {
        addAlert('error', `删除 ${mod.name} 失败：${e}`)
        failedMods.push(mod)
      }
    }

    const feedback = buildDeleteModFeedback({
      deletedNames,
      failedNames: failedMods.map((mod) => mod.name),
      deletedActiveCount,
      missingModsCount: useModStore.getState().missingMods.length,
    })

    if (deletedNames.length > 0 && settings.modsPath.trim()) {
      try {
        setLoading(true, '正在刷新模组列表...')
        await loadMods(settings.modsPath, settings.gameDataPath)
      } catch (e: any) {
        addAlert(
          'warning',
          `模组文件已删除，但刷新列表失败：${e}。建议手动刷新一次以确认当前磁盘状态。`,
          12000,
        )
      } finally {
        setLoading(false)
      }
    }

    addAlert(feedback.level, feedback.message, 10000)

    if (feedback.shouldWarnAboutOrderChange) {
      addAlert(
        'warning',
        '本次删除包含已激活模组，当前顺序可能已出现缺失依赖。建议立刻检查缺失模组提示，并在确认后重新导出到游戏。',
        12000,
      )
    }
    if (feedback.shouldOpenMissingMods) {
      openMissingMods()
    }

    if (feedback.shouldKeepFailedItemsOpen) {
      if (failedMods.length > 0) {
        const retryableMods = filterRetryableDeleteMods({
          failedMods,
          remainingMods: useModStore.getState().allMods,
          modsPath: settings.modsPath,
        })
        if (retryableMods.length > 0) {
          openDeleteConfirm(retryableMods)
        } else {
          closeDeleteConfirm()
        }
      }
      return
    }

    closeDeleteConfirm()
  }

  return (
    <Modal
      title="删除模组文件"
      open={deleteConfirmOpen}
      onClose={closeDeleteConfirm}
      width="max-w-sm"
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Trash2 size={20} className="text-danger shrink-0 mt-0.5" />
          <div>
            <p className="text-sm text-text">
              {isBatch
                ? `确定要删除这 ${deleteConfirmMods.length} 个模组文件吗？`
                : '确定要删除以下模组文件吗？'}
            </p>
            <p className="text-sm font-semibold text-text mt-1">
              {isBatch
                ? deleteConfirmMods
                    .map((mod) => mod.name)
                    .slice(0, 3)
                    .join('、')
                : firstMod?.name}
            </p>
            {firstMod?.reason && (
              <p className="text-xs text-warning mt-1">原因：{firstMod.reason}</p>
            )}
            {isBatch ? (
              <div className="text-xs text-text-faint mt-1 space-y-1 max-h-28 overflow-y-auto">
                {deleteConfirmMods.map((mod) => (
                  <div key={mod.filePath} className="space-y-0.5">
                    <div className="text-text">{mod.name}</div>
                    {mod.detail && <div>{mod.detail}</div>}
                    <div className="font-mono break-all">{mod.filePath}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-text-faint mt-1 space-y-1">
                {firstMod?.detail && <p>{firstMod.detail}</p>}
                <p className="font-mono break-all">{firstMod?.filePath}</p>
              </div>
            )}
            <p className="text-xs text-danger mt-2">此操作不可撤销。</p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={closeDeleteConfirm}>
            取消
          </Button>
          <Button size="sm" variant="danger" onClick={handleDelete}>
            <Trash2 size={12} /> 删除
          </Button>
        </div>
      </div>
    </Modal>
  )
}
