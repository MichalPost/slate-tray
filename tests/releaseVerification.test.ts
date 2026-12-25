import assert from 'node:assert/strict'
import {
  formatReleaseVerificationChecklist,
  getReleaseVerificationCommands,
  summarizeBuildArtifactCheck,
} from '../src/lib/releaseVerification'

{
  const text = formatReleaseVerificationChecklist({
    includeBuild: true,
    includeSidecarSmoke: true,
    includeTauriTests: true,
  })

  assert.equal(text.includes('pnpm test:frontend'), true)
  assert.equal(text.includes('pnpm test:sidecar'), true)
  assert.equal(text.includes('pnpm test:tauri'), true)
  assert.equal(text.includes('pnpm sidecar:smoke'), true)
  assert.equal(text.includes('pnpm tauri:build'), true)
}

{
  const commands = getReleaseVerificationCommands({
    includeBuild: false,
    includeSidecarSmoke: true,
    includeTauriTests: false,
  })

  assert.deepEqual(commands, ['pnpm test:frontend', 'pnpm test:sidecar', 'pnpm sidecar:smoke'])
}

{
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
}
