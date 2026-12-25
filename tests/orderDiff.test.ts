import assert from 'node:assert/strict'
import {
  buildLoadOrderDiff,
  collectLoadOrderDiffSelection,
  describeLoadOrderDiff,
  formatLoadOrderDiffReport,
} from '../src/lib/orderDiff'
import type { LoadOrder, ModData } from '../src/types'

function mod(overrides: Partial<ModData> = {}): ModData {
  return {
    uuid: '11111111-1111-1111-1111-111111111111',
    name: 'Example',
    author: 'Author',
    description: '',
    version: '1',
    folder: 'ExampleFolder',
    fileName: 'Example.pak',
    modType: 'Module',
    dependencies: [],
    isActive: true,
    isForceLoaded: false,
    ...overrides,
  }
}

function loadOrder(entries: Array<{ uuid: string; name: string }>): LoadOrder {
  return {
    name: 'Saved Order',
    isModSettings: false,
    order: entries,
  }
}

{
  const summary = buildLoadOrderDiff(
    [
      mod({ uuid: 'a', name: 'Alpha' }),
      mod({ uuid: 'b', name: 'Beta' }),
      mod({ uuid: 'c', name: 'Gamma' }),
    ],
    loadOrder([
      { uuid: 'b', name: 'Beta' },
      { uuid: 'c', name: 'Gamma' },
      { uuid: 'd', name: 'Delta' },
    ]),
  )

  assert(summary)
  assert.equal(summary.sharedCount, 2)
  assert.equal(summary.unchangedCount, 0)
  assert.deepEqual(
    summary.onlyCurrent.map((entry) => entry.uuid),
    ['a'],
  )
  assert.deepEqual(
    summary.onlyTarget.map((entry) => entry.uuid),
    ['d'],
  )
  assert.deepEqual(
    summary.moved.map((entry) => entry.uuid),
    ['b', 'c'],
  )
  assert.deepEqual(collectLoadOrderDiffSelection(summary, 'currentActionable'), ['a', 'b', 'c'])
  assert.equal(describeLoadOrderDiff(summary).primarySelection, 'onlyTarget')
}

{
  const summary = buildLoadOrderDiff(
    [mod({ uuid: 'a', name: 'Alpha' })],
    loadOrder([{ uuid: 'a', name: 'Alpha' }]),
  )

  assert(summary)
  assert.equal(summary.sharedCount, 1)
  assert.equal(summary.unchangedCount, 1)
  assert.equal(formatLoadOrderDiffReport('Saved Order', summary).includes('位置变化: 0 个'), true)
  assert.equal(formatLoadOrderDiffReport('Saved Order', summary).includes('两边共有: 1 个'), true)
  assert.deepEqual(collectLoadOrderDiffSelection(summary, 'onlyCurrent'), [])
  assert.deepEqual(collectLoadOrderDiffSelection(summary, 'onlyTarget'), [])
  assert.deepEqual(collectLoadOrderDiffSelection(summary, 'moved'), [])
  assert.equal(describeLoadOrderDiff(summary).tone, 'success')
}

{
  const summary = buildLoadOrderDiff(
    [mod({ uuid: 'a', name: 'Alpha' }), mod({ uuid: 'b', name: 'Beta' })],
    loadOrder([{ uuid: 'b', name: 'Beta' }]),
  )

  assert(summary)
  assert.equal(formatLoadOrderDiffReport('Saved Order', summary).includes('Alpha (a)'), true)
  assert.deepEqual(collectLoadOrderDiffSelection(summary, 'onlyCurrent'), ['a'])
  assert.equal(describeLoadOrderDiff(summary).primarySelection, 'currentActionable')
}

{
  const summary = buildLoadOrderDiff(
    [mod({ uuid: ' A ', name: 'Alpha' }), mod({ uuid: 'b', name: 'Beta' })],
    loadOrder([
      { uuid: 'a', name: 'Alpha' },
      { uuid: ' B ', name: 'Beta' },
    ]),
  )

  assert(summary)
  assert.equal(summary.sharedCount, 2)
  assert.equal(summary.onlyCurrent.length, 0)
  assert.equal(summary.onlyTarget.length, 0)
  assert.equal(summary.moved.length, 0)
}

{
  const summary = buildLoadOrderDiff(
    [
      mod({ uuid: 'a', name: 'Alpha' }),
      mod({ uuid: 'b', name: 'Beta' }),
      mod({ uuid: 'c', name: 'Gamma' }),
    ],
    loadOrder([
      { uuid: 'a', name: 'Alpha' },
      { uuid: 'c', name: 'Gamma' },
      { uuid: 'b', name: 'Beta' },
    ]),
  )

  assert(summary)
  const recommendation = describeLoadOrderDiff(summary)
  assert.equal(recommendation.tone, 'info')
  assert.equal(recommendation.primarySelection, 'moved')
}

{
  const summary = buildLoadOrderDiff(
    [
      mod({ uuid: 'a', name: 'Alpha' }),
      mod({ uuid: 'b', name: 'Beta' }),
      mod({ uuid: 'c', name: 'Gamma' }),
    ],
    loadOrder([
      { uuid: 'b', name: 'Beta' },
      { uuid: 'c', name: 'Gamma' },
    ]),
  )

  assert(summary)
  const recommendation = describeLoadOrderDiff(summary)
  assert.equal(recommendation.tone, 'warning')
  assert.equal(recommendation.primarySelection, 'currentActionable')
}
