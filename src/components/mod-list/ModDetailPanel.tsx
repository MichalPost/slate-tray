import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  FolderOpen,
  Layers,
  Plus,
  Sparkles,
  StickyNote,
  Tag,
  X,
} from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ModData } from '../../types'
import { useUIStore } from '../../stores/uiStore'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { settingsApi } from '../../api/tauri-api'
import { formatVersion64Human } from '../../lib/version64'
import { findIgnoredBuiltinMod, isIgnoredDependency } from '../../config/ignoredMods'
import { classifyModCategoryTier, TIER_LABELS } from '../../lib/autoSortEngine'

interface Props {
  mod: ModData | null
}

export function ModDetailPanel({ mod }: Props) {
  const { addAlert, selectActiveMod, selectInactiveMod } = useUIStore()
  const { activeMods, inactiveMods, activateMod, toggleAllowOverrideInLoadOrder } = useModStore()
  const { settings, updateModUserMeta } = useSettingsStore()

  const metaKey = mod ? mod.uuid.trim().toLowerCase() : ''
  const userMeta = metaKey ? settings.modUserMeta?.[metaKey] : undefined
  const [noteDraft, setNoteDraft] = useState('')
  const [tagDraft, setTagDraft] = useState('')

  useEffect(() => {
    setNoteDraft(userMeta?.note ?? '')
    setTagDraft('')
  }, [metaKey, userMeta?.note])

  const allModMap = useMemo(() => {
    const map = new Map<string, { mod: ModData; active: boolean }>()
    for (const m of activeMods) map.set(m.uuid.trim().toLowerCase(), { mod: m, active: true })
    for (const m of inactiveMods) map.set(m.uuid.trim().toLowerCase(), { mod: m, active: false })
    return map
  }, [activeMods, inactiveMods])

  if (!mod) {
    return (
      <div className="flex h-full min-h-20 items-center justify-center rounded-xl border border-border/75 bg-card/70 px-4 text-xs text-muted-foreground">
        在上方列表中单击任意模组，即可检视其完整元数据、前置依赖链、来源链接并编辑个人备注与标签
      </div>
    )
  }

  const overrideSource =
    settings.modSourceOverrides[mod.uuid] ??
    settings.modSourceOverrides[mod.uuid.trim().toLowerCase()]
  const nexusId = overrideSource?.nexusModId ?? mod.nexusModId
  const workshopId = overrideSource?.workshopId ?? mod.workshopId
  const humanVersion = formatVersion64Human(mod.version)
  const categoryTier = classifyModCategoryTier(mod)
  const customTags = userMeta?.customTags ?? []

  async function copy(text: string, label: string) {
    try {
      await writeText(text)
      addAlert('success', `已复制${label}`)
    } catch {
      addAlert('warning', `复制${label}失败`)
    }
  }

  function handleSaveNote() {
    if (!mod) return
    const trimmed = noteDraft.trim()
    if (trimmed === (userMeta?.note ?? '')) return
    void updateModUserMeta(mod.uuid, { note: trimmed })
    addAlert('success', trimmed ? '已保存模组个人备注' : '已清空模组个人备注', 2500)
  }

  function handleAddTag() {
    if (!mod) return
    const nextTag = tagDraft.trim()
    if (!nextTag) return
    if (customTags.includes(nextTag)) {
      setTagDraft('')
      return
    }
    void updateModUserMeta(mod.uuid, { customTags: [...customTags, nextTag] })
    setTagDraft('')
  }

  function handleRemoveTag(tagToRemove: string) {
    if (!mod) return
    void updateModUserMeta(mod.uuid, {
      customTags: customTags.filter((t) => t !== tagToRemove),
    })
  }

  const sep = settings.modsPath.includes('/') && !settings.modsPath.includes('\\') ? '/' : '\\'
  const resolvedFilePath =
    mod.filePath ||
    (settings.modsPath && mod.fileName
      ? `${settings.modsPath.replace(/[\\/]+$/, '')}${sep}${mod.fileName}`
      : '')

  return (
    <div className="h-full overflow-y-auto rounded-xl border border-border/85 bg-card/95 p-3 shadow-xs space-y-2.5 text-xs">
      {/* 头部摘要 + 快捷操作组 */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold tracking-tight text-foreground truncate">
              {mod.name}
            </h3>
            <Badge variant="primary">{humanVersion}</Badge>
            <Badge variant="outline">{TIER_LABELS[categoryTier]}</Badge>
            {mod.osirisModStatus === 'SCRIPTS' && <Badge variant="info">需要脚本扩展器</Badge>}
            {mod.osirisModStatus === 'MODFIXER' && (
              <Badge variant="warning">含旧版 ModFixer</Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span>作者：{mod.author || '未知'}</span>
            <span>目录：{mod.folder || '—'}</span>
            {mod.fileName && <span className="font-mono">文件：{mod.fileName}</span>}
            {mod.lastUpdated && <span>修改日期：{mod.lastUpdated}</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {mod.modType !== 'File Override' && (
            <Button
              size="xs"
              variant="outline"
              onClick={() => toggleAllowOverrideInLoadOrder(mod.uuid)}
              title="切换此模组是否作为覆盖模组锁定或参与常规加载顺序"
            >
              <Layers className="size-3" />
              {mod.isForceLoaded ? '允许进入加载顺序' : '设为覆盖模组'}
            </Button>
          )}
          {nexusId && (
            <Button
              size="xs"
              variant="outline"
              onClick={() =>
                void settingsApi
                  .openUrl(`https://www.nexusmods.com/baldursgate3/mods/${nexusId}`)
                  .catch(() => {})
              }
            >
              <ExternalLink className="size-3" /> Nexus #{nexusId}
            </Button>
          )}
          {workshopId && (
            <Button
              size="xs"
              variant="outline"
              onClick={() =>
                void settingsApi
                  .openUrl(`https://steamcommunity.com/sharedfiles/filedetails/?id=${workshopId}`)
                  .catch(() => {})
              }
            >
              <ExternalLink className="size-3" /> Workshop
            </Button>
          )}
          {resolvedFilePath && (
            <Button
              size="xs"
              variant="outline"
              onClick={() =>
                void settingsApi
                  .revealFile(resolvedFilePath)
                  .catch(() => addAlert('warning', '定位文件失败'))
              }
            >
              <FolderOpen className="size-3" /> 定位文件
            </Button>
          )}
          <Button size="xs" variant="outline" onClick={() => void copy(mod.uuid, 'UUID')}>
            <Copy className="size-3" /> UUID
          </Button>
          <Button
            size="xs"
            variant="ghost"
            onClick={() =>
              void copy(
                `${mod.name} (${humanVersion}) | UUID: ${mod.uuid} | Folder: ${mod.folder} | File: ${mod.fileName}`,
                '模组摘要',
              )
            }
          >
            <Copy className="size-3" /> 摘要
          </Button>
        </div>
      </div>

      {/* 描述 + 依赖链 + 个人备注/自定义标签 三栏响应式检视面板 */}
      <div className="grid gap-2.5 lg:grid-cols-3">
        {/* 左栏：描述与原始标识 */}
        <div className="rounded-lg border border-border/75 bg-muted/25 p-2.5 space-y-1.5">
          <div className="text-[11px] font-semibold text-foreground">模组简介与标识</div>
          <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-3">
            {mod.description || '作者未在 meta.lsx 中提供详细文字简介。'}
          </p>
          <div className="pt-1 font-mono text-[10px] text-muted-foreground/85 break-all">
            UUID: {mod.uuid}
            {mod.version && mod.version !== humanVersion ? ` · V64: ${mod.version}` : ''}
          </div>
        </div>

        {/* 中栏：交互式前置依赖链 */}
        <div className="rounded-lg border border-border/75 bg-muted/25 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-foreground">
              前置依赖链 ({mod.dependencies?.length ?? 0})
            </span>
            {(mod.dependencies?.length ?? 0) > 0 && (
              <Button
                variant="link"
                size="xs"
                className="h-auto p-0 text-[10px]"
                onClick={() => void copy(mod.dependencies.join('\n'), '前置依赖 UUID')}
              >
                复制全部
              </Button>
            )}
          </div>

          {!mod.dependencies || mod.dependencies.length === 0 ? (
            <div className="flex items-center gap-1.5 pt-1 text-[11px] text-muted-foreground">
              <CheckCircle2 className="size-3.5 text-success" /> 独立模组，无额外第三方前置依赖
            </div>
          ) : (
            <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
              {mod.dependencies.map((depUuid) => {
                const depKey = depUuid.trim().toLowerCase()
                const builtin = findIgnoredBuiltinMod(depUuid)
                const ignored = isIgnoredDependency(depUuid)
                const installed = allModMap.get(depKey)

                if (builtin || ignored) {
                  return (
                    <Badge key={depUuid} variant="default" title={`官方基础模块: ${depUuid}`}>
                      {builtin?.name ?? '官方基础依赖'}
                    </Badge>
                  )
                }

                if (installed) {
                  return installed.active ? (
                    <Button
                      key={depUuid}
                      variant="outline"
                      size="xs"
                      onClick={() => selectActiveMod(installed.mod.uuid)}
                      title="点击在已激活模组列表中定位此前置依赖"
                      className="h-6 border-success/40 bg-success/12 px-2 text-[11px] text-success hover:bg-success/20 hover:text-success"
                    >
                      <CheckCircle2 className="size-3" /> {installed.mod.name}
                    </Button>
                  ) : (
                    <Button
                      key={depUuid}
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        activateMod(installed.mod.uuid)
                        selectInactiveMod(null)
                        addAlert('success', `已一键激活前置依赖「${installed.mod.name}」`)
                      }}
                      title="此依赖已安装但尚未激活，点击立即激活"
                      className="h-6 border-warning/45 bg-warning/14 px-2 text-[11px] text-warning hover:bg-warning/25 hover:text-warning"
                    >
                      <Sparkles className="size-3" /> {installed.mod.name} (点击激活)
                    </Button>
                  )
                }

                return (
                  <Badge key={depUuid} variant="error" title={`缺失外部依赖 UUID: ${depUuid}`}>
                    缺失: {depUuid.slice(0, 8)}...
                  </Badge>
                )
              })}
            </div>
          )}
        </div>

        {/* 右栏：个人备注与自定义分类标签 */}
        <div className="rounded-lg border border-border/75 bg-muted/25 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-foreground">
              <StickyNote className="size-3 text-primary" /> 个人备注与自定义标签
            </span>
          </div>
          <Input
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onBlur={handleSaveNote}
            onKeyDown={(e) => e.key === 'Enter' && handleSaveNote()}
            placeholder="添加个人排错备注（如：联机必装 / 与某美化冲突）..."
            className="h-7 text-[11px]"
          />
          <div className="flex flex-wrap items-center gap-1">
            {customTags.map((t) => (
              <Badge key={t} variant="primary" className="gap-1 pr-0.5">
                <Tag className="size-2.5" />
                <span>{t}</span>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => handleRemoveTag(t)}
                  aria-label={`移除标签 ${t}`}
                  className="size-4 rounded-xs p-0 text-primary hover:bg-primary/20"
                >
                  <X className="size-2.5" />
                </Button>
              </Badge>
            ))}
            {(mod.tags ?? []).slice(0, 3).map((t) => (
              <Badge key={`native-${t}`} variant="outline">
                {t}
              </Badge>
            ))}
            <div className="inline-flex items-center gap-1">
              <Input
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                placeholder="+新标签"
                className="h-6 w-20 px-2 text-[10px]"
              />
              {tagDraft.trim() && (
                <Button
                  variant="primary"
                  size="icon-xs"
                  onClick={handleAddTag}
                  title="添加标签"
                >
                  <Plus className="size-3" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
