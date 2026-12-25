import { useEffect } from 'react'
import { X } from 'lucide-react'
import { clsx } from 'clsx'

interface Props {
  title: string
  open: boolean
  onClose: () => void
  children: React.ReactNode
  width?: string
}

export function Modal({ title, open, onClose, children, width = 'max-w-2xl' }: Props) {
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className={clsx(
          'relative bg-surface border border-border rounded-lg shadow-2xl w-full mx-4 flex flex-col max-h-[85vh]',
          width,
        )}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle shrink-0">
          <span className="text-sm font-medium text-text">{title}</span>
          <button
            onClick={onClose}
            className="text-text-faint hover:text-text transition-colors p-0.5 rounded hover:bg-surface-2"
          >
            <X size={15} />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-4">{children}</div>
      </div>
    </div>
  )
}
