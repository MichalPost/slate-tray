import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  shouldApplyBackupRequestResult,
  shouldReportBackupRequestError,
} from '../lib/backupRequestGuard'

describe('backupRequestGuard', () => {
  test('case 1', () => {
    assert.equal(
      shouldApplyBackupRequestResult({
        requestId: 3,
        latestRequestId: 3,
        requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        currentProfilePath: 'c:\\profiles\\public\\modsettings.lsx',
      }),
      true,
    )
  })

  test('case 2', () => {
    assert.equal(
      shouldApplyBackupRequestResult({
        requestId: 2,
        latestRequestId: 3,
        requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      }),
      false,
    )
  })

  test('case 3', () => {
    assert.equal(
      shouldApplyBackupRequestResult({
        requestId: 3,
        latestRequestId: 3,
        requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        currentProfilePath: 'C:\\Profiles\\Honour\\modsettings.lsx',
      }),
      false,
    )
  })

  test('case 4', () => {
    assert.equal(
      shouldReportBackupRequestError({
        requestId: 3,
        latestRequestId: 3,
        requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      }),
      true,
    )
  })

  test('case 5', () => {
    assert.equal(
      shouldReportBackupRequestError({
        requestId: 2,
        latestRequestId: 3,
        requestedProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
        currentProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      }),
      false,
    )
  })
})
