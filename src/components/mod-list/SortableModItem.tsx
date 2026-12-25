import { memo, type MouseEvent } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ModItem } from './ModItem'
import type { ModData, ModUserMetadata } from '../../types'

interface SortableModItemProps {
  mod: ModData
  index: number
  isSelected: boolean
  isMultiSelected?: boolean
  showFileName?: boolean
  userMeta?: ModUserMetadata
  onSelect: (uuid: string, event: MouseEvent) => void
  onActivate: (uuid: string) => void
  onOpenContextMenu?: (uuid: string, event: MouseEvent) => void
}

function SortableModItemComponent({
  mod,
  index,
  isSelected,
  isMultiSelected,
  showFileName,
  userMeta,
  onSelect,
  onActivate,
  onOpenContextMenu,
}: SortableModItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: mod.uuid,
  })

  const transformStr = transform ? CSS.Transform.toString(transform) : undefined

  return (
    <div
      ref={setNodeRef}
      style={
        transformStr || transition
          ? { transform: transformStr, transition }
          : undefined
      }
    >
      <ModItem
        mod={mod}
        index={index}
        sortable
        isSelected={isSelected}
        isMultiSelected={isMultiSelected}
        isDragging={isDragging}
        showFileName={showFileName}
        userMeta={userMeta}
        dragAttributes={attributes}
        dragListeners={listeners}
        onSelect={onSelect}
        onActivate={onActivate}
        onOpenContextMenu={onOpenContextMenu}
      />
    </div>
  )
}

export const SortableModItem = memo(SortableModItemComponent)
