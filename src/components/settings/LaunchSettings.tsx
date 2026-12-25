import { Cpu, Flame, Plus, Rocket } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { SettingItem } from './GeneralSettings'
import { useSettingsStore } from '../../stores/settingsStore'
import { appendLaunchParam, LAUNCH_PARAM_PRESETS } from '../../lib/launchParams'
import type { GameLaunchWindowAction, LaunchGameType } from '../../types'

export function LaunchSettings() {
  const { settings, save } = useSettingsStore()

  const visiblePresets = LAUNCH_PARAM_PRESETS.filter(
    (p) => !p.debugOnly || settings.debugModeEnabled || settings.extenderSettings.developerMode,
  )

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>图形 API 与启动渠道</CardTitle>
          <CardDescription>
            启动时自动将工作目录 (CWD) 锚定至游戏 bin 目录并按需生成 steam_appid.txt，彻底避免闪退
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border/60">
          <SettingItem
            title="启动方式"
            description="直连可执行文件可绕过拉瑞安启动器秒进游戏；亦可通过 Steam 协议或外部命令启动"
          >
            <Select
              value={settings.launchType}
              onValueChange={(v) => void save({ launchType: v as LaunchGameType })}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Exe">直连可执行文件 (推荐)</SelectItem>
                <SelectItem value="Steam">通过 Steam 协议启动</SelectItem>
                <SelectItem value="Custom">自定义外部启动器</SelectItem>
              </SelectContent>
            </Select>
          </SettingItem>

          <SettingItem
            title="渲染引擎选择 (DirectX 11 / Vulkan)"
            description="开启后优先调用同目录下的 bg3_dx11.exe（主流模组与 Reshade 兼容性更稳）"
            badge={
              <Badge variant={settings.launchDX11 ? 'primary' : 'info'}>
                {settings.launchDX11 ? 'DirectX 11' : 'Vulkan'}
              </Badge>
            }
          >
            <ToggleGroup
              type="single"
              value={settings.launchDX11 ? 'dx11' : 'vulkan'}
              onValueChange={(val) => {
                if (val === 'dx11') void save({ launchDX11: true })
                else if (val === 'vulkan') void save({ launchDX11: false })
              }}
            >
              <ToggleGroupItem value="dx11" size="sm">
                <Cpu className="size-3.5" /> DX11
              </ToggleGroupItem>
              <ToggleGroupItem value="vulkan" size="sm">
                <Flame className="size-3.5" /> Vulkan
              </ToggleGroupItem>
            </ToggleGroup>
          </SettingItem>

          {settings.launchType === 'Custom' && (
            <div className="py-3 space-y-2.5">
              <Input
                label="自定义启动程序路径"
                value={settings.customLaunchAction}
                onChange={(e) => void save({ customLaunchAction: e.target.value })}
                placeholder="例如 C:\Tools\CustomLauncher.exe"
                className="font-mono"
              />
              <Input
                label="自定义附加参数"
                value={settings.customLaunchArgs}
                onChange={(e) => void save({ customLaunchArgs: e.target.value })}
                placeholder="传递给自定义启动程序的前置参数"
                className="font-mono"
              />
            </div>
          )}

          <SettingItem
            title="游戏启动后管理器窗口动作"
            description="控制点击启动游戏按钮后主界面的自动收起行为"
          >
            <Select
              value={settings.actionOnGameLaunch}
              onValueChange={(v) => void save({ actionOnGameLaunch: v as GameLaunchWindowAction })}
            >
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="None">保持窗口开启</SelectItem>
                <SelectItem value="Minimize">自动最小化</SelectItem>
                <SelectItem value="Close">自动关闭 / 驻留托盘</SelectItem>
              </SelectContent>
            </Select>
          </SettingItem>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Rocket className="size-4 text-primary" /> 命令行启动参数与拉瑞安启动器调优
          </CardTitle>
          <CardDescription>点击预设胶囊可一键追加常用引擎参数（如自动读档 -continueGame）</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            label="游戏启动参数 (Launch Arguments)"
            value={settings.gameLaunchParams}
            onChange={(e) => void save({ gameLaunchParams: e.target.value })}
            placeholder="例如 -continueGame --skip-launcher"
            className="font-mono"
          />

          <div className="flex flex-wrap gap-1.5">
            {visiblePresets.map((preset) => (
              <Button
                key={preset.name}
                size="xs"
                variant="outline"
                title={preset.description}
                onClick={() =>
                  void save({
                    gameLaunchParams: appendLaunchParam(settings.gameLaunchParams, preset.value),
                  })
                }
              >
                <Plus className="size-3" /> {preset.name}
              </Button>
            ))}
          </div>

          <div className="divide-y divide-border/60 pt-2">
            <SettingItem
              title="启用 Osiris 剧情调试日志 (-storylog 1)"
              description="向游戏附加剧情事件追踪参数，便于排查任务脚本卡死"
            >
              <Switch
                checked={settings.gameStoryLogEnabled}
                onCheckedChange={(v) => void save({ gameStoryLogEnabled: v })}
              />
            </SettingItem>

            <SettingItem
              title="禁用拉瑞安启动器遥测数据上报"
              description="部署与启动时自动同步修改 Launcher preferences.json 中的 SendStats"
            >
              <Switch
                checked={settings.disableLauncherTelemetry}
                onCheckedChange={(v) => void save({ disableLauncherTelemetry: v })}
              />
            </SettingItem>

            <SettingItem
              title="抑制拉瑞安启动器「检测到模组/数据更改」警告弹窗"
              description="自动标记 ModsWarningShown 与 DataWarningShown，告别每次启动的烦人提示"
            >
              <Switch
                checked={settings.disableLauncherModWarnings}
                onCheckedChange={(v) => void save({ disableLauncherModWarnings: v })}
              />
            </SettingItem>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
