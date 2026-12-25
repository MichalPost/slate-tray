import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const includeBuild = process.argv.includes('--with-build')
const commands = [
  'pnpm test:frontend',
  'pnpm test:sidecar',
  'pnpm test:tauri',
  'pnpm sidecar:smoke',
]

if (includeBuild) {
  commands.push('pnpm tauri:build')
}

for (const command of commands) {
  runCommand(command)
}

if (includeBuild) {
  verifyBuildArtifacts()
}

console.log('Release verification pipeline passed')

function runCommand(command) {
  const result =
    process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', command], {
          stdio: 'inherit',
          windowsHide: true,
        })
      : spawnSync('sh', ['-lc', command], {
          stdio: 'inherit',
        })

  if (result.error) {
    console.error(result.error)
    process.exit(1)
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

function verifyBuildArtifacts() {
  const releaseDir = join(process.cwd(), 'src-tauri', 'target', 'release')
  const bundleDir = join(releaseDir, 'bundle')
  const releaseDirExists = existsSync(releaseDir)
  const bundleDirExists = existsSync(bundleDir)
  const bundleEntryCount = bundleDirExists ? readdirSync(bundleDir).length : 0

  if (!releaseDirExists) {
    failBuildCheck('Tauri build did not produce src-tauri/target/release.')
  }

  if (!bundleDirExists) {
    failBuildCheck('Tauri build did not produce src-tauri/target/release/bundle.')
  }

  if (bundleEntryCount === 0) {
    failBuildCheck('Tauri build bundle directory is empty.')
  }

  console.log(`Tauri build artifacts verified (${bundleEntryCount} bundle entries).`)
}

function failBuildCheck(message) {
  console.error(message)
  process.exit(1)
}
