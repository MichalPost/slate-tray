import { useTheme } from 'next-themes'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

export function Toaster(props: ToasterProps) {
  const { resolvedTheme } = useTheme()
  const sonnerTheme = (resolvedTheme === 'light' ? 'light' : 'dark') as ToasterProps['theme']

  return (
    <Sonner
      theme={sonnerTheme}
      position="bottom-right"
      richColors
      closeButton
      expand={false}
      visibleToasts={4}
      toastOptions={{
        classNames: {
          toast:
            'group toast rounded-xl border border-border bg-popover text-popover-foreground shadow-xl text-xs font-sans',
          description: 'text-muted-foreground text-[11px]',
          actionButton: 'bg-primary text-primary-foreground text-xs font-medium',
          cancelButton: 'bg-muted text-muted-foreground text-xs',
        },
      }}
      {...props}
    />
  )
}
