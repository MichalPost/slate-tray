import { isOverrideMod } from './modOverrides'
import type { ModData } from '../types'

export type ModListSortKey = 'name' | 'version' | 'author' | 'lastUpdated' | null
export type ModListSortDir = 'asc' | 'desc'

interface ParsedFilterProp {
  key: string
  value: string
}

interface ParsedFilter {
  props: ParsedFilterProp[]
  terms: string[]
}

const searchTextCache = {
  withFileNames: new WeakMap<ModData, string>(),
  withoutFileNames: new WeakMap<ModData, string>(),
}

const parsedFilterCache = new Map<string, ParsedFilter>()

export function buildFilteredModSections(input: {
  mods: ModData[]
  filter: string
  showFileNames?: boolean
  sortable?: boolean
  sortKey: ModListSortKey
  sortDir: ModListSortDir
}) {
  const parsed = parseFilter(input.filter)
  const normal: ModData[] = []
  const overrides: ModData[] = []

  for (const mod of input.mods) {
    if (!matchesParsedFilter(mod, parsed, !!input.showFileNames)) continue

    if (isOverrideMod(mod)) {
      overrides.push(mod)
    } else {
      normal.push(mod)
    }
  }

  const filteredNormal = applySort(normal, input.sortKey, input.sortDir, !!input.sortable)
  const filteredOverrides = applySort(overrides, input.sortKey, input.sortDir, !!input.sortable)

  return {
    filteredNormal,
    filteredOverrides,
    allFiltered: [...filteredNormal, ...filteredOverrides],
    hiddenCount: input.mods.length - filteredNormal.length - filteredOverrides.length,
  }
}

export function hasFilterToken(rawFilter: string, token: string) {
  return new RegExp(`@${escapeRegExp(token.replace(/^@/, ''))}\\b`, 'i').test(rawFilter)
}

export function toggleFilterToken(rawFilter: string, token: string) {
  const key = token.match(/^@([^\s]+)/)?.[1]
  if (!key) return rawFilter
  const pattern = new RegExp(`@${escapeRegExp(key)}\\s+(?:"[^"]+"|\\S+)`, 'ig')
  if (pattern.test(rawFilter)) {
    return rawFilter.replace(pattern, ' ').replace(/\s+/g, ' ').trim()
  }
  return `${rawFilter.trim()} ${token}`.trim()
}

function applySort(
  list: ModData[],
  sortKey: ModListSortKey,
  sortDir: ModListSortDir,
  sortable: boolean,
) {
  if (sortable || !sortKey) return list

  return [...list].sort((a, b) => {
    const av = (a[sortKey] ?? '') as string
    const bv = (b[sortKey] ?? '') as string
    return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
  })
}

function matchesParsedFilter(mod: ModData, parsed: ParsedFilter, showFileNames: boolean) {
  if (parsed.terms.length > 0) {
    const searchText = getSearchText(mod, showFileNames)
    if (!parsed.terms.every((term) => searchText.includes(term))) return false
  }

  return parsed.props.every(({ key, value }) => {
    switch (key) {
      case 'author':
        return includes(mod.author, value)
      case 'uuid':
        return includes(mod.uuid, value)
      case 'editor':
      case 'project':
        return matchesBoolean(mod.isEditorMod, value)
      case 'force':
      case 'forceloaded':
      case 'override':
        return matchesBoolean(isOverrideMod(mod), value)
      case 'deps':
      case 'dependencies':
        return value === 'true' ? mod.dependencies.length > 0 : mod.dependencies.length === 0
      case 'scripts':
      case 'osiris':
        return value === 'true'
          ? mod.osirisModStatus === 'SCRIPTS' || mod.osirisModStatus === 'MODFIXER'
          : mod.osirisModStatus === 'NONE' || !mod.osirisModStatus
      case 'tag':
      case 'tags':
        return (mod.tags ?? []).some((tag) => includes(tag, value))
      case 'folder':
      case 'foldername':
        return includes(mod.folder, value)
      case 'file':
      case 'filename':
        return showFileNames ? includes(mod.fileName, value) : true
      case 'version':
        return includes(mod.version, value)
      case 'updated':
      case 'lastupdated':
        return includes(mod.lastUpdated, value)
      case 'mode':
      case 'modtype':
        return includes(mod.modType, value)
      case 'name':
        return includes(mod.name, value)
      default:
        return true
    }
  })
}

function getSearchText(mod: ModData, showFileNames: boolean) {
  const cache = showFileNames ? searchTextCache.withFileNames : searchTextCache.withoutFileNames
  const cached = cache.get(mod)
  if (cached) return cached

  const haystacks = [
    mod.name,
    mod.author ?? '',
    mod.uuid,
    mod.folder,
    mod.version,
    mod.lastUpdated ?? '',
    mod.modType,
    ...(mod.tags ?? []),
  ]

  if (showFileNames) {
    haystacks.push(mod.fileName ?? '')
  }

  const value = haystacks.join('\n').toLowerCase()
  cache.set(mod, value)
  return value
}

function includes(source: string | undefined, query: string) {
  return (source ?? '').toLowerCase().includes(query)
}

function matchesBoolean(source: boolean | undefined, query: string) {
  const normalized = query.trim().toLowerCase()
  if (['true', 'yes', '1', 'on'].includes(normalized)) return !!source
  if (['false', 'no', '0', 'off'].includes(normalized)) return !source
  return true
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseFilter(rawFilter: string) {
  const cached = parsedFilterCache.get(rawFilter)
  if (cached) return cached

  const props: ParsedFilterProp[] = []
  const terms: string[] = []
  const regex = /@([^\s]+)\s+(?:"([^"]+)"|(\S+))/g

  let cleaned = rawFilter
  for (const match of rawFilter.matchAll(regex)) {
    const key = (match[1] ?? '').trim().toLowerCase()
    const value = (match[2] ?? match[3] ?? '').trim().toLowerCase()
    if (key && value) props.push({ key, value })
    cleaned = cleaned.replace(match[0], ' ')
  }

  for (const term of cleaned.toLowerCase().split(/\s+/).filter(Boolean)) {
    terms.push(term)
  }

  const parsed = { props, terms }
  parsedFilterCache.set(rawFilter, parsed)
  return parsed
}
