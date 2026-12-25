import appFeaturesJson from './appFeatures.json'
import defaultPathwaysJson from './defaultPathways.json'

export interface StorePathway {
  appId: string
  registry32: string
  registry64: string
  rootFolderName: string
  exePath: string
}

export interface DefaultPathways {
  steam: StorePathway
  gog: StorePathway
  documentsGameFolder: string
  appDataGameFolder: string
  gameDataFolder: string
}

export interface AppFeatures {
  scriptExtender: boolean
  nexusMods: boolean
  workshop: boolean
}

interface RawPathways {
  Steam: RawStorePathway
  GOG: RawStorePathway
  DocumentsGameFolder: string
  AppDataGameFolder: string
  GameDataFolder: string
}

interface RawStorePathway {
  AppID: string
  Registry_32: string
  Registry_64: string
  RootFolderName: string
  ExePath: string
}

interface RawFeatures {
  ScriptExtender: boolean
  NexusMods: boolean
  Workshop: boolean
}

const rawPathways = defaultPathwaysJson as RawPathways
const rawFeatures = appFeaturesJson as RawFeatures

export const defaultPathways: DefaultPathways = {
  steam: normalizeStorePathway(rawPathways.Steam),
  gog: normalizeStorePathway(rawPathways.GOG),
  documentsGameFolder: rawPathways.DocumentsGameFolder,
  appDataGameFolder: rawPathways.AppDataGameFolder,
  gameDataFolder: rawPathways.GameDataFolder,
}

export const appFeatures: AppFeatures = {
  scriptExtender: rawFeatures.ScriptExtender,
  nexusMods: rawFeatures.NexusMods,
  workshop: rawFeatures.Workshop,
}

export function gameDataPathFromInstallRoot(root: string) {
  return joinWindowsPath(root, defaultPathways.gameDataFolder)
}

export function gameExecutablePathFromInstallRoot(root: string, store: 'steam' | 'gog' = 'steam') {
  return joinWindowsPath(root, defaultPathways[store].exePath)
}

function normalizeStorePathway(pathway: RawStorePathway): StorePathway {
  return {
    appId: pathway.AppID,
    registry32: pathway.Registry_32,
    registry64: pathway.Registry_64,
    rootFolderName: pathway.RootFolderName,
    exePath: pathway.ExePath,
  }
}

function joinWindowsPath(root: string, child: string) {
  const trimmedRoot = root.replace(/[\\/]+$/, '')
  const trimmedChild = child.replace(/^[\\/]+/, '')
  return `${trimmedRoot}\\${trimmedChild}`
}
