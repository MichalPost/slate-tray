import { useEffect, useState, type ReactNode } from 'react'
import { Bell, DownloadCloud, Laptop, Loader2, Monitor, Moon, Sun } from 'lucide-react'
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart'
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification'
import { saveWindowState, StateFlags } from '@tauri-apps/plugin-window-state'
import { check as checkAppUpdate } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'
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
import { Badge } from '@/components/ui/badge'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import type { ModSettingsSchemaMode } from '../../types'

export function SettingItem({
  title,
  description,
  badge,
  children,
}: {
  title: string
  description?: string
  badge?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-2 text-xs font-medium text-foreground">
          <span>{title}</span>
          {badge}
        </div>
        {description && (
          <p className="text-[11px] text-muted-foreground leading-relaxed">{description}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function isTauriEnv() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function GeneralSettings() {
  const { settings, save } = useSettingsStore()
  const { addAlert } = useUIStore()
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [autostartBusy, setAutostartBusy] = useState(false)

  useEffect(() => {
    if (!isTauriEnv()) return
    isAutostartEnabled()
      .then((enabled) => {
        if (Boolean(settings.autostartEnabled) !== enabled) {
          void save({ autostartEnabled: enabled })
        }
      })
      .catch(() => {})
  }, [])

  async function handleToggleAutostart(next: boolean) {
    setAutostartBusy(true)
    try {
      if (isTauriEnv()) {
        if (next) await enableAutostart()
        else await disableAutostart()
      }
      await save({ autostartEnabled: next })
      addAlert('success', next ? '已启用开机自动启动（静默驻留托盘）' : '已关闭开机自动启动')
    } catch (err) {
      addAlert('error', `设置开机自启失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setAutostartBusy(false)
    }
  }

  async function handleTestNotification() {
    try {
      if (isTauriEnv()) {
        let granted = await isPermissionGranted()
        if (!granted) {
          const perm = await requestPermission()
          granted = perm === 'granted'
        }
        if (granted) {
          sendNotification({
            title: 'BG3模组管理器',
            body: '系统桌面通知已就绪，部署完成或发现更新时将自动提醒。',
          })
        }
      }
      addAlert('success', '已发送系统测试通知')
    } catch (err) {
      addAlert('warning', `系统通知不可用：${err instanceof Error ? err.message : String(err)}`)
    }
  }

  async function handleSaveWindowLayout() {
    try {
      if (isTauriEnv()) {
        await saveWindowState(StateFlags.ALL)
      }
      await save({ saveWindowLocation: true })
      addAlert('success', '已保存当前窗口尺寸与显示器坐标')
    } catch (err) {
      addAlert('warning', `保存窗口状态失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }

  async function handleCheckAppUpdate() {
    if (!isTauriEnv()) {
      addAlert('info', '仅在打包后的 Tauri 桌面环境中支持在线升级检查')
      return
    }
    setCheckingUpdate(true)
    try {
      const update = await checkAppUpdate()
      if (update) {
        addAlert('info', `发现新版本 v${update.version}，正在下载并安装...`)
        await update.downloadAndInstall()
        await relaunch()
      } else {
        addAlert('success', '当前已是最新版本的 BG3模组管理器')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if ((/updater/i.test(msg) && /not found/i.test(msg)) || /Plugin/i.test(msg)) {
        addAlert('info', '当前安装包未启用签名在线自动更新，请前往 GitHub Releases 下载最新版本')
      } else {
        addAlert('warning', `检查应用更新未完成：${msg}`)
      }
    } finally {
      setCheckingUpdate(false)
    }
  }

  const currentTheme =
    settings.theme === 'light' || settings.theme === 'system' ? settings.theme : 'dark'

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>界面外观与无障碍</CardTitle>
          <CardDescription>
            基于 Geist 可变字体与 OKLCH 色彩空间调校，支持博德之门黑曜石暗色、羊皮纸亮色与系统联动
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border/60">
          <SettingItem
            title="主题模式 (next-themes)"
            description="立即切换全局配色方案，无页面闪烁"
          >
            <ToggleGroup
              type="single"
              value={currentTheme}
              onValueChange={(val) => {
                if (val === 'dark' || val === 'light' || val === 'system') {
                  void save({ theme: val })
                }
              }}
            >
              <ToggleGroupItem value="dark" size="sm">
                <Moon className="size-3.5" /> 暗色
              </ToggleGroupItem>
              <ToggleGroupItem value="light" size="sm">
                <Sun className="size-3.5" /> 亮色
              </ToggleGroupItem>
              <ToggleGroupItem value="system" size="sm">
                <Laptop className="size-3.5" /> 系统
              </ToggleGroupItem>
            </ToggleGroup>
          </SettingItem>


          <SettingItem
            title="实时监控 Mods 文件夹变更 (notify 防抖引擎)"
            description="当在资源管理器中手动拷入或删除 .pak 模组时，自动静默刷新列表而无需手动按 F5"
            badge={<Badge variant="success">实时同步</Badge>}
          >
            <Switch
              checked={settings.autoWatchModsDirectory ?? true}
              onCheckedChange={(v) => void save({ autoWatchModsDirectory: v })}
            />
          </SettingItem>

          <SettingItem
            title="列表中优先显示 .pak 文件名"
            description="开启后主列表名称列直接显示磁盘文件名而非 meta.lsx 显示名"
          >
            <Switch
              checked={settings.showFileNames}
              onCheckedChange={(v) => void save({ showFileNames: v })}
            />
          </SettingItem>

          <SettingItem
            title="色觉无障碍高对比语义色"
            description="将成功/警告/错误状态色切换为红绿色弱友好的蓝/琥珀/朱红组合"
          >
            <Switch
              checked={settings.enableColorblindSupport}
              onCheckedChange={(v) => void save({ enableColorblindSupport: v })}
            />
          </SettingItem>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>模组编排与 Patch 7/8 部署协议</CardTitle>
          <CardDescription>控制导出 modsettings.lsx 时的战役首节点守护、依赖自动补齐与安全行为</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border/60">
          <SettingItem
            title="modsettings.lsx 序列化协议"
            description="Patch 7 / Patch 8 直接按 Mods 节点顺序加载并强制守护 GustavX 首节点；旧版游戏可选 Patch 6 双节点模式"
            badge={<Badge variant="primary">关键修复</Badge>}
          >
            <Select
              value={settings.modSettingsSchemaMode ?? 'patch7_8'}
              onValueChange={(v) => void save({ modSettingsSchemaMode: v as ModSettingsSchemaMode })}
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="patch7_8">Patch 7 / 8 标准模式 (推荐)</SelectItem>
                <SelectItem value="patch6">Patch 6 传统双节点兼容</SelectItem>
              </SelectContent>
            </Select>
          </SettingItem>

          <SettingItem
            title="部署导出时自动补齐已安装的前置依赖"
            description="若已激活模组依赖某个未激活本地模组，导出时自动将其按拓扑顺序前置写入"
          >
            <Switch
              checked={settings.autoAddDependenciesWhenExporting}
              onCheckedChange={(v) => void save({ autoAddDependenciesWhenExporting: v })}
            />
          </SettingItem>

          <SettingItem
            title="激活/停用穿梭后自动跟随焦点面板"
            description="通过中央穿梭按钮或快捷键移动模组后，将键盘焦点切换到目标列表"
          >
            <Switch
              checked={settings.shiftListFocusOnSwap}
              onCheckedChange={(v) => void save({ shiftListFocusOnSwap: v })}
            />
          </SettingItem>

          <SettingItem
            title="启动前自动清理 ModCrashSanityCheck"
            description="防止游戏因上次异常退出误判模组崩溃而自动禁用全部模组"
          >
            <Switch
              checked={settings.deleteModCrashSanityCheck}
              onCheckedChange={(v) => void save({ deleteModCrashSanityCheck: v })}
            />
          </SettingItem>

          <SettingItem
            title="静默忽略缺失模组弹窗提醒"
            description="加载顺序存在缺失项时仅在底部状态栏标记，不主动弹出模态框"
          >
            <Switch
              checked={settings.disableMissingModWarnings}
              onCheckedChange={(v) => void save({ disableMissingModWarnings: v })}
            />
          </SettingItem>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>桌面系统集成 (Tauri 2 插件集)</CardTitle>
          <CardDescription>托盘驻留、开机自启、窗口布局记忆、系统通知与在线自动更新</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border/60">
          <SettingItem
            title="关闭主窗口时最小化驻留系统托盘"
            description="可通过系统托盘右键菜单随时一键部署顺序、启动 DX11/Vulkan 游戏或彻底退出"
          >
            <Switch
              checked={settings.minimizeToTray ?? true}
              onCheckedChange={(v) => void save({ minimizeToTray: v })}
            />
          </SettingItem>

          <SettingItem
            title="随 Windows 开机自动启动"
            description="开机后以静默最小化模式在系统托盘待命"
          >
            <Switch
              disabled={autostartBusy}
              checked={Boolean(settings.autostartEnabled)}
              onCheckedChange={(v) => void handleToggleAutostart(v)}
            />
          </SettingItem>

          <SettingItem
            title="启用系统原生桌面通知"
            description="在后台完成批量解包、部署或检测到模组更新时推送系统通知"
          >
            <div className="flex items-center gap-2">
              <Button size="xs" variant="outline" onClick={() => void handleTestNotification()}>
                <Bell className="size-3" /> 测试通知
              </Button>
              <Switch
                checked={settings.enableSystemNotifications ?? true}
                onCheckedChange={(v) => void save({ enableSystemNotifications: v })}
              />
            </div>
          </SettingItem>

          <SettingItem
            title="窗口位置与尺寸持久化"
            description="自动记录退出时的窗口大小与多显示器位置，下次启动无缝还原"
          >
            <Button size="xs" variant="outline" onClick={() => void handleSaveWindowLayout()}>
              <Monitor className="size-3" /> 保存当前窗口状态
            </Button>
          </SettingItem>

          <SettingItem
            title="应用在线自动更新 (Updater)"
            description="检查 GitHub Releases 最新签名构建并支持一键平滑升级重启"
          >
            <Button
              size="xs"
              variant="secondary"
              disabled={checkingUpdate}
              onClick={() => void handleCheckAppUpdate()}
            >
              {checkingUpdate ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <DownloadCloud className="size-3" />
              )}
              {checkingUpdate ? '正在检查...' : '检查管理器更新'}
            </Button>
          </SettingItem>
        </CardContent>
      </Card>
    </div>
  )
}
