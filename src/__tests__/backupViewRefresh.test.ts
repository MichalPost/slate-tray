import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { shouldRefreshBackupViews } from '../lib/backupViewRefresh'

describe('backupViewRefresh', () => {
  test('case 1', () => {
    assert.equal(
      shouldRefreshBackupViews({
        modSettingsBackupsOpen: false,
        recoveryCenterOpen: false,
      }),
      false,
    )
  })

  test('case 2', () => {
    assert.equal(
      shouldRefreshBackupViews({
        modSettingsBackupsOpen: true,
        recoveryCenterOpen: false,
      }),
      true,
    )
  })

  test('case 3', () => {
    assert.equal(
      shouldRefreshBackupViews({
        modSettingsBackupsOpen: false,
        recoveryCenterOpen: true,
      }),
      true,
    )
  })

  test('case 4', () => {
    assert.equal(
      shouldRefreshBackupViews({
        modSettingsBackupsOpen: true,
        recoveryCenterOpen: true,
      }),
      true,
    )
  })
})
