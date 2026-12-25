import { useMemo, useState, useEffect, useRef } from 'react'
import { ChevronDown, User, FolderOpen, Copy, Plus, Files, Pencil, Trash2 } from 'lucide-react'
import { createPortal } from 'react-dom'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { profileApi, settingsApi } from '../../api/tauri-api'
import { Button } from '../common/Button'
import { Input } from '../common/Input'
import { Modal } from '../common/Modal'
import { useSettingsStore } from '../../stores/settingsStore'
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { syncProfileModSettings } from '../../lib/modSettingsOrder'
import {
  buildSuggestedProfileName,
  type ProfileDialogMode,
  validateProfileName,
} from '../../lib/profileManagement'

type ProfileActionState = {
  mode: ProfileDialogMode
  sourceName?: string
  sourcePath?: string
  input: string
} | null

type DeleteProfileState = {
  name: string
  path: string
} | null

export function ProfileSelector() {
  const [profiles, setProfiles] = useState<[string, string][]>([])
  const [open, setOpen] = useState(false)
  const [actionState, setActionState] = useState<ProfileActionState>(null)
  const [deleteState, setDeleteState] = useState<DeleteProfileState>(null)
  const [submitting, setSubmitting] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 })
  const { settings, currentProfile, currentProfilePath, setProfile } = useSettingsStore()
  const {
    applyLoadOrder,
    allMods,
    saveToModSettings,
    hasUnsavedOrderChanges,
    currentOrderReferenceName,
    markCurrentOrderSaved,
    captureOrderSnapshot,
  } = useModStore()
  const { addAlert, addLog, requestConfirm } = useUIStore()
  const existingNames = useMemo(() => profiles.map(([name]) => name), [profiles])

  const nameValidation = actionState
    ? validateProfileName(actionState.input, {
        mode: actionState.mode,
        currentName: actionState.sourceName,
        existingNames,
      })
    : null

  async function refreshProfiles(preferredPath?: string) {
    if (!settings.profilesPath) {
      setProfiles([])
      return []
    }

    const nextProfiles = await profileApi.getProfiles(settings.profilesPath)
    setProfiles(nextProfiles)

    if (!preferredPath) return nextProfiles

    const preferred = nextProfiles.find(([, path]) => path === preferredPath)
    return preferred
      ? [preferred, ...nextProfiles.filter(([, path]) => path !== preferredPath)]
      : nextProfiles
  }

  useEffect(() => {
    if (settings.profilesPath) {
      void refreshProfiles().catch(() => {})
    }
  }, [settings.profilesPath])

  useEffect(() => {
    if (open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setDropdownPos({
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 208), // min-w-52 = 208px
      })
    }
  }, [open])

  async function handleSelectProfile(name: string, modSettingsPath: string) {
    const canProceed = await confirmProceedWithUnsavedOrderChanges(name)
    if (!canProceed) return

    captureOrderSnapshot(
      `切换到 Profile“${name}”前`,
      currentProfile || currentOrderReferenceName || '当前顺序',
    )
    setOpen(false)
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

      if (result.didWriteBack) {
        addAlert('warning', `已修复 ${result.plan.repairedCount} 个配置文件条目`, 10000)
      }

      markCurrentOrderSaved(name)

      if (result.plan.hasEntries) {
        addAlert(
          'success',
          `已加载配置文件：${name}（${result.loadOrder.order.length} 个激活模组）`,
        )
      } else {
        addAlert('info', `已切换到配置文件：${name}`)
      }
    } catch {
      addAlert('info', `已切换到配置文件：${name}`)
    }
  }

  async function persistCurrentOrderToProfile(modSettingsPath: string) {
    try {
      await saveToModSettings(modSettingsPath)
      return true
    } catch (error) {
      addLog('warning', '当前顺序写入新 Profile 失败，已创建空白配置', String(error))
      await profileApi.writeModSettings(modSettingsPath, settings.profilesPath, [])
      return false
    }
  }

  async function confirmProceedWithUnsavedOrderChanges(targetLabel: string) {
    if (!hasUnsavedOrderChanges) return true
    if (!currentProfilePath) {
      const choice = await requestConfirm({
        title: '当前顺序尚未保存',
        message: `切换到 Profile“${targetLabel}”前，当前顺序有未保存改动。继续会丢失这些改动。`,
        confirmText: '继续切换',
        cancelText: '取消',
        danger: true,
      })
      return choice === 'confirm'
    }

    const choice = await requestConfirm({
      title: '当前顺序尚未保存',
      message: `切换到 Profile“${targetLabel}”前，当前顺序“${currentOrderReferenceName}”有未保存改动。是否先回写当前 Profile？`,
      confirmText: '保存并继续',
      alternateText: '不保存继续',
      cancelText: '取消',
    })

    if (choice === 'cancel') return false
    if (choice === 'alternate') return true

    try {
      await saveToModSettings(currentProfilePath)
      markCurrentOrderSaved(currentProfile || currentOrderReferenceName)
      addAlert('success', `已保存当前 Profile：${currentProfile || '当前配置文件'}`)
      return true
    } catch (error) {
      addAlert('error', `保存当前 Profile 失败：${String(error)}`)
      return false
    }
  }

  function openCreateProfileModal() {
    setOpen(false)
    setActionState({
      mode: 'create',
      input: '',
    })
  }

  function openCopyProfileModal(sourceName: string, sourcePath: string) {
    setOpen(false)
    setActionState({
      mode: 'copy',
      sourceName,
      sourcePath,
      input: buildSuggestedProfileName(sourceName, existingNames),
    })
  }

  function openRenameProfileModal(sourceName: string, sourcePath: string) {
    setOpen(false)
    setActionState({
      mode: 'rename',
      sourceName,
      sourcePath,
      input: sourceName,
    })
  }

  function openDeleteProfileModal(name: string, path: string) {
    setOpen(false)
    setDeleteState({ name, path })
  }

  async function handleCreateProfile(profileName: string) {
    if (!settings.profilesPath) {
      addAlert('warning', '请先在设置中配置 Profiles 目录')
      return
    }

    addLog('info', '开始创建 Profile', profileName)

    try {
      const created = await profileApi.createProfile(settings.profilesPath, profileName)
      const copiedCurrentOrder = await persistCurrentOrderToProfile(created.modSettingsPath)
      await refreshProfiles(created.modSettingsPath)
      await handleSelectProfile(created.name, created.modSettingsPath)
      addAlert(
        'success',
        copiedCurrentOrder
          ? `已创建并切换到 Profile：${created.name}`
          : `已创建空白 Profile：${created.name}`,
      )
    } catch (error) {
      addAlert('error', `创建 Profile 失败：${String(error)}`)
    }
  }

  async function handleCopyProfile(sourceName: string, targetName: string) {
    if (!settings.profilesPath) {
      addAlert('warning', '请先在设置中配置 Profiles 目录')
      return
    }

    addLog('info', '开始复制 Profile', `${sourceName} -> ${targetName}`)

    try {
      const copied = await profileApi.copyProfile(settings.profilesPath, sourceName, targetName)
      await refreshProfiles(copied.modSettingsPath)
      await handleSelectProfile(copied.name, copied.modSettingsPath)
      addAlert('success', `已复制 Profile：${sourceName} -> ${copied.name}`)
    } catch (error) {
      addAlert('error', `复制 Profile 失败：${String(error)}`)
    }
  }

  async function handleRenameProfile(sourceName: string, targetName: string) {
    if (!settings.profilesPath) {
      addAlert('warning', '请先在设置中配置 Profiles 目录')
      return
    }

    addLog('info', '开始重命名 Profile', `${sourceName} -> ${targetName}`)

    try {
      const renamed = await profileApi.renameProfile(settings.profilesPath, sourceName, targetName)
      await refreshProfiles(renamed.modSettingsPath)
      if (currentProfile === sourceName) {
        await handleSelectProfile(renamed.name, renamed.modSettingsPath)
      }
      addAlert('success', `已重命名 Profile：${sourceName} -> ${renamed.name}`)
    } catch (error) {
      addAlert('error', `重命名 Profile 失败：${String(error)}`)
    }
  }

  async function handleDeleteProfile(name: string, path: string) {
    if (!settings.profilesPath) {
      addAlert('warning', '请先在设置中配置 Profiles 目录')
      return
    }

    addLog('warning', '开始删除 Profile', name)

    try {
      await profileApi.deleteProfile(settings.profilesPath, name)
      const nextProfiles = await refreshProfiles()
      addAlert('success', `已删除 Profile：${name}`)

      if (currentProfile === name) {
        const fallback =
          nextProfiles.find(([profileName]) => profileName === 'Public') ?? nextProfiles[0]
        if (fallback) {
          await handleSelectProfile(fallback[0], fallback[1])
        } else {
          await setProfile('', '')
        }
      }
    } catch (error) {
      addAlert('error', `删除 Profile 失败：${String(error)}`)
      if (currentProfile === name) {
        await setProfile(name, path)
      }
    }
  }

  async function submitProfileAction() {
    if (!actionState || !nameValidation || nameValidation.error) {
      return
    }

    setSubmitting(true)
    try {
      if (actionState.mode === 'create') {
        await handleCreateProfile(nameValidation.normalizedName)
      } else if (actionState.mode === 'copy' && actionState.sourceName) {
        await handleCopyProfile(actionState.sourceName, nameValidation.normalizedName)
      } else if (actionState.mode === 'rename' && actionState.sourceName) {
        await handleRenameProfile(actionState.sourceName, nameValidation.normalizedName)
      }
      setActionState(null)
    } finally {
      setSubmitting(false)
    }
  }

  async function confirmDeleteProfile() {
    if (!deleteState) return
    setSubmitting(true)
    try {
      await handleDeleteProfile(deleteState.name, deleteState.path)
      setDeleteState(null)
    } finally {
      setSubmitting(false)
    }
  }

  const dropdown =
    open &&
    createPortal(
      <>
        <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
        <div
          className="fixed bg-surface border border-border rounded shadow-xl z-[70]"
          style={{
            top: `${dropdownPos.top}px`,
            left: `${dropdownPos.left}px`,
            minWidth: `${dropdownPos.width}px`,
          }}
        >
          <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-2 py-2">
            <span className="text-[11px] text-text-faint">Profile</span>
            <button
              type="button"
              onClick={openCreateProfileModal}
              className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <Plus size={11} />
              新建
            </button>
          </div>
          {profiles.length === 0 ? (
            <div className="px-3 py-2 text-xs text-text-faint">未找到配置文件</div>
          ) : (
            profiles.map(([name, path]) => (
              <div key={path} className="group flex items-center">
                <button
                  className={`flex-1 text-left px-3 py-2 text-xs transition-colors ${
                    currentProfile === name
                      ? 'text-accent bg-surface-2'
                      : 'text-text hover:bg-surface-2'
                  }`}
                  onClick={() => handleSelectProfile(name, path)}
                >
                  {name}
                </button>
                <div className="flex items-center gap-0.5 pr-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    title="复制 Profile"
                    onClick={(e) => {
                      e.stopPropagation()
                      openCopyProfileModal(name, path)
                    }}
                    className="p-1 text-text-faint hover:text-text rounded"
                  >
                    <Files size={11} />
                  </button>
                  <button
                    title="重命名 Profile"
                    onClick={(e) => {
                      e.stopPropagation()
                      openRenameProfileModal(name, path)
                    }}
                    className="p-1 text-text-faint hover:text-text rounded"
                  >
                    <Pencil size={11} />
                  </button>
                  <button
                    title="在文件夹中显示"
                    onClick={(e) => {
                      e.stopPropagation()
                      settingsApi.openFolder(path.replace(/[\\/][^\\/]+$/, ''))
                    }}
                    className="p-1 text-text-faint hover:text-text rounded"
                  >
                    <FolderOpen size={11} />
                  </button>
                  <button
                    title="复制路径"
                    onClick={(e) => {
                      e.stopPropagation()
                      writeText(path).catch(() => {})
                    }}
                    className="p-1 text-text-faint hover:text-text rounded"
                  >
                    <Copy size={11} />
                  </button>
                  <button
                    title="删除 Profile"
                    onClick={(e) => {
                      e.stopPropagation()
                      openDeleteProfileModal(name, path)
                    }}
                    className="p-1 text-text-faint hover:text-danger rounded"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </>,
      document.body,
    )

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-surface-2 hover:bg-border border border-border rounded text-xs text-text transition-colors min-w-28 max-w-44"
      >
        <User size={12} className="shrink-0 text-text-faint" />
        <span className="flex-1 truncate text-left">{currentProfile || '选择配置文件'}</span>
        <ChevronDown size={12} className="shrink-0" />
      </button>
      {dropdown}
      <Modal
        title={
          actionState?.mode === 'create'
            ? '新建 Profile'
            : actionState?.mode === 'copy'
              ? '复制 Profile'
              : '重命名 Profile'
        }
        open={!!actionState}
        onClose={() => !submitting && setActionState(null)}
        width="max-w-md"
      >
        {actionState && (
          <div className="space-y-4">
            {actionState.sourceName && (
              <div className="space-y-1 rounded border border-border-subtle bg-bg-subtle/70 px-3 py-2 text-xs text-text-faint">
                <div>
                  {actionState.mode === 'copy' ? '来源' : '当前名称'}：
                  <span className="text-text">{actionState.sourceName}</span>
                </div>
                {actionState.sourcePath && (
                  <div className="font-mono break-all text-[11px] text-text-faint">
                    {actionState.sourcePath.replace(/[\\/][^\\/]+$/, '')}
                  </div>
                )}
              </div>
            )}
            <Input
              autoFocus
              label="Profile 名称"
              value={actionState.input}
              onChange={(event) =>
                setActionState({
                  ...actionState,
                  input: event.target.value,
                })
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void submitProfileAction()
                }
              }}
              error={nameValidation?.error}
              placeholder={actionState.mode === 'create' ? '例如：Tactician' : ''}
            />
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setActionState(null)}
                disabled={submitting}
              >
                取消
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => void submitProfileAction()}
                disabled={submitting || !!nameValidation?.error}
              >
                {actionState.mode === 'create'
                  ? '创建'
                  : actionState.mode === 'copy'
                    ? '复制'
                    : '重命名'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        title="删除 Profile"
        open={!!deleteState}
        onClose={() => !submitting && setDeleteState(null)}
        width="max-w-md"
      >
        {deleteState && (
          <div className="space-y-4 text-sm text-text">
            <p>
              确定删除 Profile <span className="font-medium">{deleteState.name}</span> 吗？
            </p>
            <p className="text-text-faint">
              这会删除该 Profile 目录及其中的 `modsettings.lsx`、备份和相关文件，此操作不可撤销。
            </p>
            <div className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger break-all">
              {deleteState.path.replace(/[\\/][^\\/]+$/, '')}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDeleteState(null)}
                disabled={submitting}
              >
                取消
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => void confirmDeleteProfile()}
                disabled={submitting}
              >
                删除
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
