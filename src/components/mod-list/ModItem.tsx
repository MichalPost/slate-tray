import { memo, type HTMLAttributes, type MouseEvent } from 'react'
import { AlertTriangle, Cpu, GripVertical, Layers, StickyNote, Wrench } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { ModData, ModUserMetadata } from '../../types'
import { formatVersion64Human } from '../../lib/version64'
import { isOverrideMod } from '../../lib/modOverrides'
import { cn } from '@/lib/utils'

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface ModItemProps {
  mod: ModData
  index?: number
  isSelected: boolean
  isMultiSelected?: boolean
  isDragging?: boolean
  showFileName?: boolean
  sortable?: boolean
  userMeta?: ModUserMetadata
  dragAttributes?: HTMLAttributes<HTMLElement>
  dragListeners?: Record<string, unknown>
  onSelect: (uuid: string, event: MouseEvent) => void
  onActivate: (uuid: string) => void
  onOpenContextMenu?: (uuid: string, event: MouseEvent) => void
}

function ModItemComponent({
  mod,
  index,
  isSelected,
  isMultiSelected = false,
  isDragging = false,
  showFileName = false,
  sortable = false,
  userMeta,
  dragAttributes,
  dragListeners,
  onSelect,
  onActivate,
  onOpenContextMenu,
}: ModItemProps) {
  const override = isOverrideMod(mod)
  const invalidGuid = mod.modType !== 'File Override' && !GUID_REGEX.test(mod.uuid.trim())
  const humanVersion = formatVersion64Human(mod.version)
  const primaryLabel = showFileName && mod.fileName ? mod.fileName : mod.name
  const hasUserNote = Boolean(userMeta?.note?.trim())
  const mergedTags = userMeta?.customTags?.length
    ? [...userMeta.customTags, ...(mod.tags ?? [])]
    : (mod.tags ?? [])

  return (
    <div
      role="row"
      aria-selected={isSelected || isMultiSelected}
      onClick={(e) => onSelect(mod.uuid, e)}
      onDoubleClick={() => onActivate(mod.uuid)}
      onContextMenu={(e) => {
        if (onOpenContextMenu) {
          e.preventDefault()
          onOpenContextMenu(mod.uuid, e)
        }
      }}
      className={cn(
        'group flex h-8 items-center gap-2 border-b border-border/45 px-2.5 text-xs transition-colors select-none',
        isDragging && 'opacity-45 bg-accent/60',
        isSelected
          ? 'bg-primary/18 text-foreground ring-1 ring-inset ring-primary/35 font-medium'
          : isMultiSelected
            ? 'bg-primary/10 text-foreground'
            : override
              ? 'bg-warning/6 hover:bg-accent/55'
              : 'hover:bg-accent/55',
      )}
    >
      {sortable && (
        <Button
          variant="ghost"
          size="icon-xs"
          tabIndex={-1}
          aria-label="拖拽排序手柄"
          {...dragAttributes}
          {...(dragListeners as HTMLAttributes<HTMLButtonElement>)}
          onClick={(e) => e.stopPropagation()}
          className="cursor-grab text-muted-foreground/65 hover:text-foreground active:cursor-grabbing active:scale-100"
        >
          <GripVertical className="size-3.5" />
        </Button>
      )}

      {index !== undefined && (
        <span className="w-8 shrink-0 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
          {index + 1}
        </span>
      )}

      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="truncate" title={primaryLabel}>
          {primaryLabel}
        </span>

        {mod.osirisModStatus === 'SCRIPTS' && (
          <Badge variant="info" className="px-1.5 py-0 text-[10px]" title="依赖脚本扩展器 (Script Extender)">
            <Cpu className="size-2.5" /> SE
          </Badge>
        )}
        {mod.osirisModStatus === 'MODFIXER' && (
          <Badge
            variant="warning"
            className="px-1.5 py-0 text-[10px]"
            title="包含旧版 ModFixer 重编译脚本（Patch 7/8 已原生内置，建议排查）"
          >
            <AlertTriangle className="size-2.5" /> ModFixer
          </Badge>
        )}
        {override && (
          <Badge
            variant="warning"
            className="px-1.5 py-0 text-[10px]"
            title="覆盖模组（Force-loaded / 基础游戏文件覆盖）"
          >
            <Layers className="size-2.5" /> 覆盖
          </Badge>
        )}
        {mod.isEditorMod && (
          <Badge variant="primary" className="px-1.5 py-0 text-[10px]" title="本地编辑器开发工程模组">
            <Wrench className="size-2.5" /> 编辑器
          </Badge>
        )}
        {invalidGuid && (
          <Badge variant="error" className="px-1.5 py-0 text-[10px]" title={`UUID 格式异常: ${mod.uuid}`}>
            UUID异常
          </Badge>
        )}
        {hasUserNote && (
          <span title={`备注: ${userMeta?.note}`} className="text-primary shrink-0">
            <StickyNote className="size-3" />
          </span>
        )}
        {mergedTags.slice(0, 2).map((tag) => (
          <Badge
            key={tag}
            variant="outline"
            className="hidden xl:inline-flex px-1.5 py-0 text-[10px] text-muted-foreground"
          >
            {tag}
          </Badge>
        ))}
      </div>

      <span
        className="w-24 shrink-0 truncate font-mono text-[11px] text-muted-foreground tabular-nums text-right"
        title={mod.version ? `Version64: ${mod.version}` : undefined}
      >
        {humanVersion}
      </span>

      <span
        className="hidden sm:block w-28 shrink-0 truncate text-[11px] text-muted-foreground text-right"
        title={mod.author || '未知作者'}
      >
        {mod.author || '—'}
      </span>
    </div>
  )
}

export const ModItem = memo(ModItemComponent)
