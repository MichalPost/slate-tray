import { useMemo, useState } from 'react'
import { AlertTriangle, Keyboard, RotateCcw, Search } from 'lucide-react'
import { register, unregisterAll } from '@tauri-apps/plugin-global-shortcut'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AppDialog as Modal } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import {
  DEFAULT_KEYBINDINGS,
  getKeybindingMap,
  groupedKeybindings,
  shortcutFromEvent,
} from '../../config/keybindings'

export function KeybindingsEditor() {
  const { settings, save } = useSettingsStore()
  const { addAlert } = useUIStore()
  const [search, setSearch] = useState('')
  const [recordingId, setRecordingId] = useState<string | null>(null)

  const currentMap = useMemo(() => getKeybindingMap(settings), [settings])
  const groups = useMemo(() => groupedKeybindings(), [])

  // 重复快捷键冲突检测
  const duplicateShortcuts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const val of Object.values(currentMap)) {
      const k = val.trim().toLowerCase()
      if (!k) continue
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
    const dups = new Set<string>()
    for (const [k, c] of counts) {
      if (c > 1) dups.add(k)
    }
    return dups
  }, [currentMap])

  async function applyGlobalLaunchShortcut(shortcut: string) {
    await save({ globalLaunchShortcut: shortcut })
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      try {
        await unregisterAll()
        if (shortcut.trim()) {
          await register(shortcut, (ev) => {
            if (ev.state === 'Pressed') {
              document.dispatchEvent(new CustomEvent('toolbar:launchGame'))
            }
          })
          addAlert('success', `已注册系统级全局启动热键：${shortcut}`)
        } else {
          addAlert('info', '已清除系统级全局启动热键')
        }
      } catch (err) {
        addAlert('warning', `注册系统全局热键失败：${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  function updateBinding(id: string, nextValue: string) {
    void save({
      keybindings: {
        ...currentMap,
        [id]: nextValue,
      },
    })
  }

  const query = search.trim().toLowerCase()

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Keyboard className="size-4 text-primary" /> 系统级全局快捷启动热键 (Global Shortcut)
          </CardTitle>
          <CardDescription>
            即使管理器最小化驻留在系统托盘，按下此组合键也可随时直接启动《博德之门 3》
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" onClick={() => setRecordingId('__global_launch__')}
            onKeyDown={(e) => {
              if (recordingId !== '__global_launch__') return
              e.preventDefault()
              e.stopPropagation()
              if (e.key === 'Escape') {
                setRecordingId(null)
                return
              }
              if (e.key === 'Backspace' || e.key === 'Delete') {
                setRecordingId(null)
                void applyGlobalLaunchShortcut('')
                return
              }
              // 忽略单独按下的修饰键，防止误清空现有绑定！
              if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return
              const recorded = shortcutFromEvent(e.nativeEvent)
              if (recorded) {
                setRecordingId(null)
                void applyGlobalLaunchShortcut(recorded)
              }
            }}
            onBlur={() => recordingId === '__global_launch__' && setRecordingId(null)}
            className={`inline-flex h-8 min-w-[13rem] items-center justify-center rounded-md border px-3 font-mono text-xs transition-colors ${
              recordingId === '__global_launch__'
                ? 'border-primary bg-primary/15 text-primary ring-2 ring-primary/30'
                : 'border-input bg-background/80 text-foreground hover:bg-accent'
            }`}
          >
            {recordingId === '__global_launch__'
              ? '请按下组合键 (Esc 取消 / Backspace 清空)...'
              : settings.globalLaunchShortcut || '点击录制全局启动热键 (例如 Ctrl+Alt+G)'}
          </Button>

          {settings.globalLaunchShortcut && (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => void applyGlobalLaunchShortcut('')}
            >
              清除全局热键
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[14rem]">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索 42 项工作台快捷键名称或按键..."
            className="pl-8"
          />
        </div>
        {duplicateShortcuts.size > 0 && (
          <Badge variant="warning">
            <AlertTriangle className="size-3" /> 存在 {duplicateShortcuts.size} 组按键冲突
          </Badge>
        )}
      </div>

      <ScrollArea className="h-[46vh] rounded-xl border border-border bg-card/60 p-3">
        <div className="space-y-4">
          {Object.entries(groups).map(([category, items]) => {
            const filtered = items.filter(
              (b) =>
                !query ||
                b.label.toLowerCase().includes(query) ||
                (currentMap[b.id] ?? '').toLowerCase().includes(query),
            )
            if (filtered.length === 0) return null

            return (
              <div key={category} className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  {category}
                </div>
                <div className="divide-y divide-border/60 rounded-lg border border-border/75 bg-card px-3">
                  {filtered.map((binding) => {
                    const value = currentMap[binding.id] ?? ''
                    const defaultVal = DEFAULT_KEYBINDINGS[binding.id] ?? ''
                    const isModified = value !== defaultVal
                    const isRecording = recordingId === binding.id
                    const hasConflict =
                      Boolean(value.trim()) &&
                      duplicateShortcuts.has(value.trim().toLowerCase())

                    return (
                      <div
                        key={binding.id}
                        className="flex items-center justify-between gap-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium text-foreground truncate">
                            {binding.label}
                          </span>
                          {isModified && <Badge variant="info">已自定义</Badge>}
                          {hasConflict && <Badge variant="warning">冲突</Badge>}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button variant="outline" size="sm" onClick={() => setRecordingId(binding.id)}
                            onBlur={() => isRecording && setRecordingId(null)}
                            onKeyDown={(e) => {
                              if (!isRecording) return
                              e.preventDefault()
                              e.stopPropagation()
                              if (e.key === 'Escape') {
                                setRecordingId(null)
                                return
                              }
                              if (e.key === 'Backspace' || e.key === 'Delete') {
                                updateBinding(binding.id, '')
                                setRecordingId(null)
                                return
                              }
                              if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return
                              const recorded = shortcutFromEvent(e.nativeEvent)
                              if (recorded) {
                                updateBinding(binding.id, recorded)
                                setRecordingId(null)
                              }
                            }}
                            className={`inline-flex h-7 min-w-[8.5rem] items-center justify-center rounded-md border px-2.5 font-mono text-[11px] transition-colors ${
                              isRecording
                                ? 'border-primary bg-primary/15 text-primary ring-2 ring-primary/30'
                                : hasConflict
                                  ? 'border-warning/60 bg-warning/10 text-warning'
                                  : 'border-input bg-muted/45 text-foreground hover:bg-accent'
                            }`}
                          >
                            {isRecording ? '按键录制中...' : value || '未绑定 (点击录制)'}
                          </Button>

                          {isModified && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              title={`重置为默认 (${defaultVal || '空'})`}
                              onClick={() => updateBinding(binding.id, defaultVal)}
                            >
                              <RotateCcw className="size-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </ScrollArea>
    </div>
  )
}

export function KeybindingsModal() {
  const { keybindingsOpen, closeKeybindings } = useUIStore()
  return (
    <Modal
      title="快捷键与全局热键配置"
      open={keybindingsOpen}
      onClose={closeKeybindings}
      width="max-w-3xl"
      footer={
        <Button size="sm" variant="primary" onClick={closeKeybindings}>
          完成
        </Button>
      }
    >
      <KeybindingsEditor />
    </Modal>
  )
}
