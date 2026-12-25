import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ModItem } from './ModItem'
import type { ModData } from '../../types'

interface Props {
  mod: ModData
  index: number
  isSelected: boolean
  isMultiSelected?: boolean
  showFileName?: boolean
  onSelect: (uuid: string, e: React.MouseEvent) => void
  onActivate: (uuid: string) => void
  onOpenContextMenu?: (uuid: string, e: React.MouseEvent) => void
}

export function SortableModItem({
  mod,
  index,
  isSelected,
  isMultiSelected,
  showFileName,
  onSelect,
  onActivate,
  onOpenContextMenu,
}: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: mod.uuid,
  })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <ModItem
        mod={mod}
        index={index}
        isSelected={isSelected}
        isMultiSelected={isMultiSelected}
        isDragging={isDragging}
        showFileName={showFileName}
        dragHandleProps={{ ...attributes, ...listeners }}
        onSelect={onSelect}
        onActivate={onActivate}
        onOpenContextMenu={onOpenContextMenu}
      />
    </div>
  )
}
