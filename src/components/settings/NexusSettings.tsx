import { Input } from '../common'
import { useSettingsStore } from '../../stores/settingsStore'
import { settingsApi } from '../../api/tauri-api'
import { appFeatures } from '../../config/appResources'

function Toggle({
  value,
  onChange,
  disabled = false,
}: {
  value: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      disabled={disabled}
      onClick={() => onChange(!value)}
      className={`relative w-10 h-5 rounded-full transition-colors flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${value ? 'bg-accent' : 'bg-surface-2'}`}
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

export function NexusSettings() {
  const { settings, save } = useSettingsStore()

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium text-text">NexusMods</h3>

      {(!appFeatures.nexusMods || !appFeatures.workshop) && (
        <div className="rounded border border-border-subtle bg-surface-2 px-3 py-2 text-xs text-text-muted">
          当前官方功能配置：NexusMods {appFeatures.nexusMods ? '已启用' : '未启用'}，Steam Workshop{' '}
          {appFeatures.workshop ? '已启用' : '未启用'}。
        </div>
      )}

      <div className="space-y-1">
        <Input
          label="NexusMods API Key"
          type="password"
          value={settings.nexusModsApiKey}
          onChange={(e) => save({ nexusModsApiKey: e.target.value })}
          placeholder="输入 API Key 以启用 Nexus 更新检查"
        />
        <button
          className="text-xs text-accent hover:text-accent-hover transition-colors"
          onClick={() => settingsApi.openUrl('https://www.nexusmods.com/users/myaccount?tab=api')}
        >
          获取 API Key →
        </button>
      </div>

      <SettingRow
        label="启用 NexusMods"
        desc={
          appFeatures.nexusMods
            ? '允许从 NexusMods 检查模组更新'
            : '官方功能配置当前未启用 NexusMods'
        }
      >
        <Toggle
          value={settings.nexusEnabled && appFeatures.nexusMods}
          disabled={!appFeatures.nexusMods}
          onChange={(v) => save({ nexusEnabled: v })}
        />
      </SettingRow>

      <SettingRow
        label="启用 Steam Workshop"
        desc={
          appFeatures.workshop
            ? '允许从 Steam Workshop 加载模组'
            : '官方功能配置当前未启用 Steam Workshop'
        }
      >
        <Toggle
          value={settings.workshopEnabled && appFeatures.workshop}
          disabled={!appFeatures.workshop}
          onChange={(v) => save({ workshopEnabled: v })}
        />
      </SettingRow>
    </div>
  )
}
