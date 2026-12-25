import { clsx } from 'clsx'

interface Props {
  children: React.ReactNode
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info'
}

export function Badge({ children, variant = 'default' }: Props) {
  return (
    <span
      className={clsx('inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium', {
        'bg-surface-2 text-text-muted': variant === 'default',
        'bg-success/15 text-success': variant === 'success',
        'bg-warning/15 text-warning': variant === 'warning',
        'bg-danger/15 text-danger': variant === 'error',
        'bg-info/15 text-info': variant === 'info',
      })}
    >
      {children}
    </span>
  )
}
