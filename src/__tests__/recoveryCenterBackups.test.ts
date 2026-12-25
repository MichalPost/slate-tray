import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { describeRecoveryCenterBackups } from '../lib/recoveryCenterBackups'
import type { ModSettingsBackupInfo } from '../types'

describe('recoveryCenterBackups', () => {
  function backup(fileName: string, createdAt: number): ModSettingsBackupInfo {
    return {
      fileName,
      filePath: `C:\\Profiles\\Public\\Backups\\${fileName}`,
      createdAt,
      size: 1024,
    }
  }

  test('case 1', () => {
    const result = describeRecoveryCenterBackups({
      backupsLoading: true,
      backups: [],
      expanded: false,
    })

    assert.deepEqual(result, {
      canToggleExpanded: false,
      toggleLabel: '展开最近备份',
      visibleBackups: [],
      emptyMessage: '正在读取备份...',
    })
  })

  test('case 2', () => {
    const result = describeRecoveryCenterBackups({
      backupsLoading: false,
      backups: [],
      expanded: false,
    })

    assert.deepEqual(result, {
      canToggleExpanded: false,
      toggleLabel: '展开最近备份',
      visibleBackups: [],
      emptyMessage: '当前 profile 还没有可恢复的备份。',
    })
  })

  test('case 3', () => {
    const result = describeRecoveryCenterBackups({
      backupsLoading: false,
      backups: [backup('Backup-3', 3), backup('Backup-2', 2), backup('Backup-1', 1)],
      expanded: false,
    })

    assert.equal(result.canToggleExpanded, true)
    assert.equal(result.toggleLabel, '展开最近备份')
    assert.deepEqual(
      result.visibleBackups.map((item) => item.fileName),
      ['Backup-3'],
    )
  })

  test('case 4', () => {
    const result = describeRecoveryCenterBackups({
      backupsLoading: false,
      backups: [backup('Backup-3', 3), backup('Backup-2', 2), backup('Backup-1', 1)],
      expanded: true,
    })

    assert.equal(result.canToggleExpanded, true)
    assert.equal(result.toggleLabel, '收起最近备份')
    assert.deepEqual(
      result.visibleBackups.map((item) => item.fileName),
      ['Backup-3', 'Backup-2', 'Backup-1'],
    )
  })
})
