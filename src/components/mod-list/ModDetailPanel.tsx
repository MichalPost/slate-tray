import { ExternalLink, Tags, AlertTriangle, FolderOpen, Copy, Link2 } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Badge, Button } from '../common'
import { settingsApi } from '../../api/tauri-api'
import { useUIStore } from '../../stores/uiStore'
import type { ModData } from '../../types'

interface Props {
  mod: ModData | null
}

export function ModDetailPanel({ mod }: Props) {
  const { addAlert } = useUIStore()

  if (!mod)
    return (
      <div className="flex items-center justify-center h-full text-text-faint text-sm">
        选择一个模组查看详情
      </div>
    )

  const sourceLabel = describeSource(mod)
  const sourceUrl = getPrimarySourceUrl(mod)
  const detailSummary = [
    `名称：${mod.name}`,
    `作者：${mod.author || '未知作者'}`,
    `版本：${mod.version || '未知'}`,
    `UUID：${mod.uuid}`,
    `Folder：${mod.folder || '—'}`,
    `文件：${mod.fileName || '—'}`,
    `来源：${sourceLabel}`,
    mod.dependencies.length > 0 ? `依赖：${mod.dependencies.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  async function copyText(value: string, success: string) {
    try {
      await writeText(value)
      addAlert('success', success)
    } catch {
      addAlert('warning', '复制失败')
    }
  }

  return (
    <div className="p-4 space-y-3 overflow-y-auto h-full">
      <div>
        <h3 className="text-base font-semibold text-text">{mod.name}</h3>
        <p className="text-sm text-text-muted">{mod.author || '未知作者'}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge>{mod.modType === 'Adventure' ? '冒险模组' : '模组'}</Badge>
        <Badge variant="info">v{mod.version}</Badge>
        {mod.isEditorMod && <Badge variant="success">项目模组</Badge>}
        {mod.isForceLoaded && <Badge variant="warning">强制加载</Badge>}
        {mod.osirisModStatus === 'SCRIPTS' && <Badge variant="info">Osiris</Badge>}
        {mod.osirisModStatus === 'MODFIXER' && <Badge variant="warning">Mod Fixer</Badge>}
        {mod.workshopId && <Badge variant="info">Steam</Badge>}
        {mod.nexusModId && <Badge>Nexus</Badge>}
        {(mod.tags ?? []).map((tag) => (
          <Badge key={tag}>{tag}</Badge>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void copyText(detailSummary, '已复制模组摘要')}
        >
          <Copy size={12} /> 复制摘要
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void copyText(mod.uuid, '已复制 UUID')}>
          <Copy size={12} /> UUID
        </Button>
        {mod.dependencies.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void copyText(mod.dependencies.join('\n'), '已复制依赖 UUID')}
          >
            <Copy size={12} /> 复制依赖
          </Button>
        )}
        {sourceUrl && (
          <Button size="sm" variant="ghost" onClick={() => settingsApi.openUrl(sourceUrl)}>
            <Link2 size={12} /> 打开来源
          </Button>
        )}
      </div>
      {mod.description && (
        <p className="text-xs text-text-muted leading-relaxed">{mod.description}</p>
      )}
      <div className="space-y-1 text-xs text-text-faint">
        <div>
          <span className="text-text-muted">UUID：</span>
          {mod.uuid}
        </div>
        <div>
          <span className="text-text-muted">Folder：</span>
          {mod.folder || '—'}
        </div>
        <div>
          <span className="text-text-muted">文件：</span>
          {mod.fileName}
        </div>
        <div>
          <span className="text-text-muted">来源：</span>
          {sourceLabel}
        </div>
        {mod.lastUpdated && (
          <div>
            <span className="text-text-muted">更新时间：</span>
            {mod.lastUpdated}
          </div>
        )}
        {mod.osirisModStatus && mod.osirisModStatus !== 'NONE' && (
          <div>
            <span className="text-text-muted">Osiris：</span>
            {mod.osirisModStatus === 'MODFIXER' ? 'Has Mod Fixer' : 'Has Osiris Scripting'}
          </div>
        )}
        {mod.dependencies.length > 0 && (
          <div className="flex items-start gap-1">
            <span className="text-text-muted shrink-0">依赖：</span>
            <span className="flex flex-wrap gap-1 text-text">
              <AlertTriangle size={12} className="mt-0.5 text-warning" />
              {mod.dependencies.map((dep) => (
                <span key={dep} className="font-mono">
                  {dep}
                </span>
              ))}
            </span>
          </div>
        )}
        {(mod.tags ?? []).length > 0 && (
          <div className="flex items-start gap-1">
            <span className="text-text-muted shrink-0">标签：</span>
            <span className="flex flex-wrap gap-1">
              <Tags size={12} className="mt-0.5 text-text-faint" />
              {(mod.tags ?? []).map((tag) => (
                <span key={tag} className="text-text">
                  {tag}
                </span>
              ))}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {mod.workshopId && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              settingsApi.openUrl(
                `https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`,
              )
            }
          >
            <ExternalLink size={12} /> Steam 创意工坊
          </Button>
        )}
        {mod.nexusModId && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              settingsApi.openUrl(`https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId}`)
            }
          >
            <ExternalLink size={12} /> Nexus Mods
          </Button>
        )}
        {mod.sourcePath && (
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => settingsApi.revealFile(mod.sourcePath!)}
            >
              <FolderOpen size={12} /> 打开位置
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void copyText(mod.sourcePath!, '已复制路径')}
            >
              <Copy size={12} /> 复制路径
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

function getPrimarySourceUrl(mod: ModData) {
  if (mod.workshopId) {
    return `https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`
  }
  if (mod.nexusModId) {
    return `https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId}`
  }
  return ''
}

function describeSource(mod: ModData) {
  if (mod.workshopId && mod.nexusModId) return `Steam ${mod.workshopId} / Nexus ${mod.nexusModId}`
  if (mod.workshopId) return `Steam ${mod.workshopId}`
  if (mod.nexusModId) return `Nexus ${mod.nexusModId}`
  if (mod.sourcePath) return '本地路径'
  return '未绑定'
}
