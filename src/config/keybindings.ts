import type { AppSettings } from '../types'

export type KeybindingActionId =
  | 'openCommandPalette'
  | 'openShareReport'
  | 'importMod'
  | 'newOrder'
  | 'saveOrder'
  | 'saveOrderAs'
  | 'copyOrderToClipboard'
  | 'copySelectedModUuids'
  | 'compareCurrentOrder'
  | 'importFromSave'
  | 'importFromSaveAsNew'
  | 'renameSave'
  | 'importOrderFromFile'
  | 'importOrderFromZip'
  | 'exportToGame'
  | 'exportToText'
  | 'exportToZip'
  | 'exportToZipAs'
  | 'refresh'
  | 'refreshModUpdates'
  | 'swapSelected'
  | 'focusActive'
  | 'focusInactive'
  | 'toggleFocus'
  | 'moveToTop'
  | 'moveToBottom'
  | 'focusSearch'
  | 'toggleFileNameDisplay'
  | 'deleteSelected'
  | 'openSettings'
  | 'openKeybindings'
  | 'toggleTheme'
  | 'toggleUpdatesView'
  | 'openModsFolder'
  | 'openGameFolder'
  | 'openLogsFolder'
  | 'launchGame'
  | 'extractSelectedMods'
  | 'extractSelectedAdventure'
  | 'openVersionGenerator'
  | 'installScriptExtender'
  | 'speakActiveOrder'
  | 'stopSpeaking'
  | 'openAbout'

export interface KeybindingDefinition {
  id: KeybindingActionId
  category: string
  label: string
  defaultShortcut: string
  scope: 'global' | 'mods'
}

export const KEYBINDINGS: KeybindingDefinition[] = [
  {
    id: 'openCommandPalette',
    category: '全局导航',
    label: '打开全局命令面板与模组快速定位',
    defaultShortcut: 'Ctrl+K',
    scope: 'global',
  },
  {
    id: 'openShareReport',
    category: '全局导航',
    label: '生成社区排障顺序报告 (Markdown / BBCode / JSON)',
    defaultShortcut: 'Ctrl+Shift+M',
    scope: 'global',
  },
  {
    id: 'importMod',
    category: '文件',
    label: '导入模组 (.pak / .zip / .7z / .rar)',
    defaultShortcut: 'Ctrl+O',
    scope: 'global',
  },
  {
    id: 'newOrder',
    category: '文件',
    label: '新建顺序',
    defaultShortcut: 'Ctrl+N',
    scope: 'global',
  },
  {
    id: 'saveOrder',
    category: '文件',
    label: '保存顺序',
    defaultShortcut: 'Ctrl+S',
    scope: 'global',
  },
  {
    id: 'saveOrderAs',
    category: '文件',
    label: '另存为',
    defaultShortcut: 'Ctrl+Alt+S',
    scope: 'global',
  },
  {
    id: 'copyOrderToClipboard',
    category: '文件',
    label: '复制当前顺序到剪贴板',
    defaultShortcut: 'Ctrl+Shift+C',
    scope: 'global',
  },
  {
    id: 'copySelectedModUuids',
    category: '文件',
    label: '复制选中模组 UUID',
    defaultShortcut: 'Ctrl+Shift+U',
    scope: 'global',
  },
  {
    id: 'compareCurrentOrder',
    category: '文件',
    label: '顺序对比',
    defaultShortcut: 'Ctrl+Shift+D',
    scope: 'global',
  },
  {
    id: 'importFromSave',
    category: '文件',
    label: '从存档导入顺序',
    defaultShortcut: 'Ctrl+I',
    scope: 'global',
  },
  {
    id: 'importFromSaveAsNew',
    category: '文件',
    label: '从存档导入为新顺序',
    defaultShortcut: 'Ctrl+Shift+I',
    scope: 'global',
  },
  { id: 'renameSave', category: '文件', label: '重命名存档', defaultShortcut: '', scope: 'global' },
  {
    id: 'importOrderFromFile',
    category: '文件',
    label: '从文件导入顺序',
    defaultShortcut: 'Ctrl+Shift+O',
    scope: 'global',
  },
  {
    id: 'importOrderFromZip',
    category: '文件',
    label: '从压缩包导入顺序和模组 (.zip / .7z / .rar)',
    defaultShortcut: '',
    scope: 'global',
  },
  {
    id: 'exportToGame',
    category: '文件',
    label: '导出顺序到游戏',
    defaultShortcut: 'Ctrl+E',
    scope: 'global',
  },
  {
    id: 'exportToText',
    category: '文件',
    label: '导出顺序为文本',
    defaultShortcut: 'Ctrl+Shift+E',
    scope: 'global',
  },
  {
    id: 'exportToZip',
    category: '文件',
    label: '导出激活模组到压缩包',
    defaultShortcut: 'Ctrl+R',
    scope: 'global',
  },
  {
    id: 'exportToZipAs',
    category: '文件',
    label: '导出激活模组到压缩包（另存为）',
    defaultShortcut: 'Ctrl+Shift+R',
    scope: 'global',
  },
  { id: 'refresh', category: '文件', label: '刷新', defaultShortcut: 'F5', scope: 'global' },
  {
    id: 'refreshModUpdates',
    category: '文件',
    label: '检查模组更新',
    defaultShortcut: '',
    scope: 'global',
  },
  {
    id: 'swapSelected',
    category: '编辑',
    label: '移动选中到对面列表',
    defaultShortcut: 'Enter',
    scope: 'mods',
  },
  {
    id: 'focusActive',
    category: '编辑',
    label: '聚焦已激活模组列表',
    defaultShortcut: '←',
    scope: 'mods',
  },
  {
    id: 'focusInactive',
    category: '编辑',
    label: '聚焦未激活模组列表',
    defaultShortcut: '→',
    scope: 'mods',
  },
  {
    id: 'toggleFocus',
    category: '编辑',
    label: '切换列表焦点',
    defaultShortcut: 'Tab',
    scope: 'mods',
  },
  {
    id: 'moveToTop',
    category: '编辑',
    label: '移到顶部',
    defaultShortcut: 'Ctrl+PageUp',
    scope: 'mods',
  },
  {
    id: 'moveToBottom',
    category: '编辑',
    label: '移到底部',
    defaultShortcut: 'Ctrl+PageDown',
    scope: 'mods',
  },
  {
    id: 'focusSearch',
    category: '编辑',
    label: '聚焦搜索框',
    defaultShortcut: 'Ctrl+F',
    scope: 'mods',
  },
  {
    id: 'toggleFileNameDisplay',
    category: '编辑',
    label: '切换显示文件名',
    defaultShortcut: '',
    scope: 'global',
  },
  {
    id: 'deleteSelected',
    category: '编辑',
    label: '停用选中模组',
    defaultShortcut: 'Delete',
    scope: 'mods',
  },
  {
    id: 'openSettings',
    category: '设置',
    label: '偏好设置',
    defaultShortcut: 'Ctrl+P',
    scope: 'global',
  },
  {
    id: 'openKeybindings',
    category: '设置',
    label: '快捷键设置',
    defaultShortcut: 'Ctrl+Shift+K',
    scope: 'global',
  },
  {
    id: 'toggleTheme',
    category: '设置',
    label: '切换浅色/深色模式',
    defaultShortcut: 'Ctrl+L',
    scope: 'global',
  },
  {
    id: 'toggleUpdatesView',
    category: '视图',
    label: '切换模组更新视图',
    defaultShortcut: '',
    scope: 'global',
  },
  {
    id: 'openModsFolder',
    category: '前往',
    label: '打开模组文件夹',
    defaultShortcut: 'Ctrl+1',
    scope: 'global',
  },
  {
    id: 'openGameFolder',
    category: '前往',
    label: '打开游戏文件夹',
    defaultShortcut: 'Ctrl+2',
    scope: 'global',
  },
  {
    id: 'openLogsFolder',
    category: '前往',
    label: '打开日志文件夹',
    defaultShortcut: 'Ctrl+4',
    scope: 'global',
  },
  {
    id: 'launchGame',
    category: '前往',
    label: '启动游戏',
    defaultShortcut: 'Ctrl+Shift+G',
    scope: 'global',
  },
  {
    id: 'extractSelectedMods',
    category: '工具',
    label: '解压选中模组到',
    defaultShortcut: 'Ctrl+.',
    scope: 'global',
  },
  {
    id: 'extractSelectedAdventure',
    category: '工具',
    label: '解压当前战役模组到',
    defaultShortcut: '',
    scope: 'global',
  },
  {
    id: 'openVersionGenerator',
    category: '工具',
    label: '打开 Version64 生成器',
    defaultShortcut: 'Ctrl+G',
    scope: 'global',
  },
  {
    id: 'installScriptExtender',
    category: '工具',
    label: '下载并安装脚本扩展器',
    defaultShortcut: 'Ctrl+Shift+Alt+T',
    scope: 'global',
  },
  {
    id: 'speakActiveOrder',
    category: '工具',
    label: '朗读当前激活顺序',
    defaultShortcut: 'Ctrl+Home',
    scope: 'global',
  },
  {
    id: 'stopSpeaking',
    category: '工具',
    label: '停止朗读',
    defaultShortcut: 'Ctrl+Alt+Home',
    scope: 'global',
  },
  { id: 'openAbout', category: '帮助', label: '关于', defaultShortcut: 'F1', scope: 'global' },
]

export const DEFAULT_KEYBINDINGS = Object.fromEntries(
  KEYBINDINGS.map((binding) => [binding.id, binding.defaultShortcut]),
) as Record<KeybindingActionId, string>

const keyAliases: Record<string, string> = {
  left: 'ArrowLeft',
  arrowleft: 'ArrowLeft',
  '←': 'ArrowLeft',
  right: 'ArrowRight',
  arrowright: 'ArrowRight',
  '→': 'ArrowRight',
  up: 'ArrowUp',
  arrowup: 'ArrowUp',
  '↑': 'ArrowUp',
  down: 'ArrowDown',
  arrowdown: 'ArrowDown',
  '↓': 'ArrowDown',
  pgup: 'PageUp',
  pageup: 'PageUp',
  pgdn: 'PageDown',
  pagedown: 'PageDown',
  del: 'Delete',
  delete: 'Delete',
  esc: 'Escape',
  escape: 'Escape',
  space: 'Space',
  ' ': 'Space',
}

const displayKeys: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Escape: 'Escape',
  Space: 'Space',
}

export function getKeybindingMap(settings?: Pick<AppSettings, 'keybindings'>) {
  return {
    ...DEFAULT_KEYBINDINGS,
    ...(settings?.keybindings ?? {}),
  } as Record<KeybindingActionId, string>
}

export function normalizeShortcut(shortcut: string) {
  const parts = shortcut
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length === 0) return ''

  const modifiers = new Set<string>()
  let key = ''
  for (const part of parts) {
    const lower = part.toLowerCase()
    if (lower === 'ctrl' || lower === 'control') modifiers.add('Ctrl')
    else if (lower === 'alt' || lower === 'option') modifiers.add('Alt')
    else if (lower === 'shift') modifiers.add('Shift')
    else if (lower === 'meta' || lower === 'cmd' || lower === 'command' || lower === 'win')
      modifiers.add('Meta')
    else key = normalizeKey(part)
  }

  if (!key) return ''
  return [
    modifiers.has('Ctrl') ? 'Ctrl' : '',
    modifiers.has('Alt') ? 'Alt' : '',
    modifiers.has('Shift') ? 'Shift' : '',
    modifiers.has('Meta') ? 'Meta' : '',
    displayKeys[key] ?? key,
  ]
    .filter(Boolean)
    .join('+')
}

export function shortcutFromEvent(event: KeyboardEvent) {
  const key = normalizeKey(event.key)
  if (!key || ['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return ''
  return [
    event.ctrlKey ? 'Ctrl' : '',
    event.altKey ? 'Alt' : '',
    event.shiftKey ? 'Shift' : '',
    event.metaKey ? 'Meta' : '',
    displayKeys[key] ?? key,
  ]
    .filter(Boolean)
    .join('+')
}

export function matchesKeybinding(
  event: KeyboardEvent,
  settings: Pick<AppSettings, 'keybindings'>,
  action: KeybindingActionId,
) {
  const shortcut = getKeybindingMap(settings)[action]
  return (
    normalizeShortcut(shortcut) !== '' &&
    normalizeShortcut(shortcut) === normalizeShortcut(shortcutFromEvent(event))
  )
}

export function groupedKeybindings() {
  return KEYBINDINGS.reduce<Record<string, KeybindingDefinition[]>>((groups, binding) => {
    groups[binding.category] = [...(groups[binding.category] ?? []), binding]
    return groups
  }, {})
}

function normalizeKey(key: string) {
  const trimmed = key.trim()
  const alias = keyAliases[trimmed.toLowerCase()]
  if (alias) return alias
  if (/^f\d{1,2}$/i.test(trimmed)) return trimmed.toUpperCase()
  if (trimmed.length === 1) return trimmed.toUpperCase()
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}
