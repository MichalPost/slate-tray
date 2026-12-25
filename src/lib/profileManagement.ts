export type ProfileDialogMode = 'create' | 'copy' | 'rename'

export interface ValidateProfileNameOptions {
  mode: ProfileDialogMode
  existingNames: string[]
  currentName?: string
}

export interface ValidateProfileNameResult {
  normalizedName: string
  error: string
}

const WINDOWS_RESERVED_NAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
])

export function buildSuggestedProfileName(sourceName: string, existingNames: string[]) {
  const trimmed = sourceName.trim()
  const base = trimmed ? `${trimmed} Copy` : 'New Profile'
  const existing = new Set(existingNames.map((name) => name.trim().toLowerCase()))

  if (!existing.has(base.toLowerCase())) {
    return base
  }

  let suffix = 2
  while (existing.has(`${base} ${suffix}`.toLowerCase())) {
    suffix += 1
  }

  return `${base} ${suffix}`
}

export function validateProfileName(
  input: string,
  options: ValidateProfileNameOptions,
): ValidateProfileNameResult {
  const normalizedName = input.trim()
  if (!normalizedName) {
    return { normalizedName, error: 'Profile 名称不能为空' }
  }

  if (normalizedName.length > 64) {
    return { normalizedName, error: 'Profile 名称不能超过 64 个字符' }
  }

  if (/[\\/:*?"<>|]/.test(normalizedName)) {
    return { normalizedName, error: 'Profile 名称不能包含 Windows 非法文件名字符' }
  }

  if (/[. ]$/.test(normalizedName)) {
    return { normalizedName, error: 'Profile 名称不能以空格或句点结尾' }
  }

  if (normalizedName === '.' || normalizedName === '..') {
    return { normalizedName, error: 'Profile 名称无效' }
  }

  if (WINDOWS_RESERVED_NAMES.has(normalizedName.toLowerCase())) {
    return { normalizedName, error: 'Profile 名称不能使用 Windows 保留设备名' }
  }

  const lower = normalizedName.toLowerCase()
  const currentLower = options.currentName?.trim().toLowerCase()
  const existingLower = options.existingNames.map((name) => name.trim().toLowerCase())
  const duplicate = existingLower.includes(lower)

  if (options.mode === 'rename' && lower === currentLower) {
    return { normalizedName, error: '请输入新的 Profile 名称' }
  }

  if (duplicate && !(options.mode === 'rename' && lower === currentLower)) {
    return { normalizedName, error: 'Profile 名称已存在' }
  }

  return { normalizedName, error: '' }
}
