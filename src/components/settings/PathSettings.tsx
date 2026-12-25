import { FolderOpen, Sparkles } from 'lucide-react'
import { open } from '@tauri-apps/plugin-dialog'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { settingsApi } from '../../api/tauri-api'
import type { AppSettings } from '../../types'

interface PathFieldDef {
  key: keyof Pick<
    AppSettings,
    | 'gameDataPath'
    | 'gameExecutablePath'
    | 'modsPath'
    | 'profilesPath'
    | 'loadOrderPath'
    | 'documentsFolderPathOverride'
  >
  label: string
  desc: string
  isFile?: boolean
  placeholder: string
}

const PATH_FIELDS: PathFieldDef[] = [
  {
    key: 'gameDataPath',
    label: '游戏 Data 数据目录',
    desc: '《博德之门 3》安装目录下的 Data 文件夹（包含 Gustav.pak / GustavX.pak）',
    placeholder: '例如 C:\\Program Files (x86)\\Steam\\steamapps\\common\\Baldurs Gate 3\\Data',
  },
  {
    key: 'gameExecutablePath',
    label: '游戏主程序可执行文件',
    desc: 'bin 目录下的 bg3.exe 或 bg3_dx11.exe（脚本扩展器 DWrite.dll 亦部署于此目录）',
    isFile: true,
    placeholder: '例如 C:\\Program Files (x86)\\Steam\\steamapps\\common\\Baldurs Gate 3\\bin\\bg3_dx11.exe',
  },
  {
    key: 'modsPath',
    label: '本地模组目录 (Mods)',
    desc: '存放所有第三方 .pak 模组包的 AppData 目录',
    placeholder: "例如 %LOCALAPPDATA%\\Larian Studios\\Baldur's Gate 3\\Mods",
  },
  {
    key: 'profilesPath',
    label: '玩家配置文件目录 (PlayerProfiles)',
    desc: '包含 Public 等子目录及各自 modsettings.lsx 的文件夹',
    placeholder: "例如 %LOCALAPPDATA%\\Larian Studios\\Baldur's Gate 3\\PlayerProfiles",
  },
  {
    key: 'loadOrderPath',
    label: '加载顺序预设存放目录 (Orders)',
    desc: '保存与扫描本地 .json 加载顺序预设方案的文件夹',
    placeholder: '例如 AppData\\Orders',
  },
  {
    key: 'documentsFolderPathOverride',
    label: 'AppData 游戏根目录覆盖 (可选)',
    desc: '仅当使用了自定义符号链接或便携版目录结构时填写，留空使用系统默认路径',
    placeholder: "可选：覆盖默认 Larian Studios\\Baldur's Gate 3 AppData 根目录",
  },
]

export function PathSettings() {
  const { settings, save } = useSettingsStore()
  const { addAlert } = useUIStore()

  async function handlePick(field: PathFieldDef) {
    const selected = field.isFile
      ? await open({
          multiple: false,
          defaultPath: settings[field.key] || undefined,
          filters: [{ name: 'BG3 可执行文件', extensions: ['exe'] }],
        })
      : await open({
          directory: true,
          multiple: false,
          defaultPath: settings[field.key] || undefined,
        })

    if (selected && typeof selected === 'string') {
      await save({ [field.key]: selected })
      addAlert('success', `已更新${field.label}`)
    }
  }

  async function handleAutoDetect() {
    try {
      const detected = await settingsApi.autoDetectPaths(
        settings.documentsFolderPathOverride || undefined,
      )
      const patch: Partial<AppSettings> = {}
      if (detected.gameDataPath) patch.gameDataPath = detected.gameDataPath
      if (detected.gameExecutablePath) patch.gameExecutablePath = detected.gameExecutablePath
      if (detected.modsPath) patch.modsPath = detected.modsPath
      if (detected.profilesPath) patch.profilesPath = detected.profilesPath
      if (!settings.loadOrderPath || settings.loadOrderPath === 'Orders') {
        try {
          patch.loadOrderPath = await settingsApi.getDefaultLoadOrderPath()
        } catch {
          // keep current
        }
      }

      const count = Object.keys(patch).length
      if (count === 0) {
        addAlert('warning', '未能从注册表或默认 AppData 自动定位路径，请手动浏览或粘贴路径')
        return
      }
      await save(patch)
      addAlert(
        'success',
        `已自动检测并填充 ${count} 项路径${detected.steamPath ? ` (Steam: ${detected.steamPath})` : ''}`,
      )
    } catch (err) {
      addAlert('error', `自动检测路径失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>核心目录与可执行文件路径</CardTitle>
          <CardDescription>支持直接键盘输入/粘贴路径，或点击右侧文件夹按钮浏览定位</CardDescription>
        </div>
        <Button size="sm" variant="primary" onClick={() => void handleAutoDetect()}>
          <Sparkles className="size-3.5" /> 自动检测 Steam / GOG 与 AppData 路径
        </Button>
      </CardHeader>
      <CardContent className="space-y-3.5">
        {PATH_FIELDS.map((field) => (
          <div key={field.key} className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">{field.label}</span>
              {settings[field.key] && (
                <Button
                  variant="link"
                  size="xs"
                  className="h-auto p-0 text-[11px]"
                  onClick={() => {
                    const target = field.isFile
                      ? settings[field.key].replace(/[\\/][^\\/]+$/, '')
                      : settings[field.key]
                    if (target) {
                      void settingsApi
                        .openFolder(target)
                        .catch(() => addAlert('warning', '该路径暂不存在或无法打开'))
                    }
                  }}
                >
                  打开所在目录
                </Button>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">{field.desc}</p>
            <div className="flex items-center gap-2">
              <Input
                value={settings[field.key]}
                onChange={(e) => void save({ [field.key]: e.target.value })}
                placeholder={field.placeholder}
                className="font-mono text-[11px]"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handlePick(field)}
                title={`浏览选择${field.label}`}
              >
                <FolderOpen className="size-3.5" /> 浏览
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
