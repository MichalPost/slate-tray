import { access, copyFile, mkdir } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'

const binariesDir = join(process.cwd(), 'src-tauri', 'binaries')
const source = join(binariesDir, 'bg3mm-sidecar.exe')
const target = join(binariesDir, 'bg3mm-sidecar-x86_64-pc-windows-msvc.exe')
const nativeDir = join(process.cwd(), 'src-sidecar', 'lib')
const nativeTargetDir = join(binariesDir, 'lib')
const requiredPublishedFiles = [
  'bg3mm-sidecar.exe',
  'bg3mm-sidecar.dll',
  'bg3mm-sidecar.deps.json',
  'bg3mm-sidecar.runtimeconfig.json',
  'LSLib.dll',
  'SharpCompress.dll',
  'ZstdSharp.dll',
]
const nativeDlls = ['Ijwhost.dll', 'LSLibNative.dll', 'LZ4.dll', 'LZ4pn.dll']

await mkdir(binariesDir, { recursive: true })
await mkdir(nativeTargetDir, { recursive: true })

for (const file of requiredPublishedFiles) {
  await requireFile(join(binariesDir, file))
}

await copyFile(source, target)
for (const dll of nativeDlls) {
  const sourcePath = join(nativeDir, dll)
  await requireFile(sourcePath)
  await copyFile(sourcePath, join(binariesDir, dll))
  await copyFile(sourcePath, join(nativeTargetDir, dll))
}

console.log(`Prepared Tauri sidecar: ${target}`)

async function requireFile(path) {
  try {
    await access(path, constants.R_OK)
  } catch {
    throw new Error(`Missing required sidecar file: ${path}`)
  }
}
