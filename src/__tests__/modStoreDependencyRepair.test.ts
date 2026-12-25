import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { useModStore } from '../stores/modStore'
import type { ModData } from '../types'

describe('modStoreDependencyRepair', () => {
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
    })
  }

  test('case 1', () => {
    resetStore()

    const root = mod({ uuid: 'root', name: 'Root', dependencies: ['library'], isActive: true })
    const library = mod({
      uuid: 'library',
      name: 'Library',
      dependencies: ['patch'],
      isActive: false,
    })
    const patch = mod({ uuid: 'patch', name: 'Patch', isActive: false })

    useModStore.setState({
      allMods: [root, library, patch],
      activeMods: [root],
      inactiveMods: [library, patch],
      missingMods: [{ uuid: 'library', name: 'Library', sources: ['Root'] }],
    })

    const result = useModStore.getState().autoActivateDependencies()
    const state = useModStore.getState()

    assert.equal(result.activatedCount, 2)
    assert.equal(result.missingCount, 0)
    assert.deepEqual(
      state.activeMods.map((item) => item.uuid),
      ['patch', 'library', 'root'],
    )
    assert.deepEqual(
      state.inactiveMods.map((item) => item.uuid),
      [],
    )
    assert.deepEqual(state.missingMods, [])
  })

  test('case 2', () => {
    resetStore()

    const root = mod({ uuid: 'root', name: 'Root', dependencies: ['library'], isActive: true })
    const library = mod({
      uuid: 'library',
      name: 'Library',
      dependencies: ['missing-leaf'],
      isActive: false,
    })

    useModStore.setState({
      allMods: [root, library],
      activeMods: [root],
      inactiveMods: [library],
      missingMods: [{ uuid: 'library', name: 'Library', sources: ['Root'] }],
    })

    const result = useModStore.getState().autoActivateDependencies()
    const state = useModStore.getState()

    assert.equal(result.activatedCount, 1)
    assert.equal(result.missingCount, 1)
    assert.deepEqual(
      state.activeMods.map((item) => item.uuid),
      ['library', 'root'],
    )
    assert.deepEqual(state.missingMods, [
      {
        uuid: 'missing-leaf',
        name: 'Library 的依赖',
        sources: ['Library'],
      },
    ])
  })

  test('case 3', () => {
    resetStore()

    const rootA = mod({
      uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      name: 'Root A',
      dependencies: ['missing-shared'],
      isActive: true,
    })
    const rootB = mod({
      uuid: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      name: 'Root B',
      dependencies: ['missing-shared'],
      isActive: true,
    })
    const stable = mod({
      uuid: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      name: 'Stable',
      isActive: true,
    })

    useModStore.setState({
      allMods: [rootA, rootB, stable],
      activeMods: [rootA, rootB, stable],
      inactiveMods: [],
      adventureMods: [],
      selectedAdventureModUuid: null,
      missingMods: [
        {
          uuid: 'missing-shared',
          name: 'Missing Shared',
          sources: ['Root A', 'Root B'],
        },
      ],
    })

    const result = useModStore.getState().removeModsBlockedByMissingDependencies()
    const state = useModStore.getState()

    assert.equal(result.removedCount, 2)
    assert.equal(result.remainingMissingCount, 0)
    assert.deepEqual(
      state.activeMods.map((item) => item.name),
      ['Stable'],
    )
    assert.deepEqual(
      state.inactiveMods.map((item) => item.name),
      ['Root A', 'Root B'],
    )
    assert.deepEqual(state.missingMods, [])
  })
})
