import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = process.cwd()
const binariesDir = join(root, 'src-tauri', 'binaries')

await rm(binariesDir, { recursive: true, force: true })

const publish = spawnSync(
  'dotnet',
  [
    'publish',
    'src-sidecar/BG3Sidecar.csproj',
    '-c',
    'Release',
    '-r',
    'win-x64',
    '-o',
    'src-tauri/binaries/',
  ],
  {
    cwd: root,
    stdio: 'inherit',
  },
)

if (publish.status !== 0) {
  process.exit(publish.status ?? 1)
}

const prepare = spawnSync('node', ['scripts/prepare-sidecar.mjs'], {
  cwd: root,
  stdio: 'inherit',
})

if (prepare.status !== 0) {
  process.exit(prepare.status ?? 1)
}
