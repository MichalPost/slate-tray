import { Input, Button } from '../common'
import { useSettingsStore } from '../../stores/settingsStore'
import type { LaunchGameType, GameLaunchWindowAction } from '../../types'
import { appendLaunchParam, LAUNCH_PARAM_PRESETS } from '../../lib/launchParams'

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative w-10 h-5 rounded-full transition-colors flex-shrink-0 ${value ? 'bg-accent' : 'bg-surface-2'}`}
    >
      <div
        className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${value ? 'translate-x-5' : 'translate-x-0.5'}`}
      />
    </button>
  )
}

function SettingRow({
  label,
  desc,
  children,
}: {
  label: string
  desc?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-border-subtle">
      <div className="flex-1 mr-4">
        <div className="text-sm text-text">{label}</div>
        {desc && <div className="text-xs text-text-faint mt-0.5">{desc}</div>}
      </div>
      {children}
    </div>
  )
}

const LAUNCH_TYPES: { value: LaunchGameType; label: string; desc: string }[] = [
  { value: 'Exe', label: '直接启动 (Exe)', desc: '直接运行游戏 exe，绕过启动器' },
  { value: 'Steam', label: 'Steam', desc: '通过 Steam 协议启动' },
  { value: 'Custom', label: '自定义', desc: '运行自定义文件或协议' },
]

const LAUNCH_ACTIONS: { value: GameLaunchWindowAction; label: string }[] = [
  { value: 'None', label: '无操作' },
  { value: 'Minimize', label: '最小化窗口' },
  { value: 'Close', label: '关闭窗口' },
]

export function LaunchSettings() {
  const { settings, save } = useSettingsStore()
  const visibleLaunchParamPresets = LAUNCH_PARAM_PRESETS.filter(
    (param) =>
      !param.debugOnly || settings.debugModeEnabled || settings.extenderSettings.developerMode,
  )

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium text-text">启动设置</h3>

      <div className="space-y-1">
        <div className="text-sm text-text mb-2">启动方式</div>
        <div className="flex flex-col gap-1">
          {LAUNCH_TYPES.map(({ value, label, desc }) => (
            <button
              key={value}
              onClick={() => save({ launchType: value })}
              className={`flex items-center gap-3 px-3 py-2 rounded text-left transition-colors border ${
                settings.launchType === value
                  ? 'bg-accent/10 border-accent/50 text-accent'
                  : 'bg-surface-2 border-border-subtle text-text-muted hover:bg-border'
              }`}
            >
              <div
                className={`w-3 h-3 rounded-full border-2 flex-shrink-0 ${
                  settings.launchType === value ? 'border-accent bg-accent' : 'border-text-faint'
                }`}
              />
              <div>
                <div className="text-sm">{label}</div>
                <div className="text-xs text-text-faint">{desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {settings.launchType === 'Custom' && (
        <div className="space-y-2 pl-2 border-l-2 border-accent/30">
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

      <div className="space-y-2">
        <Input
          label="游戏启动参数"
          value={settings.gameLaunchParams}
          onChange={(e) => save({ gameLaunchParams: e.target.value })}
          placeholder="传递给游戏的额外参数"
        />
        <div className="flex flex-wrap gap-1.5">
          {visibleLaunchParamPresets.map((param) => (
            <button
              key={param.name}
              type="button"
              title={param.description || param.name}
              onClick={() =>
                save({ gameLaunchParams: appendLaunchParam(settings.gameLaunchParams, param.name) })
              }
              className="rounded border border-border-subtle bg-surface-2 px-2 py-1 text-xs text-text-muted hover:border-accent/50 hover:text-text transition-colors"
            >
              {param.name}
            </button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => save({ gameLaunchParams: '' })}
            disabled={!settings.gameLaunchParams.trim()}
          >
            清空
          </Button>
        </div>
      </div>

      <SettingRow label="使用 DirectX 11" desc="启动时使用 bg3_dx11.exe">
        <Toggle value={settings.launchDX11} onChange={(v) => save({ launchDX11: v })} />
      </SettingRow>

      <SettingRow label="启用 Story 日志" desc="启动游戏时启用 Osiris story 日志 (osiris.log)">
        <Toggle
          value={settings.gameStoryLogEnabled}
          onChange={(v) => save({ gameStoryLogEnabled: v })}
        />
      </SettingRow>

      <SettingRow label="禁用启动器遥测" desc="禁用启动器中的遥测选项（有模组时始终禁用）">
        <Toggle
          value={settings.disableLauncherTelemetry}
          onChange={(v) => save({ disableLauncherTelemetry: v })}
        />
      </SettingRow>

      <SettingRow label="禁用启动器警告" desc="禁用启动器中的模组/数据不匹配警告">
        <Toggle
          value={settings.disableLauncherModWarnings}
          onChange={(v) => save({ disableLauncherModWarnings: v })}
        />
      </SettingRow>

      <div className="py-2 border-b border-border-subtle">
        <div className="text-sm text-text mb-2">游戏启动后的操作</div>
        <div className="flex gap-2">
          {LAUNCH_ACTIONS.map(({ value, label }) => (
            <Button
              key={value}
              size="sm"
              variant={settings.actionOnGameLaunch === value ? 'primary' : 'ghost'}
              onClick={() => save({ actionOnGameLaunch: value })}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}
