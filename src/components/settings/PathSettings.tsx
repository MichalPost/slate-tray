import { open } from '@tauri-apps/plugin-dialog'
import { FolderOpen, Wand2 } from 'lucide-react'
import { Input, Button } from '../common'
import { useSettingsStore } from '../../stores/settingsStore'
import { settingsApi } from '../../api/tauri-api'
import { useUIStore } from '../../stores/uiStore'
import type { AppSettings } from '../../types'
import {
  gameDataPathFromInstallRoot,
  gameExecutablePathFromInstallRoot,
} from '../../config/appResources'

export function PathSettings() {
  const { settings, save } = useSettingsStore()
  const { addAlert } = useUIStore()

  async function pickFolder(key: keyof AppSettings) {
    const selected = await open({ directory: true, multiple: false })
    if (selected) save({ [key]: selected as string })
  }

  async function pickFile(key: keyof AppSettings) {
    const selected = await open({
      multiple: false,
      filters: [{ name: '可执行文件', extensions: ['exe'] }],
    })
    if (selected) save({ [key]: selected as string })
  }

  async function autoDetect() {
    try {
      const paths = await settingsApi.autoDetectPaths(settings.documentsFolderPathOverride)
      const updates: Partial<AppSettings> = {}
      if (paths.gamePath) {
        updates.gameDataPath = paths.gameDataPath ?? gameDataPathFromInstallRoot(paths.gamePath)
        updates.gameExecutablePath =
          paths.gameExecutablePath ?? gameExecutablePathFromInstallRoot(paths.gamePath)
      }
      if (paths.modsPath) updates.modsPath = paths.modsPath
      if (paths.profilesPath) updates.profilesPath = paths.profilesPath
      await save(updates)
      addAlert('success', '路径自动检测完成')
    } catch {
      addAlert('error', '自动检测失败，请手动配置路径')
    }
  }

  const PathRow = ({
    label,
    desc,
    value,
    onPick,
  }: {
    label: string
    desc?: string
    value: string
    onPick: () => void
  }) => (
    <div className="flex gap-2 items-end">
      <div className="flex-1">
        <Input label={label} value={value} readOnly placeholder="未配置" onChange={() => {}} />
        {desc && <p className="text-xs text-text-faint mt-0.5">{desc}</p>}
      </div>
      <Button size="sm" variant="ghost" onClick={onPick}>
        <FolderOpen size={14} />
      </Button>
    </div>
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-text">路径配置</h3>
        <Button size="sm" variant="secondary" onClick={autoDetect}>
          <Wand2 size={13} /> 自动检测
        </Button>
      </div>
      <PathRow
        label="游戏数据目录"
        desc="Data 文件夹路径，用于加载编辑器模组"
        value={settings.gameDataPath}
        onPick={() => pickFolder('gameDataPath')}
      />
      <PathRow
        label="游戏可执行文件"
        desc="bg3.exe 的路径"
        value={settings.gameExecutablePath}
        onPick={() => pickFile('gameExecutablePath')}
      />
      <PathRow label="模组目录" value={settings.modsPath} onPick={() => pickFolder('modsPath')} />
      <PathRow
        label="配置文件目录"
        value={settings.profilesPath}
        onPick={() => pickFolder('profilesPath')}
      />
      <PathRow
        label="加载顺序目录"
        desc="存放 .json 加载顺序文件的文件夹"
        value={settings.loadOrderPath}
        onPick={() => pickFolder('loadOrderPath')}
      />
      <div className="space-y-0.5">
        <Input
          label="覆盖 AppData 路径 [实验性]"
          value={settings.documentsFolderPathOverride}
          onChange={(e) => save({ documentsFolderPathOverride: e.target.value })}
          placeholder="留空使用默认路径"
        />
        <p className="text-xs text-text-faint">
          覆盖默认的 %LOCALAPPDATA%\Larian Studios\Baldur's Gate 3 路径
        </p>
      </div>
    </div>
  )
}
