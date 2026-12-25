interface DeleteRetryItem {
  uuid: string
  filePath: string
}

interface DeleteRetryListInput<T extends DeleteRetryItem> {
  failedMods: T[]
  remainingMods: Array<{ uuid: string; fileName?: string }>
  modsPath?: string
}

export function filterRetryableDeleteMods<T extends DeleteRetryItem>(
  input: DeleteRetryListInput<T>,
) {
  const remainingByUuid = new Set(input.remainingMods.map((mod) => mod.uuid))
  const remainingPaths = new Set(
    input.remainingMods
      .map((mod) => toModFilePath(mod.fileName, input.modsPath))
      .filter((path): path is string => Boolean(path)),
  )

  return input.failedMods.filter((mod) => {
    if (remainingByUuid.has(mod.uuid)) return true
    return remainingPaths.has(normalizePath(mod.filePath))
  })
}

function toModFilePath(fileName: string | undefined, modsPath?: string) {
  if (!fileName || !modsPath?.trim()) return null
  return normalizePath(`${modsPath}\\${fileName}`)
}

function normalizePath(path: string) {
  return path.trim().replace(/\//g, '\\').replace(/\\+/g, '\\').toLowerCase()
}
