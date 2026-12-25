import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  describeProfileWritebackFailure,
  ProfileWritebackError,
} from '../lib/profileWritebackFailure'

describe('profileWritebackFailure', () => {
  test('case 1', () => {
    const result = describeProfileWritebackFailure({
      actionLabel: '回写当前 profile',
      error: new ProfileWritebackError({
        stage: 'backup',
        originalMessage: 'Access denied',
      }),
    })

    assert.deepEqual(result, {
      level: 'error',
      message:
        '回写当前 profile失败：未能先创建写回前备份。请先检查当前 Profile 路径、权限或磁盘状态后再重试。原始错误：Access denied',
      shouldOpenRecoveryCenter: false,
      shouldOpenBackups: false,
      followUpAction: 'none',
    })
  })

  test('case 2', () => {
    const result = describeProfileWritebackFailure({
      actionLabel: '回写当前 profile',
      error: new ProfileWritebackError({
        stage: 'write',
        backupPath: 'C:\\Backup\\Public.bak',
        originalMessage: 'Write failed',
      }),
    })

    assert.deepEqual(result, {
      level: 'error',
      message:
        '回写当前 profile失败，但写回前备份已经创建。 已创建的写回前备份：C:\\Backup\\Public.bak。建议先直接打开 modsettings 备份列表恢复到刚才的状态，再决定是否进入恢复中心继续排查。原始错误：Write failed',
      shouldOpenRecoveryCenter: false,
      shouldOpenBackups: true,
      followUpAction: 'open-backups',
    })
  })

  test('case 3', () => {
    const result = describeProfileWritebackFailure({
      actionLabel: '回写当前 profile',
      error: new ProfileWritebackError({
        stage: 'follow-up',
        backupPath: 'C:\\Backup\\Public.bak',
        originalMessage: 'Refresh failed',
      }),
    })

    assert.deepEqual(result, {
      level: 'warning',
      message:
        '回写当前 profile已完成，但后续同步没有全部成功。写回前备份已经创建；如需撤销或核对当前状态，可直接打开恢复中心。原始错误：Refresh failed',
      shouldOpenRecoveryCenter: true,
      shouldOpenBackups: false,
      followUpAction: 'open-recovery-center',
    })
  })

  test('case 4', () => {
    const result = describeProfileWritebackFailure({
      actionLabel: '回写当前 profile',
      error: new Error('Unknown'),
    })

    assert.deepEqual(result, {
      level: 'error',
      message: '回写当前 profile失败：Error: Unknown',
      shouldOpenRecoveryCenter: false,
      shouldOpenBackups: false,
      followUpAction: 'none',
    })
  })

  test('case 5', () => {
    const result = describeProfileWritebackFailure({
      actionLabel: '回写当前 profile',
      error: new ProfileWritebackError({
        stage: 'write',
        originalMessage: 'Write failed',
      }),
    })

    assert.equal(result.shouldOpenBackups, true)
    assert.equal(result.message.includes('已创建的写回前备份：'), false)
  })
})
