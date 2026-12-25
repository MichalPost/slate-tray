import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { modApi, settingsApi, type UpdateCheckResult } from '../../api/tauri-api'
import {
  applySourceOverride,
  buildSourceTemplate,
  buildUpdateAuditSummary,
  describeSource,
  filterModsByUpdateState,
  hasCompatibilityRisk,
  hasNewerVersion,
  matchesUpdateFilter,
  type UpdateQuickFilter,
} from '../../lib/updateAudit'
import { formatVersion64Human } from '../../lib/version64'
import type { ModData } from '../../types'

// 模块级会话缓存：关闭更新弹窗再打开时完整保留上次并发检查结果，无需重复请求 API
let cachedUpdateResults: UpdateCheckResult[] = []

const FILTER_TABS: { id: UpdateQuickFilter; label: string }[] = [
  { id: 'all', label: '全部模组' },
  { id: 'has-update', label: '发现新版本' },
  { id: 'compatibility-risk', label: '兼容风险' },
  { id: 'unbound-source', label: '未绑定来源' },
  { id: 'missing-version', label: '缺失版本号' },
  { id: 'check-error', label: '查询失败' },
  { id: 'checked-ok', label: '已是最新' },
]

export function UpdatesView() {
  const { allMods } = useModStore()
  const { settings, save } = useSettingsStore()
  const { addAlert, setModUpdatesCount } = useUIStore()

  const [checking, setChecking] = useState(false)
  const [results, setResults] = useState<UpdateCheckResult[]>(cachedUpdateResults)
  const [filter, setFilter] = useState('')
  const [quickFilter, setQuickFilter] = useState<UpdateQuickFilter>('all')
  const [selectedUuids, setSelectedUuids] = useState<string[]>([])
  const [editingUuid, setEditingUuid] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ nexus: string; workshop: string }>({
    nexus: '',
    workshop: '',
  })

  const candidateMods = useMemo(
    () =>
      allMods
        .filter((m) => m.modType !== 'Builtin' && m.modType !== 'Adventure')
        .map((m) => applySourceOverride(m, settings.modSourceOverrides)),
    [allMods, settings.modSourceOverrides],
  )

  const summary = useMemo(
    () => buildUpdateAuditSummary(candidateMods, results),
    [candidateMods, results],
  )

  const resultMap = useMemo(
    () => new Map(results.map((r) => [r.uuid.trim().toLowerCase(), r])),
    [results],
  )

  const visibleMods = useMemo(() => {
    const byState = filterModsByUpdateState(candidateMods, results, quickFilter)
    return byState.filter((m) =>
      matchesUpdateFilter(m, resultMap.get(m.uuid.trim().toLowerCase()), filter),
    )
  }, [candidateMods, results, quickFilter, filter, resultMap])

  const runUpdateCheck = useCallback(async () => {
    // 始终检查全部已绑定来源的模组，不受当前搜索词影响！
    const updatable = candidateMods.filter((m) => Boolean(m.nexusModId || m.workshopId?.trim()))
    if (updatable.length === 0) {
      addAlert('warning', '当前没有绑定 Nexus ID 或 Steam 工坊 ID 的模组，请先在表格右侧绑定来源')
      return
    }
    setChecking(true)
    try {
      const effectiveSettings = {
        ...settings,
        nexusEnabled: settings.nexusEnabled || Boolean(settings.nexusModsApiKey.trim()),
        workshopEnabled: settings.workshopEnabled ?? true,
      }
      const checked = await modApi.checkModUpdates(updatable, effectiveSettings)
      cachedUpdateResults = checked
      setResults(checked)
      const nextSummary = buildUpdateAuditSummary(candidateMods, checked)
      setModUpdatesCount(nextSummary.updatesAvailable)
      addAlert(
        nextSummary.updatesAvailable > 0 ? 'info' : 'success',
        nextSummary.updatesAvailable > 0
          ? `并发检查完成：发现 ${nextSummary.updatesAvailable} 个模组存在远端新版本`
          : `并发检查完成：已检查 ${updatable.length} 个模组，当前均为最新状态`,
      )
    } catch (err) {
      addAlert('error', `检查模组更新失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setChecking(false)
    }
  }, [candidateMods, settings, setModUpdatesCount, addAlert])

  useEffect(() => {
    const onCheck = () => void runUpdateCheck()
    const onFocusRisk = () => setQuickFilter('compatibility-risk')
    document.addEventListener('updates:check', onCheck)
    document.addEventListener('updates:focus-compatibility-risk', onFocusRisk)
    return () => {
      document.removeEventListener('updates:check', onCheck)
      document.removeEventListener('updates:focus-compatibility-risk', onFocusRisk)
    }
  }, [runUpdateCheck])

  function startEditSource(mod: ModData) {
    setEditingUuid(mod.uuid)
    setDraft({
      nexus: mod.nexusModId ? String(mod.nexusModId) : '',
      workshop: mod.workshopId ?? '',
    })
  }

  async function saveEditSource(mod: ModData) {
    const nexusTrimmed = draft.nexus.trim()
    const workshopTrimmed = draft.workshop.trim()

    let parsedNexus: number | undefined
    if (nexusTrimmed) {
      const n = Number(nexusTrimmed)
      if (!Number.isInteger(n) || n <= 0) {
        addAlert('warning', 'Nexus Mod ID 必须是正整数（例如 933）')
        return
      }
      parsedNexus = n
    }
    if (workshopTrimmed && !/^\d+$/.test(workshopTrimmed)) {
      addAlert('warning', 'Steam Workshop ID 必须是纯数字字符串')
      return
    }

    const nextOverrides = {
      ...settings.modSourceOverrides,
      [mod.uuid]: {
        nexusModId: parsedNexus,
        workshopId: workshopTrimmed || undefined,
      },
    }
    await save({ modSourceOverrides: nextOverrides })
    setEditingUuid(null)
    addAlert('success', `已更新「${mod.name}」的来源绑定`)
  }

  const selectedSet = useMemo(() => new Set(selectedUuids), [selectedUuids])
  const allVisibleSelected =
    visibleMods.length > 0 && visibleMods.every((m) => selectedSet.has(m.uuid))

  return (
    <div className="space-y-3.5 text-xs">
      {/* 顶部汇总指标芯片栏 */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        <KpiChip label="本地模组" count={summary.totalMods} />
        <KpiChip label="已绑定来源" count={summary.boundMods} tone="info" />
        <KpiChip label="发现新版本" count={summary.updatesAvailable} tone="primary" />
        <KpiChip label="兼容风险" count={summary.compatibilityRiskMods} tone="warning" />
        <KpiChip label="未绑定" count={summary.unboundMods} />
        <KpiChip label="缺失版本" count={summary.missingVersionMods} />
        <KpiChip label="请求失败" count={summary.errorMods} tone="error" />
      </div>

      {/* 操作与过滤工具栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[14rem]">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="按名称、作者、UUID 或来源过滤..."
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const targets =
                selectedUuids.length > 0
                  ? visibleMods.filter((m) => selectedSet.has(m.uuid))
                  : visibleMods
              void writeText(buildSourceTemplate(targets))
                .then(() => addAlert('success', `已复制 ${targets.length} 项来源 TSV 模板`))
                .catch(() => {})
            }}
          >
            <Copy className="size-3.5" /> 导出来源 TSV
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={checking}
            onClick={() => void runUpdateCheck()}
          >
            {checking ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            {checking ? '6路并发检查中...' : `立即检查更新 (${summary.boundMods})`}
          </Button>
        </div>
      </div>

      {/* 状态过滤胶囊 */}
      <div className="flex flex-wrap items-center gap-1">
        {FILTER_TABS.map((tab) => (
          <Button
            key={tab.id}
            size="xs"
            variant={quickFilter === tab.id ? 'primary' : 'outline'}
            onClick={() => setQuickFilter(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {/* 结构化模组更新审计表格 */}
      <ScrollArea className="h-[46vh] rounded-xl border border-border bg-card/70">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-9">
                <Checkbox
                  checked={allVisibleSelected}
                  onCheckedChange={(checked) => {
                    if (checked) setSelectedUuids(visibleMods.map((m) => m.uuid))
                    else setSelectedUuids([])
                  }}
                />
              </TableHead>
              <TableHead>模组名称</TableHead>
              <TableHead className="w-28">本地版本</TableHead>
              <TableHead className="w-28">远端最新版</TableHead>
              <TableHead className="w-44">来源绑定 (Nexus / Steam)</TableHead>
              <TableHead className="w-28 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleMods.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                  没有匹配当前过滤条件的模组
                </TableCell>
              </TableRow>
            ) : (
              visibleMods.map((mod) => {
                const res = resultMap.get(mod.uuid.trim().toLowerCase())
                const localHuman = formatVersion64Human(mod.version)
                const remoteHuman = res?.latestVersion
                  ? formatVersion64Human(res.latestVersion)
                  : '—'
                const newer = hasNewerVersion(mod, res)
                const risk = hasCompatibilityRisk(mod, res)
                const isEditing = editingUuid === mod.uuid

                return (
                  <TableRow key={mod.uuid}>
                    <TableCell>
                      <Checkbox
                        checked={selectedSet.has(mod.uuid)}
                        onCheckedChange={(checked) => {
                          if (checked) setSelectedUuids((prev) => [...prev, mod.uuid])
                          else setSelectedUuids((prev) => prev.filter((id) => id !== mod.uuid))
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                          <span>{mod.name}</span>
                          {newer && <Badge variant="primary">有更新</Badge>}
                          {risk && !newer && <Badge variant="warning">需核验</Badge>}
                          {res?.status === 'error' && <Badge variant="error">请求失败</Badge>}
                        </div>
                        {res?.message && (
                          <div className="text-[11px] text-muted-foreground truncate max-w-md">
                            {res.message}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{localHuman}</TableCell>
                    <TableCell className="font-mono tabular-nums">
                      <span className={newer ? 'font-bold text-primary' : 'text-muted-foreground'}>
                        {remoteHuman}
                      </span>
                    </TableCell>
                    <TableCell>
                      {isEditing ? (
                        <div className="flex flex-col gap-1">
                          <Input
                            value={draft.nexus}
                            onChange={(e) => setDraft((d) => ({ ...d, nexus: e.target.value }))}
                            placeholder="Nexus ID (纯数字)"
                            className="h-6 text-[11px] font-mono"
                          />
                          <Input
                            value={draft.workshop}
                            onChange={(e) => setDraft((d) => ({ ...d, workshop: e.target.value }))}
                            placeholder="Steam 工坊 ID"
                            className="h-6 text-[11px] font-mono"
                          />
                        </div>
                      ) : (
                        <Badge variant={mod.nexusModId || mod.workshopId ? 'info' : 'outline'}>
                          <Link2 className="size-3" /> {describeSource(mod)}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="icon-sm"
                            variant="primary"
                            title="保存来源绑定"
                            onClick={() => void saveEditSource(mod)}
                          >
                            <Check className="size-3" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title="取消编辑"
                            onClick={() => setEditingUuid(null)}
                          >
                            <X className="size-3" />
                          </Button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title="编辑 Nexus / Workshop ID"
                            onClick={() => startEditSource(mod)}
                          >
                            <Pencil className="size-3" />
                          </Button>
                          {(res?.url || mod.nexusModId || mod.workshopId) && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              title="在浏览器中打开模组主页下载更新"
                              onClick={() => {
                                const url =
                                  res?.url ||
                                  (mod.nexusModId
                                    ? `https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId}`
                                    : `https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`)
                                void settingsApi.openUrl(url).catch(() => {})
                              }}
                            >
                              <ExternalLink className="size-3" />
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </ScrollArea>
    </div>
  )
}

function KpiChip({
  label,
  count,
  tone = 'default',
}: {
  label: string
  count: number
  tone?: 'default' | 'primary' | 'info' | 'warning' | 'error'
}) {
  const color =
    tone === 'primary'
      ? 'text-primary'
      : tone === 'info'
        ? 'text-info'
        : tone === 'warning'
          ? 'text-warning'
          : tone === 'error'
            ? 'text-destructive'
            : 'text-foreground'
  return (
    <div className="rounded-lg border border-border/80 bg-card px-2.5 py-2">
      <div className="text-[10px] text-muted-foreground truncate">{label}</div>
      <div className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${color}`}>{count}</div>
    </div>
  )
}
