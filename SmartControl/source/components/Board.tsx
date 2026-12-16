import type { ReactElement } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import { NODE, type NodeKey } from '../model/data'
import { doneGate, useStore, type Project } from '../model/store'
import { LeadView, ReqView, SpecView } from './views-need'
import { ConfirmView, PriceView, RfqView } from './views-tech'
import { Button, Pill } from './ui'

export type ViewProps = { p: Project; now: number; onGoGate: () => void; onOpen: (n: NodeKey) => void }

const VIEWS: Record<NodeKey, (p: ViewProps) => ReactElement> = { lead: LeadView, req: ReqView, spec: SpecView, confirm: ConfirmView, rfq: RfqView, price: PriceView }

function badge(p: Project, k: NodeKey): { label: string; tone: 'neutral' | 'ok' | 'warn' | 'accent' } {
  if (k === 'lead') return p.gate?.key === 'lead' ? { label: '待补充', tone: 'warn' } : { label: '已补齐', tone: 'ok' }
  if (k === 'confirm') return p.gate?.key === 'confirm' ? { label: `待确认 · 第 ${p.gate.round} 版`, tone: 'warn' } : doneGate(p, 'confirm') ? { label: '已确认', tone: 'ok' } : { label: '修改中', tone: 'accent' }
  if (k === 'spec') return doneGate(p, 'confirm') ? { label: 'v1.1 确认版', tone: 'ok' } : { label: 'v1.0 AI 生成', tone: 'neutral' }
  if (k === 'rfq') return p.rfq === 'sent' ? { label: '等待回复', tone: 'accent' } : { label: '已比价', tone: 'neutral' }
  if (k === 'price') return p.handoff ? { label: '已移交', tone: 'ok' } : { label: '测算中', tone: 'accent' }
  return { label: 'v1.0 AI 生成', tone: 'neutral' }
}

/** 右侧画布：当前节点的产出。 */
export function Board(props: ViewProps) {
  const { p } = props
  const { toast } = useStore()
  const n = NODE[p.view]
  const ready = p.outs[p.view] != null
  const working = p.st[p.view].s === 'running'
  const View = VIEWS[p.view]
  const b = badge(p, p.view)
  return (
    <div className="flex h-full min-h-0 flex-col bg-sunken/40">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-5 lg:px-8">
        <span className="num font-mono text-xs text-ink-3">{n.no}</span>
        <h2 className="truncate text-sm font-medium text-ink">{n.out}</h2>
        {ready && <Pill tone={b.tone}>{b.label}</Pill>}
        {ready && working && p.view !== 'confirm' && (
          <span className="flex items-center gap-1.5 text-xs text-accent">
            <LoaderCircle className="spin size-3.5" />
            更新中
          </span>
        )}
        {ready && (
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => toast(`已导出「${n.out}」Excel`)}>
            <Download className="size-3.5" />
            导出
          </Button>
        )}
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
        <div key={`${p.view}-${ready}`} className="rise mx-auto max-w-[920px] px-5 py-6 lg:px-8 lg:py-8">
          {ready ? <View {...props} /> : <Skeleton name={n.out} working={working} />}
        </div>
      </div>
    </div>
  )
}

function Skeleton({ name, working }: { name: string; working: boolean }) {
  return (
    <div aria-busy={working}>
      <div className="flex items-center gap-2 text-xs text-ink-3">
        {working && <LoaderCircle className="spin size-3.5 text-accent" />}
        {working ? `AI 正在生成${name}…` : `${name}会在上一节点完成后生成`}
      </div>
      <div className="mt-6 space-y-8">
        {[4, 3, 4].map((rows, g) => (
          <div key={g}>
            <div className="skeleton h-3 w-16" />
            <div className="mt-4 space-y-3">
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="grid grid-cols-[120px_1fr] gap-6">
                  <div className="skeleton h-3.5" />
                  <div className="skeleton h-3.5" style={{ width: `${55 + ((i * 17 + g * 11) % 40)}%` }} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
