import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { shouldResetTransientImportState } from '../lib/profileTransientCleanup'

describe('profileTransientCleanup', () => {
  test('case 1', () => {
    assert.equal(
      shouldResetTransientImportState({
        previousProfilePath: '',
        nextProfilePath: '',
      }),
      false,
    )
  })

  test('case 2', () => {
    assert.equal(
      shouldResetTransientImportState({
        previousProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        nextProfilePath: 'c:\\profiles\\public\\modsettings.lsx',
      }),
      false,
    )
  })

  test('case 3', () => {
    assert.equal(
      shouldResetTransientImportState({
        previousProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        nextProfilePath: 'C:\\Profiles\\Honour\\modsettings.lsx',
      }),
      true,
    )
  })

  test('case 4', () => {
    assert.equal(
      shouldResetTransientImportState({
        previousProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        nextProfilePath: '',
      }),
      true,
    )
  })
})
