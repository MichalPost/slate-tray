import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { useUIStore } from '../stores/uiStore'

describe('uiSelectionSync', () => {
  function resetStore() {
    useUIStore.setState({
      selectedActiveMod: null,
      selectedInactiveMod: null,
      selectedActiveMods: [],
      selectedInactiveMods: [],
    })
  }

  test('case 1', () => {
    resetStore()

    useUIStore.setState({
      selectedActiveMod: 'active-b',
      selectedInactiveMod: 'inactive-b',
      selectedActiveMods: ['active-a', 'active-b', 'active-missing'],
      selectedInactiveMods: ['inactive-missing', 'inactive-b'],
    })

    useUIStore
      .getState()
      .syncSelectedMods(['active-a', 'active-b', 'active-c'], ['inactive-a', 'inactive-b'])

    const state = useUIStore.getState()
    assert.deepEqual(state.selectedActiveMods, ['active-a', 'active-b'])
    assert.equal(state.selectedActiveMod, 'active-b')
    assert.deepEqual(state.selectedInactiveMods, ['inactive-b'])
    assert.equal(state.selectedInactiveMod, 'inactive-b')
  })

  test('case 2', () => {
    resetStore()

    useUIStore.setState({
      selectedActiveMod: 'active-missing',
      selectedInactiveMod: 'inactive-missing',
      selectedActiveMods: ['active-missing'],
      selectedInactiveMods: ['inactive-missing'],
    })

    useUIStore.getState().syncSelectedMods(['active-a', 'active-b'], [])

    const state = useUIStore.getState()
    assert.deepEqual(state.selectedActiveMods, [])
    assert.equal(state.selectedActiveMod, null)
    assert.deepEqual(state.selectedInactiveMods, [])
    assert.equal(state.selectedInactiveMod, null)
  })
})
