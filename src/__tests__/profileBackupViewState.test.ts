import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { shouldAutoReloadBackupsForProfileChange } from '../lib/profileBackupViewState'

describe('profileBackupViewState', () => {
  test('case 1', () => {
    assert.equal(
      shouldAutoReloadBackupsForProfileChange({
        modSettingsBackupsOpen: false,
        recoveryCenterOpen: false,
        hasProfilePath: true,
        hasProfilesPath: true,
      }),
      false,
    )
  })

  test('case 2', () => {
    assert.equal(
      shouldAutoReloadBackupsForProfileChange({
        modSettingsBackupsOpen: true,
        recoveryCenterOpen: false,
        hasProfilePath: true,
        hasProfilesPath: true,
      }),
      true,
    )
  })

  test('case 3', () => {
    assert.equal(
      shouldAutoReloadBackupsForProfileChange({
        modSettingsBackupsOpen: false,
        recoveryCenterOpen: true,
        hasProfilePath: true,
        hasProfilesPath: true,
      }),
      true,
    )
  })

  test('case 4', () => {
    assert.equal(
      shouldAutoReloadBackupsForProfileChange({
        modSettingsBackupsOpen: true,
        recoveryCenterOpen: true,
        hasProfilePath: false,
        hasProfilesPath: true,
      }),
      false,
    )
  })

  test('case 5', () => {
    assert.equal(
      shouldAutoReloadBackupsForProfileChange({
        modSettingsBackupsOpen: true,
        recoveryCenterOpen: false,
        hasProfilePath: true,
        hasProfilesPath: false,
      }),
      false,
    )
  })
})
