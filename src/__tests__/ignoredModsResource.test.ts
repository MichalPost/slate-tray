import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  findIgnoredBuiltinMod,
  ignoredBuiltinMods,
  ignoredBuiltinPaths,
  ignoredDependencyUuids,
  isIgnoredDependency,
} from '../config/ignoredMods'

describe('ignoredModsResource', () => {
  test('ignoredModsResource core contract', () => {
    assert.ok(ignoredDependencyUuids.has('991c9c7a-fb80-40cb-8f0d-b92d4e80e9b1'))
    assert.equal(isIgnoredDependency('55EF175C-59E3-B44B-3FB2-8F86ACC5D550'), true)
    assert.deepEqual(ignoredBuiltinPaths, ['Game/GUI/Assets'])

    const gustavX = findIgnoredBuiltinMod('cb555efe-2d9e-131f-8195-a89329d218ea')
    assert.equal(gustavX?.name, 'GustavX')
    assert.deepEqual(gustavX?.tags, ['Campaign'])

    const photoMode = findIgnoredBuiltinMod('55ef175c-59e3-b44b-3fb2-8f86acc5d550')
    assert.equal(photoMode?.folder, 'PhotoMode')

    assert.ok(ignoredBuiltinMods.length >= 18)
  })
})
