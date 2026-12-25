import { memo } from 'react'
import { clsx } from 'clsx'
import { GripVertical, AlertTriangle, Tags, ScrollText, Flame } from 'lucide-react'
import { Badge } from '../common'
import type { ModData } from '../../types'

interface Props {
  mod: ModData
  index?: number
  isSelected: boolean
  isMultiSelected?: boolean
  isDragging?: boolean
  showFileName?: boolean
  dragHandleProps?: Record<string, unknown>
  onSelect: (uuid: string, e: React.MouseEvent) => void
  onActivate: (uuid: string) => void
  onOpenContextMenu?: (uuid: string, e: React.MouseEvent) => void
}

function ModItemComponent({
  mod,
  index,
  isSelected,
  isMultiSelected,
  isDragging,
  showFileName,
  dragHandleProps,
  onSelect,
  onActivate,
  onOpenContextMenu,
}: Props) {
  const hasDeps = mod.dependencies.length > 0
  const hasInvalidUuid = !isGuid(mod.uuid)
  const visibleTags = (mod.tags ?? []).slice(0, 3)
  const moreTags = Math.max(0, (mod.tags?.length ?? 0) - visibleTags.length)

  return (
    <div
      className={clsx(
        'flex items-center gap-1 px-1 py-1 rounded cursor-pointer select-none text-xs',
        'hover:bg-surface-2 transition-colors',
        mod.isEditorMod && 'bg-success/10 border border-success/20',
        isSelected && 'bg-surface-2 ring-1 ring-accent/50',
        isMultiSelected && 'bg-accent/10 ring-1 ring-accent/30',
        mod.isEditorMod && isSelected && 'bg-success/15 ring-success/35',
        isDragging && 'opacity-50 bg-surface-2',
      )}
      onClick={(event) => onSelect(mod.uuid, event)}
      onDoubleClick={() => onActivate(mod.uuid)}
      onContextMenu={onOpenContextMenu ? (event) => onOpenContextMenu(mod.uuid, event) : undefined}
    >
      {dragHandleProps && (
        <span
          {...dragHandleProps}
          className="text-text-faint hover:text-text-muted cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical size={13} />
        </span>
      )}
      {index !== undefined && (
        <span className="w-6 text-right text-text-faint shrink-0">{index + 1}</span>
      )}
      <div className="flex-1 min-w-0 flex items-center gap-1">
        <span className="text-text truncate">
          {showFileName ? mod.fileName || mod.name : mod.name}
        </span>
        {mod.isEditorMod && <Badge variant="success">项目</Badge>}
        {mod.isForceLoaded && <Badge variant="info">强制</Badge>}
        {hasDeps && <AlertTriangle size={11} className="text-warning shrink-0" />}
        {hasInvalidUuid && <Badge variant="error">UUID</Badge>}
        {mod.osirisModStatus === 'SCRIPTS' && (
          <span title="Has Osiris Scripting">
            <ScrollText size={11} className="text-info shrink-0" />
          </span>
        )}
        {mod.osirisModStatus === 'MODFIXER' && (
          <span title="Has Mod Fixer">
            <Flame size={11} className="text-warning shrink-0" />
          </span>
        )}
        {visibleTags.length > 0 && (
          <span
            className="hidden xl:flex items-center gap-1 min-w-0"
            title={(mod.tags ?? []).join(' / ')}
          >
            <Tags size={11} className="text-text-faint shrink-0" />
            {visibleTags.map((tag) => (
              <Badge key={tag}>{tag}</Badge>
            ))}
            {moreTags > 0 && <Badge>+{moreTags}</Badge>}
          </span>
        )}
      </div>
      <span className="w-16 text-right text-text-faint shrink-0 truncate hidden sm:block">
        {mod.version}
      </span>
      <span className="w-24 text-text-faint shrink-0 truncate hidden md:block">
        {mod.author || '—'}
      </span>
      <span className="w-24 text-right text-text-faint shrink-0 truncate hidden md:block">
        {mod.lastUpdated || '—'}
      </span>
    </div>
  )
}

export const ModItem = memo(ModItemComponent)

function isGuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
