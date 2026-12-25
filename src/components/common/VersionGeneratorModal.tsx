import { useMemo, useState } from 'react'
import { Copy, ArrowRightLeft } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'
import { Input } from './Input'
import { useUIStore } from '../../stores/uiStore'

const MASK_4_BITS = 0xfn
const MASK_8_BITS = 0xffn
const MASK_16_BITS = 0xffffn

export function VersionGeneratorModal() {
  const { versionGeneratorOpen, closeVersionGenerator, addAlert } = useUIStore()
  const [major, setMajor] = useState('1')
  const [minor, setMinor] = useState('0')
  const [revision, setRevision] = useState('0')
  const [build, setBuild] = useState('0')
  const [version64Input, setVersion64Input] = useState('')

  const encoded = useMemo(
    () => encodeVersion(major, minor, revision, build),
    [major, minor, revision, build],
  )
  const decoded = useMemo(() => decodeVersion(version64Input), [version64Input])

  function copy(text: string, label: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        addAlert('success', `已复制${label}`)
      })
      .catch(() => {
        addAlert('warning', `复制${label}失败`)
      })
  }

  function applyDecoded() {
    if (!decoded.ok || !decoded.parts) return
    setMajor(String(decoded.parts.major))
    setMinor(String(decoded.parts.minor))
    setRevision(String(decoded.parts.revision))
    setBuild(String(decoded.parts.build))
    addAlert('success', '已将 Version64 反解到四段版本')
  }

  return (
    <Modal
      title="Version Generator"
      open={versionGeneratorOpen}
      onClose={closeVersionGenerator}
      width="max-w-2xl"
    >
      <div className="space-y-5 text-sm">
        <div className="grid grid-cols-2 gap-4">
          <Input label="Major" value={major} onChange={(e) => setMajor(e.target.value)} />
          <Input label="Minor" value={minor} onChange={(e) => setMinor(e.target.value)} />
          <Input label="Revision" value={revision} onChange={(e) => setRevision(e.target.value)} />
          <Input label="Build" value={build} onChange={(e) => setBuild(e.target.value)} />
        </div>

        <div className="rounded border border-border-subtle bg-surface-2 p-3 space-y-2">
          <div className="text-xs text-text-faint">四段版本</div>
          <div className="font-mono text-text break-all">
            {encoded.ok ? encoded.partsText : '—'}
          </div>
          <div className="text-xs text-text-faint">Version64</div>
          <div className="font-mono text-text break-all">
            {encoded.ok ? encoded.value : encoded.error}
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => encoded.ok && copy(encoded.partsText, '版本号')}
              disabled={!encoded.ok}
            >
              <Copy size={12} /> 复制四段版本
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => encoded.ok && copy(encoded.value, 'Version64')}
              disabled={!encoded.ok}
            >
              <Copy size={12} /> 复制 Version64
            </Button>
          </div>
        </div>

        <div className="rounded border border-border-subtle bg-surface-2 p-3 space-y-2">
          <div className="text-xs text-text-faint">反解 Version64</div>
          <Input
            label="Version64"
            value={version64Input}
            onChange={(e) => setVersion64Input(e.target.value)}
            placeholder="例如 36028797018963968"
          />
          <div className="font-mono text-text break-all">
            {decoded.ok && decoded.parts
              ? `${decoded.parts.major}.${decoded.parts.minor}.${decoded.parts.revision}.${decoded.parts.build}`
              : version64Input.trim()
                ? decoded.error
                : '—'}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={applyDecoded} disabled={!decoded.ok}>
              <ArrowRightLeft size={12} /> 套用到上方
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                decoded.ok &&
                decoded.parts &&
                copy(
                  `${decoded.parts.major}.${decoded.parts.minor}.${decoded.parts.revision}.${decoded.parts.build}`,
                  '反解版本',
                )
              }
              disabled={!decoded.ok}
            >
              <Copy size={12} /> 复制反解结果
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function encodeVersion(majorRaw: string, minorRaw: string, revisionRaw: string, buildRaw: string) {
  const major = parseSegment(majorRaw, 0, 15, 'Major')
  if (!major.ok) return { ok: false as const, error: major.error, value: '', partsText: '' }
  const minor = parseSegment(minorRaw, 0, 15, 'Minor')
  if (!minor.ok) return { ok: false as const, error: minor.error, value: '', partsText: '' }
  const revision = parseSegment(revisionRaw, 0, 255, 'Revision')
  if (!revision.ok) return { ok: false as const, error: revision.error, value: '', partsText: '' }
  const build = parseSegment(buildRaw, 0, 65535, 'Build')
  if (!build.ok) return { ok: false as const, error: build.error, value: '', partsText: '' }

  const value =
    (BigInt(major.value) << 55n) +
    (BigInt(minor.value) << 47n) +
    (BigInt(revision.value) << 31n) +
    BigInt(build.value)

  return {
    ok: true as const,
    value: value.toString(),
    partsText: `${major.value}.${minor.value}.${revision.value}.${build.value}`,
  }
}

function decodeVersion(raw: string) {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: false as const, error: '请输入 Version64', parts: null }
  if (!/^\d+$/.test(trimmed))
    return { ok: false as const, error: 'Version64 必须是无符号整数', parts: null }

  try {
    const value = BigInt(trimmed)
    const major = Number((value >> 55n) & MASK_4_BITS)
    const minor = Number((value >> 47n) & MASK_4_BITS)
    const revision = Number((value >> 31n) & MASK_8_BITS)
    const build = Number(value & MASK_16_BITS)
    return {
      ok: true as const,
      error: '',
      parts: { major, minor, revision, build },
    }
  } catch {
    return { ok: false as const, error: 'Version64 无法解析', parts: null }
  }
}

function parseSegment(raw: string, min: number, max: number, label: string) {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return { ok: false as const, error: `${label} 必须是整数` }
  const value = Number(trimmed)
  if (!Number.isInteger(value) || value < min || value > max) {
    return { ok: false as const, error: `${label} 必须在 ${min} 到 ${max} 之间` }
  }
  return { ok: true as const, value }
}
