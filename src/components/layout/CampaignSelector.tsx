import { useState, useRef, useEffect } from 'react'
import { ChevronDown, Sword, FolderOpen, Copy } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { useModStore } from '../../stores/modStore'
import { settingsApi } from '../../api/tauri-api'

export function CampaignSelector() {
  const { adventureMods, selectedAdventureModUuid, setSelectedAdventureMod } = useModStore()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const selected = adventureMods.find((m) => m.uuid === selectedAdventureModUuid)

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  if (adventureMods.length === 0) return null

  return (
    <div ref={ref} className="relative flex items-center gap-1">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-surface-2 hover:bg-border border border-border rounded text-xs text-text transition-colors min-w-28 max-w-44"
      >
        <Sword size={11} className="text-accent shrink-0" />
        <span className="flex-1 truncate text-left">{selected?.name || '默认战役'}</span>
        <ChevronDown size={12} />
      </button>

      {selected?.filePath && (
        <>
          <button
            onClick={() => settingsApi.revealFile(selected.filePath!)}
            title="打开当前战役模组位置"
            className="p-1.5 rounded text-text-muted hover:text-text hover:bg-surface-2 transition-colors"
          >
            <FolderOpen size={13} />
          </button>
          <button
            onClick={() => writeText(selected.filePath!).catch(() => {})}
            title="复制当前战役模组路径"
            className="p-1.5 rounded text-text-muted hover:text-text hover:bg-surface-2 transition-colors"
          >
            <Copy size={13} />
          </button>
        </>
      )}

      {open && (
        <div className="absolute top-full mt-1 left-0 bg-surface border border-border rounded shadow-xl z-50 min-w-48">
          <button
            className={`w-full text-left px-3 py-2 text-xs hover:bg-surface-2 transition-colors ${
              !selectedAdventureModUuid ? 'text-accent' : 'text-text'
            }`}
            onClick={() => {
              setSelectedAdventureMod(null)
              setOpen(false)
            }}
          >
            默认战役
          </button>
          {adventureMods.map((mod) => (
            <button
              key={mod.uuid}
              className={`w-full text-left px-3 py-2 text-xs hover:bg-surface-2 transition-colors ${
                selectedAdventureModUuid === mod.uuid ? 'text-accent' : 'text-text'
              }`}
              onClick={() => {
                setSelectedAdventureMod(mod.uuid)
                setOpen(false)
              }}
            >
              {mod.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
