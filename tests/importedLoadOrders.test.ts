import assert from 'node:assert/strict'
import { mergeImportedLoadOrders } from '../src/lib/importedLoadOrders'
import type { LoadOrder } from '../src/types'

function order(name: string, uuids: string[], filePath?: string): LoadOrder {
  return {
    name,
    filePath,
    isModSettings: false,
    order: uuids.map((uuid) => ({ uuid, name: uuid })),
  }
}

{
  const existing = [order('Saved Order', ['a', 'b'], 'C:\\Orders\\Saved Order.json')]
  const result = mergeImportedLoadOrders(existing, [order('Imported Order', ['c', 'd'])], 'c\nd')

  assert.equal(result.orders.length, 2)
  assert.equal(result.selectedIndex, 1)
  assert.equal(result.orders[1].filePath, undefined)
  assert.equal(result.orders[1].name, 'Imported Order')
}

{
  const existing = [order('Imported Order', ['c', 'd'])]
  const result = mergeImportedLoadOrders(existing, [order('Imported Order', ['c', 'd'])], 'c\nd')

  assert.equal(result.orders.length, 1)
  assert.equal(result.selectedIndex, 0)
  assert.equal(result.orders[0].name, 'Imported Order')
}

{
  const existing = [order('Imported Order', ['C', 'D'])]
  const result = mergeImportedLoadOrders(existing, [order('Imported Order', ['c', 'd'])], 'c\nd')

  assert.equal(result.orders.length, 1)
  assert.equal(result.selectedIndex, 0)
}

{
  const existing = [order('Saved Order', ['a', 'b'], 'C:\\Orders\\Saved Order.json')]
  const result = mergeImportedLoadOrders(existing, [order('Imported Copy', ['a', 'b'])], 'a\nb')

  assert.equal(result.orders.length, 1)
  assert.equal(result.selectedIndex, 0)
  assert.equal(result.orders[0].filePath, 'C:\\Orders\\Saved Order.json')
  assert.equal(result.orders[0].name, 'Saved Order')
}

{
  const result = mergeImportedLoadOrders(
    [],
    [order('External Order', ['m', 'n'], 'D:\\Downloads\\External Order.json')],
    'm\nn',
  )

  assert.equal(result.orders.length, 1)
  assert.equal(result.selectedIndex, 0)
  assert.equal(result.orders[0].filePath, 'D:\\Downloads\\External Order.json')
}

{
  const existing = [order('Existing', ['x'])]
  const imported = [order('Other', ['y']), order('Preferred', ['z'])]
  const result = mergeImportedLoadOrders(existing, imported, 'z')

  assert.equal(result.orders.length, 3)
  assert.equal(result.selectedIndex, 2)
  assert.equal(result.orders[2].name, 'Preferred')
}
