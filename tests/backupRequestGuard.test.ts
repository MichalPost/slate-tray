import assert from 'node:assert/strict'
import {
  shouldApplyBackupRequestResult,
  shouldReportBackupRequestError,
} from '../src/lib/backupRequestGuard'

{
  assert.equal(
    shouldApplyBackupRequestResult({
      requestId: 3,
      latestRequestId: 3,
      requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      currentProfilePath: 'c:\\profiles\\public\\modsettings.lsx',
    }),
    true,
  )
}

{
  assert.equal(
    shouldApplyBackupRequestResult({
      requestId: 2,
      latestRequestId: 3,
      requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
    }),
    false,
  )
}

{
  assert.equal(
    shouldApplyBackupRequestResult({
      requestId: 3,
      latestRequestId: 3,
      requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      currentProfilePath: 'C:\\Profiles\\Honour\\modsettings.lsx',
    }),
    false,
  )
}

{
  assert.equal(
    shouldReportBackupRequestError({
      requestId: 3,
      latestRequestId: 3,
      requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
    }),
    true,
  )
}

{
  assert.equal(
    shouldReportBackupRequestError({
      requestId: 2,
      latestRequestId: 3,
      requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
    }),
    false,
  )
}
