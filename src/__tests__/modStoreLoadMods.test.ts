import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { useModStore } from '../stores/modStore'
import { modApi } from '../api/tauri-api'
import type { ModData } from '../types'

describe('modStoreLoadMods', () => {
  function mod(overrides: Partial<ModData> = {}): ModData {
    return {
      uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Example',
      author: 'Author',
      description: '',
      version: '1',
      folder: 'Example',
      fileName: 'Example.pak',
      modType: 'Module',
      dependencies: [],
      isActive: true,
      isForceLoaded: false,
      ...overrides,
    }
  }

  function resetStore() {
    useModStore.setState({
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
    })
  }

  test('case 1', async () => {
    resetStore()

    const originalLoadMods = modApi.loadMods
    modApi.loadMods = async () => ({
      mods: [
        mod({ uuid: 'active', name: 'Active', isActive: true }),
        mod({ uuid: 'inactive', name: 'Inactive', isActive: false }),
      ],
      skipped: [{ fileName: 'Broken.pak', reason: 'Invalid meta.lsx' }],
    })

    useModStore.setState({
      missingMods: [{ uuid: 'missing', name: 'Missing' }],
      skippedMods: [],
    })

    try {
      await useModStore.getState().loadMods('C:\\Mods', 'C:\\GameData')
      const state = useModStore.getState()
      assert.deepEqual(state.missingMods, [])
      assert.equal(state.skippedMods.length, 1)
      assert.deepEqual(
        state.activeMods.map((item) => item.uuid),
        ['active'],
      )
      assert.deepEqual(
        state.inactiveMods.map((item) => item.uuid),
        ['inactive'],
      )
    } finally {
      modApi.loadMods = originalLoadMods
    }
  })

  test('case 2', async () => {
    resetStore()

    const originalLoadMods = modApi.loadMods
    modApi.loadMods = async () => ({
      mods: [
        mod({ uuid: 'new-adventure', name: 'New Adventure', modType: 'Adventure', isActive: false }),
        mod({ uuid: 'active', name: 'Active', isActive: true }),
      ],
      skipped: [],
    })

    useModStore.setState({
      selectedAdventureModUuid: 'missing-adventure',
    })

    try {
      await useModStore.getState().loadMods('C:\\Mods', 'C:\\GameData')
      assert.equal(useModStore.getState().selectedAdventureModUuid, 'new-adventure')
    } finally {
      modApi.loadMods = originalLoadMods
    }
  })

  test('case 3', async () => {
    resetStore()

    const originalLoadMods = modApi.loadMods
    modApi.loadMods = async () => ({
      mods: [
        mod({
          uuid: 'kept-adventure',
          name: 'Kept Adventure',
          modType: 'Adventure',
          isActive: false,
        }),
        mod({
          uuid: 'other-adventure',
          name: 'Other Adventure',
          modType: 'Adventure',
          isActive: false,
        }),
      ],
      skipped: [],
    })

    useModStore.setState({
      selectedAdventureModUuid: 'kept-adventure',
    })

    try {
      await useModStore.getState().loadMods('C:\\Mods', 'C:\\GameData')
      assert.equal(useModStore.getState().selectedAdventureModUuid, 'kept-adventure')
    } finally {
      modApi.loadMods = originalLoadMods
    }
  })

  test('case 4', async () => {
    resetStore()

    const originalLoadMods = modApi.loadMods
    modApi.loadMods = async () => ({
      mods: [mod({ uuid: 'active', name: 'Active', isActive: true })],
      skipped: [],
    })

    useModStore.setState({
      selectedAdventureModUuid: 'missing-adventure',
    })

    try {
      await useModStore.getState().loadMods('C:\\Mods', 'C:\\GameData')
      assert.equal(useModStore.getState().selectedAdventureModUuid, null)
    } finally {
      modApi.loadMods = originalLoadMods
    }
  })
})
