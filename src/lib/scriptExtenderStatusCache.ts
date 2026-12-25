import type { ScriptExtenderInstallStatus } from '../types'

const CACHE_TTL_MS = 60_000

interface CachedEntry {
  status: ScriptExtenderInstallStatus
  expiresAt: number
}

const statusCache = new Map<string, CachedEntry>()

export async function getCachedScriptExtenderStatus(input: {
  gameExecutablePath: string
  gameDataPath?: string
  load: () => Promise<ScriptExtenderInstallStatus>
}) {
  const key = buildCacheKey(input.gameExecutablePath, input.gameDataPath)
  const now = Date.now()
  const cached = statusCache.get(key)
  if (cached && cached.expiresAt > now) {
    return cached.status
  }

  const status = await input.load()
  statusCache.set(key, {
    status,
    expiresAt: now + CACHE_TTL_MS,
  })
  return status
}

export function clearScriptExtenderStatusCache() {
  statusCache.clear()
}

function buildCacheKey(gameExecutablePath: string, gameDataPath?: string) {
  return `${gameExecutablePath.trim().toLowerCase()}|${(gameDataPath ?? '').trim().toLowerCase()}`
}
