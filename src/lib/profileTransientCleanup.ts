export function shouldResetTransientImportState(input: {
  previousProfilePath: string
  nextProfilePath: string
}) {
  const previousProfilePath = input.previousProfilePath.trim().toLowerCase()
  const nextProfilePath = input.nextProfilePath.trim().toLowerCase()

  return previousProfilePath !== nextProfilePath
}
