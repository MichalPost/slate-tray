import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildProfileRestoreOutcome } from '../lib/profileRestoreOutcome'

describe('profileRestoreOutcome', () => {
  test('case 1', () => {
    const outcome = buildProfileRestoreOutcome({
      successMessage: '已回滚到最近一次部署前的 modsettings 状态',
      followUpIssues: [],
    })

    assert.deepEqual(outcome, {
      level: 'success',
      message: '已回滚到最近一次部署前的 modsettings 状态',
    })
  })

  test('case 2', () => {
    const outcome = buildProfileRestoreOutcome({
      successMessage: '已恢复备份 Public.bak',
      followUpIssues: ['profile-order'],
    })

    assert.deepEqual(outcome, {
      level: 'warning',
      message: '已恢复备份 Public.bak，但当前顺序未能自动刷新。请手动重新读取当前 Profile。',
    })
  })

  test('case 3', () => {
    const outcome = buildProfileRestoreOutcome({
      successMessage: '已恢复备份 Public.bak',
      followUpIssues: ['backup-list'],
    })

    assert.deepEqual(outcome, {
      level: 'warning',
      message:
        '已恢复备份 Public.bak，但备份列表未能自动刷新。请重新打开恢复中心或手动刷新备份列表。',
    })
  })

  test('case 4', () => {
    const outcome = buildProfileRestoreOutcome({
      successMessage: '已恢复备份 Public.bak',
      followUpIssues: ['saved-orders'],
    })

    assert.deepEqual(outcome, {
      level: 'warning',
      message:
        '已恢复备份 Public.bak，但已保存顺序列表未能自动刷新。请手动刷新顺序列表或重新打开应用内顺序目录。',
    })
  })

  test('case 5', () => {
    const outcome = buildProfileRestoreOutcome({
      successMessage: '已恢复备份 Public.bak',
      followUpIssues: ['profile-order', 'backup-list'],
    })

    assert.deepEqual(outcome, {
      level: 'warning',
      message:
        '已恢复备份 Public.bak，但当前顺序未能自动刷新，且备份列表未能自动刷新。请手动重新读取当前 Profile，并重新打开恢复中心或手动刷新备份列表。',
    })
  })

  test('case 6', () => {
    const outcome = buildProfileRestoreOutcome({
      successMessage: '已回滚到最近一次部署前的 modsettings 状态',
      followUpIssues: ['profile-order', 'saved-orders', 'backup-list'],
    })

    assert.deepEqual(outcome, {
      level: 'warning',
      message:
        '已回滚到最近一次部署前的 modsettings 状态，但当前顺序未能自动刷新，已保存顺序列表未能自动刷新，且备份列表未能自动刷新。请手动重新读取当前 Profile，手动刷新顺序列表或重新打开应用内顺序目录，并重新打开恢复中心或手动刷新备份列表。',
    })
  })
})
