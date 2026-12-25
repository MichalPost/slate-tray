import { useEffect, useState } from 'react'
import { isRegistered, register, unregister } from '@tauri-apps/plugin-deep-link'
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  ShieldCheck,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { SettingItem } from './GeneralSettings'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'
import { emitAppEvent } from '../../lib/appEvents'
import type { NexusUserValidationResult } from '../../types'

export function NexusSettings() {
  const { settings, save } = useSettingsStore()
  const { addAlert, closeSettings } = useUIStore()
  const [revealKey, setRevealKey] = useState(false)
  const [validating, setValidating] = useState(false)
  const [validationResult, setValidationResult] = useState<NexusUserValidationResult | null>(null)
  const [nxmRegistered, setNxmRegistered] = useState(false)
  const [nxmBusy, setNxmBusy] = useState(false)
  const [nxmLinkDraft, setNxmLinkDraft] = useState('')

  useEffect(() => {
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return
    void isRegistered('nxm')
      .then((reg) => setNxmRegistered(reg))
      .catch(() => {})
  }, [])

  async function handleToggleNxmProtocol(next: boolean) {
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return
    setNxmBusy(true)
    try {
      if (next) {
        await register('nxm')
        setNxmRegistered(true)
        addAlert('success', '已将 BG3模组管理器 注册为 Windows 系统 nxm:// 协议处理器')
      } else {
        await unregister('nxm')
        setNxmRegistered(false)
        addAlert('info', '已解除 nxm:// 协议关联')
      }
    } catch (err) {
      addAlert('error', `更新 nxm:// 协议关联失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setNxmBusy(false)
    }
  }

  async function handleValidateApiKey() {
    if (!settings.nexusModsApiKey.trim()) {
      addAlert('warning', '请先粘贴 Nexus Mods 个人 API 密钥')
      return
    }
    setValidating(true)
    try {
      const res = await settingsApi.validateNexusApiKey(settings.nexusModsApiKey)
      setValidationResult(res)
      addAlert(res.valid ? 'success' : 'error', res.message)
    } catch (err) {
      addAlert('error', `校验失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setValidating(false)
    }
  }

  function handleDirectNxmDownload() {
    const url = nxmLinkDraft.trim()
    if (!url.toLowerCase().startsWith('nxm://')) {
      addAlert('warning', '请输入以 nxm://baldursgate3/... 开头的有效 Nexus 深链')
      return
    }
    setNxmLinkDraft('')
    closeSettings()
    emitAppEvent('toolbar:downloadNxmUrl', { url })
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>模组更新渠道与 nxm:// 一键下载协议</CardTitle>
            <Badge variant="success">双渠道并发检查 + NXM 深链直装已启用</Badge>
          </div>
          <CardDescription>
            支持在 Nexus Mods 网页点击「Mod Manager Download」自动唤醒管理器完成流式下载、解压、LSLib 校验与模组来源绑定
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border/60">
          <SettingItem
            title="接管 Windows 系统 nxm:// 协议一键下载"
            description="开启后点击 Nexus 网页上的 Mod Manager Download 将直接由 BG3模组管理器 接收并自动导入（若同时使用 Vortex 可随时在此处切换）"
            badge={
              <Badge variant={nxmRegistered ? 'primary' : 'outline'}>
                {nxmRegistered ? '已关联 nxm://' : '未关联'}
              </Badge>
            }
          >
            <Switch
              disabled={nxmBusy}
              checked={nxmRegistered}
              onCheckedChange={(v) => void handleToggleNxmProtocol(v)}
            />
          </SettingItem>

          <SettingItem
            title="启用 Nexus Mods 更新审计"
            description="优先使用 Nexus API v1 高速查询版本号、更新时间与下载统计；未配置密钥时自动降级网页解析"
          >
            <Switch
              checked={settings.nexusEnabled}
              onCheckedChange={(v) => void save({ nexusEnabled: v })}
            />
          </SettingItem>

          <SettingItem
            title="启用 Steam 创意工坊 (Workshop) 更新审计"
            description="自动识别 meta.lsx 中的 PublishHandle 数字工坊 ID 并比对远端更新状态"
          >
            <Switch
              checked={settings.workshopEnabled}
              onCheckedChange={(v) => void save({ workshopEnabled: v })}
            />
          </SettingItem>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" /> Nexus Mods 个人 API 密钥
          </CardTitle>
          <CardDescription>
            配置 API 密钥后即可解锁 nxm:// 一键直连下载（含免费账号带 key 链接与高级会员 CDN 镜像直连）
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[16rem]">
              <Input
                type={revealKey ? 'text' : 'password'}
                value={settings.nexusModsApiKey}
                onChange={(e) => void save({ nexusModsApiKey: e.target.value })}
                placeholder="在此粘贴您的 Nexus Mods Personal API Key..."
                className="pr-9 font-mono"
              />
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={revealKey ? '隐藏密钥' : '显示密钥'}
                onClick={() => setRevealKey((v) => !v)}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {revealKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              </Button>
            </div>

            <Button
              size="sm"
              variant="primary"
              loading={validating}
              disabled={!settings.nexusModsApiKey.trim()}
              onClick={() => void handleValidateApiKey()}
            >
              <ShieldCheck className="size-3.5" />
              {validating ? '验证中...' : '在线验证密钥'}
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void settingsApi
                  .openUrl('https://www.nexusmods.com/users/myaccount?tab=api')
                  .catch(() => {})
              }
            >
              <ExternalLink className="size-3.5" /> 获取 API 密钥
            </Button>
          </div>

          {validationResult && (
            <Alert variant={validationResult.valid ? 'success' : 'destructive'}>
              <CheckCircle2 className="size-4" />
              <AlertTitle>{validationResult.message}</AlertTitle>
              {(validationResult.hourlyRemaining || validationResult.dailyRemaining) && (
                <AlertDescription>
                  API 剩余配额：每小时剩余 {validationResult.hourlyRemaining ?? '—'} 次 · 每日剩余{' '}
                  {validationResult.dailyRemaining ?? '—'} 次
                </AlertDescription>
              )}
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="size-4 text-primary" /> 手动粘贴 nxm:// 深链一键下载
          </CardTitle>
          <CardDescription>
            也可在主界面按下 Ctrl+K 打开命令面板后直接粘贴 nxm:// 链接触发流式下载与自动安装
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Input
            value={nxmLinkDraft}
            onChange={(e) => setNxmLinkDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleDirectNxmDownload()}
            placeholder="nxm://baldursgate3/mods/125/files/58124?key=...&expires=..."
            className="flex-1 min-w-[16rem] font-mono text-[11px]"
          />
          <Button
            size="sm"
            variant="primary"
            disabled={!nxmLinkDraft.trim()}
            onClick={handleDirectNxmDownload}
          >
            <Download className="size-3.5" /> 下载并自动导入
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
