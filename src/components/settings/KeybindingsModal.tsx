import { RotateCcw } from 'lucide-react'
import { Modal } from '../common/Modal'
import { Button } from '../common'
import { useUIStore } from '../../stores/uiStore'
import { useSettingsStore } from '../../stores/settingsStore'
import {
  DEFAULT_KEYBINDINGS,
  getKeybindingMap,
  groupedKeybindings,
  normalizeShortcut,
  shortcutFromEvent,
  type KeybindingActionId,
} from '../../config/keybindings'

export function KeybindingsEditor() {
  const { settings, save } = useSettingsStore()
  const { addAlert } = useUIStore()
  const keybindings = getKeybindingMap(settings)
  const groups = groupedKeybindings()

  function setShortcut(id: KeybindingActionId, shortcut: string) {
    save({ keybindings: { ...keybindings, [id]: shortcut } })
  }

  function resetShortcut(id: KeybindingActionId) {
    setShortcut(id, DEFAULT_KEYBINDINGS[id])
  }

  async function resetAll() {
    await save({ keybindings: DEFAULT_KEYBINDINGS })
    addAlert('success', '快捷键已恢复默认')
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs text-text-faint">
          点选输入框后直接按组合键；留空可禁用对应快捷键。
        </div>
        <Button size="sm" variant="ghost" onClick={resetAll}>
          <RotateCcw size={13} /> 全部默认
        </Button>
      </div>

      {Object.entries(groups).map(([category, bindings]) => (
        <div key={category}>
          <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2">
            {category}
          </h3>
          <div className="space-y-1">
            {bindings.map((binding) => (
              <div
                key={binding.id}
                className="grid grid-cols-[minmax(0,1fr)_160px_28px] items-center gap-2 px-2 py-1.5 rounded hover:bg-surface-2"
              >
                <span className="text-sm text-text truncate">{binding.label}</span>
                <input
                  value={keybindings[binding.id] ?? ''}
                  onChange={(event) => setShortcut(binding.id, event.target.value)}
                  onBlur={(event) => setShortcut(binding.id, normalizeShortcut(event.target.value))}
                  onKeyDown={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    if (event.key === 'Backspace') {
                      setShortcut(binding.id, '')
                      return
                    }
                    setShortcut(binding.id, shortcutFromEvent(event.nativeEvent))
                  }}
                  className="bg-surface-2 border border-border rounded px-2 py-1 text-xs font-mono text-text focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  title="恢复默认"
                  onClick={() => resetShortcut(binding.id)}
                  className="h-7 w-7 inline-flex items-center justify-center rounded text-text-faint hover:text-text hover:bg-surface-2"
                >
                  <RotateCcw size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function KeybindingsModal() {
  const { keybindingsOpen, closeKeybindings } = useUIStore()

  return (
    <Modal title="快捷键" open={keybindingsOpen} onClose={closeKeybindings} width="max-w-lg">
      <KeybindingsEditor />
    </Modal>
  )
}
