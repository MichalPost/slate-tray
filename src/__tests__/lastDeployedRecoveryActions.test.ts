import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildLastDeployedRecoveryActions } from '../lib/lastDeployedRecoveryActions'

describe('lastDeployedRecoveryActions', () => {
  test('case 1', () => {
    const result = buildLastDeployedRecoveryActions({
      recoveryAction: 'restore-last-deployed-order',
      canRollbackDeployment: true,
      hasBackup: true,
      backupsLoading: false,
    })

    assert.deepEqual(result, [
      {
        key: 'restore-last-deployed-order',
        label: '恢复最近已部署顺序',
        variant: 'primary',
        disabled: false,
      },
    ])
  })

  test('case 2', () => {
    const result = buildLastDeployedRecoveryActions({
      recoveryAction: 'rollback-or-backup',
      canRollbackDeployment: true,
      hasBackup: true,
      backupsLoading: false,
    })

    assert.deepEqual(result, [
      {
        key: 'rollback-deployment',
        label: '先回滚最近部署',
        variant: 'primary',
        disabled: false,
      },
      {
        key: 'restore-latest-backup',
        label: '或恢复最新备份',
        variant: 'ghost',
        disabled: false,
      },
    ])
  })

  test('case 3', () => {
    const result = buildLastDeployedRecoveryActions({
      recoveryAction: 'rollback-or-backup',
      canRollbackDeployment: false,
      hasBackup: true,
      backupsLoading: false,
    })

    assert.deepEqual(result, [
      {
        key: 'restore-latest-backup',
        label: '恢复最新备份',
        variant: 'primary',
        disabled: false,
      },
    ])
  })

  test('case 4', () => {
    const result = buildLastDeployedRecoveryActions({
      recoveryAction: 'rollback-or-backup',
      canRollbackDeployment: false,
      hasBackup: false,
      backupsLoading: false,
    })

    assert.deepEqual(result, [])
  })

  test('case 5', () => {
    const result = buildLastDeployedRecoveryActions({
      recoveryAction: 'restore-last-deployed-order',
      canRollbackDeployment: false,
      hasBackup: false,
      backupsLoading: false,
    })

    assert.deepEqual(result, [
      {
        key: 'restore-last-deployed-order',
        label: '恢复最近已部署顺序',
        variant: 'primary',
        disabled: false,
      },
    ])
  })

  test('case 6', () => {
    const result = buildLastDeployedRecoveryActions({
      recoveryAction: 'rollback-or-backup',
      canRollbackDeployment: true,
      hasBackup: true,
      backupsLoading: true,
    })

    assert.deepEqual(result, [
      {
        key: 'rollback-deployment',
        label: '先回滚最近部署',
        variant: 'primary',
        disabled: false,
      },
      {
        key: 'restore-latest-backup',
        label: '或恢复最新备份',
        variant: 'ghost',
        disabled: true,
      },
    ])
  })

  test('case 7', () => {
    const result = buildLastDeployedRecoveryActions({
      recoveryAction: 'open-settings',
      canRollbackDeployment: false,
      hasBackup: false,
      backupsLoading: false,
    })

    assert.deepEqual(result, [
      {
        key: 'open-settings',
        label: '打开设置修复路径',
        variant: 'ghost',
        disabled: false,
      },
    ])
  })
})
