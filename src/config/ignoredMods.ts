import ignoredModsResource from './ignoredMods.json'

export interface IgnoredBuiltinMod {
  name: string
  uuid: string
  folder: string
  version: number
  author: string
  description: string
  tags: string[]
}

interface IgnoredModsResource {
  IgnoreDependencies: string[]
  IgnoreBuiltinPath: string[]
  Mods: Array<{
    Name: string
    UUID: string
    Folder: string
    Version: number
    Author: string
    Description: string
    Tags?: string
  }>
}

const resource = ignoredModsResource as IgnoredModsResource

export const ignoredDependencyUuids = new Set(
  resource.IgnoreDependencies.map((uuid) => uuid.toLowerCase()),
)

export const ignoredBuiltinPaths = resource.IgnoreBuiltinPath

export const ignoredBuiltinMods: IgnoredBuiltinMod[] = resource.Mods.map((mod) => ({
  name: mod.Name,
  uuid: mod.UUID,
  folder: mod.Folder,
  version: mod.Version,
  author: mod.Author,
  description: mod.Description,
  tags: mod.Tags
    ? mod.Tags.split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
    : [],
}))

export const ignoredBuiltinModsByUuid = new Map(
  ignoredBuiltinMods.map((mod) => [mod.uuid.toLowerCase(), mod]),
)

export function isIgnoredDependency(uuid: string) {
  return ignoredDependencyUuids.has(uuid.toLowerCase())
}

export function findIgnoredBuiltinMod(uuid: string) {
  return ignoredBuiltinModsByUuid.get(uuid.toLowerCase())
}
