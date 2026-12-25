let latestLoadModsSeq = 0
import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { ModData, LoadOrder, MissingModInfo, OrderSnapshot, SkippedModInfo } from '../types'
import { modApi, profileApi } from '../api/tauri-api'
import { useSettingsStore } from './settingsStore'
import { useUIStore } from './uiStore'
import { isIgnoredDependency } from '../config/ignoredMods'
import { buildModSettingsWriteBackEntries } from '../lib/modSettingsOrder'
import { isOverrideMod } from '../lib/modOverrides'
import { runSmartAutoSort, type SmartAutoSortResult } from '../lib/autoSortEngine'
import { ensureBaseCampaignInWriteEntries } from '../lib/modSettingsCampaignGuard'

interface ModStore {
  allMods: ModData[]
  activeMods: ModData[]
  inactiveMods: ModData[]
  adventureMods: ModData[]
  selectedAdventureModUuid: string | null
  loadOrders: LoadOrder[]
  selectedOrderIndex: number
  missingMods: MissingModInfo[]
  skippedMods: SkippedModInfo[]
  isLoading: boolean
  activeFilter: string
  inactiveFilter: string
  currentOrderBaselineSignature: string
  currentOrderReferenceName: string
  hasUnsavedOrderChanges: boolean
  lastOrderSnapshot: OrderSnapshot | null
  orderSnapshots: OrderSnapshot[]

  setActiveFilter: (v: string) => void
  setInactiveFilter: (v: string) => void
  loadMods: (modsPath: string, gameDataPath: string) => Promise<void>
  activateMod: (uuid: string) => void
  deactivateMod: (uuid: string) => void
  activateModsBatch: (uuids: string[]) => void
  deactivateModsBatch: (uuids: string[]) => void
  toggleAllowOverrideInLoadOrder: (uuid: string) => void
  smartAutoSortActiveMods: () => SmartAutoSortResult
  removeMod: (uuid: string) => void
  activateAll: () => void
  deactivateAll: () => void
  reorderActiveMods: (newOrder: ModData[]) => void
  moveToTop: (uuid: string) => void
  moveToBottom: (uuid: string) => void
  setSelectedAdventureMod: (uuid: string | null) => void

  // 加载顺序管理
  setLoadOrders: (orders: LoadOrder[]) => void
  setSelectedOrderIndex: (idx: number) => void
  addLoadOrder: (order: LoadOrder) => void
  updateLoadOrder: (idx: number, order: LoadOrder) => void
  removeLoadOrder: (idx: number) => void
  applyLoadOrder: (order: LoadOrder) => void

  // 保存
  saveToModSettings: (filePath: string) => Promise<void>
  getCurrentOrderAsLoadOrder: (name: string) => LoadOrder
  markCurrentOrderSaved: (name?: string) => void
  captureOrderSnapshot: (reason: string, referenceName?: string) => void
  restoreLastOrderSnapshot: () => boolean
  restoreOrderSnapshot: (snapshotId: string) => boolean
  clearLastOrderSnapshot: () => void
  clearOrderSnapshots: () => void

  // 缺失模组
  setMissingMods: (mods: MissingModInfo[]) => void
  clearMissingMods: () => void
  autoActivateDependencies: () => {
    activatedCount: number
    missingCount: number
    movedCount: number
    unresolvedCycleCount: number
  }
  removeModsBlockedByMissingDependencies: () => {
    removedCount: number
    remainingMissingCount: number
  }
  clearSkippedMods: () => void
}

export const useModStore = create<ModStore>()(
  immer((set, get) => ({
    allMods: [],
    activeMods: [],
    inactiveMods: [],
    adventureMods: [],
    selectedAdventureModUuid: null,
    loadOrders: [],
    selectedOrderIndex: 0,
    missingMods: [],
    skippedMods: [],
    isLoading: false,
    activeFilter: '',
    inactiveFilter: '',
    currentOrderBaselineSignature: '',
    currentOrderReferenceName: '当前顺序',
    hasUnsavedOrderChanges: false,
    lastOrderSnapshot: null,
    orderSnapshots: [],

    setActiveFilter: (v) =>
      set((s) => {
        s.activeFilter = v
      }),
    setInactiveFilter: (v) =>
      set((s) => {
        s.inactiveFilter = v
      }),

    loadMods: async (modsPath, gameDataPath) => {
      const requestSeq = ++latestLoadModsSeq
      set((s) => {
        s.isLoading = true
      })
      try {
        const result = await modApi.loadMods(modsPath, gameDataPath)
        if (requestSeq !== latestLoadModsSeq) return
        const { mods, skipped } = result
        set((s) => {
          s.allMods = mods
          s.missingMods = []
          s.skippedMods = skipped
          s.activeFilter = ''
          s.inactiveFilter = ''
          // Adventure mods (modType === 'Adventure') 单独列出
          s.adventureMods = mods.filter((m) => m.modType === 'Adventure')
          const hasSelectedAdventure = Boolean(
            s.selectedAdventureModUuid &&
            s.adventureMods.some((mod) => mod.uuid === s.selectedAdventureModUuid),
          )
          if (!hasSelectedAdventure) {
            s.selectedAdventureModUuid = s.adventureMods[0]?.uuid ?? null
          }
          s.inactiveMods = mods.filter((m) => !m.isActive && m.modType !== 'Adventure')
          s.activeMods = mods.filter((m) => m.isActive && m.modType !== 'Adventure')
          s.isLoading = false
          setCurrentOrderBaselineInState(s, '当前顺序')
        })
        const state = get()
        useUIStore.getState().syncSelectedMods(
          state.activeMods.map((mod) => mod.uuid),
          state.inactiveMods.map((mod) => mod.uuid),
        )
      } catch (e) {
        set((s) => {
          s.isLoading = false
        })
        throw e
      }
    },

    activateMod: (uuid) =>
      set((s) => {
        const idx = s.inactiveMods.findIndex((m) => m.uuid === uuid)
        if (idx !== -1) {
          const mod = s.inactiveMods[idx]
          mod.isActive = true
          s.activeMods.push(mod)
          s.inactiveMods.splice(idx, 1)
          updateCurrentOrderDirtyState(s)
        }
      }),

    deactivateMod: (uuid) =>
      set((s) => {
        const idx = s.activeMods.findIndex((m) => m.uuid === uuid)
        if (idx !== -1) {
          const mod = s.activeMods[idx]
          mod.isActive = false
          s.inactiveMods.push(mod)
          s.activeMods.splice(idx, 1)
          const allIdx = s.allMods.findIndex((m) => m.uuid === uuid)
          if (allIdx !== -1) s.allMods[allIdx].isActive = false
          updateCurrentOrderDirtyState(s)
        }
      }),

    activateModsBatch: (uuids) =>
      set((s) => {
        if (uuids.length === 0) return
        const targetSet = new Set(uuids.map((u) => u.trim().toLowerCase()))
        const remainingInactive: ModData[] = []
        for (const mod of s.inactiveMods) {
          if (targetSet.has(mod.uuid.trim().toLowerCase())) {
            mod.isActive = true
            s.activeMods.push(mod)
          } else {
            remainingInactive.push(mod)
          }
        }
        s.inactiveMods = remainingInactive
        for (const m of s.allMods) {
          if (targetSet.has(m.uuid.trim().toLowerCase())) m.isActive = true
        }
        updateCurrentOrderDirtyState(s)
      }),

    deactivateModsBatch: (uuids) =>
      set((s) => {
        if (uuids.length === 0) return
        const targetSet = new Set(uuids.map((u) => u.trim().toLowerCase()))
        const remainingActive: ModData[] = []
        for (const mod of s.activeMods) {
          if (targetSet.has(mod.uuid.trim().toLowerCase())) {
            mod.isActive = false
            s.inactiveMods.push(mod)
          } else {
            remainingActive.push(mod)
          }
        }
        s.activeMods = remainingActive
        for (const m of s.allMods) {
          if (targetSet.has(m.uuid.trim().toLowerCase())) m.isActive = false
        }
        updateCurrentOrderDirtyState(s)
      }),

    toggleAllowOverrideInLoadOrder: (uuid) =>
      set((s) => {
        const key = uuid.trim().toLowerCase()
        for (const list of [s.activeMods, s.inactiveMods, s.allMods]) {
          const item = list.find((m) => m.uuid.trim().toLowerCase() === key)
          if (item && item.modType !== 'File Override') {
            item.isForceLoaded = !item.isForceLoaded
          }
        }
        updateCurrentOrderDirtyState(s)
      }),

    smartAutoSortActiveMods: () => {
      const currentActive = get().activeMods
      const normalMods = currentActive.filter((m) => !isOverrideMod(m))
      const overrideMods = currentActive.filter((m) => isOverrideMod(m))
      const sortResult = runSmartAutoSort(normalMods)
      if (sortResult.movedCount > 0) {
        get().captureOrderSnapshot('执行智能一键排序前')
        set((s) => {
          s.activeMods = [...sortResult.sortedMods, ...overrideMods]
          updateCurrentOrderDirtyState(s)
        })
      }
      return sortResult
    },

    removeMod: (uuid) => {
      set((s) => {
        s.allMods = s.allMods.filter((m) => m.uuid !== uuid)
        s.activeMods = s.activeMods.filter((m) => m.uuid !== uuid)
        s.inactiveMods = s.inactiveMods.filter((m) => m.uuid !== uuid)
        s.adventureMods = s.adventureMods.filter((m) => m.uuid !== uuid)
        if (s.selectedAdventureModUuid === uuid) {
          s.selectedAdventureModUuid = s.adventureMods[0]?.uuid ?? null
        }

        const exportResolution = resolveExportOrder(s, { includeAdventure: true })
        s.missingMods = exportResolution.missing
        updateCurrentOrderDirtyState(s)
      })

      const state = get()
      useUIStore.getState().syncSelectedMods(
        state.activeMods.map((mod) => mod.uuid),
        state.inactiveMods.map((mod) => mod.uuid),
      )
    },

    activateAll: () =>
      set((s) => {
        s.inactiveMods.forEach((m) => {
          m.isActive = true
        })
        s.activeMods.push(...s.inactiveMods)
        s.inactiveMods = []
        updateCurrentOrderDirtyState(s)
      }),

    deactivateAll: () =>
      set((s) => {
        s.activeMods.forEach((m) => {
          m.isActive = false
        })
        s.inactiveMods.push(...s.activeMods)
        s.activeMods = []
        updateCurrentOrderDirtyState(s)
      }),

    reorderActiveMods: (newOrder) =>
      set((s) => {
        s.activeMods = newOrder
        updateCurrentOrderDirtyState(s)
      }),

    moveToTop: (uuid) =>
      set((s) => {
        const idx = s.activeMods.findIndex((m) => m.uuid === uuid)
        if (idx > 0) {
          const [mod] = s.activeMods.splice(idx, 1)
          s.activeMods.unshift(mod)
          updateCurrentOrderDirtyState(s)
        }
      }),

    moveToBottom: (uuid) =>
      set((s) => {
        const idx = s.activeMods.findIndex((m) => m.uuid === uuid)
        if (idx !== -1 && idx < s.activeMods.length - 1) {
          const [mod] = s.activeMods.splice(idx, 1)
          s.activeMods.push(mod)
          updateCurrentOrderDirtyState(s)
        }
      }),

    setSelectedAdventureMod: (uuid) =>
      set((s) => {
        s.selectedAdventureModUuid = uuid
      }),

    setLoadOrders: (orders) =>
      set((s) => {
        s.loadOrders = orders
      }),
    setSelectedOrderIndex: (idx) =>
      set((s) => {
        s.selectedOrderIndex = idx
      }),

    addLoadOrder: (order) =>
      set((s) => {
        s.loadOrders.push(order)
        s.selectedOrderIndex = s.loadOrders.length - 1
      }),

    updateLoadOrder: (idx, order) =>
      set((s) => {
        if (idx >= 0 && idx < s.loadOrders.length) {
          s.loadOrders[idx] = order
        }
      }),

    removeLoadOrder: (idx) =>
      set((s) => {
        s.loadOrders.splice(idx, 1)
        if (s.selectedOrderIndex >= s.loadOrders.length) {
          s.selectedOrderIndex = Math.max(0, s.loadOrders.length - 1)
        }
      }),

    applyLoadOrder: (order) =>
      set((s) => {
        const allMods = [...s.activeMods, ...s.inactiveMods]
        const byUuidLower = new Map(allMods.map((m) => [m.uuid.trim().toLowerCase(), m]))
        const adventureByLower = new Map(
          s.adventureMods.map((m) => [m.uuid.trim().toLowerCase(), m]),
        )
        const seenActive = new Set<string>()
        const missing: MissingModInfo[] = []

        // 按顺序激活（O(1) Map 索引 + 大小写无关 UUID 匹配 + 去重）
        const newActive: ModData[] = []
        for (const entry of order.order) {
          const key = entry.uuid.trim().toLowerCase()
          const adv = adventureByLower.get(key)
          if (adv) {
            s.selectedAdventureModUuid = adv.uuid
            continue
          }
          const mod = byUuidLower.get(key)
          if (mod) {
            if (seenActive.has(key)) continue
            seenActive.add(key)
            mod.isActive = true
            newActive.push(mod)
          } else if (!isIgnoredDependency(entry.uuid)) {
            appendMissingMod(missing, { uuid: entry.uuid, name: entry.name })
          }
        }

        const newInactive = allMods.filter((m) => !seenActive.has(m.uuid.trim().toLowerCase()))
        newInactive.forEach((m) => {
          m.isActive = false
        })

        s.activeMods = newActive
        s.inactiveMods = newInactive
        s.missingMods = missing
        updateCurrentOrderDirtyState(s)
      }),

    saveToModSettings: async (filePath) => {
      const exportMods = resolveExportOrder(get())
      if (exportMods.missing.length > 0) {
        set((s) => {
          s.missingMods = exportMods.missing
        })
        throw new Error(`有 ${exportMods.missing.length} 个依赖模组缺失，请先安装或停用相关模组`)
      }

      const rawEntries = buildModSettingsWriteBackEntries(exportMods.mods)
      const mods = ensureBaseCampaignInWriteEntries(rawEntries, true)
      const { settings } = useSettingsStore.getState()
      await profileApi.writeModSettings(
        filePath,
        settings.profilesPath,
        mods,
        settings.modSettingsSchemaMode ?? 'patch7_8',
        settings.gameDataPath || undefined,
      )
    },

    getCurrentOrderAsLoadOrder: (name) => {
      const { activeMods } = get()
      return {
        name,
        order: activeMods.map((m) => ({
          uuid: m.uuid,
          name: m.name,
          fileName: m.fileName,
          folder: m.folder,
          version: m.version,
          author: m.author,
        })),
        isModSettings: false,
      }
    },

    markCurrentOrderSaved: (name) =>
      set((s) => {
        setCurrentOrderBaselineInState(s, name)
      }),

    captureOrderSnapshot: (reason, referenceName) =>
      set((s) => {
        const snapshot = {
          id: createOrderSnapshotId(),
          reason,
          createdAt: Date.now(),
          referenceName: referenceName?.trim() || s.currentOrderReferenceName || '当前顺序',
          order: buildCurrentOrderSnapshotOrder(
            s,
            referenceName?.trim() || s.currentOrderReferenceName || '当前顺序',
          ),
        }
        s.orderSnapshots = [
          snapshot,
          ...s.orderSnapshots.filter((item) => item.id !== snapshot.id),
        ].slice(0, 8)
        s.lastOrderSnapshot = s.orderSnapshots[0] ?? null
      }),

    restoreLastOrderSnapshot: () => {
      const snapshot = get().lastOrderSnapshot
      if (!snapshot) return false

      return restoreSnapshotInStore(snapshot.id, set, get)
    },

    restoreOrderSnapshot: (snapshotId) => restoreSnapshotInStore(snapshotId, set, get),

    clearLastOrderSnapshot: () =>
      set((s) => {
        s.lastOrderSnapshot = null
        s.orderSnapshots = []
      }),

    clearOrderSnapshots: () =>
      set((s) => {
        s.lastOrderSnapshot = null
        s.orderSnapshots = []
      }),

    setMissingMods: (mods) =>
      set((s) => {
        s.missingMods = mods
      }),
    clearMissingMods: () =>
      set((s) => {
        s.missingMods = []
      }),
    autoActivateDependencies: () => {
      let result = {
        activatedCount: 0,
        missingCount: 0,
        movedCount: 0,
        unresolvedCycleCount: 0,
      }

      set((s) => {
        const activation = autoActivateDependenciesInState(s)
        result = {
          activatedCount: activation.activatedCount,
          missingCount: activation.missing.length,
          movedCount: activation.movedCount,
          unresolvedCycleCount: activation.unresolvedCycleUuids.length,
        }
      })

      return result
    },
    removeModsBlockedByMissingDependencies: () => {
      let result = {
        removedCount: 0,
        remainingMissingCount: 0,
      }

      set((s) => {
        const removal = removeModsBlockedByMissingDependenciesInState(s)
        result = {
          removedCount: removal.removedCount,
          remainingMissingCount: removal.remainingMissingCount,
        }
      })

      return result
    },
    clearSkippedMods: () =>
      set((s) => {
        s.skippedMods = []
      }),
  })),
)

export function resolveExportOrder(
  state: Pick<
    ModStore,
    'activeMods' | 'inactiveMods' | 'adventureMods' | 'selectedAdventureModUuid'
  >,
  options: { includeForceLoaded?: boolean; includeAdventure?: boolean } = {},
): { mods: ModData[]; missing: MissingModInfo[] } {
  const includeForceLoaded = options.includeForceLoaded ?? false
  const includeAdventure = options.includeAdventure ?? true
  const settings = useSettingsStore.getState().settings
  if (!settings.autoAddDependenciesWhenExporting) {
    return {
      mods: filterExportableMods(
        withSelectedAdventure(state, state.activeMods, includeAdventure),
        state.selectedAdventureModUuid,
        includeForceLoaded,
        includeAdventure,
      ),
      missing: [],
    }
  }

  const byUuid = new Map(
    [...state.activeMods, ...state.inactiveMods, ...state.adventureMods].map((m) => [
      m.uuid.trim().toLowerCase(),
      m,
    ]),
  )
  const satisfiedUuids = new Set(
    [...state.activeMods, ...state.inactiveMods, ...state.adventureMods]
      .filter(
        (mod) => mod.modType === 'Builtin' || (includeAdventure && mod.modType === 'Adventure'),
      )
      .filter((mod) => includeForceLoaded || !isOverrideMod(mod))
      .map((mod) => mod.uuid.trim().toLowerCase()),
  )
  const added = new Set<string>()
  const visiting = new Set<string>()
  const resolved: ModData[] = []
  const missing: MissingModInfo[] = []

  function addWithDependencies(mod: ModData) {
    const modKey = mod.uuid.trim().toLowerCase()
    if (added.has(modKey) || visiting.has(modKey)) return
    visiting.add(modKey)

    for (const depUuid of mod.dependencies ?? []) {
      if (!depUuid) continue
      const depKey = depUuid.trim().toLowerCase()
      if (!depKey || added.has(depKey) || visiting.has(depKey)) continue
      if (satisfiedUuids.has(depKey) || isIgnoredDependency(depUuid)) continue
      const dep = byUuid.get(depKey)
      if (dep) {
        addWithDependencies(dep)
      } else {
        appendMissingMod(missing, {
          uuid: depUuid,
          name: `${mod.name} 的依赖`,
          sources: [mod.name],
        })
      }
    }

    visiting.delete(modKey)
    added.add(modKey)
    resolved.push(mod)
  }

  withSelectedAdventure(state, state.activeMods, includeAdventure).forEach(addWithDependencies)
  return {
    mods: filterExportableMods(
      resolved,
      state.selectedAdventureModUuid,
      includeForceLoaded,
      includeAdventure,
    ),
    missing,
  }
}

export function resolveZipExportOrder(
  state: Pick<
    ModStore,
    'activeMods' | 'inactiveMods' | 'adventureMods' | 'selectedAdventureModUuid'
  >,
): { mods: ModData[]; missing: MissingModInfo[] } {
  const mods = filterExportableMods(
    withSelectedAdventure(state, state.activeMods, true),
    state.selectedAdventureModUuid,
    true,
    true,
  )
  return { mods, missing: [] }
}

function withSelectedAdventure(
  state: Pick<ModStore, 'activeMods' | 'adventureMods' | 'selectedAdventureModUuid'>,
  mods: ModData[],
  includeAdventure: boolean,
) {
  if (!includeAdventure) return mods.filter((mod) => mod.modType !== 'Adventure')
  const selectedAdventure = state.selectedAdventureModUuid
    ? state.adventureMods.find((mod) => mod.uuid === state.selectedAdventureModUuid)
    : undefined
  if (!selectedAdventure || mods.some((mod) => mod.uuid === selectedAdventure.uuid)) {
    return mods
  }
  return [selectedAdventure, ...mods]
}

function filterExportableMods(
  mods: ModData[],
  selectedAdventureModUuid: string | null,
  includeForceLoaded: boolean,
  includeAdventure: boolean,
) {
  return mods.filter((mod) => {
    if (selectedAdventureModUuid && mod.uuid === selectedAdventureModUuid) return true
    if (!includeAdventure && mod.modType === 'Adventure') return false
    if (mod.modType === 'Builtin') return false
    if (!includeForceLoaded && isOverrideMod(mod)) return false
    return true
  })
}

function appendMissingMod(target: MissingModInfo[], entry: MissingModInfo) {
  const existing = target.find((item) => item.uuid.toLowerCase() === entry.uuid.toLowerCase())
  if (!existing) {
    target.push({
      uuid: entry.uuid,
      name: entry.name,
      sources: entry.sources ? Array.from(new Set(entry.sources.filter(Boolean))) : undefined,
    })
    return
  }

  if (!existing.name.trim() && entry.name.trim()) {
    existing.name = entry.name
  }

  const mergedSources = new Set(
    [...(existing.sources ?? []), ...(entry.sources ?? [])].filter(Boolean),
  )

  existing.sources = mergedSources.size > 0 ? Array.from(mergedSources) : undefined
}

function autoActivateDependenciesInState(
  state: Pick<
    ModStore,
    | 'activeMods'
    | 'inactiveMods'
    | 'adventureMods'
    | 'selectedAdventureModUuid'
    | 'missingMods'
    | 'currentOrderBaselineSignature'
    | 'hasUnsavedOrderChanges'
  >,
) {
  const knownByUuid = new Map(
    [...state.activeMods, ...state.inactiveMods, ...state.adventureMods].map((mod) => [
      normalizeUuid(mod.uuid),
      mod,
    ]),
  )
  const activeByUuid = new Map(state.activeMods.map((mod) => [normalizeUuid(mod.uuid), mod]))
  const activated = new Set<string>()
  const missing: MissingModInfo[] = []

  function ensureDependencyTree(sourceMod: ModData) {
    for (const dependencyUuid of sourceMod.dependencies ?? []) {
      const normalizedDependencyUuid = normalizeUuid(dependencyUuid)
      if (!normalizedDependencyUuid || isIgnoredDependency(dependencyUuid)) continue
      if (activeByUuid.has(normalizedDependencyUuid)) continue

      const dependency = knownByUuid.get(normalizedDependencyUuid)
      if (!dependency) {
        appendMissingMod(missing, {
          uuid: dependencyUuid,
          name: `${sourceMod.name} 的依赖`,
          sources: [sourceMod.name],
        })
        continue
      }

      if (dependency.modType === 'Builtin' || dependency.modType === 'Adventure') {
        continue
      }

      if (!activeByUuid.has(normalizedDependencyUuid)) {
        activeByUuid.set(normalizedDependencyUuid, dependency)
        activated.add(normalizedDependencyUuid)
      }

      ensureDependencyTree(dependency)
    }
  }

  state.activeMods.forEach(ensureDependencyTree)

  const nextActive = Array.from(
    new Set([...state.activeMods, ...Array.from(activated).map((uuid) => activeByUuid.get(uuid)!)]),
  ).map((mod) => ({ ...mod, isActive: true }))
  const sorted = sortActiveModsByDependencies(nextActive)
  const activeUuidSet = new Set(sorted.sortedMods.map((mod) => normalizeUuid(mod.uuid)))
  const nextInactive = state.inactiveMods
    .filter((mod) => !activeUuidSet.has(normalizeUuid(mod.uuid)))
    .map((mod) => ({ ...mod, isActive: false }))

  state.activeMods = sorted.sortedMods
  state.inactiveMods = nextInactive
  state.missingMods = missing
  updateCurrentOrderDirtyState(state)

  return {
    activatedCount: activated.size,
    movedCount: sorted.movedCount,
    unresolvedCycleUuids: sorted.unresolvedCycleUuids,
    missing,
  }
}

function removeModsBlockedByMissingDependenciesInState(
  state: Pick<
    ModStore,
    | 'activeMods'
    | 'inactiveMods'
    | 'adventureMods'
    | 'selectedAdventureModUuid'
    | 'missingMods'
    | 'currentOrderBaselineSignature'
    | 'hasUnsavedOrderChanges'
  >,
) {
  const blockedSourceNames = new Set(
    state.missingMods
      .flatMap((mod) => mod.sources ?? [])
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean),
  )

  if (blockedSourceNames.size === 0) {
    return {
      removedCount: 0,
      remainingMissingCount: state.missingMods.length,
    }
  }

  const nextActive: ModData[] = []
  const removedActive: ModData[] = []

  for (const mod of state.activeMods) {
    const normalizedName = mod.name.trim().toLowerCase()
    if (normalizedName && blockedSourceNames.has(normalizedName)) {
      removedActive.push({ ...mod, isActive: false })
      continue
    }
    nextActive.push(mod)
  }

  if (removedActive.length === 0) {
    return {
      removedCount: 0,
      remainingMissingCount: state.missingMods.length,
    }
  }

  state.activeMods = nextActive
  state.inactiveMods = [
    ...removedActive,
    ...state.inactiveMods.map((mod) => ({ ...mod, isActive: false })),
  ]

  const exportResolution = resolveExportOrder(state, { includeAdventure: true })
  state.missingMods = exportResolution.missing
  updateCurrentOrderDirtyState(state)

  return {
    removedCount: removedActive.length,
    remainingMissingCount: exportResolution.missing.length,
  }
}

function sortActiveModsByDependencies(activeMods: ModData[]) {
  const byUuid = new Map(activeMods.map((mod) => [normalizeUuid(mod.uuid), mod]))
  const originalIndex = new Map(activeMods.map((mod, index) => [normalizeUuid(mod.uuid), index]))
  const graph = new Map<string, string[]>()

  for (const mod of activeMods) {
    graph.set(
      normalizeUuid(mod.uuid),
      (mod.dependencies ?? [])
        .map(normalizeUuid)
        .filter((dependencyUuid) => byUuid.has(dependencyUuid)),
    )
  }

  const sortedUuids: string[] = []
  const unresolvedCycleUuids = new Set<string>()
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const stack: string[] = []

  function visit(uuid: string) {
    if (visiting.has(uuid)) {
      const cycle = stack.slice(stack.indexOf(uuid))
      cycle.forEach((item) => unresolvedCycleUuids.add(item))
      return
    }
    if (visited.has(uuid)) return

    visiting.add(uuid)
    stack.push(uuid)

    const dependencies = [...(graph.get(uuid) ?? [])].sort(
      (a, b) => (originalIndex.get(a) ?? 0) - (originalIndex.get(b) ?? 0),
    )
    for (const dependencyUuid of dependencies) {
      visit(dependencyUuid)
    }

    stack.pop()
    visiting.delete(uuid)
    visited.add(uuid)
    sortedUuids.push(uuid)
  }

  activeMods.map((mod) => normalizeUuid(mod.uuid)).forEach(visit)
  const sortedMods = sortedUuids
    .map((uuid) => byUuid.get(uuid))
    .filter((mod): mod is ModData => Boolean(mod))

  return {
    sortedMods,
    movedCount: sortedMods.filter((mod, index) => mod.uuid !== activeMods[index]?.uuid).length,
    unresolvedCycleUuids: Array.from(unresolvedCycleUuids),
  }
}

function normalizeUuid(uuid: string) {
  return uuid.trim().toLowerCase()
}

function currentOrderSignature(state: Pick<ModStore, 'activeMods'>) {
  return state.activeMods.map((mod) => normalizeUuid(mod.uuid)).join('\n')
}

function buildCurrentOrderSnapshotOrder(
  state: Pick<ModStore, 'activeMods'>,
  name: string,
): LoadOrder {
  return {
    name,
    order: state.activeMods.map((mod) => ({
      uuid: mod.uuid,
      name: mod.name,
      fileName: mod.fileName,
      folder: mod.folder,
      version: mod.version,
      author: mod.author,
    })),
    isModSettings: false,
  }
}

function applyOrderToState(
  state: Pick<ModStore, 'activeMods' | 'inactiveMods' | 'missingMods'>,
  order: LoadOrder,
) {
  const allMods = [...state.activeMods, ...state.inactiveMods]
  const missing: MissingModInfo[] = []
  const newActive: ModData[] = []

  for (const entry of order.order) {
    const mod = allMods.find((item) => item.uuid === entry.uuid)
    if (mod) {
      mod.isActive = true
      newActive.push(mod)
    } else {
      appendMissingMod(missing, { uuid: entry.uuid, name: entry.name })
    }
  }

  const activeUuids = new Set(newActive.map((mod) => mod.uuid))
  const newInactive = allMods.filter((mod) => !activeUuids.has(mod.uuid))
  newInactive.forEach((mod) => {
    mod.isActive = false
  })

  state.activeMods = newActive
  state.inactiveMods = newInactive
  state.missingMods = missing
}

function setCurrentOrderBaselineInState(
  state: Pick<
    ModStore,
    | 'activeMods'
    | 'currentOrderBaselineSignature'
    | 'currentOrderReferenceName'
    | 'hasUnsavedOrderChanges'
  >,
  name?: string,
) {
  state.currentOrderBaselineSignature = currentOrderSignature(state)
  state.currentOrderReferenceName = name?.trim() || '当前顺序'
  state.hasUnsavedOrderChanges = false
}

function updateCurrentOrderDirtyState(
  state: Pick<ModStore, 'activeMods' | 'currentOrderBaselineSignature' | 'hasUnsavedOrderChanges'>,
) {
  state.hasUnsavedOrderChanges =
    currentOrderSignature(state) !== state.currentOrderBaselineSignature
}

function createOrderSnapshotId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function restoreSnapshotInStore(
  snapshotId: string,
  set: (fn: (state: ModStore) => void) => void,
  get: () => ModStore,
) {
  const snapshot = get().orderSnapshots.find((item) => item.id === snapshotId)
  if (!snapshot) return false

  set((s) => {
    applyOrderToState(s, snapshot.order)
    s.currentOrderReferenceName = snapshot.referenceName || snapshot.order.name || '当前顺序'
    s.hasUnsavedOrderChanges = true
    s.lastOrderSnapshot = snapshot
  })
  return true
}
