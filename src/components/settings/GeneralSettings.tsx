import { open } from '@tauri-apps/plugin-dialog'
import { FolderOpen, Wand2 } from 'lucide-react'
import { Input, Button } from '../common'
import { useSettingsStore } from '../../stores/settingsStore'
import { settingsApi } from '../../api/tauri-api'
import { useUIStore } from '../../stores/uiStore'
import type { AppSettings, LaunchGameType, GameLaunchWindowAction } from '../../types'
import {
  gameDataPathFromInstallRoot,
  gameExecutablePathFromInstallRoot,
} from '../../config/appResources'

type Theme = AppSettings['theme']

const THEMES: { value: Theme; label: string; preview: string }[] = [
  { value: 'light', label: '浅色', preview: 'bg-gray-100 border-gray-300 text-gray-800' },
  { value: 'dark', label: '深色', preview: 'bg-zinc-800 border-zinc-600 text-zinc-100' },
  { value: 'slate', label: '石板蓝', preview: 'bg-slate-200 border-indigo-400 text-slate-800' },
  { value: 'rose-gold', label: '玫瑰金', preview: 'bg-rose-100 border-rose-400 text-rose-900' },
  {
    value: 'forest',
    label: '森林绿',
    preview: 'bg-emerald-100 border-emerald-500 text-emerald-900',
  },
  { value: 'ocean', label: '深海', preview: 'bg-cyan-900 border-teal-400 text-cyan-100' },
  {
    value: 'midnight',
    label: '午夜紫',
    preview: 'bg-violet-950 border-violet-400 text-violet-100',
  },
]

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${value ? 'bg-accent' : 'bg-surface-2'}`}
    >
      <div
        className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${value ? 'translate-x-4' : 'translate-x-0.5'}`}
      />
    </button>
  )
}

function Row({
  label,
  desc,
  children,
}: {
  label: string
  desc?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-border-subtle gap-4">
      <div className="flex-1 min-w-0">
        <div className="text-sm text-text">{label}</div>
        {desc && <div className="text-xs text-text-faint mt-0.5 leading-relaxed">{desc}</div>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  )
}

function PathRow({
  label,
  desc,
  value,
  onPick,
}: {
  label: string
  desc?: string
  value: string
  onPick: () => void
}) {
  return (
    <div className="py-2 border-b border-border-subtle">
      <div className="flex gap-2 items-end">
        <div className="flex-1 min-w-0">
          <Input label={label} value={value} readOnly placeholder="未配置" onChange={() => {}} />
        </div>
        <Button size="sm" variant="ghost" onClick={onPick} title="浏览...">
          <FolderOpen size={14} />
        </Button>
      </div>
      {desc && <p className="text-xs text-text-faint mt-1">{desc}</p>}
    </div>
  )
}

const LAUNCH_TYPES: { value: LaunchGameType; label: string }[] = [
  { value: 'Exe', label: '默认 (Exe)' },
  { value: 'Steam', label: 'Steam' },
  { value: 'Custom', label: '自定义' },
]

const LAUNCH_ACTIONS: { value: GameLaunchWindowAction; label: string }[] = [
  { value: 'None', label: '无操作' },
  { value: 'Minimize', label: '最小化' },
  { value: 'Close', label: '关闭' },
]

export function GeneralSettings() {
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

  return (
    <div className="space-y-0 pb-4">
      {/* 路径区域 */}
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider">路径</h3>
        <Button size="sm" variant="ghost" onClick={autoDetect}>
          <Wand2 size={12} /> 自动检测
        </Button>
      </div>

      <PathRow
        label="游戏数据目录"
        desc="Data 文件夹路径，用于加载编辑器模组。例如：Baldur's Gate 3/Data"
        value={settings.gameDataPath}
        onPick={() => pickFolder('gameDataPath')}
      />
      <PathRow
        label="游戏可执行文件"
        desc="bg3.exe 的路径"
        value={settings.gameExecutablePath}
        onPick={() => pickFile('gameExecutablePath')}
      />
      <PathRow
        label="模组目录"
        desc="PlayerProfiles 旁的 Mods 文件夹，用于扫描、导入和删除 .pak 模组"
        value={settings.modsPath}
        onPick={() => pickFolder('modsPath')}
      />
      <PathRow
        label="配置文件目录"
        desc="PlayerProfiles 文件夹，用于读取和写入各 Profile 的 modsettings.lsx"
        value={settings.profilesPath}
        onPick={() => pickFolder('profilesPath')}
      />
      <PathRow
        label="加载顺序目录"
        desc="存放 .json 加载顺序文件的文件夹"
        value={settings.loadOrderPath}
        onPick={() => pickFolder('loadOrderPath')}
      />
      <div className="py-2 border-b border-border-subtle">
        <Input
          label="覆盖 AppData 路径 [实验性]"
          value={settings.documentsFolderPathOverride}
          onChange={(e) => save({ documentsFolderPathOverride: e.target.value })}
          placeholder="留空使用默认路径 (%LOCALAPPDATA%\Larian Studios\Baldur's Gate 3)"
        />
      </div>

      {/* 行为设置 */}
      <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider pt-4 pb-1">
        行为
      </h3>

      <Row label="导出时自动添加依赖" desc="导出加载顺序时，自动将缺失的依赖模组添加到其依赖项上方">
        <Toggle
          value={settings.autoAddDependenciesWhenExporting}
          onChange={(v) => save({ autoAddDependenciesWhenExporting: v })}
        />
      </Row>
      <Row label="色盲支持" desc="启用色盲辅助功能，例如为工具包项目显示图标">
        <Toggle
          value={settings.enableColorblindSupport}
          onChange={(v) => save({ enableColorblindSupport: v })}
        />
      </Row>
      <Row
        label="自动删除 ModCrashSanityCheck"
        desc="自动删除可能导致某些模组被禁用的 ModCrashSanityCheck 文件夹"
      >
        <Toggle
          value={settings.deleteModCrashSanityCheck}
          onChange={(v) => save({ deleteModCrashSanityCheck: v })}
        />
      </Row>

      {/* 启动设置 */}
      <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider pt-4 pb-1">
        启动
      </h3>

      <Row label="DirectX 11" desc="启动时使用 bg3_dx11.exe 而非 bg3.exe">
        <Toggle value={settings.launchDX11} onChange={(v) => save({ launchDX11: v })} />
      </Row>

      <Row label="启动游戏 - 方式" desc="更改游戏的启动方式">
        <select
          value={settings.launchType}
          onChange={(e) => save({ launchType: e.target.value as LaunchGameType })}
          className="bg-surface-2 border border-border rounded px-2 py-1 text-xs text-text focus:outline-none focus:border-accent cursor-pointer min-w-32"
        >
          {LAUNCH_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </Row>

      {settings.launchType === 'Custom' && (
        <div className="py-2 border-b border-border-subtle pl-3 border-l-2 border-l-accent/30 space-y-2">
          <Input
            label="自定义启动命令"
            value={settings.customLaunchAction}
            onChange={(e) => save({ customLaunchAction: e.target.value })}
            placeholder="文件路径、协议或 shell 命令"
          />
          <Input
            label="自定义启动参数"
            value={settings.customLaunchArgs}
            onChange={(e) => save({ customLaunchArgs: e.target.value })}
            placeholder="可选的附加参数"
          />
        </div>
      )}

      <Row label="启动器 - 禁用遥测" desc="保存偏好；仅在使用支持的启动器配置流程时生效">
        <Toggle
          value={settings.disableLauncherTelemetry}
          onChange={(v) => save({ disableLauncherTelemetry: v })}
        />
      </Row>
      <Row label="启动器 - 禁用警告" desc="保存偏好；直接启动 bg3.exe 时不会显示 Larian 启动器警告">
        <Toggle
          value={settings.disableLauncherModWarnings}
          onChange={(v) => save({ disableLauncherModWarnings: v })}
        />
      </Row>

      <Row label="游戏启动后的操作" desc="通过模组管理器启动游戏后，对管理器窗口执行的操作">
        <select
          value={settings.actionOnGameLaunch}
          onChange={(e) => save({ actionOnGameLaunch: e.target.value as GameLaunchWindowAction })}
          className="bg-surface-2 border border-border rounded px-2 py-1 text-xs text-text focus:outline-none focus:border-accent cursor-pointer min-w-32"
        >
          {LAUNCH_ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
      </Row>

      <Row label="保存窗口位置" desc="启动时恢复上次的窗口位置">
        <Toggle
          value={settings.saveWindowLocation}
          onChange={(v) => save({ saveWindowLocation: v })}
        />
      </Row>
      <Row label="交换时移动焦点" desc="用 Enter 将选中模组移到对面列表时，同时将焦点移过去">
        <Toggle
          value={settings.shiftListFocusOnSwap}
          onChange={(v) => save({ shiftListFocusOnSwap: v })}
        />
      </Row>
      <Row label="跳过缺失模组检查" desc="加载顺序有缺失模组时不显示警告">
        <Toggle
          value={settings.disableMissingModWarnings}
          onChange={(v) => save({ disableMissingModWarnings: v })}
        />
      </Row>
      <Row label="Story 日志" desc="启动游戏时启用 Osiris story 日志 (osiris.log)">
        <Toggle
          value={settings.gameStoryLogEnabled}
          onChange={(v) => save({ gameStoryLogEnabled: v })}
        />
      </Row>

      {/* 外观 */}
      <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider pt-4 pb-1">
        外观
      </h3>
      <div className="py-3 border-b border-border-subtle">
        <div className="text-sm text-text mb-2">主题</div>
        <div className="grid grid-cols-4 gap-2">
          {THEMES.map((t) => (
            <button
              key={t.value}
              onClick={() => save({ theme: t.value })}
              className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border-2 transition-all ${
                settings.theme === t.value
                  ? 'border-accent ring-1 ring-accent/40'
                  : 'border-border hover:border-text-faint'
              }`}
            >
              {/* color swatch */}
              <div
                className={`w-full h-7 rounded ${t.preview} border text-center text-[10px] leading-7 font-medium truncate`}
              >
                Aa
              </div>
              <span className="text-xs text-text-muted">{t.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
