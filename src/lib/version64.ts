/**
 * 博德之门 3 (Larian LSPK v18) 标准 Version64 位编码规范：
 * int64 = (major << 55) | (minor << 47) | (revision << 31) | build
 * - major:    7 bits  (0 .. 127)
 * - minor:    8 bits  (0 .. 255)
 * - revision: 16 bits (0 .. 65535)
 * - build:    31 bits (0 .. 2147483647)
 */

const MASK_7_BITS = 0x7fn
const MASK_8_BITS = 0xffn
const MASK_16_BITS = 0xffffn
const MASK_31_BITS = 0x7fffffffn
const MAX_SIGNED_INT64 = 0x7fffffffffffffffn

export interface Version64Parts {
  major: number
  minor: number
  revision: number
  build: number
}

export type EncodeVersion64Result =
  | { ok: true; value: string; partsText: string; parts: Version64Parts }
  | { ok: false; error: string; value: ''; partsText: '' }

export type DecodeVersion64Result =
  | { ok: true; error: ''; parts: Version64Parts; partsText: string }
  | { ok: false; error: string; parts: null; partsText: '' }

function parseSegment(raw: string | number, min: number, max: number, label: string) {
  const trimmed = String(raw).trim()
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false as const, error: `${label} 必须是非负整数` }
  }
  const num = Number(trimmed)
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    return { ok: false as const, error: `${label} 必须在 ${min} 到 ${max} 之间` }
  }
  return { ok: true as const, value: num }
}

export function encodeVersion64(
  majorRaw: string | number,
  minorRaw: string | number,
  revisionRaw: string | number,
  buildRaw: string | number,
): EncodeVersion64Result {
  const major = parseSegment(majorRaw, 0, 127, 'Major (主版本)')
  if (!major.ok) return { ok: false, error: major.error, value: '', partsText: '' }
  const minor = parseSegment(minorRaw, 0, 255, 'Minor (次版本)')
  if (!minor.ok) return { ok: false, error: minor.error, value: '', partsText: '' }
  const revision = parseSegment(revisionRaw, 0, 65535, 'Revision (修订号)')
  if (!revision.ok) return { ok: false, error: revision.error, value: '', partsText: '' }
  const build = parseSegment(buildRaw, 0, 2147483647, 'Build (构建号)')
  if (!build.ok) return { ok: false, error: build.error, value: '', partsText: '' }

  const value =
    (BigInt(major.value) << 55n) |
    (BigInt(minor.value) << 47n) |
    (BigInt(revision.value) << 31n) |
    BigInt(build.value)

  const parts = {
    major: major.value,
    minor: minor.value,
    revision: revision.value,
    build: build.value,
  }
  return {
    ok: true,
    value: value.toString(),
    partsText: `${parts.major}.${parts.minor}.${parts.revision}.${parts.build}`,
    parts,
  }
}

export function decodeVersion64(raw: string | number | bigint): DecodeVersion64Result {
  const trimmed = String(raw).trim()
  if (!trimmed) {
    return { ok: false, error: '请输入 Version64 数值', parts: null, partsText: '' }
  }
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: 'Version64 必须是非负 64 位整数', parts: null, partsText: '' }
  }

  try {
    const value = BigInt(trimmed)
    if (value < 0n || value > MAX_SIGNED_INT64) {
      return {
        ok: false,
        error: 'Version64 超出有符号 int64 范围 (0 .. 9223372036854775807)',
        parts: null,
        partsText: '',
      }
    }
    const major = Number((value >> 55n) & MASK_7_BITS)
    const minor = Number((value >> 47n) & MASK_8_BITS)
    const revision = Number((value >> 31n) & MASK_16_BITS)
    const build = Number(value & MASK_31_BITS)
    const partsText = `${major}.${minor}.${revision}.${build}`
    return {
      ok: true,
      error: '',
      parts: { major, minor, revision, build },
      partsText,
    }
  } catch {
    return { ok: false, error: 'Version64 解析失败', parts: null, partsText: '' }
  }
}

/**
 * 将模组元数据中的原始 Version64 大整数格式化为直观四段版本号（如 36028797018963968 -> 1.0.0.0）。
 * 若本身已是语义化点分版本号或小整数则原样返回。
 */
export function formatVersion64Human(rawVersion: string | undefined | null): string {
  const trimmed = (rawVersion ?? '').trim()
  if (!trimmed) return '—'
  if (trimmed.includes('.')) return trimmed
  if (/^\d{10,}$/.test(trimmed)) {
    const decoded = decodeVersion64(trimmed)
    if (decoded.ok) return decoded.partsText
  }
  return trimmed
}
