import type { LoadOrder, LoadOrderPresetMeta } from '../types'

export interface LoadOrderPresetCatalogMeta {
  starred: boolean
  note: string
  lastUsedAt: number | null
}

export interface LoadOrderPresetCatalogItem {
  order: LoadOrder
  index: number
  meta: LoadOrderPresetCatalogMeta
}

export interface LoadOrderPresetCatalogSection {
  key: 'starred' | 'recent' | 'other'
  title: string
  items: LoadOrderPresetCatalogItem[]
}

const DEFAULT_META: LoadOrderPresetCatalogMeta = {
  starred: false,
  note: '',
  lastUsedAt: null,
}

export function getLoadOrderPresetMeta(
  order: LoadOrder,
  metaByPath: Record<string, LoadOrderPresetMeta>,
): LoadOrderPresetCatalogMeta {
  const key = order.filePath?.trim().toLowerCase()
  if (!key) return DEFAULT_META
  return metaByPath[key] ?? DEFAULT_META
}

export function compareLoadOrders(
  a: LoadOrder,
  b: LoadOrder,
  aIndex: number,
  bIndex: number,
  metaByPath: Record<string, LoadOrderPresetMeta>,
) {
  const aMeta = getLoadOrderPresetMeta(a, metaByPath)
  const bMeta = getLoadOrderPresetMeta(b, metaByPath)

  if (aMeta.starred !== bMeta.starred) {
    return aMeta.starred ? -1 : 1
  }

  const aLastUsed = aMeta.lastUsedAt ?? 0
  const bLastUsed = bMeta.lastUsedAt ?? 0
  if (aLastUsed !== bLastUsed) {
    return bLastUsed - aLastUsed
  }

  return aIndex - bIndex
}

export function buildLoadOrderPresetCatalog(
  loadOrders: LoadOrder[],
  metaByPath: Record<string, LoadOrderPresetMeta>,
  searchTerm = '',
) {
  const normalizedSearch = searchTerm.trim().toLowerCase()
  const matched = loadOrders
    .map((order, index) => ({
      order,
      index,
      meta: getLoadOrderPresetMeta(order, metaByPath),
    }))
    .filter((item) => matchesPresetSearch(item, normalizedSearch))
    .sort((a, b) => compareLoadOrders(a.order, b.order, a.index, b.index, metaByPath))

  const starred = matched.filter((item) => item.meta.starred)
  const recent = matched.filter((item) => !item.meta.starred && item.meta.lastUsedAt)
  const other = matched.filter((item) => !item.meta.starred && !item.meta.lastUsedAt)

  return [
    buildSection('starred', '收藏', starred),
    buildSection('recent', '最近使用', recent),
    buildSection('other', '其他顺序', other),
  ].filter((section) => section.items.length > 0)
}

function buildSection(
  key: LoadOrderPresetCatalogSection['key'],
  title: string,
  items: LoadOrderPresetCatalogItem[],
): LoadOrderPresetCatalogSection {
  return { key, title, items }
}

function matchesPresetSearch(item: LoadOrderPresetCatalogItem, normalizedSearch: string) {
  if (!normalizedSearch) return true

  return [
    item.order.name,
    item.order.filePath ?? '',
    item.meta.note,
    item.order.order.length ? `${item.order.order.length}` : '',
  ]
    .join('\n')
    .toLowerCase()
    .includes(normalizedSearch)
}
