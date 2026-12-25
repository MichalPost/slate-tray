import Fuse from 'fuse.js'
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

const fuseInstanceCache = new WeakMap<ModData[], Fuse<ModData>>()

const MAX_FILTER_CACHE_SIZE = 128
const parsedFilterCache = new Map<string, ParsedFilter>()

function getFuseSearcher(mods: ModData[]): Fuse<ModData> {
  const cached = fuseInstanceCache.get(mods)
  if (cached) return cached

  const fuse = new Fuse(mods, {
    includeScore: true,
    threshold: 0.34,
    ignoreLocation: true,
    minMatchCharLength: 2,
    keys: [
      { name: 'name', weight: 0.45 },
      { name: 'folder', weight: 0.2 },
      { name: 'author', weight: 0.15 },
      { name: 'fileName', weight: 0.1 },
      { name: 'tags', weight: 0.05 },
      { name: 'uuid', weight: 0.05 },
    ],
  })
  fuseInstanceCache.set(mods, fuse)
  return fuse
}

export function buildFilteredModSections(input: {
  mods: ModData[]
  filter?: string
  rawFilter?: string
  showFileNames?: boolean
  showOverrides?: boolean
  sortable?: boolean
  sortKey: ModListSortKey
  sortDir: ModListSortDir
}) {
  const effectiveFilter = input.filter ?? input.rawFilter ?? ''
  const parsed = parseFilter(effectiveFilter)
  const showFileNames = Boolean(input.showFileNames)

  // Fast exact + property pass first
  const propMatched: ModData[] = []
  const exactMatchedUuids = new Set<string>()

  for (const mod of input.mods) {
    if (!matchesParsedProps(mod, parsed, showFileNames)) continue
    propMatched.push(mod)
    if (parsed.terms.length === 0 || matchesExactTerms(mod, parsed.terms, showFileNames)) {
      exactMatchedUuids.add(mod.uuid)
    }
  }

  // If user typed query terms >= 3 chars and exact substring found nothing, invoke Fuse.js typo-tolerant fuzzy search!
  let fuzzyMatchedUuids: Set<string> | null = null
  const combinedQuery = parsed.terms.join(' ').trim()
  if (parsed.terms.length > 0 && exactMatchedUuids.size === 0 && combinedQuery.length >= 3 && propMatched.length > 0) {
    const fuse = getFuseSearcher(propMatched)
    const hits = fuse.search(combinedQuery)
    fuzzyMatchedUuids = new Set(hits.map((h) => h.item.uuid))
  }

  const normal: ModData[] = []
  const overrides: ModData[] = []

  for (const mod of propMatched) {
    const matched =
      exactMatchedUuids.has(mod.uuid) || Boolean(fuzzyMatchedUuids?.has(mod.uuid))
    if (!matched) continue

    if (isOverrideMod(mod)) {
      overrides.push(mod)
    } else {
      normal.push(mod)
    }
  }

  const filteredNormal = applySort(normal, input.sortKey, input.sortDir, Boolean(input.sortable))
  const filteredOverrides = applySort(
    overrides,
    input.sortKey,
    input.sortDir,
    Boolean(input.sortable),
  )

  return {
    filteredNormal,
    filteredOverrides,
    allFiltered: [...filteredNormal, ...filteredOverrides],
    hiddenCount: input.mods.length - filteredNormal.length - filteredOverrides.length,
    isFuzzyFallback: Boolean(fuzzyMatchedUuids && fuzzyMatchedUuids.size > 0),
  }
}

export function hasFilterToken(rawFilter: string, token: string) {
  return new RegExp(`@${escapeRegExp(token.replace(/^@/, '').split(/\s+/)[0] ?? '')}\\b`, 'i').test(
    rawFilter,
  )
}

export function toggleFilterToken(rawFilter: string, token: string) {
  const key = token.match(/^@([^\s]+)/)?.[1]
  if (!key) return rawFilter
  const normalizedToken = token.includes(' ') ? token : `${token} true`
  const pattern = new RegExp(`@${escapeRegExp(key)}\\s+(?:"[^"]+"|\\S+)`, 'ig')
  if (pattern.test(rawFilter)) {
    return rawFilter.replace(pattern, ' ').replace(/\s+/g, ' ').trim()
  }
  return `${rawFilter.trim()} ${normalizedToken}`.trim()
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

function matchesExactTerms(mod: ModData, terms: string[], showFileNames: boolean) {
  const searchText = getSearchText(mod, showFileNames)
  return terms.every((term) => searchText.includes(term))
}

function matchesParsedProps(mod: ModData, parsed: ParsedFilter, showFileNames: boolean) {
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
  if (['true', 'yes', '1', 'on'].includes(normalized)) return Boolean(source)
  if (['false', 'no', '0', 'off'].includes(normalized)) return !source
  return true
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseFilter(rawFilter: string) {
  const cached = parsedFilterCache.get(rawFilter)
  if (cached) return cached

  if (parsedFilterCache.size >= MAX_FILTER_CACHE_SIZE) {
    const oldestKey = parsedFilterCache.keys().next().value
    if (oldestKey !== undefined) parsedFilterCache.delete(oldestKey)
  }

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
