export function shouldApplyBackupRequestResult(input: {
  requestId: number
  latestRequestId: number
  requestedProfilePath: string
  currentProfilePath: string
}) {
  return (
    input.requestId === input.latestRequestId &&
    normalizePath(input.requestedProfilePath) === normalizePath(input.currentProfilePath)
  )
}

export function shouldReportBackupRequestError(input: {
  requestId: number
  latestRequestId: number
  requestedProfilePath: string
  currentProfilePath: string
}) {
  return shouldApplyBackupRequestResult(input)
}

function normalizePath(path: string) {
  return path.trim().toLowerCase()
}
