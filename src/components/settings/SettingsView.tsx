import { useState } from 'react'
import { Save, RotateCcw, FolderOpen } from 'lucide-react'
import { Button } from '../common'
import { ContextMenu } from '../common'
import type { ContextMenuEntry } from '../common'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { GeneralSettings } from './GeneralSettings'
import { ExtenderSettings, ExtenderUpdaterSettingsPanel } from './ExtenderSettings'
import { AdvancedSettings } from './AdvancedSettings'
import { NexusSettings } from './NexusSettings'
import { KeybindingsEditor } from './KeybindingsModal'
import { useSettingsStore, defaultSettings } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'

type Tab = 'general' | 'extender' | 'updater' | 'sources' | 'keybindings' | 'advanced'

const TABS: { id: Tab; label: string }[] = [
  { id: 'general', label: '通用' },
  { id: 'extender', label: 'Script Extender' },
  { id: 'updater', label: 'Updater' },
  { id: 'sources', label: '来源' },
  { id: 'keybindings', label: '快捷键' },
  { id: 'advanced', label: '高级' },
]

export function SettingsView() {
  const [tab, setTab] = useState<Tab>('general')
  const [tabContextMenu, setTabContextMenu] = useState<{
    x: number
    y: number
    items: ContextMenuEntry[]
  } | null>(null)
  const { settings, save, saveExtender, saveExtenderUpdater } = useSettingsStore()
  const { addAlert, closeSettings, requestConfirm } = useUIStore()
  const [, setHasChanges] = useState(false)

  // 标记有更改（子组件调用 save 时会触发）
  // 注意：当前实现是实时保存，这里只是添加 UI 反馈

  async function handleSave() {
    try {
      if (tab === 'extender' || tab === 'updater') {
        await settingsApi.exportScriptExtenderConfig(
          settings.gameExecutablePath,
          settings.gameDataPath || undefined,
          settings.currentProfilePath || undefined,
          settings.extenderSettings,
          settings.extenderUpdaterSettings,
        )
        addAlert('success', 'Script Extender 配置已导出')
      } else {
        addAlert('success', '设置已保存')
      }
      setHasChanges(false)
    } catch (e: any) {
      addAlert('error', `保存失败：${e}`)
    }
  }

  async function handleReset() {
    const choice = await requestConfirm({
      title: '恢复默认设置',
      message: '确定要恢复当前设置页为默认值吗？此操作不可撤销。',
      confirmText: '恢复默认',
      cancelText: '取消',
      danger: true,
    })
    if (choice !== 'confirm') return
    try {
      if (tab === 'extender') {
        await saveExtender({ ...defaultSettings.extenderSettings })
        addAlert('success', 'Script Extender 设置已恢复默认')
      } else if (tab === 'updater') {
        await saveExtenderUpdater({ ...defaultSettings.extenderUpdaterSettings })
        addAlert('success', 'Updater 设置已恢复默认')
      } else if (tab === 'keybindings') {
        await save({ keybindings: defaultSettings.keybindings })
        addAlert('success', '快捷键已恢复默认')
      } else {
        await save({
          ...defaultSettings,
          gameDataPath: settings.gameDataPath,
          gameExecutablePath: settings.gameExecutablePath,
          modsPath: settings.modsPath,
          profilesPath: settings.profilesPath,
          loadOrderPath: settings.loadOrderPath,
          documentsFolderPathOverride: settings.documentsFolderPathOverride,
          currentProfileName: settings.currentProfileName,
          currentProfilePath: settings.currentProfilePath,
          modSourceOverrides: settings.modSourceOverrides,
          extenderSettings: settings.extenderSettings,
          extenderUpdaterSettings: settings.extenderUpdaterSettings,
        })
        addAlert('success', '设置已恢复为默认值')
      }
      setHasChanges(false)
    } catch (e: any) {
      addAlert('error', `恢复失败：${e}`)
    }
  }

  async function handleOpenSettingsFolder() {
    const settingsFolder = resolveSettingsFolder(settings.loadOrderPath)
    if (!settingsFolder) {
      addAlert('warning', '当前无法推断设置目录')
      return
    }

    try {
      await settingsApi.openFolder(settingsFolder)
    } catch (e: any) {
      addAlert('error', `打开设置目录失败：${e}`)
    }
  }

  function openTabContextMenu(e: React.MouseEvent, tabId: Tab) {
    e.preventDefault()
    const targetPath = resolveTabPath(tabId, settings.loadOrderPath)
    const targetFolder = resolveSettingsFolder(settings.loadOrderPath)
    setTabContextMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        {
          label: '打开设置目录',
          onClick: () => targetFolder && settingsApi.openFolder(targetFolder),
          disabled: !targetFolder,
        },
        {
          label: '复制设置目录路径',
          onClick: () => targetFolder && writeText(targetFolder),
          disabled: !targetFolder,
        },
        { separator: true },
        {
          label: '打开对应设置文件',
          onClick: () => targetPath && settingsApi.openFile(targetPath),
          disabled: !targetPath,
        },
        {
          label: '复制对应设置文件路径',
          onClick: () => targetPath && writeText(targetPath),
          disabled: !targetPath,
        },
      ],
    })
  }

  return (
    <div className="flex flex-col h-full -m-4">
      <div className="flex gap-0 border-b border-border-subtle overflow-x-auto flex-shrink-0 px-4">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            onContextMenu={(e) => openTabContextMenu(e, t.id)}
            className={`px-4 py-2 text-xs whitespace-nowrap transition-colors border-b-2 -mb-px ${
              tab === t.id
                ? 'border-accent text-accent'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabContextMenu && (
        <ContextMenu
          x={tabContextMenu.x}
          y={tabContextMenu.y}
          items={tabContextMenu.items}
          onClose={() => setTabContextMenu(null)}
        />
      )}

      <div className="flex-1 overflow-y-auto min-h-0 px-4 py-4">
        {tab === 'general' && <GeneralSettings />}
        {tab === 'extender' && <ExtenderSettings />}
        {tab === 'updater' && <ExtenderUpdaterSettingsPanel />}
        {tab === 'sources' && <NexusSettings />}
        {tab === 'keybindings' && <KeybindingsEditor />}
        {tab === 'advanced' && <AdvancedSettings />}
      </div>

      {/* 底部操作栏 */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-border-subtle bg-bg-subtle shrink-0">
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={handleOpenSettingsFolder}>
            <FolderOpen size={13} /> 打开设置目录
          </Button>
          <Button size="sm" variant="ghost" onClick={handleReset}>
            <RotateCcw size={13} /> 恢复默认
          </Button>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={closeSettings}>
            关闭
          </Button>
          <Button size="sm" onClick={handleSave}>
            <Save size={13} /> 保存
          </Button>
        </div>
      </div>
    </div>
  )
}

function resolveSettingsFolder(loadOrderPath: string) {
  const normalized = loadOrderPath.trim()
  if (!normalized) return ''

  if (/[\\/]Orders$/i.test(normalized)) {
    return normalized.replace(/[\\/]Orders$/i, '')
  }

  return normalized.replace(/[\\/][^\\/]+$/g, '')
}

function resolveTabPath(tab: Tab, loadOrderPath: string) {
  const folder = resolveSettingsFolder(loadOrderPath)
  if (!folder) return ''

  switch (tab) {
    case 'general':
    case 'advanced':
      return `${folder}\\settings.json`
    case 'extender':
      return `${folder}\\ScriptExtenderSettings.json`
    case 'updater':
      return `${folder}\\ScriptExtenderUpdaterConfig.json`
    case 'sources':
      return `${folder}\\settings.json`
    case 'keybindings':
      return `${folder}\\keybindings.json`
    default:
      return ''
  }
}
