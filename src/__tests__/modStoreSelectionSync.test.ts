import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { useModStore } from '../stores/modStore'
import { useUIStore } from '../stores/uiStore'
import { modApi } from '../api/tauri-api'
import type { ModData } from '../types'

describe('modStoreSelectionSync', () => {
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

  function resetModStore() {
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

  function resetUIStore() {
    useUIStore.setState({
      selectedActiveMod: null,
      selectedInactiveMod: null,
      selectedActiveMods: [],
      selectedInactiveMods: [],
    })
  }

  test('case 1', async () => {
    resetModStore()
    resetUIStore()

    const originalLoadMods = modApi.loadMods
    modApi.loadMods = async () => ({
      mods: [
        mod({ uuid: 'active-1', name: 'Active 1', isActive: true }),
        mod({ uuid: 'active-2', name: 'Active 2', isActive: true }),
        mod({ uuid: 'inactive-1', name: 'Inactive 1', isActive: false }),
      ],
      skipped: [],
    })

    useUIStore.setState({
      selectedActiveMod: 'active-stale',
      selectedInactiveMod: 'inactive-stale',
      selectedActiveMods: ['active-2', 'active-stale'],
      selectedInactiveMods: ['inactive-1', 'inactive-stale'],
    })

    try {
      await useModStore.getState().loadMods('C:\\Mods', 'C:\\GameData')
      const state = useUIStore.getState()
      assert.deepEqual(state.selectedActiveMods, ['active-2'])
      assert.equal(state.selectedActiveMod, 'active-2')
      assert.deepEqual(state.selectedInactiveMods, ['inactive-1'])
      assert.equal(state.selectedInactiveMod, 'inactive-1')
    } finally {
      modApi.loadMods = originalLoadMods
    }
  })

  test('case 2', () => {
    resetModStore()
    resetUIStore()

    useModStore.setState({
      allMods: [
        mod({ uuid: 'active-1', name: 'Active 1', isActive: true }),
        mod({ uuid: 'active-2', name: 'Active 2', isActive: true }),
        mod({ uuid: 'inactive-1', name: 'Inactive 1', isActive: false }),
        mod({ uuid: 'adventure-1', name: 'Adventure 1', modType: 'Adventure', isActive: false }),
      ],
      activeMods: [
        mod({ uuid: 'active-1', name: 'Active 1', isActive: true }),
        mod({ uuid: 'active-2', name: 'Active 2', isActive: true }),
      ],
      inactiveMods: [mod({ uuid: 'inactive-1', name: 'Inactive 1', isActive: false })],
      adventureMods: [
        mod({ uuid: 'adventure-1', name: 'Adventure 1', modType: 'Adventure', isActive: false }),
      ],
      selectedAdventureModUuid: 'adventure-1',
    })
    useUIStore.setState({
      selectedActiveMod: 'active-2',
      selectedInactiveMod: 'inactive-1',
      selectedActiveMods: ['active-1', 'active-2'],
      selectedInactiveMods: ['inactive-1'],
    })

    useModStore.getState().removeMod('active-2')

    let state = useUIStore.getState()
    assert.deepEqual(state.selectedActiveMods, ['active-1'])
    assert.equal(state.selectedActiveMod, 'active-1')
    assert.deepEqual(state.selectedInactiveMods, ['inactive-1'])
    assert.equal(state.selectedInactiveMod, 'inactive-1')
    assert.deepEqual(useModStore.getState().missingMods, [])
    assert.equal(useModStore.getState().hasUnsavedOrderChanges, true)

    useModStore.getState().removeMod('inactive-1')
    useModStore.getState().removeMod('adventure-1')

    state = useUIStore.getState()
    assert.deepEqual(state.selectedInactiveMods, [])
    assert.equal(state.selectedInactiveMod, null)
    assert.equal(useModStore.getState().selectedAdventureModUuid, null)
  })

  test('case 3', () => {
    resetModStore()
    resetUIStore()

    useModStore.setState({
      allMods: [
        mod({ uuid: 'required', name: 'Required', isActive: true }),
        mod({ uuid: 'dependent', name: 'Dependent', isActive: true, dependencies: ['required'] }),
      ],
      activeMods: [
        mod({ uuid: 'required', name: 'Required', isActive: true }),
        mod({ uuid: 'dependent', name: 'Dependent', isActive: true, dependencies: ['required'] }),
      ],
      inactiveMods: [],
      adventureMods: [],
      currentOrderBaselineSignature: 'required\ndependent',
      currentOrderReferenceName: '当前顺序',
      hasUnsavedOrderChanges: false,
      missingMods: [],
    })

    useModStore.getState().removeMod('required')

    const state = useModStore.getState()
    assert.equal(state.activeMods.length, 1)
    assert.equal(state.activeMods[0]?.uuid, 'dependent')
    assert.equal(state.missingMods.length, 1)
    assert.equal(state.missingMods[0]?.uuid, 'required')
    assert.equal(state.hasUnsavedOrderChanges, true)
  })

  test('case 4', async () => {
    resetModStore()
    resetUIStore()

    const originalLoadMods = modApi.loadMods
    modApi.loadMods = async () => ({
      mods: [mod({ uuid: 'active-1', name: 'Active 1', isActive: true })],
      skipped: [],
    })

    useUIStore.setState({
      selectedActiveMod: 'active-stale',
      selectedInactiveMod: 'inactive-stale',
      selectedActiveMods: ['active-stale'],
      selectedInactiveMods: ['inactive-stale'],
    })

    try {
      await useModStore.getState().loadMods('C:\\Mods', 'C:\\GameData')
      const state = useUIStore.getState()
      assert.deepEqual(state.selectedActiveMods, [])
      assert.equal(state.selectedActiveMod, null)
      assert.deepEqual(state.selectedInactiveMods, [])
      assert.equal(state.selectedInactiveMod, null)
    } finally {
      modApi.loadMods = originalLoadMods
    }
  })
})
