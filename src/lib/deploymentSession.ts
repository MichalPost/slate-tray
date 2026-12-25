import type { LastDeploymentSession } from '../types'

const MAX_DEPLOYMENT_CLOCK_SKEW_MS = 30_000
const MODSETTINGS_FILE_NAME = 'modsettings.lsx'

export function buildLastDeploymentSession(session: LastDeploymentSession): LastDeploymentSession {
  return {
    profilePath: session.profilePath.trim(),
    backupPath: session.backupPath.trim(),
    exportedModCount: normalizeExportedModCount(session.exportedModCount),
    loadOrderName: session.loadOrderName.trim(),
    loadOrderSignature: normalizeLoadOrderSignature(session.loadOrderSignature),
    deployedAt: session.deployedAt,
  }
}

export function canRollbackLastDeployment(session: LastDeploymentSession | null | undefined) {
  if (!session) return false
  return (
    Boolean(resolveProfileTarget(session.profilePath)?.normalizedPath) &&
    session.backupPath.trim().length > 0 &&
    Number.isFinite(session.deployedAt) &&
    session.deployedAt > 0 &&
    session.deployedAt <= Date.now() + MAX_DEPLOYMENT_CLOCK_SKEW_MS
  )
}

export function isLastDeploymentSessionForProfile(
  session: LastDeploymentSession | null | undefined,
  currentProfilePath: string | null | undefined,
) {
  if (!session) return false

  const sessionPath = resolveProfileTarget(session.profilePath)?.normalizedPath
  const currentPath = resolveProfileTarget(currentProfilePath || '')?.normalizedPath
  if (!sessionPath || !currentPath) return false
  return sessionPath === currentPath
}

export function describeLastDeploymentSessionContext(input: {
  session: LastDeploymentSession | null | undefined
  currentProfilePath: string | null | undefined
}) {
  if (!input.session) {
    return {
      tone: 'muted' as const,
      title: '当前没有最近部署记录',
      detail: '请先把当前顺序写回到游戏，恢复中心才可以针对当前 profile 提供最近部署回滚。',
    }
  }

  const sessionProfileName = extractProfileName(input.session.profilePath)
  const currentProfileName = extractProfileName(input.currentProfilePath || '')
  if (!input.currentProfilePath?.trim()) {
    return {
      tone: 'warning' as const,
      title: '最近部署记录无法确认所属 profile',
      detail: `最近部署记录指向 ${sessionProfileName}，但当前没有选中有效 profile。请先切换到正确的 profile，再决定是否回滚最近部署。`,
    }
  }

  if (!canRollbackLastDeployment(input.session)) {
    return {
      tone: 'warning' as const,
      title: '最近部署记录异常',
      detail: `最近部署记录指向 ${sessionProfileName}，但它的 profile 路径、备份路径或部署时间戳已经无效，暂时不适合直接回滚。建议先检查记录是否仍然指向 ${MODSETTINGS_FILE_NAME}，确认备份可用后再重新导出到游戏以重建可信的最近部署记录。`,
    }
  }

  if (!isLastDeploymentSessionForProfile(input.session, input.currentProfilePath)) {
    return {
      tone: 'warning' as const,
      title: '最近部署记录属于其他 profile',
      detail: `最近部署记录指向 ${sessionProfileName}，当前选中的是 ${currentProfileName}。为避免把恢复操作应用到错误 profile，已禁止直接回滚最近部署。`,
    }
  }

  return {
    tone: 'ok' as const,
    title: '最近部署记录属于当前 profile',
    detail: `最近部署记录与当前选中的 ${currentProfileName} 一致，可以安全使用“回滚最近部署”恢复这个 profile 的 modsettings。`,
  }
}

export function formatLastDeploymentSummary(session: LastDeploymentSession | null | undefined) {
  if (!session) return '还没有成功部署记录'

  const profileName = formatProfileSummaryLabel(session.profilePath)
  const loadOrderName = session.loadOrderName.trim() || '当前顺序'
  const exportedModCountLabel = formatExportedModCount(session.exportedModCount)

  return `${profileName} · ${loadOrderName} · ${exportedModCountLabel}`
}

function normalizeLoadOrderSignature(signature: string | undefined) {
  const normalized = signature
    ?.split('\n')
    .map((line) => line.trim().toLowerCase())
    .filter(Boolean)
    .join('\n')

  return normalized || undefined
}

function normalizeExportedModCount(count: number) {
  if (!Number.isFinite(count) || count <= 0) return 0
  return Math.floor(count)
}

function extractProfileName(profilePath: string) {
  const target = resolveProfileTarget(profilePath)
  if (!target) return '未知 Profile'

  return target.profileName
}

function formatProfileSummaryLabel(profilePath: string) {
  const target = resolveProfileTarget(profilePath)
  if (!target) return '未知 Profile'
  if (target.profileName === '未知 Profile') return target.profileName
  if (!target.isSafeModSettingsTarget) return `${target.profileName}（路径异常）`
  return target.profileName
}

function formatExportedModCount(count: number) {
  if (!Number.isFinite(count) || count < 0) return '模组数未知'
  return `${Math.floor(count)} 个模组`
}

function resolveProfileTarget(profilePath: string) {
  const cleanedInput = cleanProfilePathInput(profilePath)
  if (!cleanedInput) return null

  const trimmedTrailing = cleanedInput.replace(/\\+$/g, '')
  if (!trimmedTrailing) return null

  const segments = trimmedTrailing
    .split('\\')
    .map((segment) => segment.trim())
    .filter(Boolean)
  if (segments.length === 0) return null

  const lastSegment = segments[segments.length - 1]
  const previousSegment = segments.length >= 2 ? segments[segments.length - 2] : undefined
  const lastIsModSettings = isModSettingsFileName(lastSegment)
  const lastLooksLikeFile = /\.[^\\/]+$/i.test(lastSegment)

  if (lastIsModSettings) {
    const profileName =
      previousSegment && !isModSettingsFileName(previousSegment) ? previousSegment : '未知 Profile'
    return {
      profileName,
      normalizedPath: normalizeProfilePath(trimmedTrailing),
      isSafeModSettingsTarget: profileName !== '未知 Profile',
    }
  }

  if (lastLooksLikeFile) {
    const profileName =
      previousSegment && !isModSettingsFileName(previousSegment) ? previousSegment : '未知 Profile'
    return {
      profileName,
      normalizedPath: null,
      isSafeModSettingsTarget: false,
    }
  }

  return {
    profileName: lastSegment,
    normalizedPath: `${normalizeProfilePath(trimmedTrailing)}\\${MODSETTINGS_FILE_NAME}`,
    isSafeModSettingsTarget: true,
  }
}

function cleanProfilePathInput(profilePath: string) {
  return profilePath.trim().replace(/\//g, '\\').replace(/\\+/g, '\\').replace(/\\+$/g, '')
}

function normalizeProfilePath(profilePath: string) {
  return cleanProfilePathInput(profilePath).toLowerCase()
}

function isModSettingsFileName(segment: string) {
  return segment.toLowerCase() === MODSETTINGS_FILE_NAME
}
