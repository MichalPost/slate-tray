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
    assert.equal(
      summarizeBuildArtifactCheck({
        releaseDirExists: false,
        bundleDirExists: false,
        bundleEntryCount: 0,
      }),
      'Tauri build did not produce src-tauri/target/release.',
    )

    assert.equal(
      summarizeBuildArtifactCheck({
        releaseDirExists: true,
        bundleDirExists: false,
        bundleEntryCount: 0,
      }),
      'Tauri build did not produce src-tauri/target/release/bundle.',
    )

    assert.equal(
      summarizeBuildArtifactCheck({
        releaseDirExists: true,
        bundleDirExists: true,
        bundleEntryCount: 0,
      }),
      'Tauri build bundle directory is empty.',
    )

    assert.equal(
      summarizeBuildArtifactCheck({
        releaseDirExists: true,
        bundleDirExists: true,
        bundleEntryCount: 3,
      }),
      'Tauri build artifacts verified (3 bundle entries).',
    )
  })
})
