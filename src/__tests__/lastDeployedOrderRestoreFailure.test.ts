import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { classifyLastDeployedOrderRestoreFailure } from '../lib/lastDeployedOrderRestoreFailure'

describe('lastDeployedOrderRestoreFailure', () => {
  test('case 1', () => {
    const result = classifyLastDeployedOrderRestoreFailure({
      error: 'The system cannot find the file specified. (os error 2)',
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.deepEqual(result, {
      level: 'warning',
      message:
        '最近部署顺序快照不存在：C:\\Orders\\LastExported.json。可能是顺序目录被清理、移动，或最近部署记录已经过期。请先尝试“回滚最近部署”或恢复 modsettings 备份；确认当前顺序无误后，再重新导出到游戏以重建 LastExported 快照。',
      shouldClearSession: true,
    })
  })

  test('case 2', () => {
    const result = classifyLastDeployedOrderRestoreFailure({
      error: 'No such file or directory (os error 2)',
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.equal(result.level, 'warning')
    assert.equal(result.shouldClearSession, true)
  })

  test('case 3', () => {
    const result = classifyLastDeployedOrderRestoreFailure({
      error: 'Failed to parse load order file. Unsupported format.',
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.deepEqual(result, {
      level: 'warning',
      message:
        '最近部署顺序快照已找到，但内容无法解析：C:\\Orders\\LastExported.json。可能是文件被手动改坏、被其他工具覆盖，或格式已经不兼容。请先尝试“回滚最近部署”或恢复 modsettings 备份；如果当前界面顺序可信，再重新导出到游戏以重建 LastExported 快照。',
      shouldClearSession: true,
    })
  })

  test('case 4', () => {
    const result = classifyLastDeployedOrderRestoreFailure({
      error: 'TSV 加载顺序缺少 FileName 列',
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.equal(result.level, 'warning')
    assert.equal(result.shouldClearSession, true)
  })

  test('case 5', () => {
    const result = classifyLastDeployedOrderRestoreFailure({
      error: 'unexpected failure',
      snapshotPath: 'C:\\Orders\\LastExported.json',
    })

    assert.deepEqual(result, {
      level: 'error',
      message: '恢复最近部署顺序失败：unexpected failure',
      shouldClearSession: false,
    })
  })
})
