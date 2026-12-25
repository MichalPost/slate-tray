import * as React from 'react'
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

export function ToggleGroup({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn('inline-flex items-center gap-1', className)}
      {...props}
    />
  )
}

export function ToggleGroupItem({
  className,
  size = 'default',
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> & {
  size?: 'xs' | 'sm' | 'default'
}) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        'inline-flex items-center justify-center gap-1 rounded-md border border-border/75 bg-muted/40 font-medium text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-45 data-[state=on]:border-primary/45 data-[state=on]:bg-primary/15 data-[state=on]:text-primary',
        size === 'xs' && 'px-2 py-0.5 text-[10px]',
        size === 'sm' && 'h-7 px-2.5 text-xs',
        size === 'default' && 'h-8 px-3 text-xs',
        className,
      )}
      {...props}
    />
  )
}
