import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  formatReleaseVerificationChecklist,
  getReleaseVerificationCommands,
  summarizeBuildArtifactCheck,
} from '../lib/releaseVerification'

describe('releaseVerification', () => {
  test('case 1', () => {
    const text = formatReleaseVerificationChecklist({
      includeBuild: true,
      includeSidecarSmoke: true,
      includeTauriTests: true,
    })

    assert.equal(text.includes('bun test ./src'), true)
    assert.equal(text.includes('bun run sidecar:build'), true)
    assert.equal(text.includes('bun run test:tauri'), true)
    assert.equal(text.includes('bun run sidecar:smoke'), true)
    assert.equal(text.includes('bun run tauri:build'), true)
  })

  test('case 2', () => {
    const commands = getReleaseVerificationCommands({
      includeBuild: false,
      includeSidecarSmoke: true,
      includeTauriTests: false,
    })

    assert.deepEqual(commands, ['bun test ./src', 'bun run sidecar:build', 'bun run sidecar:smoke'])
  })

  test('case 3', () => {
    assert.deepEqual(
      summarizeBuildArtifactCheck({
        releaseDirExists: false,
        bundleDirExists: false,
        installerFiles: [],
      }),
      {
        ready: false,
        summary: '未找到 src-tauri/target/release 构建输出目录',
      },
    )

    assert.deepEqual(
      summarizeBuildArtifactCheck({
        releaseDirExists: true,
        bundleDirExists: false,
        installerFiles: [],
      }),
      {
        ready: false,
        summary: '未在 src-tauri/target/release/bundle 中检测到 Windows 安装包 (.exe / .msi)',
      },
    )

    assert.deepEqual(
      summarizeBuildArtifactCheck({
        releaseDirExists: true,
        bundleDirExists: true,
        installerFiles: [],
      }),
      {
        ready: false,
        summary: '未在 src-tauri/target/release/bundle 中检测到 Windows 安装包 (.exe / .msi)',
      },
    )

    assert.deepEqual(
      summarizeBuildArtifactCheck({
        releaseDirExists: true,
        bundleDirExists: true,
        installerFiles: ['app_3.0.0_x64-setup.exe', 'app_3.0.0_x64_zh-CN.msi'],
      }),
      {
        ready: true,
        summary: '已就绪：检测到 2 个安装包产物 (app_3.0.0_x64-setup.exe, app_3.0.0_x64_zh-CN.msi)',
      },
    )
  })
})
