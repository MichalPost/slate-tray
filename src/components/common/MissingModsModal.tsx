import { useMemo } from 'react'
import { AlertTriangle, Copy, Sparkles, Trash2 } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AppDialog as Modal } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import type { MissingModInfo } from '../../types'
import { findIgnoredBuiltinMod, isIgnoredDependency } from '../../config/ignoredMods'
import { summarizeMissingModsFollowUp } from '../../lib/missingModsFollowUp'

function groupMissingMods(mods: MissingModInfo[]): MissingModInfo[] {
  const grouped = new Map<string, MissingModInfo>()
  for (const mod of mods) {
    const key = mod.uuid.trim().toLowerCase()
    const existing = grouped.get(key)
    const nextSources = new Set([...(existing?.sources ?? []), ...(mod.sources ?? [])])
    grouped.set(key, {
      uuid: existing?.uuid ?? mod.uuid,
      name: existing?.name || mod.name,
      sources: nextSources.size > 0 ? [...nextSources] : undefined,
    })
  }
  return [...grouped.values()]
}

export function MissingModsModal() {
  const { missingMods, inactiveMods, clearMissingMods, autoActivateDependencies } = useModStore()
  const { missingModsOpen, closeMissingMods, addAlert } = useUIStore()

  const groupedMissingMods = useMemo(
    () => (missingModsOpen ? groupMissingMods(missingMods) : []),
    [missingModsOpen, missingMods],
  )
  const followUp = useMemo(
    () =>
      missingModsOpen
        ? summarizeMissingModsFollowUp({ missingMods: groupedMissingMods, inactiveMods })
        : { autoResolvableCount: 0, manualResolutionCount: 0, hasAutoResolvableIssues: false },
    [missingModsOpen, groupedMissingMods, inactiveMods],
  )
  const followUpSummary = useMemo(() => {
    const parts = [
      followUp.autoResolvableCount > 0 ? `${followUp.autoResolvableCount} 项在本地未激活列表中可直接启用` : '',
      followUp.manualResolutionCount > 0 ? `${followUp.manualResolutionCount} 项需手动补装或移除` : '',
    ].filter(Boolean)
    return parts.join('，')
  }, [followUp.autoResolvableCount, followUp.manualResolutionCount])

  async function copyMissing() {
    if (groupedMissingMods.length === 0) return
    const text = groupedMissingMods
      .map((m) =>
        m.sources?.length
          ? `${m.name}	${m.uuid}	依赖方: ${m.sources.join(', ')}`
          : `${m.name}	${m.uuid}`,
      )
      .join('\n')
    try {
      await writeText(text)
      addAlert('success', '已复制缺失模组清单到剪贴板')
    } catch {
      addAlert('error', '复制缺失模组清单失败')
    }
  }

  function removeAll() {
    if (groupedMissingMods.length === 0) return
    clearMissingMods()
    document.dispatchEvent(new CustomEvent('import-postflight:missing-mods-removed'))
    addAlert('info', `已清除 ${groupedMissingMods.length} 条缺失模组记录`)
    closeMissingMods()
  }

  function handleAutoActivate() {
    const result = autoActivateDependencies()
    if (result.activatedCount === 0) {
      addAlert('warning', '未激活列表中没有可自动补齐的依赖模组')
      return
    }
    const details = [
      `已自动激活 ${result.activatedCount} 个前置依赖`,
      result.movedCount > 0 ? `自动调整了 ${result.movedCount} 个加载顺序` : '',
      result.missingCount > 0 ? `仍有 ${result.missingCount} 个外部依赖需手动下载` : '全部依赖已就绪',
    ]
      .filter(Boolean)
      .join('，')
    addAlert(result.missingCount > 0 ? 'warning' : 'success', details, 8000)
    if (result.missingCount === 0) closeMissingMods()
  }

  return (
    <Modal
      title="缺失模组与前置依赖检查"
      open={missingModsOpen}
      onClose={closeMissingMods}
      width="max-w-2xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {followUp.autoResolvableCount > 0 && (
              <Button size="sm" variant="primary" onClick={handleAutoActivate}>
                <Sparkles className="size-3.5" /> 自动补齐本地可用依赖 ({followUp.autoResolvableCount})
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => void copyMissing()}
              disabled={groupedMissingMods.length === 0}
            >
              <Copy className="size-3.5" /> 复制清单
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={removeAll}
              disabled={groupedMissingMods.length === 0}
            >
              <Trash2 className="size-3.5" /> 清除缺失提示
            </Button>
          </div>
          <Button size="sm" variant="secondary" onClick={closeMissingMods}>
            关闭
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Alert variant={followUp.manualResolutionCount > 0 ? 'warning' : 'info'}>
          <AlertTriangle className="size-4" />
          <AlertDescription>
            {groupedMissingMods.length > 0
              ? `当前加载顺序共检测到 ${groupedMissingMods.length} 个缺失条目。${followUpSummary}`
              : '当前没有任何缺失模组或未满足的前置依赖。'}
          </AlertDescription>
        </Alert>

        <ScrollArea className="max-h-72 rounded-lg border border-border bg-muted/25">
          {groupedMissingMods.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">暂无缺失模组条目</div>
          ) : (
            <div className="divide-y divide-border/60">
              {groupedMissingMods.map((m) => {
                const builtinMod = findIgnoredBuiltinMod(m.uuid)
                const ignoredDep = isIgnoredDependency(m.uuid)
                const inInactive = inactiveMods.some(
                  (im) => im.uuid.trim().toLowerCase() === m.uuid.trim().toLowerCase(),
                )
                return (
                  <div key={m.uuid} className="px-3.5 py-2.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {m.name || builtinMod?.name || '未命名依赖模组'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {inInactive && <Badge variant="success">本地已安装 · 可一键激活</Badge>}
                        {builtinMod && <Badge variant="info">官方内置 ({builtinMod.folder})</Badge>}
                        {!builtinMod && ignoredDep && <Badge variant="default">官方忽略依赖</Badge>}
                      </div>
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground break-all">
                      {m.uuid}
                    </div>
                    {m.sources && m.sources.length > 0 && (
                      <div className="text-[11px] text-warning">
                        依赖方：{m.sources.join('、')}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea>
      </div>
    </Modal>
  )
}
