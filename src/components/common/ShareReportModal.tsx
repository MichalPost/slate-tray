import { useEffect, useMemo, useState } from 'react'
import { save } from '@tauri-apps/plugin-dialog'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Check, Copy, Download, FileCode2, FileJson, FileText, Shield } from 'lucide-react'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useUIStore } from '../../stores/uiStore'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { modApi, settingsApi } from '../../api/tauri-api'
import {
  generateModlistReport,
  type ModlistReportFormat,
} from '../../lib/modlistReport'

export function ShareReportModal() {
  const { shareReportOpen, closeShareReport, addAlert } = useUIStore()
  const { activeMods, loadOrders, selectedOrderIndex, currentOrderReferenceName, missingMods, skippedMods } = useModStore()
  const currentOrder = loadOrders[selectedOrderIndex] ?? null
  const { settings, currentProfile } = useSettingsStore()

  const [format, setFormat] = useState<ModlistReportFormat>('markdown')
  const [redactPaths, setRedactPaths] = useState(true)
  const [copied, setCopied] = useState(false)
  const [appVersion, setAppVersion] = useState('3.0.0')
  const [gameVersion, setGameVersion] = useState<string>('')
  const [seInstalled, setSeInstalled] = useState<boolean | undefined>(undefined)

  useEffect(() => {
    if (!shareReportOpen) return
    let cancelled = false

    void settingsApi
      .getAppVersion()
      .then((v) => !cancelled && setAppVersion(v))
      .catch(() => {})

    if (settings.gameExecutablePath) {
      void settingsApi
        .getExecutableVersion(settings.gameExecutablePath)
        .then((v) => !cancelled && setGameVersion(v))
        .catch(() => {})
    }

    if (settings.gameExecutablePath || settings.gameDataPath) {
      void settingsApi
        .checkScriptExtenderInstallation(
          settings.gameExecutablePath,
          settings.gameDataPath || undefined,
        )
        .then((res) => !cancelled && setSeInstalled(res.installed))
        .catch(() => {})
    }

    return () => {
      cancelled = true
    }
  }, [shareReportOpen, settings.gameExecutablePath, settings.gameDataPath])

  const reportText = useMemo(
    () =>
      generateModlistReport(format, {
        activeMods,
        appVersion,
        gameVersion: gameVersion || undefined,
        scriptExtenderInstalled: seInstalled,
        profileName: currentProfile || settings.currentProfileName || 'Public',
        orderName: currentOrder?.name || currentOrderReferenceName || '当前顺序',
        schemaMode: settings.modSettingsSchemaMode ?? 'patch7_8',
        missingModsCount: missingMods.length,
        skippedModsCount: skippedMods.length,
        redactLocalPaths: redactPaths,
        sourceOverrides: settings.modSourceOverrides,
      }),
    [
      format,
      activeMods,
      appVersion,
      gameVersion,
      seInstalled,
      currentProfile,
      settings.currentProfileName,
      settings.modSettingsSchemaMode,
      settings.modSourceOverrides,
      currentOrder?.name,
      currentOrderReferenceName,
      missingMods.length,
      skippedMods.length,
      redactPaths,
    ],
  )

  async function handleCopy() {
    try {
      await writeText(reportText)
      setCopied(true)
      addAlert('success', '已复制排障顺序报告至剪贴板')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      addAlert('error', '复制排障报告失败')
    }
  }

  async function handleExportFile() {
    const ext = format === 'markdown' ? 'md' : format === 'bbcode' ? 'bbcode' : 'json'
    const chosen = await save({
      title: '保存社区排障顺序报告',
      defaultPath: `BG3-加载顺序报告-${currentProfile || 'Public'}.${ext}`,
      filters: [{ name: format.toUpperCase(), extensions: [ext] }],
    })
    if (!chosen) return
    try {
      await modApi.exportOrderToText(reportText, chosen)
      addAlert('success', `排障顺序报告已保存至 ${chosen}`)
    } catch (err) {
      addAlert('error', `保存报告失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <Dialog open={shareReportOpen} onOpenChange={(open) => !open && closeShareReport()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>生成社区排障顺序报告</DialogTitle>
          <DialogDescription>
            一键导出当前加载顺序、版本号、脚本扩展器状态与来源链接，便于在 GitHub、Discord、贴吧或 Nexus Mods 评论区协作排错
          </DialogDescription>
        </DialogHeader>
          <DialogBody className="space-y-3">

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              value={format}
              onValueChange={(v) => setFormat(v as ModlistReportFormat)}
            >
              <TabsList>
                <TabsTrigger value="markdown">
                  <FileText className="size-3.5" /> Markdown (.md)
                </TabsTrigger>
                <TabsTrigger value="bbcode">
                  <FileCode2 className="size-3.5" /> Nexus BBCode
                </TabsTrigger>
                <TabsTrigger value="json">
                  <FileJson className="size-3.5" /> 结构化 JSON
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex items-center gap-2 rounded-lg border border-border/80 bg-muted/40 px-3 py-1.5">
              <Shield className="size-3.5 text-success" />
              <Label htmlFor="redact-paths" className="text-xs cursor-pointer">
                自动脱敏本地系统用户名路径
              </Label>
              <Switch
                id="redact-paths"
                checked={redactPaths}
                onCheckedChange={setRedactPaths}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <Badge variant="primary">已激活模组 {activeMods.length}</Badge>
            {gameVersion && <Badge variant="outline">游戏版本 {gameVersion}</Badge>}
            <Badge variant={seInstalled ? 'success' : 'default'}>
              脚本扩展器：{seInstalled ? '已就绪' : '未检测到'}
            </Badge>
          </div>

          <ScrollArea className="h-80 rounded-xl border border-border bg-muted/30 p-3">
            <pre className="font-mono text-[11px] leading-relaxed text-foreground whitespace-pre-wrap break-all select-text">
              {reportText}
            </pre>
          </ScrollArea>
        </div>

          </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={closeShareReport}>
            关闭
          </Button>
          <Button variant="secondary" onClick={() => void handleExportFile()}>
            <Download className="size-3.5" /> 导出为文件
          </Button>
          <Button variant="primary" onClick={() => void handleCopy()}>
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? '已复制' : '复制到剪贴板'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
