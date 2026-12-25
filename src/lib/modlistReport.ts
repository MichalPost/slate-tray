import type { ModData, ModSourceOverride } from '../types'
import { formatVersion64Human } from './version64'
import { isOverrideMod } from './modOverrides'

export type ModlistReportFormat = 'markdown' | 'bbcode' | 'json'

export interface ModlistReportContext {
  activeMods: ModData[]
  appVersion: string
  gameVersion?: string
  scriptExtenderInstalled?: boolean
  profileName: string
  orderName: string
  schemaMode?: 'patch7_8' | 'patch6'
  missingModsCount?: number
  skippedModsCount?: number
  redactLocalPaths?: boolean
  sourceOverrides?: Record<string, ModSourceOverride>
  generatedAtIso?: string
}

export function redactWindowsUserPaths(text: string): string {
  return text
    .replace(/[A-Za-z]:\\Users\\[^\\/\r\n]+\\AppData\\Local/gi, '%LOCALAPPDATA%')
    .replace(/[A-Za-z]:\\Users\\[^\\/\r\n]+\\Documents/gi, '%USERPROFILE%\\Documents')
    .replace(/[A-Za-z]:\\Users\\[^\\/\r\n]+/gi, '%USERPROFILE%')
}

function resolveModSourceUrl(
  mod: ModData,
  overrides?: Record<string, ModSourceOverride>,
): { nexusId?: number; workshopId?: string; primaryUrl?: string } {
  const ov = overrides?.[mod.uuid] ?? overrides?.[mod.uuid.trim().toLowerCase()]
  const nexusId = ov?.nexusModId ?? mod.nexusModId
  const workshopId = ov?.workshopId ?? mod.workshopId
  const primaryUrl = nexusId
    ? `https://www.nexusmods.com/baldursgate3/mods/${nexusId}`
    : workshopId
      ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${workshopId}`
      : undefined
  return { nexusId, workshopId, primaryUrl }
}

export function generateModlistReport(
  format: ModlistReportFormat,
  ctx: ModlistReportContext,
): string {
  const timestamp = ctx.generatedAtIso ?? new Date().toISOString()
  const normalMods = ctx.activeMods.filter((m) => !isOverrideMod(m))
  const overrideMods = ctx.activeMods.filter((m) => isOverrideMod(m))
  const seLabel =
    ctx.scriptExtenderInstalled === undefined
      ? '未检测'
      : ctx.scriptExtenderInstalled
        ? '已安装 (DWrite.dll)'
        : '未安装'
  const schemaLabel = ctx.schemaMode === 'patch6' ? 'Patch 6 旧版双节点' : 'Patch 7/8 单节点'

  let output = ''

  if (format === 'json') {
    const payload = {
      schemaVersion: '3.0',
      generatedAt: timestamp,
      appVersion: ctx.appVersion,
      gameVersion: ctx.gameVersion || '未知',
      scriptExtender: seLabel,
      modSettingsMode: schemaLabel,
      profile: ctx.profileName || 'Public',
      loadOrderName: ctx.orderName || '当前顺序',
      counts: {
        totalActive: ctx.activeMods.length,
        loadOrderMods: normalMods.length,
        overrideMods: overrideMods.length,
        missingMods: ctx.missingModsCount ?? 0,
        skippedPaks: ctx.skippedModsCount ?? 0,
      },
      mods: normalMods.map((mod, index) => {
        const src = resolveModSourceUrl(mod, ctx.sourceOverrides)
        return {
          index: index + 1,
          name: mod.name,
          author: mod.author || '未知',
          version: formatVersion64Human(mod.version),
          rawVersion64: mod.version,
          folder: mod.folder,
          fileName: mod.fileName,
          uuid: mod.uuid,
          isOverride: false,
          osirisModStatus: mod.osirisModStatus ?? 'NONE',
          nexusModId: src.nexusId ?? null,
          workshopId: src.workshopId ?? null,
          url: src.primaryUrl ?? null,
        }
      }),
      overrides: overrideMods.map((mod) => {
        const src = resolveModSourceUrl(mod, ctx.sourceOverrides)
        return {
          name: mod.name,
          author: mod.author || '未知',
          version: formatVersion64Human(mod.version),
          fileName: mod.fileName,
          uuid: mod.uuid,
          isOverride: true,
          url: src.primaryUrl ?? null,
        }
      }),
    }
    output = JSON.stringify(payload, null, 2)
  } else if (format === 'bbcode') {
    const lines: string[] = [
      `[b]BG3模组管理器 v${ctx.appVersion} 排障顺序报告[/b]`,
      `[list]`,
      `[*]生成时间：${timestamp}`,
      `[*]游戏版本：${ctx.gameVersion || '未知'} | 脚本扩展器：${seLabel}`,
      `[*]配置文件：${ctx.profileName || 'Public'} | 加载顺序：${ctx.orderName || '当前顺序'} (${schemaLabel})`,
      `[*]模组统计：常规顺序 ${normalMods.length} 项 / 覆盖模组 ${overrideMods.length} 项 / 缺失 ${ctx.missingModsCount ?? 0} 项`,
      `[/list]`,
      `[spoiler=已激活常规加载顺序 (${normalMods.length})]`,
      `[list=1]`,
    ]
    for (const mod of normalMods) {
      const ver = formatVersion64Human(mod.version)
      const src = resolveModSourceUrl(mod, ctx.sourceOverrides)
      const title = src.primaryUrl ? `[url=${src.primaryUrl}]${mod.name}[/url]` : `[b]${mod.name}[/b]`
      lines.push(
        `[*]${title} v${ver} — 作者: ${mod.author || '未知'} (${mod.fileName || mod.folder}) [code]${mod.uuid}[/code]`,
      )
    }
    lines.push(`[/list]`, `[/spoiler]`)
    if (overrideMods.length > 0) {
      lines.push(`[spoiler=覆盖模组 Overrides (${overrideMods.length})]`, `[list]`)
      for (const mod of overrideMods) {
        const ver = formatVersion64Human(mod.version)
        lines.push(`[*][b]${mod.name}[/b] v${ver} (${mod.fileName || mod.folder}) [code]${mod.uuid}[/code]`)
      }
      lines.push(`[/list]`, `[/spoiler]`)
    }
    output = lines.join('\n')
  } else {
    // Markdown
    const lines: string[] = [
      `# BG3模组管理器排障顺序报告`,
      ``,
      `- **生成时间**：\`${timestamp}\``,
      `- **管理器版本**：\`v${ctx.appVersion}\` | **游戏版本**：\`${ctx.gameVersion || '未知'}\` | **脚本扩展器**：${seLabel}`,
      `- **配置文件**：\`${ctx.profileName || 'Public'}\` | **当前顺序**：\`${ctx.orderName || '当前顺序'}\` (${schemaLabel})`,
      `- **统计摘要**：已激活常规顺序 **${normalMods.length}** 项 · 覆盖模组 **${overrideMods.length}** 项 · 缺失模组 **${ctx.missingModsCount ?? 0}** 项 · 跳过包 **${ctx.skippedModsCount ?? 0}** 项`,
      ``,
      `## 已激活加载顺序 (${normalMods.length})`,
      ``,
      `| # | 模组名称 | 版本 | 作者 | PAK 文件 | UUID |`,
      `| ---: | :--- | :--- | :--- | :--- | :--- |`,
    ]
    normalMods.forEach((mod, idx) => {
      const ver = formatVersion64Human(mod.version)
      const src = resolveModSourceUrl(mod, ctx.sourceOverrides)
      const safeName = mod.name.replace(/\|/g, '\\|')
      const nameCell = src.primaryUrl ? `[${safeName}](${src.primaryUrl})` : safeName
      const safeAuthor = (mod.author || '未知').replace(/\|/g, '\\|')
      lines.push(
        `| ${idx + 1} | ${nameCell} | \`${ver}\` | ${safeAuthor} | \`${mod.fileName || mod.folder}\` | \`${mod.uuid}\` |`,
      )
    })

    if (overrideMods.length > 0) {
      lines.push(
        ``,
        `## 覆盖模组 (${overrideMods.length})`,
        ``,
        `| 模组名称 | 版本 | 作者 | PAK 文件 | UUID |`,
        `| :--- | :--- | :--- | :--- | :--- |`,
      )
      for (const mod of overrideMods) {
        const ver = formatVersion64Human(mod.version)
        const safeName = mod.name.replace(/\|/g, '\\|')
        const safeAuthor = (mod.author || '未知').replace(/\|/g, '\\|')
        lines.push(
          `| ${safeName} | \`${ver}\` | ${safeAuthor} | \`${mod.fileName || mod.folder}\` | \`${mod.uuid}\` |`,
        )
      }
    }
    output = lines.join('\n')
  }

  return ctx.redactLocalPaths !== false ? redactWindowsUserPaths(output) : output
}
