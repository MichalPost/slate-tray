import { useState } from 'react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Check, ChevronDown, Compass, Copy, FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'

export function CampaignSelector() {
  const { adventureMods, selectedAdventureModUuid, setSelectedAdventureMod } = useModStore()
  const { addAlert } = useUIStore()
  const [open, setOpen] = useState(false)

  if (adventureMods.length === 0) {
    return (
      <Badge variant="outline" className="h-7 gap-1.5 px-2.5 text-xs">
        <Compass className="size-3.5 text-primary" />
        <span>战役: 默认主战役 (GustavX)</span>
      </Badge>
    )
  }

  const current =
    adventureMods.find((m) => m.uuid === selectedAdventureModUuid) ?? adventureMods[0] ?? null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-7 max-w-[14rem] justify-between gap-1.5 px-2.5"
          title="选择主战役或第三方自定义冒险战役模块"
        >
          <span className="flex items-center gap-1.5 truncate">
            <Compass className="size-3.5 text-primary" />
            <span className="text-[11px] text-muted-foreground">战役:</span>
            <span className="truncate font-semibold text-foreground">
              {current?.name || '默认主战役'}
            </span>
          </span>
          <ChevronDown className="size-3 text-muted-foreground" />
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-72 p-2 space-y-1.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-foreground">冒险战役模块</span>
          <Badge variant="outline">{adventureMods.length}</Badge>
        </div>

        <ScrollArea className="max-h-56">
          <div className="space-y-1 pr-1">
            {adventureMods.map((mod) => {
              const active = mod.uuid === current?.uuid
              return (
                <div
                  key={mod.uuid}
                  className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-1 ${
                    active ? 'bg-primary/10' : 'hover:bg-muted/50'
                  }`}
                >
                  <Button
                    variant="ghost"
                    size="xs"
                    className="min-w-0 flex-1 justify-start truncate font-medium text-foreground hover:bg-transparent"
                    onClick={() => {
                      setSelectedAdventureMod(mod.uuid)
                      setOpen(false)
                    }}
                  >
                    {active && <Check className="size-3 text-primary" />}
                    <span className="truncate">{mod.name}</span>
                  </Button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      title="复制战役 UUID"
                      onClick={() => {
                        void writeText(mod.uuid)
                          .then(() => addAlert('success', '已复制战役 UUID'))
                          .catch(() => {})
                      }}
                    >
                      <Copy className="size-3" />
                    </Button>
                    {mod.filePath && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        title="在资源管理器中定位战役文件"
                        onClick={() => {
                          if (mod.filePath) {
                            void settingsApi.revealFile(mod.filePath).catch(() => {})
                          }
                        }}
                      >
                        <FolderOpen className="size-3" />
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
