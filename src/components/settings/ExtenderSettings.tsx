import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileJson,
  Search,
  XCircle,
} from 'lucide-react'
import { Button, Input } from '../common'
import { settingsApi } from '../../api/tauri-api'
import { useSettingsStore } from '../../stores/settingsStore'
import type {
  ScriptExtenderConfigExportResult,
  ScriptExtenderInstallResult,
  ScriptExtenderInstallStatus,
  ScriptExtenderUpdateVersionInfo,
  ScriptExtenderSettings,
  ScriptExtenderUpdaterSettings,
} from '../../types'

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

function Section({
  title,
  children,
  defaultOpen = false,
}: {
  title: string
  children: React.ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border border-border-subtle rounded">
      <button
        className="w-full flex items-center justify-between px-3 py-2 text-sm text-text hover:bg-surface-2 transition-colors"
        onClick={() => setOpen((o) => !o)}
      >
        {title}
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </button>
      {open && <div className="px-3 pb-2 space-y-0">{children}</div>}
    </div>
  )
}

export function ExtenderSettings() {
  const { settings, currentProfilePath, saveExtender } = useSettingsStore()
  const ext = settings.extenderSettings
  const [installStatus, setInstallStatus] = useState<ScriptExtenderInstallStatus | null>(null)
  const [lastInstall, setLastInstall] = useState<ScriptExtenderInstallResult | null>(null)
  const [lastExport, setLastExport] = useState<ScriptExtenderConfigExportResult | null>(null)
  const [busyAction, setBusyAction] = useState<'check' | 'install' | 'export' | null>(null)
  const [operationError, setOperationError] = useState('')

  const se = (partial: Partial<ScriptExtenderSettings>) => saveExtender(partial)
  const canUseGamePath = Boolean(settings.gameExecutablePath || settings.gameDataPath)

  const checkInstall = async () => {
    setBusyAction('check')
    setOperationError('')
    setLastInstall(null)
    try {
      const status = await settingsApi.checkScriptExtenderInstallation(
        settings.gameExecutablePath,
        settings.gameDataPath || undefined,
      )
      setInstallStatus(status)
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : String(error))
    } finally {
      setBusyAction(null)
    }
  }

  const installExtender = async () => {
    setBusyAction('install')
    setOperationError('')
    setLastInstall(null)
    try {
      const result = await settingsApi.installScriptExtender(
        settings.gameExecutablePath,
        settings.gameDataPath || undefined,
      )
      setLastInstall(result)
      setInstallStatus({
        installed: result.installed,
        binPath: result.binPath,
        installedPath: result.installedPath,
        detectedFiles: [result.installedPath],
        message: result.message,
      })
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : String(error))
    } finally {
      setBusyAction(null)
    }
  }

  const exportConfig = async () => {
    setBusyAction('export')
    setOperationError('')
    setLastExport(null)
    try {
      const result = await settingsApi.exportScriptExtenderConfig(
        settings.gameExecutablePath,
        settings.gameDataPath || undefined,
        currentProfilePath || undefined,
        ext,
        settings.extenderUpdaterSettings,
      )
      setLastExport(result)
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : String(error))
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-text">Script Extender 设置</h3>
      <div className="border border-border-subtle rounded px-3 py-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={checkInstall}
            disabled={!canUseGamePath || busyAction !== null}
          >
            <Search size={14} />
            {busyAction === 'check' ? '检测中...' : '检测安装'}
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={installExtender}
            disabled={!canUseGamePath || busyAction !== null}
          >
            <Download size={14} />
            {busyAction === 'install' ? '安装中...' : '安装/更新 Script Extender'}
          </Button>
          <Button
            size="sm"
            onClick={exportConfig}
            disabled={!canUseGamePath || busyAction !== null}
          >
            <FileJson size={14} />
            {busyAction === 'export' ? '导出中...' : '导出配置'}
          </Button>
        </div>

        {!canUseGamePath && (
          <div className="text-xs text-warning">
            请先在通用设置中配置 BG3 可执行文件或 Data 目录。
          </div>
        )}

        {installStatus && (
          <div className="flex items-start gap-2 text-xs">
            {installStatus.installed ? (
              <CheckCircle2 size={15} className="mt-0.5 text-success flex-shrink-0" />
            ) : (
              <XCircle size={15} className="mt-0.5 text-warning flex-shrink-0" />
            )}
            <div className="space-y-1 min-w-0">
              <div className="text-text">{installStatus.message}</div>
              {installStatus.binPath && (
                <div className="text-text-faint break-all">bin: {installStatus.binPath}</div>
              )}
              {installStatus.installedPath && (
                <div className="text-text-faint break-all">文件: {installStatus.installedPath}</div>
              )}
            </div>
          </div>
        )}

        {lastInstall && (
          <div className="text-xs text-text-faint break-all">
            已使用 {lastInstall.releaseTag} / {lastInstall.assetName}
          </div>
        )}

        {lastExport && (
          <div className="text-xs text-text-faint space-y-1">
            <div>{lastExport.message}</div>
            <div className="break-all">设置: {lastExport.settingsPath}</div>
            <div className="break-all">更新器: {lastExport.updaterConfigPath}</div>
            <div>
              未选择 profile 时会保存到游戏 bin 目录；选择 profile 后保存到该 profile 目录。
            </div>
          </div>
        )}

        {operationError && <div className="text-xs text-danger break-all">{operationError}</div>}
      </div>

      <Section title="基本设置" defaultOpen>
        <SettingRow label="启用成就" desc="为模组游戏重新启用成就">
          <Toggle value={ext.enableAchievements} onChange={(v) => se({ enableAchievements: v })} />
        </SettingRow>
        <SettingRow label="禁用模组验证" desc="加载模组时跳过哈希校验，加快加载速度">
          <Toggle
            value={ext.disableModValidation}
            onChange={(v) => se({ disableModValidation: v })}
          />
        </SettingRow>
        <SettingRow
          label="禁用 ModCrashSanityCheck"
          desc="禁用会在下次运行时停用模组的 ModCrashSanityCheck"
        >
          <Toggle value={ext.insanityCheck} onChange={(v) => se({ insanityCheck: v })} />
        </SettingRow>
        <SettingRow label="发送崩溃报告" desc="游戏崩溃后上传 minidump 到崩溃报告服务器">
          <Toggle value={ext.sendCrashReports} onChange={(v) => se({ sendCrashReports: v })} />
        </SettingRow>
        <div className="py-2">
          <Input
            label="自定义 Profile"
            value={ext.customProfile}
            onChange={(e) => se({ customProfile: e.target.value })}
            placeholder="使用 Public 以外的 profile 文件夹名"
          />
        </div>
      </Section>

      <Section title="日志设置">
        <SettingRow label="创建控制台窗口" desc="创建显示 Extender 内部信息的控制台窗口">
          <Toggle value={ext.createConsole} onChange={(v) => se({ createConsole: v })} />
        </SettingRow>
        <SettingRow label="启用 Osiris 日志" desc="记录 Osiris 活动到日志文件">
          <Toggle value={ext.enableLogging} onChange={(v) => se({ enableLogging: v })} />
        </SettingRow>
        <SettingRow label="记录脚本编译" desc="将 Osiris story 编译记录到日志文件">
          <Toggle value={ext.logCompile} onChange={(v) => se({ logCompile: v })} />
        </SettingRow>
        <SettingRow label="记录工作 Story 错误" desc="将 Osiris story 编译错误记录到日志文件">
          <Toggle value={ext.logFailedCompile} onChange={(v) => se({ logFailedCompile: v })} />
        </SettingRow>
        <SettingRow label="记录运行时" desc="将 Extender 控制台和脚本输出记录到日志文件">
          <Toggle value={ext.logRuntime} onChange={(v) => se({ logRuntime: v })} />
        </SettingRow>
        <div className="py-2">
          <Input
            label="日志目录"
            value={ext.logDirectory}
            onChange={(e) => se({ logDirectory: e.target.value })}
            placeholder="默认: Documents\\OsirisLogs"
          />
        </div>
      </Section>

      <Section title="开发者设置">
        <SettingRow label="开发者模式" desc="启用各种调试功能">
          <Toggle value={ext.developerMode} onChange={(v) => se({ developerMode: v })} />
        </SettingRow>
        <SettingRow label="启用 Osiris 调试器" desc="启用 Osiris 调试器接口（VSCode 扩展）">
          <Toggle value={ext.enableDebugger} onChange={(v) => se({ enableDebugger: v })} />
        </SettingRow>
        {ext.enableDebugger && (
          <div className="py-2 pl-2 border-l-2 border-accent/30">
            <Input
              label="Osiris 调试器端口"
              value={String(ext.debuggerPort)}
              onChange={(e) => se({ debuggerPort: Number(e.target.value) || 9999 })}
              placeholder="默认: 9999"
            />
          </div>
        )}
        <SettingRow label="启用 Lua 调试器" desc="启用 Lua 调试器接口（VSCode 扩展）">
          <Toggle value={ext.enableLuaDebugger} onChange={(v) => se({ enableLuaDebugger: v })} />
        </SettingRow>
        <SettingRow label="默认客户端控制台" desc="将 Extender 控制台默认设为客户端侧">
          <Toggle
            value={ext.defaultToClientConsole}
            onChange={(v) => se({ defaultToClientConsole: v })}
          />
        </SettingRow>
        <SettingRow label="重置时清空控制台" desc="使用 reset 命令时清空 Extender 控制台">
          <Toggle value={ext.clearOnReset} onChange={(v) => se({ clearOnReset: v })} />
        </SettingRow>
        <SettingRow label="显示性能警告" desc="当服务端游戏逻辑滞后时在控制台打印警告">
          <Toggle value={ext.showPerfWarnings} onChange={(v) => se({ showPerfWarnings: v })} />
        </SettingRow>
        <SettingRow label="转储网络字符串" desc="将 NetworkFixedString 表转储到日志目录">
          <Toggle value={ext.dumpNetworkStrings} onChange={(v) => se({ dumpNetworkStrings: v })} />
        </SettingRow>
        <SettingRow label="禁用启动器" desc="阻止 exe 强制打开启动器">
          <Toggle value={ext.disableLauncher} onChange={(v) => se({ disableLauncher: v })} />
        </SettingRow>
        <SettingRow label="禁用 Story 合并" desc="阻止 story.div.osi 自动合并">
          <Toggle value={ext.disableStoryMerge} onChange={(v) => se({ disableStoryMerge: v })} />
        </SettingRow>
        <SettingRow label="禁用 Story 补丁" desc="加载存档时阻止用 story.div.osi 修补 story.bin">
          <Toggle
            value={ext.disableStoryPatching}
            onChange={(v) => se({ disableStoryPatching: v })}
          />
        </SettingRow>
        <SettingRow label="导出默认值" desc="导出时包含所有值，即使与 Extender 默认值相同">
          <Toggle
            value={ext.exportDefaultExtenderSettings}
            onChange={(v) => se({ exportDefaultExtenderSettings: v })}
          />
        </SettingRow>
        <div className="py-2">
          <Input
            label="Lua 内置资源目录"
            value={ext.luaBuiltinResourceDirectory}
            onChange={(e) => se({ luaBuiltinResourceDirectory: e.target.value })}
            placeholder="用于测试内置脚本更改的额外目录"
          />
        </div>
      </Section>
    </div>
  )
}

export function ExtenderUpdaterSettingsPanel() {
  const { settings, saveExtenderUpdater } = useSettingsStore()
  const upd = settings.extenderUpdaterSettings
  const [manifestVersions, setManifestVersions] = useState<ScriptExtenderUpdateVersionInfo[]>([])
  const [manifestBusy, setManifestBusy] = useState(false)
  const [manifestError, setManifestError] = useState('')
  const [noMatchingVersionNotice, setNoMatchingVersionNotice] = useState('')
  const [gameVersion, setGameVersion] = useState('')
  const [gameVersionError, setGameVersionError] = useState('')
  const [versionMismatchWarning, setVersionMismatchWarning] = useState('')
  const su = (partial: Partial<ScriptExtenderUpdaterSettings>) => saveExtenderUpdater(partial)
  const selectedVersion = useMemo(
    () =>
      manifestVersions.find(
        (v) => v.version === upd.targetVersion && v.digest === upd.targetResourceDigest,
      ) ?? null,
    [manifestVersions, upd.targetResourceDigest, upd.targetVersion],
  )
  const selectedValue = selectedVersion
    ? `${selectedVersion.version}::${selectedVersion.digest}`
    : '__latest__'

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setManifestBusy(true)
      setManifestError('')
      try {
        const result = await settingsApi.fetchScriptExtenderUpdates(upd.updateChannel)
        if (cancelled) return
        const versions = [...result.versions].sort((a, b) => b.buildDate - a.buildDate)
        setManifestVersions(versions)
        setNoMatchingVersionNotice(result.noMatchingVersionNotice)
      } catch (error) {
        if (!cancelled) {
          setManifestError(error instanceof Error ? error.message : String(error))
          setNoMatchingVersionNotice('')
        }
      } finally {
        if (!cancelled) setManifestBusy(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upd.updateChannel])

  useEffect(() => {
    let cancelled = false
    const loadVersion = async () => {
      if (!settings.gameExecutablePath) {
        setGameVersion('')
        setGameVersionError('')
        return
      }
      try {
        const version = await settingsApi.getExecutableVersion(settings.gameExecutablePath)
        if (!cancelled) {
          setGameVersion(version)
          setGameVersionError('')
        }
      } catch (error) {
        if (!cancelled) {
          setGameVersion('')
          setGameVersionError(error instanceof Error ? error.message : String(error))
        }
      }
    }
    loadVersion()
    return () => {
      cancelled = true
    }
  }, [settings.gameExecutablePath])

  useEffect(() => {
    if (!selectedVersion?.minGameVersion || !gameVersion) {
      setVersionMismatchWarning('')
      return
    }
    const current = parseVersion(gameVersion)
    const minimum = parseVersion(selectedVersion.minGameVersion)
    if (current && minimum && compareVersions(current, minimum) < 0) {
      setVersionMismatchWarning(
        `Script Extender ${selectedVersion.version} 需要至少游戏版本 ${selectedVersion.minGameVersion}，当前版本是 ${gameVersion}`,
      )
    } else {
      setVersionMismatchWarning('')
    }
  }, [gameVersion, selectedVersion])

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-text">Script Extender Updater 设置</h3>
      <Section title="自动更新设置" defaultOpen>
        <SettingRow label="禁用自动更新" desc="禁止自动更新到最新 Extender 版本">
          <Toggle value={upd.disableUpdates} onChange={(v) => su({ disableUpdates: v })} />
        </SettingRow>
        <SettingRow label="仅使用 IPv4" desc="获取更新时只使用 IPv4">
          <Toggle value={upd.ipv4Only} onChange={(v) => su({ ipv4Only: v })} />
        </SettingRow>
        <SettingRow label="调试模式" desc="在控制台窗口打印更多更新器信息">
          <Toggle value={upd.debug} onChange={(v) => su({ debug: v })} />
        </SettingRow>
        <div className="py-2 space-y-2">
          <div>
            <div className="text-sm text-text mb-1">更新频道</div>
            <div className="flex gap-2">
              {(['Release', 'Nightly'] as const).map((ch) => (
                <button
                  key={ch}
                  onClick={() => su({ updateChannel: ch })}
                  className={`px-3 py-1 rounded text-xs transition-colors ${
                    upd.updateChannel === ch
                      ? 'bg-accent text-accent-fg'
                      : 'bg-surface-2 text-text-muted hover:bg-border'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-text">目标版本</div>
              <div className="text-xs text-text-faint">
                {manifestBusy
                  ? '正在加载官方版本清单…'
                  : manifestError || '从官方 manifest 选择版本'}
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void su({ targetVersion: '', targetResourceDigest: '' })}
            >
              使用最新版
            </Button>
          </div>
          <div className="grid gap-2">
            {manifestVersions.length > 0 ? (
              <select
                className="bg-surface-2 border border-border rounded px-2.5 py-1.5 text-sm text-text"
                value={selectedValue}
                onChange={(e) => {
                  if (e.target.value === '__latest__') {
                    su({ targetVersion: '', targetResourceDigest: '' })
                    return
                  }
                  const picked = manifestVersions.find(
                    (v) => `${v.version}::${v.digest}` === e.target.value,
                  )
                  if (picked)
                    su({ targetVersion: picked.version, targetResourceDigest: picked.digest })
                }}
              >
                <option value="__latest__">Latest</option>
                {manifestVersions.map((v) => (
                  <option key={`${v.version}::${v.digest}`} value={`${v.version}::${v.digest}`}>
                    {v.version || 'Latest'}
                    {v.minGameVersion ? ` (${v.minGameVersion})` : ''}
                    {v.notice ? ` - ${v.notice}` : ''}
                  </option>
                ))}
              </select>
            ) : null}
            <Input
              label="目标版本（手动）"
              value={upd.targetVersion}
              onChange={(e) => su({ targetVersion: e.target.value })}
              placeholder="例如: 5.0.0.0"
            />
            <Input
              label="目标摘要"
              value={upd.targetResourceDigest}
              onChange={(e) => su({ targetResourceDigest: e.target.value })}
              placeholder="官方 manifest 摘要"
            />
          </div>
          {selectedVersion?.minGameVersion ? (
            <div className="text-xs text-text-faint">
              该版本最低游戏版本: {selectedVersion.minGameVersion}
            </div>
          ) : null}
          {gameVersionError ? (
            <div className="text-xs text-danger">无法读取游戏版本: {gameVersionError}</div>
          ) : null}
          {versionMismatchWarning ? (
            <div className="text-xs text-danger">{versionMismatchWarning}</div>
          ) : null}
          {!selectedVersion && noMatchingVersionNotice ? (
            <div className="text-xs text-text-faint">{noMatchingVersionNotice}</div>
          ) : null}
          {gameVersion && selectedVersion?.minGameVersion ? (
            <div className="text-xs text-text-faint">当前游戏版本: {gameVersion}</div>
          ) : null}
        </div>
      </Section>
      <Section title="Manifest 高级设置">
        <div className="py-2 space-y-2">
          <Input
            label="Manifest URL"
            value={upd.manifestUrl}
            onChange={(e) => su({ manifestUrl: e.target.value })}
            placeholder="留空使用 Script Extender 默认 manifest"
          />
          <Input
            label="Manifest Name"
            value={upd.manifestName}
            onChange={(e) => su({ manifestName: e.target.value })}
            placeholder="自定义 manifest 名称"
          />
          <Input
            label="Cache Path"
            value={upd.cachePath}
            onChange={(e) => su({ cachePath: e.target.value })}
            placeholder="自定义更新缓存目录"
          />
        </div>
        <SettingRow label="验证签名" desc="要求更新资源通过签名验证">
          <Toggle value={upd.validateSignature} onChange={(v) => su({ validateSignature: v })} />
        </SettingRow>
      </Section>
    </div>
  )
}

function parseVersion(value: string) {
  const parts = value.split('.').map((part) => Number(part))
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return null
  return parts as [number, number, number, number]
}

function compareVersions(a: [number, number, number, number], b: [number, number, number, number]) {
  for (let i = 0; i < 4; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return 0
}
