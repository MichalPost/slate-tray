import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { createSettingsPersistence, defaultSettings } from '../stores/settingsStore'

describe('settingsPersistence', () => {
  function createMemoryStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial))

    return {
      data,
      getItemCalls: [] as string[],
      setItemCalls: [] as Array<{ key: string; value: string }>,
      removeItemCalls: [] as string[],
      getItem(key: string) {
        this.getItemCalls.push(key)
        return data.get(key) ?? null
      },
      setItem(key: string, value: string) {
        this.setItemCalls.push({ key, value })
        data.set(key, value)
      },
      removeItem(key: string) {
        this.removeItemCalls.push(key)
        data.delete(key)
      },
    }
  }

  function createMemoryTauriStore(initial: Record<string, unknown> = {}) {
    const data = new Map(Object.entries(initial))

    return {
      data,
      getCalls: [] as string[],
      setCalls: [] as Array<{ key: string; value: unknown }>,
      saveCalls: 0,
      async get<T>(key: string) {
        this.getCalls.push(key)
        return (data.get(key) as T | undefined) ?? null
      },
      async set(key: string, value: unknown) {
        this.setCalls.push({ key, value })
        data.set(key, value)
      },
      async save() {
        this.saveCalls += 1
      },
    }
  }

  test('case 1', async () => {
    const legacySettings = { ...defaultSettings, theme: 'dark' as const }
    const legacyStorage = createMemoryStorage({
      bg3mm_app_settings: JSON.stringify(legacySettings),
    })
    const tauriStore = createMemoryTauriStore()
    const persistence = createSettingsPersistence({
      isTauriRuntime: true,
      legacyStorage,
      tauriStore,
    })

    const loaded = await persistence.load()

    assert.equal(loaded?.theme, 'dark')
    assert.deepEqual(tauriStore.getCalls, ['app_settings'])
    assert.equal(tauriStore.setCalls.length, 1)
    assert.deepEqual(tauriStore.setCalls[0], { key: 'app_settings', value: legacySettings })
    assert.equal(tauriStore.saveCalls, 1)
    assert.deepEqual(legacyStorage.removeItemCalls, ['bg3mm_app_settings'])
    assert.equal(legacyStorage.data.has('bg3mm_app_settings'), false)
  })

  test('case 2', async () => {
    const tauriSettings = { ...defaultSettings, theme: 'dark' as const }
    const legacySettings = { ...defaultSettings, theme: 'light' as const, showFileNames: true }
    const legacyStorage = createMemoryStorage({
      bg3mm_app_settings: JSON.stringify(legacySettings),
    })
    const tauriStore = createMemoryTauriStore({
      app_settings: tauriSettings,
    })
    const persistence = createSettingsPersistence({
      isTauriRuntime: true,
      legacyStorage,
      tauriStore,
    })

    const loaded = await persistence.load()

    assert.deepEqual(loaded, tauriSettings)
    assert.equal(tauriStore.setCalls.length, 0)
    assert.equal(tauriStore.saveCalls, 0)
    assert.deepEqual(legacyStorage.removeItemCalls, ['bg3mm_app_settings'])
    assert.equal(legacyStorage.data.has('bg3mm_app_settings'), false)
  })

  test('case 3', async () => {
    const legacyStorage = createMemoryStorage({
      bg3mm_app_settings: JSON.stringify({ ...defaultSettings, theme: 'light' as const }),
    })
    const tauriStore = createMemoryTauriStore()
    const persistence = createSettingsPersistence({
      isTauriRuntime: true,
      legacyStorage,
      tauriStore,
    })

    await persistence.save({ ...defaultSettings, theme: 'dark' })

    assert.equal(tauriStore.setCalls.length, 1)
    assert.equal(tauriStore.saveCalls, 1)
    assert.equal(legacyStorage.setItemCalls.length, 0)
    assert.deepEqual(legacyStorage.removeItemCalls, ['bg3mm_app_settings'])
  })
})
