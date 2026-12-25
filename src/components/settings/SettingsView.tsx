import { useState } from 'react'
import { CheckCircle2, FolderOpen, RotateCcw } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { GeneralSettings } from './GeneralSettings'
import { PathSettings } from './PathSettings'
import { LaunchSettings } from './LaunchSettings'
import { ExtenderSettings, ExtenderUpdaterSettingsPanel } from './ExtenderSettings'
import { NexusSettings } from './NexusSettings'
import { KeybindingsEditor } from './KeybindingsModal'
import { AdvancedSettings } from './AdvancedSettings'
import { useSettingsStore, defaultSettings } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'
import { DEFAULT_KEYBINDINGS } from '../../config/keybindings'

type SettingsTabId =
  | 'general'
  | 'paths'
  | 'launch'
  | 'extender'
  | 'updater'
  | 'sources'
  | 'keybindings'
  | 'advanced'

export function SettingsView() {
  const [tab, setTab] = useState<SettingsTabId>('general')
  const { settings, save } = useSettingsStore()
  const { addAlert, closeSettings, requestConfirm } = useUIStore()

  async function handleResetCurrentTab() {
    const choice = await requestConfirm({
      title: '恢复当前页签默认设置',
      message: '仅重置当前打开的设置页签选项为推荐默认值，不会清空您的已配置路径与个人备注。',
      confirmText: '恢复默认',
      danger: true,
    })
    if (choice !== 'confirm') return

    if (tab === 'extender') {
      await save({ extenderSettings: defaultSettings.extenderSettings })
    } else if (tab === 'updater') {
      await save({ extenderUpdaterSettings: defaultSettings.extenderUpdaterSettings })
    } else if (tab === 'keybindings') {
      await save({ keybindings: DEFAULT_KEYBINDINGS, globalLaunchShortcut: '' })
    } else if (tab === 'launch') {
      await save({
        launchType: defaultSettings.launchType,
        launchDX11: defaultSettings.launchDX11,
        customLaunchAction: '',
        customLaunchArgs: '',
        gameLaunchParams: '',
        gameStoryLogEnabled: false,
        disableLauncherTelemetry: false,
        disableLauncherModWarnings: false,
        actionOnGameLaunch: 'None',
      })
    } else if (tab === 'sources') {
      await save({
        nexusEnabled: true,
        workshopEnabled: true,
      })
    } else if (tab === 'advanced') {
      await save({
        debugModeEnabled: false,
        logEnabled: false,
      })
    } else if (tab === 'general') {
      await save({
        theme: 'dark',
        showFileNames: false,
        enableColorblindSupport: false,
        autoAddDependenciesWhenExporting: true,
        shiftListFocusOnSwap: true,
        disableMissingModWarnings: false,
        deleteModCrashSanityCheck: true,
        modSettingsSchemaMode: 'patch7_8',
        minimizeToTray: true,
      })
    }
    addAlert('success', '当前页签已恢复推荐默认配置')
  }

  function openConfigDirectory() {
    const folder = settings.loadOrderPath.replace(/[\\/]Orders$/i, '')
    if (!folder) {
      addAlert('warning', '尚未定位配置存储目录')
      return
    }
    void settingsApi.openFolder(folder).catch(() => addAlert('warning', '打开配置目录失败'))
  }

  return (
    <div className="flex flex-col gap-3">
      <Tabs value={tab} onValueChange={(v) => setTab(v as SettingsTabId)}>
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1">
          <TabsTrigger value="general">常规与系统</TabsTrigger>
          <TabsTrigger value="paths">目录与路径</TabsTrigger>
          <TabsTrigger value="launch">游戏启动</TabsTrigger>
          <TabsTrigger value="extender">脚本扩展器 (SE)</TabsTrigger>
          <TabsTrigger value="updater">SE 更新通道</TabsTrigger>
          <TabsTrigger value="sources">Nexus / 工坊</TabsTrigger>
          <TabsTrigger value="keybindings">快捷键</TabsTrigger>
          <TabsTrigger value="advanced">高级与诊断</TabsTrigger>
        </TabsList>

        <ScrollArea className="h-[58vh] pr-2 mt-2">
          <TabsContent value="general" className="mt-0">
            <GeneralSettings />
          </TabsContent>
          <TabsContent value="paths" className="mt-0">
            <PathSettings />
          </TabsContent>
          <TabsContent value="launch" className="mt-0">
            <LaunchSettings />
          </TabsContent>
          <TabsContent value="extender" className="mt-0">
            <ExtenderSettings />
          </TabsContent>
          <TabsContent value="updater" className="mt-0">
            <ExtenderUpdaterSettingsPanel />
          </TabsContent>
          <TabsContent value="sources" className="mt-0">
            <NexusSettings />
          </TabsContent>
          <TabsContent value="keybindings" className="mt-0">
            <KeybindingsEditor />
          </TabsContent>
          <TabsContent value="advanced" className="mt-0">
            <AdvancedSettings />
          </TabsContent>
        </ScrollArea>
      </Tabs>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3">
        <div className="flex items-center gap-2">
          <Badge variant="success">
            <CheckCircle2 className="size-3" /> 变更已实时自动落盘
          </Badge>
          <Button size="xs" variant="ghost" onClick={openConfigDirectory}>
            <FolderOpen className="size-3" /> 打开配置目录
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {tab !== 'paths' && (
            <Button size="sm" variant="outline" onClick={() => void handleResetCurrentTab()}>
              <RotateCcw className="size-3.5" /> 重置本页默认
            </Button>
          )}
          <Button size="sm" variant="primary" onClick={closeSettings}>
            完成并关闭
          </Button>
        </div>
      </div>
    </div>
  )
}
