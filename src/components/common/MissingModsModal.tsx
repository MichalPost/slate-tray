import { AlertTriangle, Copy } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'
import { useUIStore } from '../../stores/uiStore'
import { useModStore } from '../../stores/modStore'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { findIgnoredBuiltinMod, isIgnoredDependency } from '../../config/ignoredMods'
import { Badge } from './Badge'
import { summarizeMissingModsFollowUp } from '../../lib/missingModsFollowUp'

export function MissingModsModal() {
  const { missingModsOpen, closeMissingMods, addAlert } = useUIStore()
  const { missingMods, inactiveMods, clearMissingMods, autoActivateDependencies } = useModStore()
  const groupedMissingMods = groupMissingMods(missingMods)
  const followUp = summarizeMissingModsFollowUp({
    missingMods: groupedMissingMods,
    inactiveMods,
  })

  const handleCopyToClipboard = async () => {
    try {
      const text = groupedMissingMods
        .map((mod, i) => {
          const sourceText = mod.sources.length > 0 ? ` <- ${mod.sources.join('、')}` : ''
          return `${i + 1}. ${mod.name} (${mod.uuid})${sourceText}`
        })
        .join('\n')
      await writeText(text)
      addAlert('success', '已复制到剪贴板')
    } catch (err) {
      addAlert('error', '复制失败')
    }
  }

  const handleRemoveAllMissing = () => {
    const missingCount = missingMods.length
    document.dispatchEvent(
      new CustomEvent('import-postflight:missing-mods-removed', {
        detail: {
          missingMods: [...missingMods],
        },
      }),
    )
    clearMissingMods()
    closeMissingMods()
    addAlert('success', `已从加载顺序中移除 ${missingCount} 个缺失模组`)
  }

  const handleAutoActivateDependencies = () => {
    const result = autoActivateDependencies()

    if (result.activatedCount === 0) {
      if (result.missingCount > 0) {
        addAlert('warning', `未找到可自动补齐的依赖，仍有 ${result.missingCount} 个依赖缺失`)
      } else {
        addAlert('success', '当前缺失依赖已经修复完成')
        closeMissingMods()
      }
      return
    }

    if (result.missingCount > 0) {
      addAlert(
        'warning',
        `已自动启用 ${result.activatedCount} 个依赖模组，但仍有 ${result.missingCount} 个依赖缺失`,
        10000,
      )
      return
    }

    if (result.unresolvedCycleCount > 0) {
      addAlert(
        'warning',
        `已自动启用 ${result.activatedCount} 个依赖模组并调整顺序，但仍有循环依赖需要手动检查`,
        10000,
      )
    } else if (result.movedCount > 0) {
      addAlert('success', `已自动启用 ${result.activatedCount} 个依赖模组并修复加载顺序`, 8000)
    } else {
      addAlert('success', `已自动启用 ${result.activatedCount} 个依赖模组`, 8000)
    }

    closeMissingMods()
  }

  return (
    <Modal title="缺失的模组" open={missingModsOpen} onClose={closeMissingMods} width="max-w-md">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 p-3 bg-warning/10 border border-warning/30 rounded">
          <AlertTriangle size={16} className="text-warning shrink-0 mt-0.5" />
          <div className="text-sm text-text space-y-1">
            <p>
              当前顺序中有 {groupedMissingMods.length} 个缺失模组，部分条目可能被多个模组共同依赖。
            </p>
            <p className="text-xs text-text-faint">
              {followUp.hasAutoResolvableIssues
                ? `其中 ${followUp.autoResolvableCount} 个其实已安装但未启用，可以直接自动补齐；其余 ${followUp.manualResolutionCount} 个仍需要手动安装、替换或移除。`
                : '这些缺失项目前都无法直接自动补齐，通常需要手动安装、替换或从当前顺序中移除。'}
            </p>
          </div>
        </div>
        <div className="space-y-1 max-h-64 overflow-y-auto">
          {groupedMissingMods.map((m, i) => {
            const builtin = findIgnoredBuiltinMod(m.uuid)
            const ignoredDependency = isIgnoredDependency(m.uuid)
            return (
              <div
                key={m.uuid}
                className="flex flex-col px-3 py-2 bg-surface-2 rounded border border-border-subtle"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm text-text truncate">
                    {i + 1}. {m.name || builtin?.name || '未知模组'}
                  </span>
                  {builtin && <Badge variant="info">官方内置</Badge>}
                  {!builtin && ignoredDependency && <Badge variant="info">官方依赖</Badge>}
                </div>
                {builtin && (
                  <span className="text-xs text-text-muted mt-0.5">
                    {builtin.name} · {builtin.folder}
                  </span>
                )}
                {m.sources.length > 0 && (
                  <span className="text-xs text-text-muted mt-0.5 break-all">
                    被以下模组依赖：{m.sources.join('、')}
                  </span>
                )}
                <span className="text-xs text-text-faint font-mono">{m.uuid}</span>
              </div>
            )
          })}
        </div>
        <div className="flex justify-between gap-2">
          <div className="flex gap-2">
            {followUp.hasAutoResolvableIssues && (
              <Button size="sm" variant="primary" onClick={handleAutoActivateDependencies}>
                自动补齐可用依赖
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={handleCopyToClipboard}>
              <Copy size={14} />
              复制到剪贴板
            </Button>
            <Button size="sm" variant="danger" onClick={handleRemoveAllMissing}>
              移除所有缺失
            </Button>
          </div>
          <Button size="sm" variant="primary" onClick={closeMissingMods}>
            OK
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function groupMissingMods(missingMods: ReturnType<typeof useModStore.getState>['missingMods']) {
  const grouped = new Map<string, { uuid: string; name: string; sources: string[] }>()

  for (const mod of missingMods) {
    const key = mod.uuid.trim().toLowerCase()
    const existing = grouped.get(key)
    if (!existing) {
      grouped.set(key, {
        uuid: mod.uuid,
        name: mod.name || '未知模组',
        sources: Array.from(new Set((mod.sources ?? []).filter(Boolean))),
      })
      continue
    }

    if (existing.name === '未知模组' && mod.name) {
      existing.name = mod.name
    }

    existing.sources = Array.from(
      new Set([...existing.sources, ...(mod.sources ?? []).filter(Boolean)]),
    )
  }

  return Array.from(grouped.values())
}
