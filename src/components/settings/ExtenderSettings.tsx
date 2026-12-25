import { useEffect, useState } from 'react'
import { CheckCircle2, Download, FileJson, FolderOpen, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { open } from '@tauri-apps/plugin-dialog'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { SettingItem } from './GeneralSettings'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'
import type {
  ExtenderUpdateChannel,
  ScriptExtenderInstallStatus,
  ScriptExtenderUpdateVersionInfo,
} from '../../types'

export function ExtenderSettings() {
  const { settings, currentProfilePath, saveExtender } = useSettingsStore()
  const { addAlert } = useUIStore()
  const ext = settings.extenderSettings

  const [status, setStatus] = useState<ScriptExtenderInstallStatus | null>(null)
  const [busy, setBusy] = useState<'check' | 'install' | 'export' | null>(null)

  const canUseGamePath = Boolean(settings.gameExecutablePath.trim() || settings.gameDataPath.trim())

  async function runCheck(silent = false) {
    if (!canUseGamePath) return
    setBusy('check')
    try {
      const res = await settingsApi.checkScriptExtenderInstallation(
        settings.gameExecutablePath,
        settings.gameDataPath || undefined,
      )
      setStatus(res)
      if (!silent) addAlert(res.installed ? 'success' : 'info', res.message)
    } catch (err) {
      if (!silent)
        addAlert('error', `检测失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  useEffect(() => {
    void runCheck(true)
  }, [settings.gameExecutablePath, settings.gameDataPath])

  async function handleInstall() {
    setBusy('install')
    try {
      const res = await settingsApi.installScriptExtender(
        settings.gameExecutablePath,
        settings.gameDataPath || undefined,
      )
      addAlert('success', `${res.message} (${res.releaseTag})`)
      await runCheck(true)
    } catch (err) {
      addAlert('error', `安装 Script Extender 失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  async function handleExportConfig() {
    setBusy('export')
    try {
      const res = await settingsApi.exportScriptExtenderConfig(
        settings.gameExecutablePath,
        settings.gameDataPath || undefined,
        currentProfilePath || undefined,
        ext,
        settings.extenderUpdaterSettings,
      )
      addAlert('success', res.message)
    } catch (err) {
      addAlert('error', `导出配置失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(null)
    }
  }

  async function pickFolder(field: 'logDirectory' | 'luaBuiltinResourceDirectory') {
    const dir = await open({ directory: true, multiple: false })
    if (dir && typeof dir === 'string') {
      await saveExtender({ [field]: dir })
    }
  }

  return (
    <div className="space-y-4">
      <Alert variant={status?.installed ? 'success' : 'warning'}>
        {status?.installed ? <CheckCircle2 className="size-4" /> : <ShieldAlert className="size-4" />}
        <AlertTitle className="flex items-center justify-between gap-2">
          <span>
            {status
              ? status.message
              : canUseGamePath
                ? '正在检测 BG3 Script Extender 安装状态...'
                : '请先在「目录与路径」页签配置游戏可执行文件路径'}
          </span>
          <Badge variant={status?.installed ? 'success' : 'warning'}>
            {status?.installed ? 'DWrite.dll 已就绪' : '未安装'}
          </Badge>
        </AlertTitle>
        <AlertDescription>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="font-mono text-[11px] break-all">
              {status?.installedPath || status?.binPath || '配置文件将严格导出至游戏 bin/ 目录'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="xs"
                variant="outline"
                disabled={!canUseGamePath || busy !== null}
                onClick={() => void runCheck(false)}
              >
                <RefreshCw className={`size-3 ${busy === 'check' ? 'animate-spin' : ''}`} /> 重新检测
              </Button>
              <Button
                size="xs"
                variant="primary"
                disabled={!canUseGamePath || busy !== null}
                onClick={() => void handleInstall()}
              >
                {busy === 'install' ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Download className="size-3" />
                )}
                {status?.installed ? '重装 / 更新 DWrite.dll' : '一键下载安装 BG3SE'}
              </Button>
              <Button
                size="xs"
                variant="secondary"
                disabled={!canUseGamePath || busy !== null}
                onClick={() => void handleExportConfig()}
              >
                <FileJson className="size-3" /> 写入配置到 bin 目录
              </Button>
            </div>
          </div>
        </AlertDescription>
      </Alert>

      <Accordion type="multiple" defaultValue={['basic', 'logging']} className="space-y-2.5">
        <AccordionItem value="basic">
          <AccordionTrigger>基础运行与成就开关 (ScriptExtenderSettings.json)</AccordionTrigger>
          <AccordionContent className="divide-y divide-border/60">
            <SettingItem title="启用模组期间解锁 Steam / GOG 成就 (EnableAchievements)">
              <Switch
                checked={ext.enableAchievements}
                onCheckedChange={(v) => void saveExtender({ enableAchievements: v })}
              />
            </SettingItem>
            <SettingItem title="启用 Lua / Osiris 脚本扩展能力 (EnableExtensions)">
              <Switch
                checked={ext.enableExtensions}
                onCheckedChange={(v) => void saveExtender({ enableExtensions: v })}
              />
            </SettingItem>
            <SettingItem title="跳过模组哈希校验加速启动 (DisableModValidation)">
              <Switch
                checked={ext.disableModValidation}
                onCheckedChange={(v) => void saveExtender({ disableModValidation: v })}
              />
            </SettingItem>
            <SettingItem title="启用严格异常完整性检查 (InsanityCheck)">
              <Switch
                checked={ext.insanityCheck}
                onCheckedChange={(v) => void saveExtender({ insanityCheck: v })}
              />
            </SettingItem>
            <SettingItem title="自动发送崩溃转储报告 (SendCrashReports)">
              <Switch
                checked={ext.sendCrashReports}
                onCheckedChange={(v) => void saveExtender({ sendCrashReports: v })}
              />
            </SettingItem>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="logging">
          <AccordionTrigger>调试控制台与运行日志</AccordionTrigger>
          <AccordionContent className="divide-y divide-border/60">
            <SettingItem
              title="启动时打开独立BG3SE交互控制台窗口 (CreateConsole)"
              description="支持实时执行 Lua 指令与查看模组报错输出"
            >
              <Switch
                checked={ext.createConsole}
                onCheckedChange={(v) => void saveExtender({ createConsole: v })}
              />
            </SettingItem>
            <SettingItem title="将日志写入磁盘文件 (EnableLogging)">
              <Switch
                checked={ext.enableLogging}
                onCheckedChange={(v) => void saveExtender({ enableLogging: v })}
              />
            </SettingItem>
            <SettingItem title="记录 Osiris 编译失败详情 (LogFailedCompile)">
              <Switch
                checked={ext.logFailedCompile}
                onCheckedChange={(v) => void saveExtender({ logFailedCompile: v })}
              />
            </SettingItem>
            <SettingItem title="记录完整编译与运行时日志 (LogCompile / LogRuntime)">
              <Switch
                checked={ext.logRuntime}
                onCheckedChange={(v) => void saveExtender({ logRuntime: v, logCompile: v })}
              />
            </SettingItem>
            <div className="py-2.5 space-y-1.5">
              <span className="text-xs font-medium text-foreground">日志自定义输出目录 (LogDirectory)</span>
              <div className="flex gap-2">
                <Input
                  value={ext.logDirectory}
                  onChange={(e) => void saveExtender({ logDirectory: e.target.value })}
                  placeholder="留空默认输出至文档或游戏日志目录"
                  className="font-mono text-[11px]"
                />
                <Button size="sm" variant="outline" onClick={() => void pickFolder('logDirectory')}>
                  <FolderOpen className="size-3.5" /> 浏览
                </Button>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="developer">
          <AccordionTrigger>模组作者与 Lua 调试器高级选项</AccordionTrigger>
          <AccordionContent className="divide-y divide-border/60">
            <SettingItem title="开发者模式 (DeveloperMode)">
              <Switch
                checked={ext.developerMode}
                onCheckedChange={(v) => void saveExtender({ developerMode: v })}
              />
            </SettingItem>
            <SettingItem title="启用 Osiris / Lua 远程调试端口 (EnableDebugger / EnableLuaDebugger)">
              <Switch
                checked={ext.enableDebugger}
                onCheckedChange={(v) =>
                  void saveExtender({ enableDebugger: v, enableLuaDebugger: v })
                }
              />
            </SettingItem>
            {ext.enableDebugger && (
              <div className="grid grid-cols-2 gap-3 py-2.5">
                <Input
                  label="调试器端口 (1–65535)"
                  type="number"
                  min={1}
                  max={65535}
                  value={String(ext.debuggerPort)}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    if (Number.isInteger(n) && n >= 1 && n <= 65535) {
                      void saveExtender({ debuggerPort: n })
                    }
                  }}
                />
                <Input
                  label="调试器标志位 (DebuggerFlags)"
                  type="number"
                  min={0}
                  value={String(ext.debuggerFlags)}
                  onChange={(e) =>
                    void saveExtender({ debuggerFlags: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
            )}
            <SettingItem title="控制台默认切换至客户端上下文 (DefaultToClientConsole)">
              <Switch
                checked={ext.defaultToClientConsole}
                onCheckedChange={(v) => void saveExtender({ defaultToClientConsole: v })}
              />
            </SettingItem>
            <SettingItem title="显示脚本性能耗时警告 (ShowPerfWarnings)">
              <Switch
                checked={ext.showPerfWarnings}
                onCheckedChange={(v) => void saveExtender({ showPerfWarnings: v })}
              />
            </SettingItem>
            <div className="py-2.5 space-y-1.5">
              <span className="text-xs font-medium text-foreground">
                Lua 内置资源热重载目录 (LuaBuiltinResourceDirectory)
              </span>
              <div className="flex gap-2">
                <Input
                  value={ext.luaBuiltinResourceDirectory}
                  onChange={(e) => void saveExtender({ luaBuiltinResourceDirectory: e.target.value })}
                  placeholder="可选：开发调试时覆盖内置 Lua 脚本目录"
                  className="font-mono text-[11px]"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void pickFolder('luaBuiltinResourceDirectory')}
                >
                  <FolderOpen className="size-3.5" /> 浏览
                </Button>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}

export function ExtenderUpdaterSettingsPanel() {
  const { settings, currentProfilePath, saveExtenderUpdater } = useSettingsStore()
  const { addAlert } = useUIStore()
  const upd = settings.extenderUpdaterSettings

  const [versions, setVersions] = useState<ScriptExtenderUpdateVersionInfo[]>([])
  const [loadingManifest, setLoadingManifest] = useState(false)
  const [gameVersion, setGameVersion] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoadingManifest(true)
    settingsApi
      .fetchScriptExtenderUpdates(upd.updateChannel, upd.manifestUrl || undefined)
      .then((manifest) => {
        if (!cancelled) setVersions(manifest.versions ?? [])
      })
      .catch(() => {
        if (!cancelled) setVersions([])
      })
      .finally(() => {
        if (!cancelled) setLoadingManifest(false)
      })
    return () => {
      cancelled = true
    }
  }, [upd.updateChannel, upd.manifestUrl])

  useEffect(() => {
    if (!settings.gameExecutablePath) return
    let cancelled = false
    settingsApi
      .getExecutableVersion(settings.gameExecutablePath)
      .then((v) => {
        if (!cancelled) setGameVersion(v)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [settings.gameExecutablePath])

  async function handleExportUpdaterJson() {
    try {
      const res = await settingsApi.exportScriptExtenderConfig(
        settings.gameExecutablePath,
        settings.gameDataPath || undefined,
        currentProfilePath || undefined,
        settings.extenderSettings,
        upd,
      )
      addAlert('success', res.message)
    } catch (err) {
      addAlert('error', `导出更新器配置失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>BG3SE 自动更新通道配置 (ScriptExtenderUpdaterConfig.json)</CardTitle>
          <CardDescription>
            切换 Release / Nightly 通道或锁定特定历史版本{gameVersion ? `（当前检测到游戏主程序版本: ${gameVersion}）` : ''}
          </CardDescription>
        </div>
        <Button size="sm" variant="primary" onClick={() => void handleExportUpdaterJson()}>
          <FileJson className="size-3.5" /> 导出更新器配置至 bin/
        </Button>
      </CardHeader>
      <CardContent className="space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground">更新通道 (UpdateChannel)</span>
            <Select
              value={upd.updateChannel}
              onValueChange={(v) => void saveExtenderUpdater({ updateChannel: v as ExtenderUpdateChannel })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Release">Release (稳定发行版)</SelectItem>
                <SelectItem value="Nightly">Nightly (每日开发预览版)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground">
              锁定目标版本 {loadingManifest ? '(正在拉取远端清单...)' : ''}
            </span>
            <Select
              value={upd.targetVersion || '__latest__'}
              onValueChange={(v) =>
                void saveExtenderUpdater({ targetVersion: v === '__latest__' ? '' : v })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="自动跟随最新兼容版本" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__latest__">自动跟随最新兼容版本 (Latest)</SelectItem>
                {versions.map((ver) => (
                  <SelectItem key={ver.version} value={ver.version}>
                    v{ver.version} {ver.minGameVersion ? `(需游戏 >= ${ver.minGameVersion})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="手动指定版本号 (可选)"
            value={upd.targetVersion}
            onChange={(e) => void saveExtenderUpdater({ targetVersion: e.target.value })}
            placeholder="留空则跟随上方最新兼容版"
            className="font-mono"
          />
          <Input
            label="自定义 Manifest URL (可选镜像源)"
            value={upd.manifestUrl}
            onChange={(e) => void saveExtenderUpdater({ manifestUrl: e.target.value })}
            placeholder="默认使用官方 bg3se-updates.norbyte.dev"
            className="font-mono"
          />
        </div>

        <div className="divide-y divide-border/60 pt-1">
          <SettingItem title="锁定禁止 BG3SE 启动时自动联网更新 (DisableUpdates)">
            <Switch
              checked={upd.disableUpdates}
              onCheckedChange={(v) => void saveExtenderUpdater({ disableUpdates: v })}
            />
          </SettingItem>
          <SettingItem title="强制使用 IPv4 下载更新包 (IPv4Only，解决部分网络拉取超时)">
            <Switch
              checked={upd.ipv4Only}
              onCheckedChange={(v) => void saveExtenderUpdater({ ipv4Only: v })}
            />
          </SettingItem>
          <SettingItem title="校验更新包数字签名 (ValidateSignature)">
            <Switch
              checked={upd.validateSignature}
              onCheckedChange={(v) => void saveExtenderUpdater({ validateSignature: v })}
            />
          </SettingItem>
        </div>
      </CardContent>
    </Card>
  )
}
