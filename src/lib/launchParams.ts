export interface LaunchParamPreset {
  name: string
  description: string
  debugOnly?: boolean
}

export const LAUNCH_PARAM_PRESETS: LaunchParamPreset[] = [
  {
    name: '-continueGame',
    description: '自动载入最近一次存档',
  },
  {
    name: '-storylog 1',
    description: '启用 Osiris story 日志',
  },
  {
    name: '--logPath ""',
    description: '指定 story 日志输出目录',
  },
  {
    name: '--cpuLimit x',
    description: '限制游戏可使用的 CPU 线程数',
  },
  { name: '-asserts 1', description: '', debugOnly: true },
  { name: '-stats 1', description: '', debugOnly: true },
  { name: '-dynamicStory 1', description: '', debugOnly: true },
  { name: '-externalcrashhandler', description: '', debugOnly: true },
  { name: '-nametag ""', description: '', debugOnly: true },
  { name: '-module ""', description: '', debugOnly: true },
  { name: '+connect_lobby ""', description: '', debugOnly: true },
  { name: '-locaupdater 1', description: '', debugOnly: true },
  { name: '-mediaPath ""', description: '', debugOnly: true },
]

export function appendLaunchParam(existing: string | undefined, param: string) {
  const current = existing?.trim() ?? ''
  const next = param.trim()
  if (!next) return current
  if (current.includes(next)) return current
  return current ? `${current} ${next}` : next
}
