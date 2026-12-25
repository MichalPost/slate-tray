import assert from 'node:assert/strict'
import { shouldAutoReloadBackupsForProfileChange } from '../src/lib/profileBackupViewState'

{
  assert.equal(
    shouldAutoReloadBackupsForProfileChange({
      modSettingsBackupsOpen: false,
      recoveryCenterOpen: false,
      hasProfilePath: true,
      hasProfilesPath: true,
    }),
    false,
  )
}

{
  assert.equal(
    shouldAutoReloadBackupsForProfileChange({
      modSettingsBackupsOpen: true,
      recoveryCenterOpen: false,
      hasProfilePath: true,
      hasProfilesPath: true,
    }),
    true,
  )
}

{
  assert.equal(
    shouldAutoReloadBackupsForProfileChange({
      modSettingsBackupsOpen: false,
      recoveryCenterOpen: true,
      hasProfilePath: true,
      hasProfilesPath: true,
    }),
    true,
  )
}

{
  assert.equal(
    shouldAutoReloadBackupsForProfileChange({
      modSettingsBackupsOpen: true,
      recoveryCenterOpen: true,
      hasProfilePath: false,
      hasProfilesPath: true,
    }),
    false,
  )
}

{
  assert.equal(
    shouldAutoReloadBackupsForProfileChange({
      modSettingsBackupsOpen: true,
      recoveryCenterOpen: false,
      hasProfilePath: true,
      hasProfilesPath: false,
    }),
    false,
  )
}
