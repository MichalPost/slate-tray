import * as React from 'react'
import { GripVertical } from 'lucide-react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { cn } from '@/lib/utils'

export function ResizablePanelGroup({
  className,
  orientation = 'horizontal',
  ...props
}: React.ComponentProps<typeof Group>) {
  return (
    <Group
      data-slot="resizable-panel-group"
      orientation={orientation}
      className={cn(
        'flex h-full w-full min-h-0 min-w-0',
        orientation === 'vertical' ? 'flex-col' : 'flex-row',
        className,
      )}
      {...props}
    />
  )
}

export function ResizablePanel({
  className,
  ...props
}: React.ComponentProps<typeof Panel>) {
  return (
    <Panel
      data-slot="resizable-panel"
      className={cn('min-h-0 min-w-0', className)}
      {...props}
    />
  )
}

export function ResizableHandle({
  withHandle = false,
  orientation = 'horizontal',
  className,
  children,
  ...props
}: React.ComponentProps<typeof Separator> & {
  withHandle?: boolean
  orientation?: 'horizontal' | 'vertical'
}) {
  const isVerticalSplit = orientation === 'vertical'
  return (
    <Separator
      data-slot="resizable-handle"
      className={cn(
        'relative flex shrink-0 items-center justify-center bg-transparent transition-colors focus-visible:ring-1 focus-visible:ring-ring outline-none group',
        isVerticalSplit ? 'h-2 w-full cursor-row-resize' : 'w-2 h-full cursor-col-resize',
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          'rounded-full bg-border/75 transition-colors group-hover:bg-primary/60 group-data-[separator=active]:bg-primary',
          isVerticalSplit ? 'h-0.5 w-16' : 'w-0.5 h-16',
        )}
      />
      {children}
      {withHandle && !children && (
        <div className="z-10 flex h-5 w-3.5 items-center justify-center rounded-sm border border-border bg-card shadow-2xs">
          <GripVertical className={cn('size-2.5 text-muted-foreground', isVerticalSplit && 'rotate-90')} />
        </div>
      )}
    </Separator>
  )
}
