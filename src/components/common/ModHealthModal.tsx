import { useMemo } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileSearch,
  Layers,
  Loader2,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AppDialog as Modal } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { modApi } from '../../api/tauri-api'
import {
  buildModHealthActionItems,
  buildModHealthSummary,
  findObsoleteModFixerMods,
  getModHealthIssueCount,
  sortModsByDependencies,
  type ModHealthActionItem,
} from '../../lib/modHealth'
import { describeBlockedModsFollowUp } from '../../lib/modHealthFollowUp'
import { buildSelectionByUuids } from '../../lib/modSelection'

function joinPathSafe(dir: string, file: string) {
  const sep = dir.includes('/') && !dir.includes('\\') ? '/' : '\\'
  return `${dir.replace(/[\\/]+$/, '')}${sep}${file}`
}

const ACTION_LABELS: Record<ModHealthActionItem['action'], string> = {
  autoFixDependencies: '一键启用并排序',
  fixDependencyOrder: '修复依赖顺序',
  removeBlockedMods: '移除阻断模组',
  installMissingDependencies: '查看缺失依赖',
  openUpdatesView: '前往更新审计',
  selectDuplicateUuid: '定位重复 UUID',
  selectDuplicateFile: '定位重复文件',
  selectDuplicateFolder: '定位重复目录',
  selectInvalidFolder: '定位非法目录',
  deleteDuplicateUuid: '清理重复 UUID',
  deleteDuplicateFile: '清理重复文件',
  deleteDuplicateFolder: '清理重复目录',
}

export function ModHealthModal() {
  const {
    allMods,
    activeMods,
    inactiveMods,
    adventureMods,
    selectedAdventureModUuid,
    reorderActiveMods,
    autoActivateDependencies,
    smartAutoSortActiveMods,
  } = useModStore()
  const { settings } = useSettingsStore()
  const {
    modHealthOpen,
    closeModHealth,
    addAlert,
    setTab,
    setSelectedActiveMods,
    setSelectedInactiveMods,
    openDeleteConfirm,
    openMissingMods,
    pakConflictsResult,
    pakConflictsScanning,
    setPakConflictsResult,
    setPakConflictsScanning,
  } = useUIStore()

  const allModsByUuid = useMemo(
    () => new Map(allMods.map((m) => [m.uuid.trim().toLowerCase(), m])),
    [allMods],
  )

  // 性能优化：仅在弹窗打开时执行重型图拓扑与冲突汇总计算
  const health = useMemo(() => {
    if (!modHealthOpen) return null
    const summary = buildModHealthSummary({
      activeMods,
      inactiveMods,
      adventureMods,
      selectedAdventureModUuid,
    })
    const actionItems = buildModHealthActionItems(summary)
    const issueCount = getModHealthIssueCount(summary)
    const obsoleteModFixerMods = findObsoleteModFixerMods(activeMods)
    return { summary, actionItems, issueCount, obsoleteModFixerMods }
  }, [
    modHealthOpen,
    activeMods,
    inactiveMods,
    adventureMods,
    selectedAdventureModUuid,
  ])

  async function handleDeepScanPakConflicts() {
    if (!settings.modsPath.trim()) {
      addAlert('warning', '请先在设置中配置有效的模组目录')
      return
    }
    setPakConflictsScanning(true)
    try {
      const activePaks = activeMods.map((m) => m.fileName).filter(Boolean)
      const result = await modApi.scanPakConflicts(settings.modsPath, activePaks)
      setPakConflictsResult(result)
      addAlert(
        result.conflictFileCount > 0 ? 'warning' : 'success',
        result.conflictFileCount > 0
          ? `深度扫描完成：在 ${result.scannedPakCount} 个激活 .pak 中发现 ${result.conflictFileCount} 处内部虚拟文件覆盖`
          : `深度扫描完成：${result.scannedPakCount} 个激活 .pak 未发现内部文件覆盖冲突`,
      )
    } catch (err) {
      addAlert('error', `扫描 .pak 内部文件冲突失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setPakConflictsScanning(false)
    }
  }

  function handleAutoFixOrder() {
    const depResult = autoActivateDependencies()
    const sortResult = sortModsByDependencies(useModStore.getState().activeMods)
    if (sortResult.movedCount > 0) {
      reorderActiveMods(sortResult.sortedMods)
    }
    document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))
    addAlert(
      'success',
      `已完成依赖修复：激活前置 ${depResult.activatedCount} 项，调整顺序 ${depResult.movedCount + sortResult.movedCount} 项`,
    )
  }

  function handleSmartSort() {
    const res = smartAutoSortActiveMods()
    document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))
    addAlert(
      'success',
      `智能一键排序完成：匹配社区预设 ${res.presetMatchedCount} 项，解算依赖边 ${res.dependencyEdgesResolved} 条，移动 ${res.movedCount} 个模组`,
    )
  }

  function handleRemoveBlocked() {
    const result = useModStore.getState().removeModsBlockedByMissingDependencies()
    const followUp = describeBlockedModsFollowUp(result)
    document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))
    addAlert(followUp.level, followUp.message)
    if (followUp.shouldOpenMissingMods) {
      openMissingMods()
    }
  }

  function selectModsInWorkspace(uuids: string[]) {
    const { activeSelection, inactiveSelection } = buildSelectionByUuids({
      activeMods,
      inactiveMods,
      uuids,
    })
    if (activeSelection.length > 0)
      setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
    if (inactiveSelection.length > 0)
      setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
    closeModHealth()
    addAlert(
      'info',
      `已在主列表中定位选中 ${activeSelection.length + inactiveSelection.length} 个相关模组`,
    )
  }

  function handleActionItem(item: ModHealthActionItem) {
    const openDuplicateExtras = (
      groups: Array<{ mods: Array<{ uuid: string; name: string; fileName: string }> }>,
      reason: string,
    ) => {
      if (!settings.modsPath) return
      const extras = groups.flatMap((g) =>
        g.mods
          .slice(1)
          .map((m) => {
            const full = allModsByUuid.get(m.uuid.trim().toLowerCase())
            if (!m.fileName || full?.isEditorMod) return null
            return {
              uuid: m.uuid,
              name: m.name,
              filePath: full?.filePath || joinPathSafe(settings.modsPath, m.fileName),
              reason,
            }
          })
          .filter((x): x is { uuid: string; name: string; filePath: string; reason: string } =>
            Boolean(x),
          ),
      )
      if (extras.length > 0) openDeleteConfirm(extras)
    }

    switch (item.action) {
      case 'autoFixDependencies':
      case 'fixDependencyOrder':
        handleAutoFixOrder()
        break
      case 'removeBlockedMods':
        handleRemoveBlocked()
        break
      case 'installMissingDependencies':
        openMissingMods()
        break
      case 'openUpdatesView':
        closeModHealth()
        setTab('updates')
        document.dispatchEvent(new CustomEvent('updates:focus-compatibility-risk'))
        break
      case 'selectDuplicateUuid':
        if (health) {
          selectModsInWorkspace(
            health.summary.duplicateUuids.flatMap((g) => g.mods.map((m) => m.uuid)),
          )
        }
        break
      case 'selectDuplicateFile':
        if (health) {
          selectModsInWorkspace(
            health.summary.duplicateFiles.flatMap((g) => g.mods.map((m) => m.uuid)),
          )
        }
        break
      case 'selectDuplicateFolder':
        if (health) {
          selectModsInWorkspace(
            health.summary.duplicateFolders.flatMap((g) => g.mods.map((m) => m.uuid)),
          )
        }
        break
      case 'selectInvalidFolder':
        if (health) {
          selectModsInWorkspace(health.summary.invalidFolders.map((w) => w.uuid))
        }
        break
      case 'deleteDuplicateUuid':
        if (health) openDuplicateExtras(health.summary.duplicateUuids, '重复 UUID 冲突副本')
        break
      case 'deleteDuplicateFile':
        if (health) openDuplicateExtras(health.summary.duplicateFiles, '重复文件冲突副本')
        break
      case 'deleteDuplicateFolder':
        if (health) openDuplicateExtras(health.summary.duplicateFolders, '重复目录冲突副本')
        break
      default:
        break
    }
  }

  async function copyHealthReport() {
    if (!health) return
    const s = health.summary
    const lines = [
      `BG3模组管理器 - 模组健康检查报告`,
      `总问题数: ${health.issueCount}`,
      `缺失依赖: ${s.missingDependencies.length}`,
      `未激活依赖: ${s.inactiveDependencies.length}`,
      `顺序倒置: ${s.dependencyOrderWarnings.length}`,
      `循环依赖: ${s.circularDependencies.length}`,
      `重复 UUID/文件/目录: ${s.duplicateUuids.length}/${s.duplicateFiles.length}/${s.duplicateFolders.length}`,
      `Patch 7+ 废弃 ModFixer 风险: ${health.obsoleteModFixerMods.length}`,
    ]
    try {
      await writeText(lines.join('\n'))
      addAlert('success', '已复制模组健康检查摘要')
    } catch {
      addAlert('error', '复制健康检查报告失败')
    }
  }

  return (
    <Modal
      title="模组健康检查与深层冲突透视"
      description="全方位扫描前置依赖拓扑、元数据重复、Patch 7/8 ModFixer 废弃风险及 .pak 内部文件覆盖"
      open={modHealthOpen}
      onClose={closeModHealth}
      width="max-w-4xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={handleSmartSort}>
              <Sparkles className="size-3.5" /> 智能一键排序 (551 社区规则 + 拓扑)
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={handleAutoFixOrder}
              disabled={Boolean(health && health.summary.circularDependencies.length > 0)}
            >
              自动补齐并修复依赖顺序
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleDeepScanPakConflicts()}
              disabled={pakConflictsScanning}
            >
              {pakConflictsScanning ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <FileSearch className="size-3.5" />
              )}
              {pakConflictsScanning ? '正在扫描 PAK...' : '深度扫描 .pak 内部覆盖'}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void copyHealthReport()}>
              <Copy className="size-3.5" /> 复制摘要
            </Button>
            <Button size="sm" variant="primary" onClick={closeModHealth}>
              关闭
            </Button>
          </div>
        </div>
      }
    >
      {health && (
        <div className="space-y-4">
          <Alert
            variant={
              health.issueCount === 0 && health.obsoleteModFixerMods.length === 0
                ? 'success'
                : health.summary.missingDependencies.length > 0 ||
                    health.summary.duplicateUuids.length > 0
                  ? 'destructive'
                  : 'warning'
            }
          >
            {health.issueCount === 0 && health.obsoleteModFixerMods.length === 0 ? (
              <CheckCircle2 className="size-4" />
            ) : (
              <AlertTriangle className="size-4" />
            )}
            <AlertTitle>
              {health.issueCount === 0 && health.obsoleteModFixerMods.length === 0
                ? '当前激活顺序健康度极佳，未检测到阻断性问题'
                : `共发现 ${health.issueCount} 项加载顺序或元数据风险${
                    health.obsoleteModFixerMods.length > 0
                      ? `，以及 ${health.obsoleteModFixerMods.length} 个 Patch 7+ 废弃 ModFixer 风险包`
                      : ''
                  }`}
            </AlertTitle>
            <AlertDescription>
              已激活模组 {activeMods.length} 个 · 需要脚本扩展器 (SE) {health.summary.modsRequiringScriptExtender.length} 个 · 覆盖模组 {health.summary.forceLoadedActive.length} 个
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <KpiCard
              label="缺失 / 未激活依赖"
              value={
                health.summary.missingDependencies.length +
                health.summary.inactiveDependencies.length
              }
              tone={
                health.summary.missingDependencies.length > 0
                  ? 'error'
                  : health.summary.inactiveDependencies.length > 0
                    ? 'warning'
                    : 'success'
              }
            />
            <KpiCard
              label="依赖顺序倒置 / 环路"
              value={
                health.summary.dependencyOrderWarnings.length +
                health.summary.circularDependencies.length
              }
              tone={
                health.summary.circularDependencies.length > 0
                  ? 'error'
                  : health.summary.dependencyOrderWarnings.length > 0
                    ? 'warning'
                    : 'success'
              }
            />
            <KpiCard
              label="重复 UUID / 文件 / 目录"
              value={
                health.summary.duplicateUuids.length +
                health.summary.duplicateFiles.length +
                health.summary.duplicateFolders.length
              }
              tone={
                health.summary.duplicateUuids.length + health.summary.duplicateFolders.length > 0
                  ? 'error'
                  : 'success'
              }
            />
            <KpiCard
              label="PAK 内部虚拟路径覆盖"
              value={pakConflictsResult ? pakConflictsResult.conflictFileCount : '未扫描'}
              tone={
                !pakConflictsResult
                  ? 'default'
                  : pakConflictsResult.conflictFileCount > 0
                    ? 'warning'
                    : 'success'
              }
            />
          </div>

          <Tabs defaultValue="actions">
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="actions">
                修复建议 ({health.actionItems.length})
              </TabsTrigger>
              <TabsTrigger value="dependencies">
                依赖与拓扑 (
                {health.summary.missingDependencies.length +
                  health.summary.inactiveDependencies.length +
                  health.summary.dependencyOrderWarnings.length +
                  health.summary.circularDependencies.length}
                )
              </TabsTrigger>
              <TabsTrigger value="conflicts">
                重复与 PAK 内部冲突 (
                {health.summary.duplicateUuids.length +
                  health.summary.duplicateFiles.length +
                  health.summary.duplicateFolders.length +
                  (pakConflictsResult?.conflictFileCount ?? 0)}
                )
              </TabsTrigger>
              <TabsTrigger value="compat">
                Patch 7/8 兼容与 SE (
                {health.obsoleteModFixerMods.length +
                  health.summary.compatibilityRisks.length +
                  health.summary.modsRequiringScriptExtender.length}
                )
              </TabsTrigger>
            </TabsList>

            <TabsContent value="actions">
              <ScrollArea className="h-72 rounded-lg border border-border bg-muted/20 p-3">
                {health.actionItems.length === 0 ? (
                  <div className="flex h-56 items-center justify-center text-xs text-muted-foreground">
                    当前无待执行的健康修复动作
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {health.actionItems.map((item) => (
                      <Card key={item.key} className="p-3 gap-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-foreground">
                              {item.title}
                            </span>
                            <Badge variant={item.tone === 'danger' ? 'error' : 'warning'}>
                              {item.tone === 'danger' ? '阻断' : '建议'}
                            </Badge>
                          </div>
                          <Button
                            size="xs"
                            variant={item.tone === 'danger' ? 'primary' : 'secondary'}
                            onClick={() => handleActionItem(item)}
                          >
                            {ACTION_LABELS[item.action]}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">{item.detail}</p>
                      </Card>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            <TabsContent value="dependencies">
              <ScrollArea className="h-72 rounded-lg border border-border bg-muted/20 p-3">
                <div className="space-y-2.5">
                  {health.summary.circularDependencies.map((c, idx) => (
                    <Card key={`cycle-${idx}`} className="border-destructive/40 bg-destructive/5 p-3 gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-destructive">循环依赖环路</span>
                        <Badge variant="error">阻断自动拓扑</Badge>
                      </div>
                      <div className="text-xs text-foreground">
                        {c.modUuids.map((id) => allModsByUuid.get(id.toLowerCase())?.name ?? id).join(' → ')}
                      </div>
                    </Card>
                  ))}
                  {health.summary.missingDependencies.map((m) => (
                    <Card key={`miss-${m.sourceModUuid}-${m.dependencyUuid}`} className="p-3 gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">{m.sourceModName}</span>
                        <Badge variant="error">缺失外部依赖</Badge>
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        缺少前置 UUID: {m.dependencyUuid}
                      </div>
                    </Card>
                  ))}
                  {health.summary.inactiveDependencies.map((m) => (
                    <Card key={`inact-${m.sourceModUuid}-${m.dependencyUuid}`} className="p-3 gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {m.sourceModName} → 需要激活「{m.dependencyName}」
                        </span>
                        <Badge variant="warning">本地未激活</Badge>
                      </div>
                    </Card>
                  ))}
                  {health.summary.dependencyOrderWarnings.map((w) => (
                    <Card key={`ord-${w.modUuid}-${w.dependencyUuid}`} className="p-3 gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          {w.modName} 排在了前置 {w.dependencyName} 之前
                        </span>
                        <Badge variant="warning">顺序倒置</Badge>
                      </div>
                    </Card>
                  ))}
                  {health.summary.circularDependencies.length === 0 &&
                    health.summary.missingDependencies.length === 0 &&
                    health.summary.inactiveDependencies.length === 0 &&
                    health.summary.dependencyOrderWarnings.length === 0 && (
                      <div className="flex h-56 items-center justify-center text-xs text-muted-foreground">
                        所有前置依赖均已就绪且拓扑顺序完全正确
                      </div>
                    )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="conflicts">
              <ScrollArea className="h-72 rounded-lg border border-border bg-muted/20 p-3">
                <div className="space-y-2.5">
                  {health.summary.duplicateUuids.map((dup) => (
                    <Card key={`dupuuid-${dup.normalizedUuid}`} className="border-destructive/35 p-3 gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          重复 UUID: {dup.mods[0]?.uuid ?? dup.normalizedUuid}
                        </span>
                        <div className="flex gap-1.5">
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => selectModsInWorkspace(dup.mods.map((m) => m.uuid))}
                          >
                            定位模组
                          </Button>
                          {settings.modsPath && dup.mods.length > 1 && (
                            <Button
                              size="xs"
                              variant="danger"
                              onClick={() => {
                                const extras = dup.mods
                                  .slice(1)
                                  .map((m) => {
                                    const full = allModsByUuid.get(m.uuid.trim().toLowerCase())
                                    if (!m.fileName || full?.isEditorMod) return null
                                    return {
                                      uuid: m.uuid,
                                      name: m.name,
                                      filePath:
                                        full?.filePath || joinPathSafe(settings.modsPath, m.fileName),
                                      reason: '重复 UUID 冲突副本',
                                    }
                                  })
                                  .filter(
                                    (
                                      x,
                                    ): x is {
                                      uuid: string
                                      name: string
                                      filePath: string
                                      reason: string
                                    } => Boolean(x),
                                  )
                                if (extras.length > 0) openDeleteConfirm(extras)
                              }}
                            >
                              <Trash2 className="size-3" /> 清理多余副本
                            </Button>
                          )}
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        涉及文件：{dup.mods.map((m) => `${m.name} (${m.fileName})`).join('、')}
                      </div>
                    </Card>
                  ))}

                  {pakConflictsResult && pakConflictsResult.conflicts.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                        <span className="flex items-center gap-1.5">
                          <Layers className="size-3.5 text-primary" /> .pak 内部虚拟文件覆盖明细（后加载者胜出）
                        </span>
                        <Badge variant="info">
                          展示前 {pakConflictsResult.conflicts.length} 项
                        </Badge>
                      </div>
                      {pakConflictsResult.conflicts.slice(0, 120).map((c) => (
                        <Card key={c.virtualPath} className="p-2.5 gap-1">
                          <div className="font-mono text-[11px] font-medium text-foreground break-all">
                            {c.virtualPath}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span>冲突包：{c.pakFileNames.join(' → ')}</span>
                            <Badge variant="success">最终生效：{c.winnerPakFileName}</Badge>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}

                  {health.summary.duplicateUuids.length === 0 &&
                    health.summary.duplicateFiles.length === 0 &&
                    health.summary.duplicateFolders.length === 0 &&
                    (!pakConflictsResult || pakConflictsResult.conflicts.length === 0) && (
                      <div className="flex h-56 flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                        <span>未发现重复 UUID / 文件名 / 目录冲突</span>
                        {!pakConflictsResult && (
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => void handleDeepScanPakConflicts()}
                          >
                            点击扫描 .pak 内部资源文件覆盖关系
                          </Button>
                        )}
                      </div>
                    )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="compat">
              <ScrollArea className="h-72 rounded-lg border border-border bg-muted/20 p-3">
                <div className="space-y-2.5">
                  {health.obsoleteModFixerMods.map((mod) => (
                    <Card
                      key={`mf-${mod.uuid}`}
                      className="border-warning/45 bg-warning/8 p-3 gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <ShieldAlert className="size-3.5 text-warning" />
                          {mod.name}
                        </span>
                        <Badge variant="warning">Patch 7/8 废弃 ModFixer 警告</Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        检测到内嵌 ForceRecompile.txt 或 NRD_KillStory。《博德之门 3》Patch 7+ 已原生支持剧情重编译，独立 ModFixer 建议停用移除，内嵌旧版建议检查作者更新。
                      </p>
                    </Card>
                  ))}

                  {health.summary.modsRequiringScriptExtender.map((mod) => (
                    <Card key={`se-${mod.uuid}`} className="p-2.5 gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-foreground">{mod.name}</span>
                        <Badge variant="info">需要脚本扩展器 (BG3SE)</Badge>
                      </div>
                    </Card>
                  ))}

                  {health.obsoleteModFixerMods.length === 0 &&
                    health.summary.modsRequiringScriptExtender.length === 0 &&
                    health.summary.compatibilityRisks.length === 0 && (
                      <div className="flex h-56 items-center justify-center text-xs text-muted-foreground">
                        未检测到特殊脚本扩展器依赖或 ModFixer 遗留风险
                      </div>
                    )}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </Modal>
  )
}

function KpiCard({
  label,
  value,
  tone,
}: {
  label: string
  value: number | string
  tone: 'default' | 'success' | 'warning' | 'error'
}) {
  const valueColor =
    tone === 'error'
      ? 'text-destructive'
      : tone === 'warning'
        ? 'text-warning'
        : tone === 'success'
          ? 'text-success'
          : 'text-foreground'
  return (
    <div className="rounded-lg border border-border bg-card px-3.5 py-2.5">
      <div className="text-[11px] text-muted-foreground truncate">{label}</div>
      <div className={`mt-1 font-mono text-lg font-bold tabular-nums ${valueColor}`}>{value}</div>
    </div>
  )
}
