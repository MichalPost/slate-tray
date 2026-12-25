import type { SkippedModInfo } from '../types'

export interface SkippedModsDiagnostics {
  summary: string
  suggestions: string[]
  report: string
}

export function buildSkippedModsDiagnostics(skippedMods: SkippedModInfo[]): SkippedModsDiagnostics {
  const suggestions = buildSuggestions(skippedMods)
  const summary =
    skippedMods.length === 0
      ? '当前没有被跳过的模组文件。'
      : `共有 ${skippedMods.length} 个 .pak 文件未能加载，它们不会出现在当前模组列表中。`

  const reportLines = [
    'BG3 Mod Manager 未加载模组文件报告',
    '',
    summary,
    '',
    '文件列表：',
    ...(skippedMods.length === 0
      ? ['- 无']
      : skippedMods.map((item) => `- ${item.fileName}: ${item.reason}`)),
    '',
    '建议排查：',
    ...(suggestions.length === 0 ? ['- 无'] : suggestions.map((item) => `- ${item}`)),
  ]

  return {
    summary,
    suggestions,
    report: reportLines.join('\n'),
  }
}

function buildSuggestions(skippedMods: SkippedModInfo[]) {
  const suggestions = new Set<string>()

  for (const item of skippedMods) {
    const reason = item.reason.toLowerCase()
    if (reason.includes('meta.lsx')) {
      suggestions.add('确认压缩包或 .pak 内包含有效的 meta.lsx，缺少元数据的文件不会进入模组列表。')
    }
    if (reason.includes('invalid') || reason.includes('parse') || reason.includes('xml')) {
      suggestions.add(
        '这批文件可能已经损坏或结构不完整，建议重新下载，或先用解包工具检查内部结构。',
      )
    }
    if (reason.includes('access') || reason.includes('permission') || reason.includes('denied')) {
      suggestions.add('检查 Mods 目录和文件权限，确认文件没有被同步盘、杀毒软件或其他进程锁定。')
    }
  }

  suggestions.add(
    '如果这些文件原本应该可用，先在模组目录中定位对应 .pak，确认它们不是错误文件、半下载文件或旧版本残留。',
  )
  suggestions.add('处理完文件后点击“刷新”重新扫描；如果只是想清空当前告警，可使用“清除提示”。')

  return Array.from(suggestions)
}
