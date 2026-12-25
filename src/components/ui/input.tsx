import * as React from 'react'
import { Label } from './label'
import { cn } from '@/lib/utils'

export interface InputProps extends React.ComponentProps<'input'> {
  label?: string
  error?: string
  hint?: string
  wrapperClassName?: string
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, type, label, error, hint, wrapperClassName, id, ...props },
  ref,
) {
  const generatedId = React.useId()
  const inputId = id ?? generatedId

  const inputElement = (
    <input
      ref={ref}
      id={label ? inputId : id}
      type={type}
      data-slot="input"
      aria-invalid={Boolean(error) || props['aria-invalid']}
      className={cn(
        'flex h-8 w-full min-w-0 rounded-md border border-input bg-background/75 px-3 py-1 text-xs text-foreground shadow-2xs transition-colors outline-none placeholder:text-muted-foreground/75 selection:bg-primary/25 selection:text-foreground file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-xs file:font-medium focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/35 aria-invalid:border-destructive aria-invalid:ring-destructive/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )

  if (!label && !error && !hint) {
    return inputElement
  }

  return (
    <div className={cn('space-y-1.5', wrapperClassName)}>
      {label && (
        <Label htmlFor={inputId} className="text-xs font-medium text-foreground">
          {label}
        </Label>
      )}
      {inputElement}
      {error ? (
        <p className="text-[11px] text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
})
