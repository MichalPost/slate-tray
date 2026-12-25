import { clsx } from 'clsx'
import { useId } from 'react'
import type { InputHTMLAttributes } from 'react'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export function Input({ label, error, className, id, name, ...props }: Props) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const inputName = name ?? inputId

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={inputId} className="text-xs text-text-muted">
          {label}
        </label>
      )}
      <input
        id={inputId}
        name={inputName}
        className={clsx(
          'bg-surface-2 border border-border rounded px-2.5 py-1.5 text-sm text-text placeholder-text-faint',
          'focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent',
          error && 'border-danger',
          className,
        )}
        {...props}
      />
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  )
}
