import { useEffect, useRef, useState, ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface DropdownProps {
  trigger: ReactNode
  children: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  align?: 'left' | 'right'
  minWidth?: number
}

export function Dropdown({
  trigger,
  children,
  open,
  onOpenChange,
  align = 'left',
  minWidth,
}: DropdownProps) {
  const triggerRef = useRef<HTMLDivElement>(null)
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, right: 0, width: 0 })

  useEffect(() => {
    if (open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      setDropdownPos({
        top: rect.bottom + 4,
        left: rect.left,
        right: window.innerWidth - rect.right,
        width: minWidth ? Math.max(rect.width, minWidth) : rect.width,
      })
    }
  }, [open, minWidth])

  const dropdown =
    open &&
    createPortal(
      <>
        <div className="fixed inset-0 z-[60]" onClick={() => onOpenChange(false)} />
        <div
          className="fixed bg-surface border border-border rounded shadow-xl z-[70]"
          style={{
            top: `${dropdownPos.top}px`,
            ...(align === 'left'
              ? { left: `${dropdownPos.left}px` }
              : { right: `${dropdownPos.right}px` }),
            minWidth: minWidth ? `${minWidth}px` : `${dropdownPos.width}px`,
          }}
        >
          {children}
        </div>
      </>,
      document.body,
    )

  return (
    <div ref={triggerRef} className="relative">
      {trigger}
      {dropdown}
    </div>
  )
}
