import { useMemo, useState } from 'react'
import { ArrowRightLeft, Binary, Copy, Sparkles } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AppDialog as Modal } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useUIStore } from '../../stores/uiStore'
import { decodeVersion64, encodeVersion64 } from '../../lib/version64'

export function VersionGeneratorModal() {
  const { versionGeneratorOpen, closeVersionGenerator, addAlert } = useUIStore()
  const [major, setMajor] = useState('1')
  const [minor, setMinor] = useState('0')
  const [revision, setRevision] = useState('0')
  const [build, setBuild] = useState('0')
  const [version64Input, setVersion64Input] = useState('36028797018963968')

  const encoded = useMemo(
    () => encodeVersion64(major, minor, revision, build),
    [major, minor, revision, build],
  )
  const decoded = useMemo(() => decodeVersion64(version64Input), [version64Input])

  async function copy(text: string, label: string) {
    try {
      await writeText(text)
      addAlert('success', `已复制${label}`)
    } catch {
      try {
        await navigator.clipboard.writeText(text)
        addAlert('success', `已复制${label}`)
      } catch {
        addAlert('warning', `复制${label}失败`)
      }
    }
  }

  function applyDecoded() {
    if (!decoded.ok || !decoded.parts) return
    setMajor(String(decoded.parts.major))
    setMinor(String(decoded.parts.minor))
    setRevision(String(decoded.parts.revision))
    setBuild(String(decoded.parts.build))
    addAlert('success', '已将 Version64 反解套用到四段版本号')
  }

  return (
    <Modal
      title="Version64 版本号编解码器"
      description="严格遵循拉瑞安 LSPK v18 位布局：(Major[7b] << 55) | (Minor[8b] << 47) | (Revision[16b] << 31) | Build[31b]"
      open={versionGeneratorOpen}
      onClose={closeVersionGenerator}
      width="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-muted-foreground">快速填入预设：</span>
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setMajor('1')
              setMinor('0')
              setRevision('0')
              setBuild('0')
            }}
          >
            <Sparkles className="size-3" /> 1.0.0.0 (初始发布)
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setMajor('4')
              setMinor('8')
              setRevision('400')
              setBuild('6917144')
            }}
          >
            <Binary className="size-3" /> 4.8.400.6917144 (Patch 8 GustavX)
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>四段版本 → Version64 编码</span>
              <Badge variant="primary">int64 标准位域</Badge>
            </CardTitle>
            <CardDescription>
              取值上限：Major 0–127 · Minor 0–255 · Revision 0–65535 · Build 0–2147483647
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input label="Major (7-bit)" value={major} onChange={(e) => setMajor(e.target.value)} />
              <Input label="Minor (8-bit)" value={minor} onChange={(e) => setMinor(e.target.value)} />
              <Input
                label="Revision (16-bit)"
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
              />
              <Input label="Build (31-bit)" value={build} onChange={(e) => setBuild(e.target.value)} />
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">四段版本与 meta.lsx Version64</span>
                {encoded.ok && (
                  <span className="font-mono text-xs text-primary tabular-nums">
                    {encoded.partsText}
                  </span>
                )}
              </div>
              <div className="font-mono text-sm font-semibold text-foreground break-all tabular-nums">
                {encoded.ok ? encoded.value : <span className="text-destructive text-xs">{encoded.error}</span>}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => encoded.ok && void copy(encoded.value, 'Version64')}
                  disabled={!encoded.ok}
                >
                  <Copy className="size-3.5" /> 复制 Version64
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => encoded.ok && void copy(encoded.partsText, '四段版本号')}
                  disabled={!encoded.ok}
                >
                  <Copy className="size-3.5" /> 复制四段版本
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    encoded.ok &&
                    void copy(
                      `<attribute id="Version64" type="int64" value="${encoded.value}"/>`,
                      'LSX 属性节点',
                    )
                  }
                  disabled={!encoded.ok}
                >
                  <Copy className="size-3.5" /> 复制 LSX 节点
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Version64 → 四段版本反解</CardTitle>
            <CardDescription>粘贴 meta.lsx 或 modsettings.lsx 中的 64 位整数立即还原</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              label="Version64 整数"
              value={version64Input}
              onChange={(e) => setVersion64Input(e.target.value)}
              placeholder="例如 145241946983074840"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
              <div className="font-mono text-sm font-semibold tabular-nums">
                {decoded.ok ? (
                  decoded.partsText
                ) : version64Input.trim() ? (
                  <span className="text-xs text-destructive">{decoded.error}</span>
                ) : (
                  '—'
                )}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={applyDecoded} disabled={!decoded.ok}>
                  <ArrowRightLeft className="size-3.5" /> 套用到上方编码器
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => decoded.ok && void copy(decoded.partsText, '反解版本号')}
                  disabled={!decoded.ok}
                >
                  <Copy className="size-3.5" /> 复制结果
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </Modal>
  )
}
