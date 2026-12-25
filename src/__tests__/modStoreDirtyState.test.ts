import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { useModStore } from '../stores/modStore'
import type { ModData } from '../types'

describe('modStoreDirtyState', () => {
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

  test('case 1', () => {
    resetStore()

    const active = mod({ uuid: 'active', name: 'Active' })
    const inactive = mod({ uuid: 'inactive', name: 'Inactive', isActive: false })

    useModStore.setState({
      allMods: [active, inactive],
      activeMods: [active],
      inactiveMods: [inactive],
    })

    useModStore.getState().markCurrentOrderSaved('测试顺序')
    assert.equal(useModStore.getState().hasUnsavedOrderChanges, false)
    assert.equal(useModStore.getState().currentOrderReferenceName, '测试顺序')

    useModStore.getState().activateMod('inactive')
    assert.equal(useModStore.getState().hasUnsavedOrderChanges, true)

    useModStore.getState().markCurrentOrderSaved('测试顺序')
    assert.equal(useModStore.getState().hasUnsavedOrderChanges, false)
  })

  test('case 2', () => {
    resetStore()

    const first = mod({ uuid: 'first', name: 'First' })
    const second = mod({ uuid: 'second', name: 'Second' })

    useModStore.setState({
      allMods: [first, second],
      activeMods: [first, second],
      inactiveMods: [],
    })

    useModStore.getState().markCurrentOrderSaved('初始顺序')
    useModStore.getState().reorderActiveMods([second, first])
    assert.equal(useModStore.getState().hasUnsavedOrderChanges, true)

    useModStore.getState().markCurrentOrderSaved('重排后')
    assert.equal(useModStore.getState().hasUnsavedOrderChanges, false)
    assert.equal(useModStore.getState().currentOrderReferenceName, '重排后')
  })

  test('case 3', () => {
    resetStore()

    const first = mod({ uuid: 'first', name: 'First' })
    const second = mod({ uuid: 'second', name: 'Second', isActive: false })

    useModStore.setState({
      allMods: [first, second],
      activeMods: [first],
      inactiveMods: [second],
      currentOrderReferenceName: '当前顺序',
    })

    useModStore.getState().captureOrderSnapshot('测试快照')
    useModStore.getState().activateMod('second')
    assert.equal(
      useModStore
        .getState()
        .activeMods.map((mod) => mod.uuid)
        .join(','),
      'first,second',
    )

    const restored = useModStore.getState().restoreLastOrderSnapshot()
    assert.equal(restored, true)
    assert.deepEqual(
      useModStore.getState().activeMods.map((mod) => mod.uuid),
      ['first'],
    )
    assert.deepEqual(
      useModStore.getState().inactiveMods.map((mod) => mod.uuid),
      ['second'],
    )
    assert.equal(useModStore.getState().hasUnsavedOrderChanges, true)
    assert.equal(useModStore.getState().lastOrderSnapshot?.reason, '测试快照')
    assert.equal(useModStore.getState().orderSnapshots.length, 1)
  })

  test('case 4', () => {
    resetStore()

    const first = mod({ uuid: 'first', name: 'First' })
    const second = mod({ uuid: 'second', name: 'Second' })
    const third = mod({ uuid: 'third', name: 'Third', isActive: false })

    useModStore.setState({
      allMods: [first, second, third],
      activeMods: [first],
      inactiveMods: [second, third].map((item) => ({ ...item, isActive: false })),
    })

    useModStore.getState().captureOrderSnapshot('初始')
    useModStore.getState().activateMod('second')
    useModStore.getState().captureOrderSnapshot('第二步')
    useModStore.getState().activateMod('third')

    const snapshotId = useModStore.getState().orderSnapshots[1]?.id
    assert.ok(snapshotId)

    const restored = useModStore.getState().restoreOrderSnapshot(snapshotId!)
    assert.equal(restored, true)
    assert.deepEqual(
      useModStore.getState().activeMods.map((mod) => mod.uuid),
      ['first'],
    )
    assert.equal(useModStore.getState().lastOrderSnapshot?.reason, '初始')
  })

  test('case 5', () => {
    resetStore()

    const active = mod({ uuid: 'active', name: 'Active' })
    const inactive = mod({ uuid: 'inactive', name: 'Inactive', isActive: false })

    useModStore.setState({
      allMods: [active, inactive],
      activeMods: [active],
      inactiveMods: [inactive],
    })

    for (let i = 0; i < 10; i += 1) {
      useModStore.getState().captureOrderSnapshot(`快照 ${i + 1}`)
    }

    assert.equal(useModStore.getState().orderSnapshots.length, 8)
    assert.equal(useModStore.getState().orderSnapshots[0]?.reason, '快照 10')
    assert.equal(useModStore.getState().orderSnapshots[7]?.reason, '快照 3')
  })
})
