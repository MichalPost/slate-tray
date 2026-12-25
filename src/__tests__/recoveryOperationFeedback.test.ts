import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { describeRecoveryOperationFeedback } from '../lib/recoveryOperationFeedback'

describe('recoveryOperationFeedback', () => {
  test('case 1', () => {
    const result = describeRecoveryOperationFeedback({
      tone: 'ok',
      title: '当前界面顺序与游戏实际顺序一致',
      detail: 'detail',
      recommendedAction: 'none',
    })

    assert.deepEqual(result, {
      level: 'success',
      message: '当前界面顺序已回到可信状态。',
      followUpAction: 'none',
    })
  })

  test('case 2', () => {
    const result = describeRecoveryOperationFeedback({
      tone: 'ok',
      title: '当前界面顺序与游戏实际顺序一致',
      detail: 'detail',
      recommendedAction: 'restore-latest-order-snapshot',
    })

    assert.equal(result.level, 'success')
    assert.match(result.message, /游戏实际顺序对齐/)
    assert.equal(result.followUpAction, 'restore-latest-order-snapshot')
  })

  test('case 3', () => {
    const result = describeRecoveryOperationFeedback({
      tone: 'warning',
      title: '当前界面顺序已偏离游戏实际顺序',
      detail: 'detail',
      recommendedAction: 'restore-last-deployed-order',
    })

    assert.equal(result.level, 'warning')
    assert.match(result.message, /恢复最近已部署顺序/)
    assert.equal(result.followUpAction, 'restore-last-deployed-order')
  })

  test('case 4', () => {
    const result = describeRecoveryOperationFeedback({
      tone: 'warning',
      title: '当前界面顺序已经偏离最近恢复点',
      detail: 'detail',
      recommendedAction: 'restore-latest-order-snapshot',
    })

    assert.equal(result.level, 'warning')
    assert.match(result.message, /恢复最近顺序快照/)
    assert.equal(result.followUpAction, 'restore-latest-order-snapshot')
  })

  test('case 5', () => {
    const result = describeRecoveryOperationFeedback({
      tone: 'warning',
      title: '当前界面顺序缺少可信的游戏侧锚点',
      detail: 'detail',
      recommendedAction: 'rollback-or-backup',
    })

    assert.equal(result.level, 'warning')
    assert.match(result.message, /modsettings 备份/)
    assert.equal(result.followUpAction, 'rollback-or-backup')
  })

  test('case 6', () => {
    const result = describeRecoveryOperationFeedback({
      tone: 'warning',
      title: '当前界面顺序看起来与最近部署记录一致',
      detail: '当前界面顺序和最近部署记录一致，但还需要重新导出到游戏重建恢复链。',
      recommendedAction: 'none',
    })

    assert.deepEqual(result, {
      level: 'warning',
      message: '当前界面顺序和最近部署记录一致，但还需要重新导出到游戏重建恢复链。',
      followUpAction: 'none',
    })
  })

  test('case 7', () => {
    const result = describeRecoveryOperationFeedback({
      tone: 'warning',
      title: '当前界面顺序看起来与最近部署记录一致',
      detail: 'detail',
      recommendedAction: 'rebuild-recovery-chain',
    })

    assert.deepEqual(result, {
      level: 'warning',
      message:
        '当前顺序大概率仍然正确，但恢复链还不完整；建议先创建一份备份，再重新导出到游戏补齐最近部署快照。',
      followUpAction: 'rebuild-recovery-chain',
    })
  })
})
