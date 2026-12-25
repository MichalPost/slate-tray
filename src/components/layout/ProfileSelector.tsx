import { useCallback, useEffect, useState } from 'react'
import {
  Check,
  ChevronDown,
  Copy,
  Edit3,
  FolderOpen,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { profileApi, settingsApi } from '../../api/tauri-api'
import { useSettingsStore } from '../../stores/settingsStore'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { pickPreferredProfile, syncProfileModSettings } from '../../lib/modSettingsOrder'
import { validateProfileName } from '../../lib/profileManagement'
import { emitAppEvent } from '../../lib/appEvents'

function canRenameProfile(name: string) {
  return name.trim().toLowerCase() !== 'public'
}

function canDeleteProfile(name: string, totalCount: number) {
  return totalCount > 1 && name.trim().toLowerCase() !== 'public'
}

type ProfileDialogMode = 'create' | 'copy' | 'rename' | null

export function ProfileSelector() {
  const { settings, currentProfile, currentProfilePath, setProfile } = useSettingsStore()
  const { allMods, applyLoadOrder, hasUnsavedOrderChanges: isOrderDirty } = useModStore()
  const { addAlert, requestConfirm } = useUIStore()

  const [open, setOpen] = useState(false)
  const [profiles, setProfiles] = useState<[string, string][]>([])
  const [busy, setBusy] = useState(false)
  const [dialogMode, setDialogMode] = useState<ProfileDialogMode>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [nameError, setNameError] = useState('')

  const refreshProfiles = useCallback(async () => {
    if (!settings.profilesPath) {
      setProfiles([])
      return
    }
    try {
      const list = await profileApi.getProfiles(settings.profilesPath)
      setProfiles(list)
      if (!currentProfile && list.length > 0) {
        const preferred = pickPreferredProfile(list, settings)
        if (preferred) {
          await setProfile(preferred[0], preferred[1])
        }
      }
    } catch (err) {
      addAlert('warning', `读取配置文件目录失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }, [settings, currentProfile, setProfile, addAlert])

  useEffect(() => {
    void refreshProfiles()
  }, [refreshProfiles])

  async function handleSelectProfile(name: string, modSettingsPath: string) {
    if (name === currentProfile && modSettingsPath === currentProfilePath) {
      setOpen(false)
      return
    }

    if (isOrderDirty) {
      const choice = await requestConfirm({
        title: '当前顺序存在未保存更改',
        message: `切换到配置文件「${name}」前，是否先将当前激活顺序部署到原配置文件「${currentProfile || 'Public'}」？`,
        confirmText: '先部署并切换',
        alternateText: '直接切换 (放弃未保存更改)',
        cancelText: '取消',
      })
      if (choice === 'cancel') return
      if (choice === 'confirm') {
        emitAppEvent('toolbar:writeCurrentOrderToProfile')
      }
    }

    setBusy(true)
    try {
      const result = await syncProfileModSettings({
        profileName: name,
        profilePath: modSettingsPath,
        profilesPath: settings.profilesPath,
        mods: allMods,
        parseModSettings: profileApi.parseModSettings,
        writeModSettings: profileApi.writeModSettings,
        applyLoadOrder,
        setProfile,
      })
      setOpen(false)
      addAlert(
        'success',
        result.didWriteBack
          ? `已切换至配置文件「${name}」并自动修复 ${result.plan.repairedCount} 项元数据`
          : `已切换至配置文件「${name}」`,
      )
    } catch (err) {
      addAlert('error', `切换配置文件失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }

  function openDialog(mode: ProfileDialogMode) {
    setOpen(false)
    setDialogMode(mode)
    setNameError('')
    if (mode === 'copy') setNameDraft(`${currentProfile || 'Public'}_副本`)
    else if (mode === 'rename') setNameDraft(currentProfile || '')
    else setNameDraft('')
  }

  async function handleDialogSubmit() {
    if (!dialogMode || !settings.profilesPath) return
    const existingNames = profiles.map(([n]) => n)
    const { normalizedName: cleanName, error: validationError } = validateProfileName(nameDraft, {
      mode: dialogMode,
      existingNames,
      currentName: dialogMode === 'rename' ? currentProfile : undefined,
    })
    if (validationError) {
      setNameError(validationError)
      return
    }

    setBusy(true)
    try {
      const res =
        dialogMode === 'create'
          ? await profileApi.createProfile(settings.profilesPath, cleanName)
          : dialogMode === 'copy'
            ? await profileApi.copyProfile(
                settings.profilesPath,
                currentProfile || 'Public',
                cleanName,
              )
            : await profileApi.renameProfile(settings.profilesPath, currentProfile, cleanName)

      setDialogMode(null)
      await refreshProfiles()
      await handleSelectProfile(res.name, res.modSettingsPath)
    } catch (err) {
      setNameError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteCurrentProfile() {
    if (!currentProfile || !canDeleteProfile(currentProfile, profiles.length)) return
    setOpen(false)
    const choice = await requestConfirm({
      title: '删除配置文件',
      message: `确定要永久删除配置文件「${currentProfile}」及其 modsettings.lsx 吗？此操作不可撤销。`,
      confirmText: '确认删除',
      cancelText: '取消',
      danger: true,
    })
    if (choice !== 'confirm') return

    setBusy(true)
    try {
      await profileApi.deleteProfile(settings.profilesPath, currentProfile)
      const nextList = await profileApi.getProfiles(settings.profilesPath)
      setProfiles(nextList)
      const fallback = nextList[0]
      if (fallback) {
        await handleSelectProfile(fallback[0], fallback[1])
      }
      addAlert('success', `已删除配置文件「${currentProfile}」`)
    } catch (err) {
      addAlert('error', `删除配置文件失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }

  const allowRename = Boolean(currentProfile && canRenameProfile(currentProfile))
  const allowDelete = Boolean(
    currentProfile && canDeleteProfile(currentProfile, profiles.length),
  )

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={!settings.profilesPath || busy}
            className="h-7 max-w-[13rem] justify-between gap-1.5 px-2.5"
            title="切换或管理游戏玩家配置文件 (PlayerProfiles)"
          >
            <span className="flex items-center gap-1.5 truncate">
              <UserCheck className="size-3.5 text-primary" />
              <span className="text-[11px] text-muted-foreground">配置文件:</span>
              <span className="truncate font-semibold text-foreground">
                {currentProfile || 'Public'}
              </span>
            </span>
            <ChevronDown className="size-3 text-muted-foreground" />
          </Button>
        </PopoverTrigger>

        <PopoverContent align="start" className="w-72 p-2 space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-foreground">玩家配置文件</span>
            <Badge variant="outline" className="tabular-nums">
              {profiles.length} 个
            </Badge>
          </div>

          <ScrollArea className="max-h-52">
            <div className="space-y-0.5 pr-1">
              {profiles.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  未检测到配置文件，请检查路径设置
                </div>
              ) : (
                profiles.map(([name, path]) => {
                  const active = name === currentProfile
                  return (
                    <Button
                      key={name}
                      variant={active ? 'secondary' : 'ghost'}
                      size="sm"
                      className="w-full justify-between px-2.5 font-normal"
                      onClick={() => void handleSelectProfile(name, path)}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="truncate font-medium text-foreground">{name}</span>
                        {name.toLowerCase() === 'public' && (
                          <Badge variant="primary" className="px-1.5 py-0 text-[10px]">
                            默认
                          </Badge>
                        )}
                      </span>
                      {active && <Check className="size-3.5 text-primary" />}
                    </Button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <Separator />

          <div className="grid grid-cols-2 gap-1">
            <Button variant="ghost" size="xs" className="justify-start" onClick={() => openDialog('create')}>
              <Plus className="size-3" /> 新建配置文件
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="justify-start"
              disabled={!currentProfile}
              onClick={() => openDialog('copy')}
            >
              <Copy className="size-3" /> 复制当前配置
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="justify-start"
              disabled={!allowRename}
              onClick={() => openDialog('rename')}
            >
              <Edit3 className="size-3" /> 重命名配置
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="justify-start text-destructive hover:text-destructive"
              disabled={!allowDelete}
              onClick={() => void handleDeleteCurrentProfile()}
            >
              <Trash2 className="size-3" /> 删除当前配置
            </Button>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-1">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                if (settings.profilesPath) {
                  void settingsApi.openFolder(settings.profilesPath).catch(() => {})
                }
              }}
            >
              <FolderOpen className="size-3" /> 打开配置目录
            </Button>
            <Button variant="ghost" size="xs" onClick={() => void refreshProfiles()}>
              <RefreshCw className="size-3" /> 刷新
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      <Dialog open={dialogMode !== null} onOpenChange={(o) => !o && setDialogMode(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {dialogMode === 'create'
                ? '新建玩家配置文件'
                : dialogMode === 'copy'
                  ? `复制配置文件「${currentProfile}」`
                  : `重命名配置文件「${currentProfile}」`}
            </DialogTitle>
            <DialogDescription>
              每个配置文件在 PlayerProfiles 目录下拥有独立的 modsettings.lsx 与存档隔离空间
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">

          <Input
            autoFocus
            label="配置文件名称"
            value={nameDraft}
            error={nameError}
            placeholder="例如：四人荣誉联机 / 邪念二周目"
            onChange={(e) => {
              setNameDraft(e.target.value)
              if (nameError) setNameError('')
            }}
            onKeyDown={(e) => e.key === 'Enter' && void handleDialogSubmit()}
          />

          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogMode(null)}>
              取消
            </Button>
            <Button variant="primary" loading={busy} onClick={() => void handleDialogSubmit()}>
              确认
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
