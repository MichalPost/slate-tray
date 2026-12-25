import assert from 'node:assert/strict'
import { shouldRefreshBackupViews } from '../src/lib/backupViewRefresh'

{
  assert.equal(
    shouldRefreshBackupViews({
      modSettingsBackupsOpen: false,
      recoveryCenterOpen: false,
    }),
    false,
  )
}

{
  assert.equal(
    shouldRefreshBackupViews({
      modSettingsBackupsOpen: true,
      recoveryCenterOpen: false,
    }),
    true,
  )
}

{
  assert.equal(
    shouldRefreshBackupViews({
      modSettingsBackupsOpen: false,
      recoveryCenterOpen: true,
    }),
    true,
  )
}

{
  assert.equal(
    shouldRefreshBackupViews({
      modSettingsBackupsOpen: true,
      recoveryCenterOpen: true,
    }),
    true,
  )
}
