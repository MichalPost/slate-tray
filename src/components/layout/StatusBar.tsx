import { useMemo } from 'react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import {
  AlertTriangle,
  BellDot,
  Command,
  FileSpreadsheet,
  FileWarning,
  FilterX,
  History,
  Layers,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { buildModHealthSummary, getModHealthIssueCount } from '../../lib/modHealth'
import { isOverrideMod } from '../../lib/modOverrides'

export function StatusBar() {
  const {
    activeMods,
    inactiveMods,
    adventureMods,
    selectedAdventureModUuid,
    missingMods,
    skippedMods,
    activeFilter,
    inactiveFilter,
    setActiveFilter,
    setInactiveFilter,
    orderSnapshots,
    restoreOrderSnapshot,
    clearOrderSnapshots,
  } = useModStore()
  const {
    logs,
    modUpdatesCount,
    openLogs,
    openMissingMods,
    openSkippedMods,
    openModHealth,
    openCommandPalette,
    openShareReport,
    setTab,
    addAlert,
  } = useUIStore()
  const { currentProfile, settings } = useSettingsStore()

  const metrics = useMemo(() => {
    const overrideCount =
      activeMods.filter(isOverrideMod).length + inactiveMods.filter(isOverrideMod).length
    const modFixerCount = activeMods.filter((m) => m.osirisModStatus === 'MODFIXER').length
    const summary = buildModHealthSummary({
      activeMods,
      inactiveMods,
      adventureMods,
      selectedAdventureModUuid,
    })
    const issueCount = getModHealthIssueCount(summary)
    return { overrideCount, modFixerCount, issueCount }
  }, [activeMods, inactiveMods, adventureMods, selectedAdventureModUuid])

  const hasFilters = Boolean(activeFilter.trim() || inactiveFilter.trim())

  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/85 bg-card/95 px-3 py-1.5 text-[11px] shrink-0 select-none">
      {/* 左侧核心指标 */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="xs"
          className="h-6 px-2 font-medium text-foreground"
          title="点击复制当前配置文件名称"
          onClick={() => {
            const target = currentProfile || 'Public'
            void writeText(target)
              .then(() => addAlert('success', `已复制配置文件名称：${target}`))
              .catch(() => {})
          }}
        >
          配置文件: <span className="font-semibold text-primary">{currentProfile || 'Public'}</span>
        </Button>

        <Separator orientation="vertical" className="h-3.5" />

        <span className="text-muted-foreground tabular-nums">
          已激活模组 <strong className="text-foreground">{activeMods.length}</strong> · 未激活模组{' '}
          <strong className="text-foreground">{inactiveMods.length}</strong>
        </span>

        {metrics.overrideCount > 0 && (
          <Badge variant="warning" className="tabular-nums">
            <Layers className="size-3" /> 覆盖模组 {metrics.overrideCount}
          </Badge>
        )}

        <Badge variant="outline" className="font-mono text-[10px]">
          {settings.modSettingsSchemaMode === 'patch6' ? 'Patch 6 模式' : 'Patch 7/8 标准'}
        </Badge>

        {hasFilters && (
          <Button
            variant="outline"
            size="xs"
            className="h-5 px-2 text-[10px] text-primary"
            onClick={() => {
              setActiveFilter('')
              setInactiveFilter('')
            }}
          >
            <FilterX className="size-3" /> 清除双栏筛选
          </Button>
        )}
      </div>

      {/* 右侧诊断、恢复点、命令面板与日志 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="outline"
          size="xs"
          className="h-6 gap-1 px-2"
          onClick={openCommandPalette}
          title="打开全局命令面板与模组快速跳转 (Ctrl+K)"
        >
          <Command className="size-3 text-primary" /> 命令面板
          <span className="font-mono text-[10px] text-muted-foreground">Ctrl+K</span>
        </Button>

        <Button
          variant="outline"
          size="xs"
          className="h-6 gap-1 px-2"
          onClick={openShareReport}
          title="导出 Markdown / BBCode / JSON 社区排障顺序报告"
        >
          <FileSpreadsheet className="size-3" /> 排障报告
        </Button>

        {orderSnapshots.length > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="xs" className="h-6 gap-1 px-2 tabular-nums">
                <History className="size-3 text-primary" /> 顺序恢复点 ({orderSnapshots.length})
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-76 p-2 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-foreground">内存顺序恢复点</span>
                <Button
                  variant="ghost"
                  size="xs"
                  className="h-5 px-1.5 text-[10px] text-destructive hover:text-destructive"
                  onClick={clearOrderSnapshots}
                >
                  <Trash2 className="size-2.5" /> 清空
                </Button>
              </div>
              <ScrollArea className="max-h-52">
                <div className="space-y-1 pr-1">
                  {orderSnapshots.map((snap) => (
                    <Button
                      key={snap.id}
                      variant="ghost"
                      size="xs"
                      className="h-auto w-full flex-col items-start gap-0.5 px-2 py-1.5 text-left"
                      onClick={() => {
                        if (restoreOrderSnapshot(snap.id)) {
                          addAlert('success', `已回滚至顺序恢复点：${snap.reason}`)
                        }
                      }}
                    >
                      <span className="w-full truncate text-xs font-medium text-foreground">
                        {snap.reason}
                      </span>
                      <span className="text-[10px] text-muted-foreground tabular-nums">
                        {new Date(snap.createdAt).toLocaleTimeString('zh-CN')} ·{' '}
                        {snap.order.order.length} 项模组
                      </span>
                    </Button>
                  ))}
                </div>
              </ScrollArea>
            </PopoverContent>
          </Popover>
        )}

        {missingMods.length > 0 && (
          <Button
            variant="danger"
            size="xs"
            className="h-6 gap-1 px-2 tabular-nums"
            onClick={openMissingMods}
          >
            <AlertTriangle className="size-3" /> 缺失模组 ({missingMods.length})
          </Button>
        )}

        {skippedMods.length > 0 && (
          <Button
            variant="outline"
            size="xs"
            className="h-6 gap-1 border-warning/40 bg-warning/12 px-2 text-warning hover:bg-warning/20 tabular-nums"
            onClick={openSkippedMods}
          >
            <FileWarning className="size-3" /> 跳过模组 ({skippedMods.length})
          </Button>
        )}

        <Button
          variant="outline"
          size="xs"
          onClick={openModHealth}
          className={`h-6 gap-1 px-2 tabular-nums ${
            metrics.issueCount > 0 || metrics.modFixerCount > 0
              ? 'border-warning/45 bg-warning/12 text-warning hover:bg-warning/20'
              : 'border-success/35 bg-success/10 text-success hover:bg-success/20'
          }`}
        >
          {metrics.issueCount > 0 || metrics.modFixerCount > 0 ? (
            <>
              <ShieldAlert className="size-3" /> 模组健康检查 ({metrics.issueCount + metrics.modFixerCount})
            </>
          ) : (
            <>
              <ShieldCheck className="size-3" /> 模组健康检查
            </>
          )}
        </Button>

        {modUpdatesCount > 0 && (
          <Button
            variant="outline"
            size="xs"
            className="h-6 gap-1 border-info/40 bg-info/12 px-2 text-info hover:bg-info/20 tabular-nums"
            onClick={() => setTab('updates')}
          >
            <BellDot className="size-3" /> 可更新 ({modUpdatesCount})
          </Button>
        )}

        <Button
          variant="secondary"
          size="xs"
          className="h-6 gap-1 px-2 tabular-nums"
          onClick={openLogs}
        >
          <ScrollText className="size-3" /> 日志 ({logs.length})
        </Button>
      </div>
    </footer>
  )
}
