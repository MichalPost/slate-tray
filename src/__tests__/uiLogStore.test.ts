import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { useUIStore } from '../stores/uiStore'

describe('uiLogStore', () => {
  function resetUIStore() {
    useUIStore.setState({
      logsOpen: false,
      logs: [],
      alerts: [],
    })
  }

  resetUIStore()

  test('case 1', () => {
    const state = useUIStore.getState()
    state.addLog('info', '开始扫描模组')

    const { logs } = useUIStore.getState()
    assert.equal(logs.length, 1)
    assert.equal(logs[0]?.level, 'info')
    assert.equal(logs[0]?.message, '开始扫描模组')
    assert.equal(typeof logs[0]?.timestamp, 'number')
  })

  resetUIStore()

  test('case 2', () => {
    const state = useUIStore.getState()
    state.addLog('warning', '导出时发现缺失依赖', '缺少 SomeMod')
    state.addLog('error', '恢复备份失败')

    const { logs } = useUIStore.getState()
    assert.equal(logs.length, 2)
    assert.equal(logs[0]?.details, '缺少 SomeMod')
    assert.equal(logs[1]?.level, 'error')
  })

  resetUIStore()

  test('case 3', () => {
    const state = useUIStore.getState()
    state.toggleLogs()
    assert.equal(useUIStore.getState().logsOpen, true)

    state.closeLogs()
    assert.equal(useUIStore.getState().logsOpen, false)

    state.openLogs()
    assert.equal(useUIStore.getState().logsOpen, true)
  })

  resetUIStore()

  test('case 4', () => {
    const state = useUIStore.getState()
    state.addAlert('success', '已导入模组', 0)

    const current = useUIStore.getState()
    assert.equal(current.alerts.length, 1)
    assert.equal(current.logs.length, 1)
    assert.equal(current.logs[0]?.message, '已导入模组')
    assert.equal(current.logs[0]?.level, 'success')
  })

  resetUIStore()

  test('case 5', () => {
    const state = useUIStore.getState()
    state.addLog('info', '扫描完成')
    state.addLog('success', '已导出顺序')
    state.clearLogs()

    const current = useUIStore.getState()
    assert.deepEqual(current.logs, [])
  })
})
