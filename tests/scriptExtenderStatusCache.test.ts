import assert from 'node:assert/strict'
import {
  clearScriptExtenderStatusCache,
  getCachedScriptExtenderStatus,
} from '../src/lib/scriptExtenderStatusCache'
import type { ScriptExtenderInstallStatus } from '../src/types'

function status(installed: boolean): ScriptExtenderInstallStatus {
  return {
    installed,
    detectedFiles: [],
    message: installed ? 'ok' : 'missing',
  }
}

{
  clearScriptExtenderStatusCache()
  let callCount = 0

  const first = await getCachedScriptExtenderStatus({
    gameExecutablePath: 'C:\\BG3\\bin\\bg3.exe',
    gameDataPath: 'C:\\BG3\\Data',
    load: async () => {
      callCount += 1
      return status(false)
    },
  })

  const second = await getCachedScriptExtenderStatus({
    gameExecutablePath: 'C:\\BG3\\bin\\bg3.exe',
    gameDataPath: 'C:\\BG3\\Data',
    load: async () => {
      callCount += 1
      return status(true)
    },
  })

  assert.equal(callCount, 1)
  assert.equal(first.installed, false)
  assert.equal(second.installed, false)
}

{
  clearScriptExtenderStatusCache()
  let callCount = 0

  await getCachedScriptExtenderStatus({
    gameExecutablePath: 'C:\\BG3\\bin\\bg3.exe',
    gameDataPath: 'C:\\BG3\\Data',
    load: async () => {
      callCount += 1
      return status(false)
    },
  })

  await getCachedScriptExtenderStatus({
    gameExecutablePath: 'D:\\Other\\bg3.exe',
    gameDataPath: 'D:\\Other\\Data',
    load: async () => {
      callCount += 1
      return status(true)
    },
  })

  assert.equal(callCount, 2)
}
