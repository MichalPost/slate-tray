export type ReleaseVerificationOptions = {
  includeBuild: boolean
  includeSidecarSmoke: boolean
  includeTauriTests: boolean
}

export function getReleaseVerificationCommands(options: ReleaseVerificationOptions) {
  const steps = ['pnpm test:frontend', 'pnpm test:sidecar']

  if (options.includeTauriTests) {
    steps.push('pnpm test:tauri')
  }

  if (options.includeSidecarSmoke) {
    steps.push('pnpm sidecar:smoke')
  }

  if (options.includeBuild) {
    steps.push('pnpm tauri:build')
  }

  return steps
}

export function formatReleaseVerificationChecklist(options: ReleaseVerificationOptions) {
  return getReleaseVerificationCommands(options).join('\n')
}

export function summarizeBuildArtifactCheck(result: {
  releaseDirExists: boolean
  bundleDirExists: boolean
  bundleEntryCount: number
}) {
  if (!result.releaseDirExists) {
    return 'Tauri build did not produce src-tauri/target/release.'
  }

  if (!result.bundleDirExists) {
    return 'Tauri build did not produce src-tauri/target/release/bundle.'
  }

  if (result.bundleEntryCount === 0) {
    return 'Tauri build bundle directory is empty.'
  }

  return `Tauri build artifacts verified (${result.bundleEntryCount} bundle entries).`
}
