export interface AppEventPayloadMap {
  'toolbar:refresh': undefined
  'toolbar:importMod': undefined
  'toolbar:newOrder': undefined
  'toolbar:save': undefined
  'toolbar:saveAs': undefined
  'toolbar:copyOrderToClipboard': undefined
  'toolbar:copySelectedModUuids': undefined
  'toolbar:compareCurrentOrder': undefined
  'toolbar:importFromSave': undefined
  'toolbar:importFromSaveAsNew': undefined
  'toolbar:renameSave': undefined
  'toolbar:importOrderFromFile': undefined
  'toolbar:importOrderFromZip': undefined
  'toolbar:exportToGame': undefined
  'toolbar:exportToText': undefined
  'toolbar:exportToZip': undefined
  'toolbar:exportToZipAs': undefined
  'toolbar:refreshModUpdates': undefined
  'toolbar:openModsFolder': undefined
  'toolbar:openGameFolder': undefined
  'toolbar:openLogsFolder': undefined
  'toolbar:launchGame': undefined
  'toolbar:openRecoveryCenter': undefined
  'toolbar:extractSelectedMods': undefined
  'toolbar:extractSelectedAdventure': undefined
  'toolbar:openVersionGenerator': undefined
  'toolbar:installScriptExtender': undefined
  'toolbar:speakActiveOrder': undefined
  'toolbar:stopSpeaking': undefined
  'toolbar:writeCurrentOrderToProfile': undefined
  'toolbar:importDroppedFiles': { paths: string[] }
  'toolbar:downloadNxmUrl': { url: string }
  'mainModView:action':
    | 'selectAllActive'
    | 'selectAllInactive'
    | 'activateSelected'
    | 'deactivateSelected'
    | 'deleteSelectedMods'
  'mainModView:jumpToMod': { uuid: string; side: 'active' | 'inactive' }
  'updates:check': undefined
  'updates:focus-compatibility-risk': undefined
  'import-postflight:health-changed': undefined
  'import-postflight:missing-mods-removed': undefined
  'import-postflight:skipped-mods-cleared': undefined
}

export type AppEventName = keyof AppEventPayloadMap

export function emitAppEvent<K extends AppEventName>(
  eventName: K,
  ...args: AppEventPayloadMap[K] extends undefined ? [] : [detail: AppEventPayloadMap[K]]
) {
  if (typeof document === 'undefined') return
  const detail = args[0]
  document.dispatchEvent(new CustomEvent(eventName, detail !== undefined ? { detail } : undefined))
}

export function subscribeAppEvent<K extends AppEventName>(
  eventName: K,
  handler: (detail: AppEventPayloadMap[K]) => void,
): () => void {
  if (typeof document === 'undefined') return () => {}
  const listener = (ev: Event) => {
    handler((ev as CustomEvent<AppEventPayloadMap[K]>).detail)
  }
  document.addEventListener(eventName, listener)
  return () => document.removeEventListener(eventName, listener)
}
