import { useEffect, useRef } from 'react'
import { clsx } from 'clsx'

export interface ContextMenuItem {
  label: string
  icon?: React.ReactNode
  onClick: () => void
  disabled?: boolean
  danger?: boolean
  separator?: never
}

export interface ContextMenuSeparator {
  separator: true
  label?: never
  icon?: never
  onClick?: never
  disabled?: never
  danger?: never
}

export type ContextMenuEntry = ContextMenuItem | ContextMenuSeparator

interface Props {
  x: number
  y: number
  items: ContextMenuEntry[]
  onClose: () => void
}

export function ContextMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', handle)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handle)
      document.removeEventListener('keydown', handleKey)
    }
  }, [onClose])

  const style: React.CSSProperties = {
    position: 'fixed',
    left: Math.min(x, window.innerWidth - 200),
    top: Math.min(y, window.innerHeight - items.length * 32 - 16),
    zIndex: 9999,
  }

  return (
    <div
      ref={ref}
      style={style}
      className="bg-surface border border-border rounded shadow-2xl py-1 min-w-44"
    >
      {items.map((item, i) =>
        'separator' in item && item.separator ? (
          <div key={i} className="my-1 border-t border-border-subtle" />
        ) : (
          <button
            key={i}
            disabled={(item as ContextMenuItem).disabled}
            onClick={() => {
              ;(item as ContextMenuItem).onClick()
              onClose()
            }}
            className={clsx(
              'w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs transition-colors',
              (item as ContextMenuItem).disabled
                ? 'text-text-faint cursor-not-allowed'
                : (item as ContextMenuItem).danger
                  ? 'text-danger hover:bg-danger/10'
                  : 'text-text hover:bg-surface-2',
            )}
          >
            {(item as ContextMenuItem).icon && (
              <span className="text-text-faint">{(item as ContextMenuItem).icon}</span>
            )}
            {(item as ContextMenuItem).label}
          </button>
        ),
      )}
    </div>
  )
}
