import assert from 'node:assert/strict'
import {
  appFeatures,
  defaultPathways,
  gameDataPathFromInstallRoot,
  gameExecutablePathFromInstallRoot,
} from '../src/config/appResources'

assert.equal(defaultPathways.steam.appId, '1086940')
assert.equal(defaultPathways.gog.appId, '360014030297')
assert.equal(defaultPathways.steam.exePath, 'bin\\bg3.exe')
assert.equal(defaultPathways.documentsGameFolder, "Larian Studios\\Baldur's Gate 3")
assert.equal(defaultPathways.gameDataFolder, 'Data')

assert.equal(
  gameDataPathFromInstallRoot('C:\\Games\\Baldurs Gate 3'),
  'C:\\Games\\Baldurs Gate 3\\Data',
)
assert.equal(
  gameExecutablePathFromInstallRoot('C:\\Games\\Baldurs Gate 3\\', 'steam'),
  'C:\\Games\\Baldurs Gate 3\\bin\\bg3.exe',
)

assert.equal(appFeatures.scriptExtender, true)
assert.equal(appFeatures.nexusMods, false)
assert.equal(appFeatures.workshop, false)
