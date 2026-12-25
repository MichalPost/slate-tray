import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Gamepad2,
  Keyboard,
  Layers,
  PackagePlus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-react'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'
import { Badge } from '@/components/ui/badge'
import { useUIStore } from '../../stores/uiStore'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { getKeybindingMap } from '../../config/keybindings'
import { emitAppEvent } from '../../lib/appEvents'
import { formatVersion64Human } from '../../lib/version64'

export function CommandPalette() {
  const {
    commandPaletteOpen,
    closeCommandPalette,
    openSettings,
    openKeybindings,
    openModHealth,
    openShareReport,
    openVersionGenerator,
    toggleShowFileNames,
    setTab,
    addAlert,
  } = useUIStore()
  const { activeMods, inactiveMods, smartAutoSortActiveMods } = useModStore()
  const { settings } = useSettingsStore()
  const [query, setQuery] = useState('')

  const shortcuts = useMemo(() => getKeybindingMap(settings), [settings])
  const trimmedQuery = query.trim()
  const isNxmQuery = trimmedQuery.toLowerCase().startsWith('nxm://')

  const matchingMods = useMemo(() => {
    const q = trimmedQuery.toLowerCase()
    if (!q || isNxmQuery) {
      return activeMods.slice(0, 8).map((m) => ({ mod: m, side: 'active' as const }))
    }
    const hits: { mod: (typeof activeMods)[number]; side: 'active' | 'inactive' }[] = []
    for (const m of activeMods) {
      if (
        m.name.toLowerCase().includes(q) ||
        m.author.toLowerCase().includes(q) ||
        m.folder.toLowerCase().includes(q) ||
        m.uuid.toLowerCase().includes(q)
      ) {
        hits.push({ mod: m, side: 'active' })
        if (hits.length >= 12) return hits
      }
    }
    for (const m of inactiveMods) {
      if (
        m.name.toLowerCase().includes(q) ||
        m.author.toLowerCase().includes(q) ||
        m.folder.toLowerCase().includes(q) ||
        m.uuid.toLowerCase().includes(q)
      ) {
        hits.push({ mod: m, side: 'inactive' })
        if (hits.length >= 12) return hits
      }
    }
    return hits
  }, [trimmedQuery, isNxmQuery, activeMods, inactiveMods])

  function runAndClose(fn: () => void) {
    closeCommandPalette()
    setQuery('')
    fn()
  }

  return (
    <CommandDialog
      open={commandPaletteOpen}
      onOpenChange={(open) => {
        if (!open) {
          closeCommandPalette()
          setQuery('')
        }
      }}
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="输入命令、搜索定位任意模组，或直接粘贴 nxm:// 下载链接..."
      />
      <CommandList>
        <CommandEmpty>未找到匹配的命令或模组</CommandEmpty>

        {isNxmQuery && (
          <CommandGroup heading="Nexus Mods 深链直连下载">
            <CommandItem
              value={trimmedQuery}
              onSelect={() =>
                runAndClose(() => emitAppEvent('toolbar:downloadNxmUrl', { url: trimmedQuery }))
              }
            >
              <Download className="text-primary" />
              <span className="truncate font-medium">立即下载并自动导入：{trimmedQuery}</span>
              <Badge variant="primary" className="ml-auto">
                NXM 一键安装
              </Badge>
            </CommandItem>
          </CommandGroup>
        )}

        <CommandGroup heading="加载顺序与部署">
          <CommandItem
            value="导出顺序到游戏 部署到游戏 modsettings"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:exportToGame'))}
          >
            <Upload className="text-primary" />
            <span>导出顺序到游戏 (部署 modsettings.lsx)</span>
            {shortcuts.exportToGame && <CommandShortcut>{shortcuts.exportToGame}</CommandShortcut>}
          </CommandItem>
          <CommandItem
            value="智能一键排序 551 社区规则 拓扑依赖排序"
            onSelect={() =>
              runAndClose(() => {
                const res = smartAutoSortActiveMods()
                addAlert(
                  res.movedCount > 0 ? 'success' : 'info',
                  res.movedCount > 0
                    ? `智能一键排序完成：已优化 ${res.movedCount} 个模组位置`
                    : '当前激活顺序已处于最佳状态',
                )
              })
            }
          >
            <Sparkles className="text-primary" />
            <span>智能一键排序 (551 社区规则 + 拓扑依赖)</span>
          </CommandItem>
          <CommandItem
            value="保存顺序 save load order"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:save'))}
          >
            <Save />
            <span>保存当前加载顺序</span>
            {shortcuts.saveOrder && <CommandShortcut>{shortcuts.saveOrder}</CommandShortcut>}
          </CommandItem>
          <CommandItem
            value="顺序对比 compare diff"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:compareCurrentOrder'))}
          >
            <Layers />
            <span>顺序对比 (当前顺序 vs 已保存顺序)</span>
            {shortcuts.compareCurrentOrder && (
              <CommandShortcut>{shortcuts.compareCurrentOrder}</CommandShortcut>
            )}
          </CommandItem>
          <CommandItem
            value="生成社区排障顺序报告 markdown bbcode json share report"
            onSelect={() => runAndClose(() => openShareReport())}
          >
            <FileSpreadsheet />
            <span>生成社区排障顺序报告 (Markdown / BBCode / JSON)</span>
            {shortcuts.openShareReport && (
              <CommandShortcut>{shortcuts.openShareReport}</CommandShortcut>
            )}
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="模组操作与导入">
          <CommandItem
            value="导入模组 pak zip 7z rar import mod"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:importMod'))}
          >
            <PackagePlus />
            <span>导入模组或压缩包 (.pak / .zip / .7z / .rar)</span>
            {shortcuts.importMod && <CommandShortcut>{shortcuts.importMod}</CommandShortcut>}
          </CommandItem>
          <CommandItem
            value="从存档导入顺序 lsv savegame"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:importFromSave'))}
          >
            <Download />
            <span>从游戏存档 (.lsv) 提取并导入加载顺序</span>
            {shortcuts.importFromSave && (
              <CommandShortcut>{shortcuts.importFromSave}</CommandShortcut>
            )}
          </CommandItem>
          <CommandItem
            value="刷新模组列表 refresh reload"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:refresh'))}
          >
            <RefreshCw />
            <span>刷新本地模组列表</span>
            {shortcuts.refresh && <CommandShortcut>{shortcuts.refresh}</CommandShortcut>}
          </CommandItem>
          <CommandItem
            value="检查模组更新 nexus workshop updates"
            onSelect={() =>
              runAndClose(() => {
                setTab('updates')
                emitAppEvent('updates:check')
              })
            }
          >
            <RefreshCw />
            <span>并发检查全部模组更新 (Nexus Mods / Steam Workshop)</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="诊断、恢复与系统工具">
          <CommandItem
            value="启动游戏 launch bg3 dx11 vulkan"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:launchGame'))}
          >
            <Gamepad2 className="text-success" />
            <span>启动《博德之门 3》游戏</span>
            {shortcuts.launchGame && <CommandShortcut>{shortcuts.launchGame}</CommandShortcut>}
          </CommandItem>
          <CommandItem
            value="模组健康检查 依赖 冲突 ModFixer"
            onSelect={() => runAndClose(() => openModHealth())}
          >
            <ShieldCheck />
            <span>打开模组健康检查与 PAK 文件冲突扫描</span>
          </CommandItem>
          <CommandItem
            value="恢复中心 部署快照 备份回滚"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:openRecoveryCenter'))}
          >
            <RotateCcw />
            <span>打开恢复中心 (回滚部署快照与历史备份)</span>
          </CommandItem>
          <CommandItem
            value="安装更新脚本扩展器 Script Extender BG3SE DWrite.dll"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:installScriptExtender'))}
          >
            <Wrench />
            <span>下载并安装脚本扩展器 (Script Extender)</span>
          </CommandItem>
          <CommandItem
            value="Version64 版本号生成器编解码"
            onSelect={() => runAndClose(() => openVersionGenerator())}
          >
            <Wrench />
            <span>打开 Version64 版本编解码生成器</span>
            {shortcuts.openVersionGenerator && (
              <CommandShortcut>{shortcuts.openVersionGenerator}</CommandShortcut>
            )}
          </CommandItem>
          <CommandItem
            value="打开模组目录文件夹 explorer mods"
            onSelect={() => runAndClose(() => emitAppEvent('toolbar:openModsFolder'))}
          >
            <FolderOpen />
            <span>打开模组文件夹 (Mods)</span>
            {shortcuts.openModsFolder && (
              <CommandShortcut>{shortcuts.openModsFolder}</CommandShortcut>
            )}
          </CommandItem>
          <CommandItem
            value="切换显示PAK文件名开关"
            onSelect={() => runAndClose(() => toggleShowFileNames())}
          >
            <Layers />
            <span>切换显示模组名称 / PAK 文件名</span>
          </CommandItem>
          <CommandItem
            value="偏好设置 系统路径 主题 settings"
            onSelect={() => runAndClose(() => openSettings())}
          >
            <Settings />
            <span>打开偏好设置</span>
            {shortcuts.openSettings && <CommandShortcut>{shortcuts.openSettings}</CommandShortcut>}
          </CommandItem>
          <CommandItem
            value="快捷键设置 keybindings shortcuts"
            onSelect={() => runAndClose(() => openKeybindings())}
          >
            <Keyboard />
            <span>打开快捷键设置</span>
            {shortcuts.openKeybindings && (
              <CommandShortcut>{shortcuts.openKeybindings}</CommandShortcut>
            )}
          </CommandItem>
        </CommandGroup>

        {matchingMods.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`模组快速定位 (${matchingMods.length})`}>
              {matchingMods.map(({ mod, side }) => (
                <CommandItem
                  key={`${side}-${mod.uuid}`}
                  value={`定位模组 ${mod.name} ${mod.author} ${mod.folder} ${mod.uuid}`}
                  onSelect={() =>
                    runAndClose(() =>
                      emitAppEvent('mainModView:jumpToMod', { uuid: mod.uuid, side }),
                    )
                  }
                >
                  <ArrowRight className="text-muted-foreground" />
                  <span className="truncate font-medium">{mod.name}</span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {formatVersion64Human(mod.version)} · {mod.author || '未知'}
                  </span>
                  <Badge
                    variant={side === 'active' ? 'primary' : 'outline'}
                    className="ml-auto"
                  >
                    {side === 'active' ? '已激活模组' : '未激活模组'}
                  </Badge>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  )
}
