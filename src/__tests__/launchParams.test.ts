import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { appendLaunchParam, LAUNCH_PARAM_PRESETS } from '../lib/launchParams'

describe('launchParams', () => {
  test('launchParams core contract', () => {
    assert.equal(appendLaunchParam('', '-continueGame'), '-continueGame')
    assert.equal(appendLaunchParam('  ', '-storylog 1'), '-storylog 1')
    assert.equal(appendLaunchParam('-continueGame', '-storylog 1'), '-continueGame -storylog 1')
    assert.equal(
      appendLaunchParam('-continueGame -storylog 1', '-storylog 1'),
      '-continueGame -storylog 1',
    )
    assert.equal(appendLaunchParam('-continueGame', '   '), '-continueGame')

    assert.ok(LAUNCH_PARAM_PRESETS.some((param) => param.name === '-continueGame'))
    assert.ok(LAUNCH_PARAM_PRESETS.some((param) => param.name === '-storylog 1'))
    assert.ok(LAUNCH_PARAM_PRESETS.some((param) => param.debugOnly))
  })
})
