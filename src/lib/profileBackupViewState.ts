export function shouldAutoReloadBackupsForProfileChange(input: {
  modSettingsBackupsOpen: boolean
  recoveryCenterOpen: boolean
  hasProfilePath: boolean
  hasProfilesPath: boolean
}) {
  return (
    (input.modSettingsBackupsOpen || input.recoveryCenterOpen) &&
    input.hasProfilePath &&
    input.hasProfilesPath
  )
}
