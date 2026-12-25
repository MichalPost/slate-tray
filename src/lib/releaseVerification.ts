export interface ReleaseVerificationOptions {
  includeBuild?: boolean
  includeSidecarSmoke?: boolean
  includeTauriTests?: boolean
}

export function getReleaseVerificationCommands(options: ReleaseVerificationOptions = {}): string[] {
  const steps = ['bun test ./src', 'bun run sidecar:build']

  if (options.includeTauriTests !== false) {
    steps.push('bun run test:tauri')
  }

  if (options.includeSidecarSmoke !== false) {
    steps.push('bun run sidecar:smoke')
  }

  if (options.includeBuild) {
    steps.push('bun run tauri:build')
  }

  return steps
}

export function formatReleaseVerificationChecklist(
  options: ReleaseVerificationOptions = {},
): string {
  const commands = getReleaseVerificationCommands(options)
  return commands.map((cmd, idx) => `${idx + 1}. ${cmd}`).join('\n')
}

export interface BuildArtifactSummaryInput {
  releaseDirExists: boolean
  bundleDirExists: boolean
  installerFiles: string[]
}

export function summarizeBuildArtifactCheck(input: BuildArtifactSummaryInput): {
  ready: boolean
  summary: string
} {
  if (!input.releaseDirExists) {
    return {
      ready: false,
      summary: '未找到 src-tauri/target/release 构建输出目录',
    }
  }
  if (!input.bundleDirExists || input.installerFiles.length === 0) {
    return {
      ready: false,
      summary: '未在 src-tauri/target/release/bundle 中检测到 Windows 安装包 (.exe / .msi)',
    }
  }
  return {
    ready: true,
    summary: `已就绪：检测到 ${input.installerFiles.length} 个安装包产物 (${input.installerFiles.join(', ')})`,
  }
}
