import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  RefreshCw,
  ExternalLink,
  Pencil,
  Save,
  Copy,
  Filter,
  CheckSquare,
  Square,
  Link2Off,
  AlertCircle,
  Download,
} from 'lucide-react'
import { Button, Badge } from '../common'
import { useModStore } from '../../stores/modStore'
import { modApi, settingsApi, type UpdateCheckResult } from '../../api/tauri-api'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { ModData } from '../../types'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import {
  applySourceOverride,
  buildSourceTemplate,
  buildUpdateAuditSummary,
  describeSource,
  filterModsByUpdateState,
  hasCompatibilityRisk,
  hasNewerVersion,
  isVersionMissing,
  matchesUpdateFilter,
  type UpdateQuickFilter,
} from '../../lib/updateAudit'

export function UpdatesView() {
  const { allMods } = useModStore()
  const { settings, save } = useSettingsStore()
  const { activeTab, addAlert, setModUpdatesCount } = useUIStore()
  const [checking, setChecking] = useState(false)
  const [results, setResults] = useState<UpdateCheckResult[]>([])
  const [editingUuid, setEditingUuid] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, { nexus: string; workshop: string }>>({})
  const [filter, setFilter] = useState('')
  const [selectedUuids, setSelectedUuids] = useState<string[]>([])
  const [quickFilter, setQuickFilter] = useState<UpdateQuickFilter>('all')

  const visibleMods = useMemo(
    () =>
      allMods
        .filter((m) => m.modType !== 'Builtin' && m.modType !== 'File Override')
        .map(applySourceOverride(settings.modSourceOverrides)),
    [allMods, settings.modSourceOverrides],
  )
  const auditSummary = useMemo(
    () => buildUpdateAuditSummary(visibleMods, results),
    [visibleMods, results],
  )
  const filteredMods = useMemo(() => {
    const quickFiltered = filterModsByUpdateState(visibleMods, results, quickFilter)
    return quickFiltered.filter((mod) => matchesUpdateFilter(mod, filter))
  }, [visibleMods, results, quickFilter, filter])
  const updatableMods = filteredMods.filter((m) => m.workshopId || m.nexusModId)
  const selectedMods = useMemo(
    () => visibleMods.filter((mod) => selectedUuids.includes(mod.uuid)),
    [visibleMods, selectedUuids],
  )

  async function checkUpdates() {
    setChecking(true)
    setResults([])
    setSelectedUuids([])
    setModUpdatesCount(0)
    try {
      const nextResults = await modApi.checkModUpdates(updatableMods, settings)
      setResults(nextResults)
      const updateCount = nextResults.filter(hasNewerVersion).length
      setModUpdatesCount(updateCount)
      addAlert(
        'success',
        `已检查 ${nextResults.length} 个模组来源，发现 ${updateCount} 个可能有新版本`,
      )
    } catch (e: any) {
      addAlert('error', `检查更新失败：${e}`)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    function handleCheckUpdates() {
      void checkUpdates()
    }

    document.addEventListener('updates:check', handleCheckUpdates)
    return () => document.removeEventListener('updates:check', handleCheckUpdates)
  }, [updatableMods, settings])

  useEffect(() => {
    function handleFocusCompatibilityRisk(event: Event) {
      const detail = (
        event as CustomEvent<{ uuids?: string[]; quickFilter?: UpdateQuickFilter; filter?: string }>
      ).detail
      const uuids = detail?.uuids ?? []
      const nextQuickFilter =
        detail?.quickFilter ?? (uuids.length > 0 ? 'compatibility-risk' : 'all')
      const nextFilter = detail?.filter ?? ''

      setQuickFilter(nextQuickFilter)
      setFilter(nextFilter)
      if (uuids.length > 0) {
        setSelectedUuids(uuids)
      }
    }

    document.addEventListener(
      'updates:focus-compatibility-risk',
      handleFocusCompatibilityRisk as EventListener,
    )
    return () =>
      document.removeEventListener(
        'updates:focus-compatibility-risk',
        handleFocusCompatibilityRisk as EventListener,
      )
  }, [])

  useEffect(() => {
    if (results.length === 0) {
      setModUpdatesCount(0)
    }
  }, [results.length, setModUpdatesCount])

  useEffect(() => {
    if (activeTab !== 'updates') {
      setResults([])
      setEditingUuid(null)
      setDrafts({})
      setFilter('')
      setSelectedUuids([])
      setQuickFilter('all')
    }
  }, [activeTab])

  async function copySelectedUuids() {
    if (selectedUuids.length === 0) {
      addAlert('warning', '请先选择要复制的模组')
      return
    }
    await writeText(selectedUuids.join('\n'))
    addAlert('success', `已复制 ${selectedUuids.length} 个 UUID`)
  }

  async function copySourceTemplate() {
    await writeText(buildSourceTemplate(filteredMods))
    addAlert('success', `已复制 ${filteredMods.length} 个模组的来源模板`)
  }

  function selectAllVisible() {
    setSelectedUuids(filteredMods.map((mod) => mod.uuid))
  }

  function clearSelection() {
    setSelectedUuids([])
  }

  function selectByQuickFilter(nextFilter: UpdateQuickFilter) {
    setQuickFilter(nextFilter)
    const matched = filterModsByUpdateState(visibleMods, results, nextFilter)
    setSelectedUuids(matched.map((mod) => mod.uuid))
  }

  const resultByUuid = new Map(results.map((r) => [r.uuid, r]))
  const editableDraft = (mod: ModData) =>
    drafts[mod.uuid] ?? {
      nexus: mod.nexusModId ? String(mod.nexusModId) : '',
      workshop: mod.workshopId ?? '',
    }

  async function saveSourceOverride(mod: ModData) {
    const draft = editableDraft(mod)
    const nexusValue = draft.nexus.trim()
    const workshopValue = draft.workshop.trim()
    const parsedNexusId = nexusValue ? Number(nexusValue) : undefined
    if (parsedNexusId !== undefined && (!Number.isInteger(parsedNexusId) || parsedNexusId <= 0)) {
      addAlert('warning', 'Nexus ID 必须是正整数')
      return
    }

    const overrides = { ...settings.modSourceOverrides }
    if (!parsedNexusId && !workshopValue) {
      delete overrides[mod.uuid]
    } else {
      overrides[mod.uuid] = {
        nexusModId: parsedNexusId,
        workshopId: workshopValue || undefined,
      }
    }
    await save({ modSourceOverrides: overrides })
    setEditingUuid(null)
    addAlert('success', `已保存来源：${mod.name}`)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        <SummaryChip
          label="未绑定来源"
          value={auditSummary.unbound}
          active={quickFilter === 'unbound'}
          tone="warning"
          icon={<Link2Off size={12} />}
          onClick={() => selectByQuickFilter(quickFilter === 'unbound' ? 'all' : 'unbound')}
        />
        <SummaryChip
          label="兼容风险"
          value={auditSummary.compatibilityRisk}
          active={quickFilter === 'compatibility-risk'}
          tone="warning"
          icon={<AlertCircle size={12} />}
          onClick={() =>
            selectByQuickFilter(quickFilter === 'compatibility-risk' ? 'all' : 'compatibility-risk')
          }
        />
        <SummaryChip
          label="缺少版本"
          value={auditSummary.missingVersion}
          active={quickFilter === 'missing-version'}
          tone="warning"
          icon={<Pencil size={12} />}
          onClick={() =>
            selectByQuickFilter(quickFilter === 'missing-version' ? 'all' : 'missing-version')
          }
        />
        <SummaryChip
          label="有更新"
          value={auditSummary.hasUpdate}
          active={quickFilter === 'has-update'}
          tone="warning"
          icon={<RefreshCw size={12} />}
          onClick={() => selectByQuickFilter(quickFilter === 'has-update' ? 'all' : 'has-update')}
        />
        <SummaryChip
          label="检查失败"
          value={auditSummary.checkFailed}
          active={quickFilter === 'check-failed'}
          tone="danger"
          icon={<AlertCircle size={12} />}
          onClick={() =>
            selectByQuickFilter(quickFilter === 'check-failed' ? 'all' : 'check-failed')
          }
        />
        <SummaryChip
          label="已绑定来源"
          value={auditSummary.bound}
          active={quickFilter === 'bound'}
          tone="info"
          icon={<Download size={12} />}
          onClick={() => selectByQuickFilter(quickFilter === 'bound' ? 'all' : 'bound')}
        />
        <SummaryChip
          label="检查正常"
          value={auditSummary.checkedOk}
          active={quickFilter === 'checked-ok'}
          tone="success"
          icon={<CheckSquare size={12} />}
          onClick={() => selectByQuickFilter(quickFilter === 'checked-ok' ? 'all' : 'checked-ok')}
        />
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Filter size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-faint" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="过滤名称 / 作者 / 标签 / 来源"
            className="w-full bg-bg border border-border rounded pl-7 pr-2 py-1.5 text-xs text-text focus:outline-none focus:border-accent"
          />
        </div>
        <Button size="sm" variant="secondary" onClick={checkUpdates} disabled={checking}>
          <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
          {checking ? '检查中...' : '检查更新'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={selectAllVisible}
          disabled={filteredMods.length === 0}
        >
          <CheckSquare size={13} />
          全选
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={clearSelection}
          disabled={selectedUuids.length === 0}
        >
          <Square size={13} />
          清空
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={copySelectedUuids}
          disabled={selectedUuids.length === 0}
        >
          <Copy size={13} />
          复制选中
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={copySourceTemplate}
          disabled={filteredMods.length === 0}
        >
          <Download size={13} />
          复制来源模板
        </Button>
      </div>

      {quickFilter !== 'all' && (
        <div className="text-xs text-text-faint">
          当前快速筛选：<span className="text-text">{describeQuickFilter(quickFilter)}</span>
          {selectedMods.length > 0 && (
            <span className="ml-2">已自动选中 {selectedMods.length} 个模组</span>
          )}
        </div>
      )}

      {filteredMods.length === 0 ? (
        <div className="py-12 text-center text-text-faint text-sm">没有可检查更新的模组</div>
      ) : (
        <div className="space-y-1">
          {filteredMods.map((mod) => (
            <div
              key={mod.uuid}
              className="flex items-start gap-3 px-3 py-2 bg-surface-2 rounded border border-border-subtle"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedUuids((prev) =>
                    prev.includes(mod.uuid)
                      ? prev.filter((uuid) => uuid !== mod.uuid)
                      : [...prev, mod.uuid],
                  )
                }}
                className="mt-1 text-text-faint hover:text-text"
                title={selectedUuids.includes(mod.uuid) ? '取消选择' : '选择'}
              >
                {selectedUuids.includes(mod.uuid) ? (
                  <CheckSquare size={15} className="text-accent" />
                ) : (
                  <Square size={15} />
                )}
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="text-sm text-text truncate">{mod.name}</div>
                  {mod.tags?.slice(0, 2).map((tag) => (
                    <Badge key={`${mod.uuid}-${tag}`}>{tag}</Badge>
                  ))}
                </div>
                {editingUuid === mod.uuid ? (
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    <input
                      id={`nexus-source-${mod.uuid}`}
                      name={`nexus-source-${mod.uuid}`}
                      aria-label={`${mod.name} Nexus Mods ID`}
                      value={editableDraft(mod).nexus}
                      onChange={(e) =>
                        setDrafts({
                          ...drafts,
                          [mod.uuid]: { ...editableDraft(mod), nexus: e.target.value },
                        })
                      }
                      placeholder="Nexus ID"
                      className="bg-bg border border-border rounded px-2 py-1 text-xs text-text focus:outline-none focus:border-accent"
                    />
                    <input
                      id={`workshop-source-${mod.uuid}`}
                      name={`workshop-source-${mod.uuid}`}
                      aria-label={`${mod.name} Steam Workshop ID`}
                      value={editableDraft(mod).workshop}
                      onChange={(e) =>
                        setDrafts({
                          ...drafts,
                          [mod.uuid]: { ...editableDraft(mod), workshop: e.target.value },
                        })
                      }
                      placeholder="Steam Workshop ID"
                      className="bg-bg border border-border rounded px-2 py-1 text-xs text-text focus:outline-none focus:border-accent"
                    />
                  </div>
                ) : (
                  <div className="mt-1 space-y-1 text-xs text-text-faint">
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <span>作者：{mod.author || '未知'}</span>
                      <span>当前版本：{mod.version || '未知'}</span>
                      <span>更新时间：{mod.lastUpdated || '—'}</span>
                      <span>
                        UUID：<span className="font-mono">{shortUuid(mod.uuid)}</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <span>来源：{describeSource(mod)}</span>
                      {resultByUuid.get(mod.uuid)?.latestVersion && (
                        <span>平台版本：{resultByUuid.get(mod.uuid)?.latestVersion}</span>
                      )}
                      {resultByUuid.get(mod.uuid)?.message && (
                        <span>{resultByUuid.get(mod.uuid)?.message}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0 pt-0.5">
                {mod.workshopId && <Badge variant="info">Steam</Badge>}
                {mod.nexusModId && <Badge>Nexus</Badge>}
                {!mod.workshopId && !mod.nexusModId && <Badge variant="warning">未绑定</Badge>}
                {hasCompatibilityRisk(mod) && <Badge variant="warning">兼容风险</Badge>}
                {isVersionMissing(mod) && <Badge variant="warning">缺版本</Badge>}
                {hasNewerVersion(resultByUuid.get(mod.uuid)) && (
                  <Badge variant="warning">有更新</Badge>
                )}
                {resultByUuid.get(mod.uuid)?.status === 'reachable' &&
                  !hasNewerVersion(resultByUuid.get(mod.uuid)) && (
                    <Badge variant="success">已检查</Badge>
                  )}
                {resultByUuid.get(mod.uuid)?.status === 'error' && (
                  <Badge variant="error">失败</Badge>
                )}
                {resultByUuid.get(mod.uuid)?.status === 'unsupported' && (
                  <Badge variant="warning">未启用</Badge>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    writeText(mod.uuid)
                      .then(() => addAlert('success', '已复制 UUID'))
                      .catch(() => addAlert('warning', '复制 UUID 失败'))
                  }
                >
                  <Copy size={12} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (editingUuid === mod.uuid) {
                      saveSourceOverride(mod)
                    } else {
                      setEditingUuid(mod.uuid)
                    }
                  }}
                >
                  {editingUuid === mod.uuid ? <Save size={12} /> : <Pencil size={12} />}
                </Button>
                {(mod.workshopId || mod.nexusModId || resultByUuid.get(mod.uuid)?.url) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const resultUrl = resultByUuid.get(mod.uuid)?.url
                      if (resultUrl) settingsApi.openUrl(resultUrl)
                      else if (mod.workshopId)
                        settingsApi.openUrl(
                          `https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`,
                        )
                      else if (mod.nexusModId)
                        settingsApi.openUrl(
                          `https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId}`,
                        )
                    }}
                  >
                    <ExternalLink size={12} />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function shortUuid(uuid: string) {
  return uuid.length > 12 ? `${uuid.slice(0, 8)}...` : uuid
}

function describeQuickFilter(filter: UpdateQuickFilter) {
  switch (filter) {
    case 'unbound':
      return '未绑定来源'
    case 'bound':
      return '已绑定来源'
    case 'missing-version':
      return '缺少版本'
    case 'compatibility-risk':
      return '兼容风险'
    case 'has-update':
      return '有更新'
    case 'check-failed':
      return '检查失败'
    case 'checked-ok':
      return '检查正常'
    case 'all':
      return '全部'
  }
}

function SummaryChip({
  label,
  value,
  active,
  tone,
  icon,
  onClick,
}: {
  label: string
  value: number
  active: boolean
  tone: 'info' | 'success' | 'warning' | 'danger'
  icon: ReactNode
  onClick: () => void
}) {
  const toneClasses = {
    info: 'text-info border-info/30 bg-info/5',
    success: 'text-success border-success/30 bg-success/5',
    warning: 'text-warning border-warning/30 bg-warning/5',
    danger: 'text-danger border-danger/30 bg-danger/5',
  }[tone]

  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded border px-3 py-2 text-left transition-colors ${toneClasses} ${active ? 'ring-1 ring-current' : 'hover:bg-surface-2'}`}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1">
          {icon}
          {label}
        </span>
        <span className="text-sm font-semibold">{value}</span>
      </div>
    </button>
  )
}
