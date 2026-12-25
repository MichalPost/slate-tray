import type { ModSettingsWriteBackEntry } from './modSettingsOrder'

export const BASE_CAMPAIGN_UUIDS = new Set([
  'cb555efe-2d9e-131f-8195-a89329d218ea', // GustavX (Patch 8+)
  '28ac9ce2-2aba-8cda-b3b5-6e922f71b6b8', // GustavDev (Patch 7 & Classic)
  '991c9c7a-fb80-40cb-8f0d-b92d4e80e9b1', // Gustav
])

export const DEFAULT_GUSTAVX_ENTRY: ModSettingsWriteBackEntry = {
  uuid: 'cb555efe-2d9e-131f-8195-a89329d218ea',
  name: 'GustavX',
  folder: 'GustavX',
  version: '145241946983074840',
  md5: 'ef3fcba3f3684b3088ad1f9874d4957c',
  publishHandle: '0',
}

export const DEFAULT_GUSTAVDEV_ENTRY: ModSettingsWriteBackEntry = {
  uuid: '28ac9ce2-2aba-8cda-b3b5-6e922f71b6b8',
  name: 'GustavDev',
  folder: 'GustavDev',
  version: '145241946983074840',
  md5: '',
  publishHandle: '0',
}

export function isBaseCampaignUuid(uuid: string | undefined | null): boolean {
  if (!uuid) return false
  return BASE_CAMPAIGN_UUIDS.has(uuid.trim().toLowerCase())
}

/**
 * 确保写入 modsettings.lsx 的模组序列首部始终含有有效基础战役节点，
 * 防止《博德之门 3》Patch 7 / Patch 8 启动时重置全部已激活模组或卡死在主菜单前。
 */
export function ensureBaseCampaignInWriteEntries(
  entries: ModSettingsWriteBackEntry[],
  preferGustavX = true,
): ModSettingsWriteBackEntry[] {
  if (entries.some((entry) => isBaseCampaignUuid(entry.uuid))) {
    return entries
  }
  return [preferGustavX ? DEFAULT_GUSTAVX_ENTRY : DEFAULT_GUSTAVDEV_ENTRY, ...entries]
}
