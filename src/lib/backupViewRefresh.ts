export function shouldRefreshBackupViews(input: {
  modSettingsBackupsOpen: boolean
  recoveryCenterOpen: boolean
}) {
  return input.modSettingsBackupsOpen || input.recoveryCenterOpen
}
