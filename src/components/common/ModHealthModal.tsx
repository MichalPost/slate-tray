import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  GitCompareArrows,
  MousePointerSquareDashed,
  Puzzle,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Modal } from './Modal'
import { Button } from './Button'
import { Badge } from './Badge'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import {
  buildModHealthActionItems,
  getModHealthIssueCount,
  buildModHealthSummary,
  sortModsByDependencies,
  type ModHealthActionItem,
  type ModHealthSummary,
} from '../../lib/modHealth'
import { buildSelectionByUuids } from '../../lib/modSelection'
import { describeBlockedModsFollowUp } from '../../lib/modHealthFollowUp'

export function ModHealthModal() {
  const {
    activeMods,
    inactiveMods,
    adventureMods,
    selectedAdventureModUuid,
    reorderActiveMods,
    autoActivateDependencies,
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
  } = useUIStore()
  const summary = buildModHealthSummary({
    activeMods,
    inactiveMods,
    adventureMods,
    selectedAdventureModUuid,
  })
  const actionItems = buildModHealthActionItems(summary)
  const issueCount = getModHealthIssueCount(summary)

  async function copyReport() {
    try {
      await writeText(formatHealthReport(summary))
      addAlert('success', '已复制健康检查报告')
    } catch {
      addAlert('error', '复制健康检查报告失败')
    }
  }

  function fixDependencyOrder() {
    const result = sortModsByDependencies(activeMods)
    if (result.movedCount === 0) {
      addAlert('success', '当前依赖顺序已经正确')
      document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))
      return
    }

    reorderActiveMods(result.sortedMods)
    document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))
    if (result.unresolvedCycleUuids.length > 0) {
      addAlert('warning', `已调整 ${result.movedCount} 个模组位置，但仍有循环依赖需要手动检查`)
    } else {
      addAlert('success', `已按依赖关系调整 ${result.movedCount} 个模组位置`)
    }
  }

  function autoFixDependenciesAndOrder() {
    const result = autoActivateDependencies()
    document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))

    if (result.missingCount > 0) {
      addAlert('warning', `仍有 ${result.missingCount} 个依赖缺失，无法自动补全，请先安装缺失前置`)
      openMissingMods()
      return
    }

    if (result.unresolvedCycleCount > 0) {
      addAlert(
        'warning',
        `已启用 ${result.activatedCount} 个依赖并重排顺序，但仍有循环依赖需要手动处理`,
      )
      return
    }

    if (result.activatedCount === 0) {
      if (summary.dependencyOrderWarnings.length > 0) {
        fixDependencyOrder()
      } else {
        addAlert('success', '当前依赖已经启用且顺序正确')
      }
      return
    }

    if (result.movedCount > 0) {
      addAlert('success', `已自动启用 ${result.activatedCount} 个依赖，并按依赖关系整理当前顺序`)
    } else {
      addAlert('success', `已自动启用 ${result.activatedCount} 个依赖`)
    }
  }

  function selectConflictMods(mode: 'duplicateUuid' | 'duplicateFile' | 'duplicateFolder') {
    const uuids = Array.from(
      new Set(
        (mode === 'duplicateUuid'
          ? summary.duplicateUuids
          : mode === 'duplicateFile'
            ? summary.duplicateFiles
            : summary.duplicateFolders
        ).flatMap((entry) => entry.mods.map((mod) => mod.uuid)),
      ),
    )

    const { activeSelection, inactiveSelection } = buildSelectionByUuids({
      activeMods,
      inactiveMods,
      uuids,
    })

    setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
    setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
    document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))

    if (uuids.length === 0) {
      addAlert('warning', '当前没有可选中的冲突模组')
      return
    }

    closeModHealth()
    addAlert(
      'warning',
      mode === 'duplicateUuid'
        ? `已选中 ${uuids.length} 个重复 UUID 冲突模组，可直接批量删除或逐个检查`
        : mode === 'duplicateFile'
          ? `已选中 ${uuids.length} 个重复文件冲突模组，可直接批量删除或逐个检查`
          : `已选中 ${uuids.length} 个重复 Folder 冲突模组，请先处理目录标识冲突后再导出`,
      9000,
    )
  }

  function deleteConflictMods(mode: 'duplicateUuid' | 'duplicateFile' | 'duplicateFolder') {
    const uuids = Array.from(
      new Set(
        (mode === 'duplicateUuid'
          ? summary.duplicateUuids
          : mode === 'duplicateFile'
            ? summary.duplicateFiles
            : summary.duplicateFolders
        ).flatMap((entry) => entry.mods.map((mod) => mod.uuid)),
      ),
    )

    const conflictMods = [...activeMods, ...inactiveMods]
      .filter((mod) => uuids.includes(mod.uuid))
      .filter((mod) => Boolean(mod.fileName))
      .map((mod) => ({
        uuid: mod.uuid,
        name: mod.name,
        filePath: settings.modsPath ? `${settings.modsPath}\\${mod.fileName}` : mod.fileName,
        detail:
          mode === 'duplicateUuid'
            ? `与其他模组共享 UUID：${mod.uuid}`
            : mode === 'duplicateFile'
              ? `与其他模组共享文件名：${mod.fileName}`
              : `与其他模组共享 Folder：${mod.folder}`,
        reason:
          mode === 'duplicateUuid'
            ? '重复 UUID 冲突'
            : mode === 'duplicateFile'
              ? '重复文件冲突'
              : '重复 Folder 冲突',
      }))

    if (conflictMods.length === 0) {
      addAlert('warning', '当前没有可直接删除的冲突模组文件')
      return
    }

    closeModHealth()
    openDeleteConfirm(conflictMods)
    addAlert(
      'warning',
      mode === 'duplicateUuid'
        ? `已准备删除 ${conflictMods.length} 个重复 UUID 冲突模组，请确认批量删除`
        : mode === 'duplicateFile'
          ? `已准备删除 ${conflictMods.length} 个重复文件冲突模组，请确认批量删除`
          : `已准备删除 ${conflictMods.length} 个重复 Folder 冲突模组，请确认批量删除`,
      9000,
    )
  }

  function selectInvalidFolderMods() {
    const uuids = summary.invalidFolders.map((item) => item.uuid)
    const { activeSelection, inactiveSelection } = buildSelectionByUuids({
      activeMods,
      inactiveMods,
      uuids,
    })

    setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
    setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
    document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))

    if (uuids.length === 0) {
      addAlert('warning', '当前没有可选中的非法 Folder 模组')
      return
    }

    closeModHealth()
    addAlert(
      'warning',
      `已选中 ${uuids.length} 个非法 Folder 模组，请先修正元数据或删除后再导出`,
      9000,
    )
  }

  function openUpdatesForCompatibilityRisks() {
    const uuids = Array.from(new Set(summary.compatibilityRisks.map((item) => item.uuid)))
    const { activeSelection, inactiveSelection } = buildSelectionByUuids({
      activeMods,
      inactiveMods,
      uuids,
    })

    setSelectedActiveMods(activeSelection, activeSelection[0] ?? null)
    setSelectedInactiveMods(inactiveSelection, inactiveSelection[0] ?? null)
    closeModHealth()
    setTab('updates')
    document.dispatchEvent(
      new CustomEvent('updates:focus-compatibility-risk', {
        detail: {
          uuids,
          quickFilter: 'compatibility-risk',
        },
      }),
    )
    addAlert(
      'warning',
      `已切换到更新视图，可继续为 ${uuids.length} 个兼容风险模组补充来源或检查版本`,
      9000,
    )
  }

  function runActionItem(item: ModHealthActionItem) {
    switch (item.action) {
      case 'autoFixDependencies':
        autoFixDependenciesAndOrder()
        break
      case 'removeBlockedMods': {
        const result = useModStore.getState().removeModsBlockedByMissingDependencies()
        document.dispatchEvent(new CustomEvent('import-postflight:health-changed'))
        const followUp = describeBlockedModsFollowUp(result)
        addAlert(followUp.level, followUp.message)
        if (followUp.shouldOpenMissingMods) {
          openMissingMods()
        }
        break
      }
      case 'fixDependencyOrder':
        fixDependencyOrder()
        break
      case 'selectDuplicateUuid':
        selectConflictMods('duplicateUuid')
        break
      case 'selectDuplicateFile':
        selectConflictMods('duplicateFile')
        break
      case 'selectDuplicateFolder':
        selectConflictMods('duplicateFolder')
        break
      case 'selectInvalidFolder':
        selectInvalidFolderMods()
        break
      case 'deleteDuplicateUuid':
        deleteConflictMods('duplicateUuid')
        break
      case 'deleteDuplicateFile':
        deleteConflictMods('duplicateFile')
        break
      case 'deleteDuplicateFolder':
        deleteConflictMods('duplicateFolder')
        break
      case 'openUpdatesView':
        openUpdatesForCompatibilityRisks()
        break
      case 'installMissingDependencies':
        addAlert('warning', '请先安装缺失前置，或从缺失模组面板中移除相关缺失条目后再导出', 10000)
        openMissingMods()
        break
    }
  }

  return (
    <Modal title="模组健康检查" open={modHealthOpen} onClose={closeModHealth} width="max-w-3xl">
      <div className="space-y-4 text-sm">
        <div className="flex items-start justify-between gap-3 rounded border border-border-subtle bg-surface-2 px-3 py-2">
          <div className="flex items-start gap-2">
            {issueCount === 0 ? (
              <CheckCircle2 size={17} className="mt-0.5 text-success shrink-0" />
            ) : (
              <AlertTriangle size={17} className="mt-0.5 text-warning shrink-0" />
            )}
            <div>
              <div className="font-medium text-text">
                {issueCount === 0
                  ? '当前激活顺序未发现明显问题'
                  : `发现 ${issueCount} 个需要关注的项目`}
              </div>
              <div className="mt-0.5 text-xs text-text-faint">
                检查缺失依赖、循环依赖、依赖顺序、重复名称、重复 UUID、重复 Folder、非法
                Folder、Script Extender 需求和 Overrides。
              </div>
              {summary.circularDependencies.length > 0 && (
                <div className="mt-1 text-xs text-warning">
                  当前存在循环依赖，自动修复按钮会保持禁用；请先手动处理循环链路。
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(summary.inactiveDependencies.length > 0 ||
              summary.dependencyOrderWarnings.length > 0) && (
              <Button
                size="sm"
                variant="primary"
                onClick={autoFixDependenciesAndOrder}
                disabled={summary.circularDependencies.length > 0}
              >
                <Puzzle size={13} />
                自动修复依赖
              </Button>
            )}
            {summary.duplicateFiles.length > 0 && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => selectConflictMods('duplicateFile')}
                >
                  <MousePointerSquareDashed size={13} />
                  选中重复文件
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => deleteConflictMods('duplicateFile')}
                >
                  直接删除冲突
                </Button>
              </div>
            )}
            {summary.duplicateFolders.length > 0 && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => selectConflictMods('duplicateFolder')}
                >
                  <MousePointerSquareDashed size={13} />
                  选中重复 Folder
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => deleteConflictMods('duplicateFolder')}
                >
                  直接删除冲突
                </Button>
              </div>
            )}
            {summary.duplicateUuids.length > 0 && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => selectConflictMods('duplicateUuid')}
                >
                  <MousePointerSquareDashed size={13} />
                  选中重复 UUID
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => deleteConflictMods('duplicateUuid')}
                >
                  直接删除冲突
                </Button>
              </div>
            )}
            {summary.dependencyOrderWarnings.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={fixDependencyOrder}
                disabled={summary.circularDependencies.length > 0}
              >
                <GitCompareArrows size={13} />
                修复顺序
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={copyReport}>
              <Copy size={13} />
              复制报告
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
          <HealthTile
            label="缺失依赖"
            value={summary.missingDependencies.length}
            tone={summary.missingDependencies.length > 0 ? 'warning' : 'ok'}
          />
          <HealthTile
            label="未启用依赖"
            value={summary.inactiveDependencies.length}
            tone={summary.inactiveDependencies.length > 0 ? 'info' : 'ok'}
          />
          <HealthTile
            label="顺序警告"
            value={summary.dependencyOrderWarnings.length}
            tone={summary.dependencyOrderWarnings.length > 0 ? 'warning' : 'ok'}
          />
          <HealthTile
            label="循环依赖"
            value={summary.circularDependencies.length}
            tone={summary.circularDependencies.length > 0 ? 'danger' : 'ok'}
          />
          <HealthTile
            label="重复名称"
            value={summary.duplicateNames.length}
            tone={summary.duplicateNames.length > 0 ? 'warning' : 'ok'}
          />
          <HealthTile
            label="重复 UUID"
            value={summary.duplicateUuids.length}
            tone={summary.duplicateUuids.length > 0 ? 'danger' : 'ok'}
          />
          <HealthTile
            label="重复文件"
            value={summary.duplicateFiles.length}
            tone={summary.duplicateFiles.length > 0 ? 'danger' : 'ok'}
          />
          <HealthTile
            label="重复 Folder"
            value={summary.duplicateFolders.length}
            tone={summary.duplicateFolders.length > 0 ? 'danger' : 'ok'}
          />
          <HealthTile
            label="非法 Folder"
            value={summary.invalidFolders.length}
            tone={summary.invalidFolders.length > 0 ? 'warning' : 'ok'}
          />
          <HealthTile
            label="兼容风险"
            value={summary.compatibilityRisks.length}
            tone={summary.compatibilityRisks.length > 0 ? 'warning' : 'ok'}
          />
          <HealthTile
            label="需要 SE"
            value={summary.modsRequiringScriptExtender.length}
            tone={summary.modsRequiringScriptExtender.length > 0 ? 'info' : 'ok'}
          />
          <HealthTile
            label="Overrides"
            value={summary.forceLoadedActive.length}
            tone={summary.forceLoadedActive.length > 0 ? 'info' : 'ok'}
          />
        </div>

        <HealthSection
          icon={<AlertTriangle size={14} />}
          title="建议优先处理"
          empty="当前没有必须优先处理的修复建议。"
          items={actionItems.map((item) => ({
            key: item.key,
            title: item.title,
            detail: item.detail,
            badge:
              item.tone === 'danger'
                ? '优先处理'
                : item.tone === 'warning'
                  ? '建议处理'
                  : '可一键处理',
            tone: item.tone,
            actionLabel: resolveActionLabel(item.action),
            onAction: () => runActionItem(item),
          }))}
        />

        <HealthSection
          icon={<Puzzle size={14} />}
          title="缺失依赖"
          empty="未发现缺失依赖。"
          items={summary.missingDependencies.map((item) => ({
            key: `${item.sourceModUuid}:${item.dependencyUuid}`,
            title: item.sourceModName,
            detail: `缺少依赖 ${item.dependencyUuid}`,
            badge: '阻断导出',
          }))}
        />

        <HealthSection
          icon={<Puzzle size={14} />}
          title="已安装但未启用的依赖"
          empty="未发现已安装但未启用的依赖。"
          items={summary.inactiveDependencies.map((item) => ({
            key: `${item.sourceModUuid}:${item.dependencyUuid}`,
            title: item.sourceModName,
            detail: `依赖 ${item.dependencyName} 已安装，但当前未启用`,
            badge: '可自动修复',
          }))}
        />

        <HealthSection
          icon={<GitCompareArrows size={14} />}
          title="依赖顺序"
          empty="激活列表中依赖顺序看起来正常。"
          items={summary.dependencyOrderWarnings.map((item) => ({
            key: `${item.modUuid}:${item.dependencyUuid}`,
            title: item.modName,
            detail: `依赖 ${item.dependencyName}，但依赖排在它后面`,
            badge: '建议调整',
          }))}
        />

        <HealthSection
          icon={<RotateCcw size={14} />}
          title="循环依赖"
          empty="未发现激活模组之间的循环依赖。"
          items={summary.circularDependencies.map((item, index) => ({
            key: `${index}:${item.modUuids.join(':')}`,
            title: `循环 ${index + 1}`,
            detail: item.modUuids.join(' -> '),
            badge: '需检查',
          }))}
        />

        <HealthSection
          icon={<ShieldAlert size={14} />}
          title="重复名称 / 重复 UUID / 重复文件 / 重复 Folder / 非法 Folder / 兼容风险 / Script Extender / Overrides"
          empty="未发现重复名称、重复 UUID、重复文件、重复 Folder、非法 Folder、兼容风险、Script Extender 提示或 Overrides 项。"
          items={[
            ...summary.duplicateNames.map((item) => ({
              key: `duplicate:${item.normalizedName}`,
              title: `重复名称：${item.mods[0]?.name ?? item.normalizedName}`,
              detail: item.mods.map((mod) => `${mod.name} (${mod.uuid})`).join('；'),
              badge: '易混淆',
            })),
            ...summary.duplicateUuids.map((item) => ({
              key: `duplicate-uuid:${item.normalizedUuid}`,
              title: `重复 UUID：${item.mods[0]?.uuid ?? item.normalizedUuid}`,
              detail: `${item.mods.map((mod) => `${mod.name} (${mod.fileName || mod.uuid})`).join('；')}。可用右上角“选中重复 UUID”直接批量处理。`,
              badge: '阻断项',
            })),
            ...summary.duplicateFiles.map((item) => ({
              key: `duplicate-file:${item.normalizedFileName}`,
              title: `重复文件：${item.mods[0]?.fileName ?? item.normalizedFileName}`,
              detail: `${item.mods.map((mod) => `${mod.name} (${mod.folder || mod.uuid})`).join('；')}。可用右上角“选中重复文件”直接批量处理。`,
              badge: '部署冲突',
            })),
            ...summary.duplicateFolders.map((item) => ({
              key: `duplicate-folder:${item.normalizedFolder}`,
              title: `重复 Folder：${item.mods[0]?.folder ?? item.normalizedFolder}`,
              detail: `${item.mods.map((mod) => `${mod.name} (${mod.folder || mod.uuid})`).join('；')}。这些模组会在导出时共用同一个 Folder 标识，建议只保留一份。`,
              badge: '导出冲突',
              tone: 'danger' as const,
            })),
            ...summary.invalidFolders.map((item) => ({
              key: `invalid-folder:${item.uuid}`,
              title: `非法 Folder：${item.name}`,
              detail: `${item.folder}。Folder 不应包含路径分隔符，否则写入 modsettings 时容易形成错误条目。`,
              badge: '需修正',
              tone: 'warning' as const,
              actionLabel: '选中模组',
              onAction: () => selectInvalidFolderMods(),
            })),
            ...summary.compatibilityRisks.map((item) => ({
              key: `compatibility-risk:${item.uuid}:${item.reason}`,
              title: `兼容风险：${item.name}`,
              detail: describeCompatibilityRisk(item.reason),
              badge: '建议检查',
              tone: 'warning' as const,
            })),
            ...summary.modsRequiringScriptExtender.map((mod) => ({
              key: `se:${mod.uuid}`,
              title: mod.name,
              detail: `${mod.osirisModStatus === 'MODFIXER' ? 'Mod Fixer' : 'Scripts'} 需要 Script Extender 支持`,
              badge: '需要 SE',
            })),
            ...summary.forceLoadedActive.map((mod) => ({
              key: `override:${mod.uuid}`,
              title: mod.name,
              detail: '这是 Overrides / Force-loaded 模组，通常不写入普通加载顺序',
              badge: 'Override',
            })),
          ]}
        />

        <div className="flex justify-end">
          <Button size="sm" variant="primary" onClick={closeModHealth}>
            关闭
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function HealthTile({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'ok' | 'info' | 'warning' | 'danger'
}) {
  const toneClass = {
    ok: 'text-success',
    info: 'text-info',
    warning: 'text-warning',
    danger: 'text-danger',
  }[tone]

  return (
    <div className="rounded border border-border-subtle bg-bg px-3 py-2">
      <div className="text-xs text-text-faint">{label}</div>
      <div className={`mt-1 text-lg font-medium ${toneClass}`}>{value}</div>
    </div>
  )
}

function HealthSection({
  icon,
  title,
  empty,
  items,
}: {
  icon: React.ReactNode
  title: string
  empty: string
  items: Array<{
    key: string
    title: string
    detail: string
    badge: string
    tone?: 'info' | 'warning' | 'danger'
    actionLabel?: string
    onAction?: () => void
  }>
}) {
  return (
    <section className="rounded border border-border-subtle">
      <div className="flex items-center gap-2 border-b border-border-subtle bg-bg px-3 py-2 text-xs font-medium text-text-muted">
        {icon}
        {title}
      </div>
      {items.length === 0 ? (
        <div className="px-3 py-3 text-xs text-text-faint">{empty}</div>
      ) : (
        <div className="max-h-44 overflow-y-auto divide-y divide-border-subtle">
          {items.map((item) => (
            <div key={item.key} className="px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate text-sm text-text">{item.title}</span>
                  <Badge
                    variant={
                      item.tone === 'danger' ? 'error' : item.tone === 'info' ? 'info' : 'warning'
                    }
                  >
                    {item.badge}
                  </Badge>
                </div>
                {item.onAction && item.actionLabel && (
                  <Button size="sm" variant="ghost" onClick={item.onAction}>
                    {item.actionLabel}
                  </Button>
                )}
              </div>
              <div className="mt-1 text-xs text-text-faint break-all">{item.detail}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function resolveActionLabel(action: ModHealthActionItem['action']) {
  switch (action) {
    case 'autoFixDependencies':
      return '自动修复'
    case 'removeBlockedMods':
      return '移除阻断项'
    case 'fixDependencyOrder':
      return '修复顺序'
    case 'selectDuplicateUuid':
    case 'selectDuplicateFile':
    case 'selectDuplicateFolder':
      return '选中冲突'
    case 'selectInvalidFolder':
      return '选中模组'
    case 'deleteDuplicateUuid':
    case 'deleteDuplicateFile':
    case 'deleteDuplicateFolder':
      return '直接删除'
    case 'openUpdatesView':
      return '打开更新'
    case 'installMissingDependencies':
      return '查看说明'
  }
}

function describeCompatibilityRisk(
  reason: ModHealthSummary['compatibilityRisks'][number]['reason'],
) {
  switch (reason) {
    case 'extender-unbound':
      return '该模组依赖 Script Extender，但当前没有绑定 Steam Workshop 或 Nexus 来源；后续确认更新、排查脚本兼容性时会更困难。'
    case 'extender-missing-version':
      return '该模组依赖 Script Extender，但当前没有可靠版本号；当游戏更新后，判断它是否仍兼容会更困难。'
    case 'source-bound-missing-version':
      return '该模组已经绑定来源，但当前没有版本号；后续核对更新结果或比对玩家环境时缺少关键依据。'
  }
}

function formatHealthReport(summary: ModHealthSummary) {
  const lines = [
    'BG3 Mod Manager 健康检查报告',
    '',
    `缺失依赖: ${summary.missingDependencies.length}`,
    ...summary.missingDependencies.map(
      (item) => `- ${item.sourceModName} 缺少 ${item.dependencyUuid}`,
    ),
    '',
    `未启用依赖: ${summary.inactiveDependencies.length}`,
    ...summary.inactiveDependencies.map(
      (item) => `- ${item.sourceModName} 需要 ${item.dependencyName}，但该依赖当前未启用`,
    ),
    '',
    `依赖顺序警告: ${summary.dependencyOrderWarnings.length}`,
    ...summary.dependencyOrderWarnings.map(
      (item) => `- ${item.modName} 依赖 ${item.dependencyName}，但依赖排在后面`,
    ),
    '',
    `循环依赖: ${summary.circularDependencies.length}`,
    ...summary.circularDependencies.map(
      (item, index) => `- 循环 ${index + 1}: ${item.modUuids.join(' -> ')}`,
    ),
    '',
    `重复名称: ${summary.duplicateNames.length}`,
    ...summary.duplicateNames.map(
      (item) => `- ${item.mods.map((mod) => `${mod.name} (${mod.uuid})`).join('；')}`,
    ),
    '',
    `重复 UUID: ${summary.duplicateUuids.length}`,
    ...summary.duplicateUuids.map(
      (item) =>
        `- ${item.mods.map((mod) => `${mod.name} (${mod.fileName || mod.uuid})`).join('；')}`,
    ),
    '',
    `重复文件: ${summary.duplicateFiles.length}`,
    ...summary.duplicateFiles.map(
      (item) =>
        `- ${item.mods.map((mod) => `${mod.name} (${mod.fileName} / ${mod.folder || mod.uuid})`).join('；')}`,
    ),
    '',
    `重复 Folder: ${summary.duplicateFolders.length}`,
    ...summary.duplicateFolders.map(
      (item) => `- ${item.mods.map((mod) => `${mod.name} (${mod.folder || mod.uuid})`).join('；')}`,
    ),
    '',
    `非法 Folder: ${summary.invalidFolders.length}`,
    ...summary.invalidFolders.map((item) => `- ${item.name} (${item.folder})`),
    '',
    `兼容风险: ${summary.compatibilityRisks.length}`,
    ...summary.compatibilityRisks.map(
      (item) => `- ${item.name}: ${describeCompatibilityRisk(item.reason)}`,
    ),
    '',
    `需要 Script Extender: ${summary.modsRequiringScriptExtender.length}`,
    ...summary.modsRequiringScriptExtender.map(
      (mod) => `- ${mod.name} (${mod.osirisModStatus ?? 'UNKNOWN'})`,
    ),
    '',
    `Overrides: ${summary.forceLoadedActive.length}`,
    ...summary.forceLoadedActive.map((mod) => `- ${mod.name}`),
  ]

  return lines.join('\n')
}
