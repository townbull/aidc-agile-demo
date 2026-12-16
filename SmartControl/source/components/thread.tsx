import { useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, CircleCheck, FileText, LoaderCircle, Paperclip, ShieldCheck, Undo2 } from 'lucide-react'
import { NODE, SOFTWARE, STAGE_NAME, type NodeKey } from '../model/data'
import { confShort, isBusy, leadShort, numsOf, optsOf, useStore, type Project, type WorkEntry } from '../model/store'
import { FLAGS, GAPS } from '../model/gates'
import { wan } from '../model/calc'
import { cnDay, hm, workDiff } from '../model/time'
import { Choice, Due, FileChip } from './bits'
import { Button, Glyph, Pill, cn } from './ui'

export function AiAvatar() {
  return (
    <span className="grid size-6 shrink-0 place-items-center rounded-md border border-line-strong bg-raised text-ink-2" aria-hidden>
      <Glyph className="size-4" />
    </span>
  )
}

export function DateDivider({ at }: { at: number }) {
  return (
    <div className="flex items-center justify-center pt-1">
      <span className="num rounded-full border border-line bg-panel px-3 py-1 font-mono text-xs text-ink-3">{cnDay(at)}</span>
    </div>
  )
}

export function NodeDivider({ node }: { node: NodeKey }) {
  const n = NODE[node]
  return (
    <div id={`node-${node}`} className="flex scroll-mt-4 items-center gap-3 pt-3">
      <span className="num font-mono text-xs text-accent">{n.no}</span>
      <span className="text-xs font-medium text-ink-2">{n.name}</span>
      <span className="h-px flex-1 bg-line" />
      <span className="text-xs text-ink-3">
        {STAGE_NAME[n.stage]} · T+{n.t}
      </span>
    </div>
  )
}

export function UserMsg({ text, at, files }: { text: string; at: number; files?: { name: string; meta: string }[] }) {
  return (
    <div className="rise flex flex-col items-end">
      <div className="max-w-[86%] rounded-xl rounded-br-sm bg-raised px-4 py-2.5 text-sm leading-[1.7] text-ink">{text}</div>
      {files && files.length > 0 && (
        <div className="mt-2 flex max-w-[86%] flex-wrap justify-end gap-1.5">
          {files.map(f => (
            <FileChip key={f.name} name={f.name} meta={f.meta} />
          ))}
        </div>
      )}
      <span className="num mt-1 font-mono text-xs text-ink-3">林知远 · {hm(at)}</span>
    </div>
  )
}

export function AiMsg({ text, at, link, onOpen }: { text: string; at: number; link?: NodeKey; onOpen: (n: NodeKey) => void }) {
  return (
    <div className="rise flex gap-3">
      <AiAvatar />
      <div className="min-w-0 flex-1">
        <div className="space-y-2.5 text-sm leading-[1.75] text-ink">
          {text.split('\n\n').map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {link && (
            <button
              type="button"
              onClick={() => onOpen(link)}
              className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-white/[0.02] px-2.5 text-xs text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
            >
              <FileText className="size-3.5 text-accent" strokeWidth={1.75} />
              {NODE[link].out}
              <ArrowUpRight className="size-3.5 text-ink-3" />
            </button>
          )}
          <span className="num font-mono text-xs text-ink-3">{hm(at)}</span>
        </div>
      </div>
    </div>
  )
}

export function WorkBlock({ e }: { e: WorkEntry }) {
  const [open, setOpen] = useState(false)
  const finished = e.done >= e.steps.length
  if (finished) {
    const m = Math.max(1, Math.round((e.end ?? e.at) - e.at))
    return (
      <div className="ml-9">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(o => !o)}
          className="flex h-9 w-full items-center gap-2.5 rounded-lg border border-line px-3.5 text-left text-xs text-ink-3 transition-colors hover:border-line-strong hover:text-ink-2"
        >
          <Check className="size-3.5 shrink-0 text-ok" strokeWidth={2.25} />
          <span className="truncate text-ink-2">{e.title}</span>
          <span className="shrink-0">· {e.steps.length} 步</span>
          <span className="num ml-auto shrink-0 font-mono">{m} 分钟</span>
          <ChevronDown className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <ol className="mt-1.5 space-y-1.5 border-l border-line py-1 pl-4">
            {e.steps.map(s => (
              <li key={s} className="flex items-center gap-2.5 text-xs text-ink-3">
                <Check className="size-3 shrink-0 text-ok/80" strokeWidth={2.25} />
                {s}
              </li>
            ))}
          </ol>
        )}
      </div>
    )
  }
  return (
    <div className="rise ml-9 rounded-lg border border-line-strong bg-panel px-3.5 py-3" aria-live="polite">
      <div className="flex items-center gap-2 text-xs">
        <span className="live-dot size-1.5 rounded-full bg-accent" />
        <span className="text-ink-2">{e.title}</span>
        <span className="num ml-auto font-mono text-ink-3">
          {e.done}/{e.steps.length}
        </span>
      </div>
      <ol className="mt-2.5 space-y-1.5">
        {e.steps.map((s, i) => {
          const st = i < e.done ? 'done' : i === e.done ? 'run' : 'todo'
          return (
            <li key={s} className="flex items-center gap-2.5 text-xs">
              <span className="grid size-3.5 shrink-0 place-items-center">
                {st === 'done' && <Check className="size-3.5 text-ok" strokeWidth={2.25} />}
                {st === 'run' && <LoaderCircle className="spin size-3.5 text-accent" />}
                {st === 'todo' && <span className="size-1 rounded-full bg-line-strong" />}
              </span>
              <span className={cn('truncate', st === 'done' ? 'text-ink-2' : st === 'run' ? 'text-ink' : 'text-ink-3')}>{s}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function Typing() {
  return (
    <div className="rise flex items-center gap-3" aria-label="正在输入">
      <AiAvatar />
      <span className="flex gap-1">
        {[0, 1, 2].map(i => (
          <span key={i} className="size-1.5 animate-pulse rounded-full bg-ink-3" style={{ animationDelay: `${i * 160}ms` }} />
        ))}
      </span>
    </div>
  )
}

export function Waiting({ total }: { total: number }) {
  return (
    <div className="rise ml-9 flex items-center gap-3 rounded-lg border border-dashed border-line-strong px-3.5 py-3 text-xs text-ink-3" aria-live="polite">
      <LoaderCircle className="spin size-3.5 shrink-0 text-accent" />
      <span className="text-ink-2">等待供应商回复</span>
      <span className="hidden sm:inline">· {total} 份询价 · 超时自动催办</span>
      <span className="skeleton ml-auto h-1 w-16" />
    </div>
  )
}

function GateHead({ verb, node, due, now }: { verb: string; node: NodeKey; due: number; now: number }) {
  const n = NODE[node]
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-warn/[0.05] px-4 py-2.5">
      <span className="live-warn size-1.5 rounded-full bg-warn" />
      <span className="text-xs font-medium text-warn">{verb}</span>
      <span className="text-xs text-ink-3">
        {n.no} {n.name} · {n.role}
      </span>
      <Due due={due} now={now} className="ml-auto text-xs" />
    </div>
  )
}

function Resolved({ id, title, at, detail, tone = 'ok' }: { id: string; title: string; at?: number; detail?: string; tone?: 'ok' | 'warn' }) {
  return (
    <div id={id} className="ml-9 flex scroll-mt-6 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-line bg-panel/60 px-3.5 py-2.5 text-xs">
      {tone === 'ok' ? <ShieldCheck className="size-3.5 shrink-0 text-ok" strokeWidth={2} /> : <Undo2 className="size-3.5 shrink-0 text-warn" strokeWidth={2} />}
      <span className="text-ink-2">{title}</span>
      {detail && <span className="min-w-0 text-ink-3">{detail}</span>}
      {at != null && <span className="num ml-auto font-mono text-ink-3">林知远 · {hm(at)}</span>}
    </div>
  )
}

/** 人工确认 ①：商机获取 · 补充缺漏信息。 */
export function GateLead({ p, round, now }: { p: Project; round: number; now: number }) {
  const { dispatch, toast } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const id = `gate-lead-${round}`
  const open = p.gate?.key === 'lead' && p.gate.round === round
  if (!open) {
    const h = p.hist.find(x => x.key === 'lead' && x.round === round)
    return <Resolved id={id} title="已补充商机信息" at={h?.at} detail={leadShort(p.lead)} />
  }
  const busy = isBusy(p)
  const o = optsOf(p)
  return (
    <div id={id} className="rise ml-9 scroll-mt-6 overflow-hidden rounded-xl border border-warn/35 bg-panel">
      <GateHead verb="待你补充" node="lead" due={p.gate!.due} now={now} />
      <div className="px-4 pt-3.5 pb-4">
        <div className="text-sm font-medium text-ink">补充商机信息 · 3 项</div>
        <div className="mt-1 divide-y divide-line">
          {GAPS.map((g, i) => (
            <div key={g.key} className="py-3">
              <div className="flex items-baseline gap-2">
                <span className="num font-mono text-xs text-ink-3">{i + 1}</span>
                <span className="text-sm text-ink">{g.q}</span>
              </div>
              <div className="mt-0.5 pl-[18px] text-xs text-ink-3">{g.src}</div>
              <Choice
                className="mt-2.5 pl-[18px]"
                label={g.q}
                value={p.lead[g.key]}
                options={g.opts.map(x => ({ v: x.v, label: x.label, note: x.note?.(o) }))}
                disabled={busy}
                onChange={v => dispatch({ type: 'lead', id: p.id, patch: { [g.key]: v } })}
              />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => file.current?.click()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs text-ink-3 transition-colors hover:bg-hover hover:text-ink"
          >
            <Paperclip className="size-3.5" strokeWidth={1.75} />
            附上补充文件
          </button>
          <input
            ref={file}
            type="file"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0]
              if (f) toast(`已附上「${f.name}」，会归档到商机资料`)
              e.target.value = ''
            }}
          />
          <Button size="sm" variant="primary" className="ml-auto" disabled={busy} onClick={() => dispatch({ type: 'submit', id: p.id })}>
            提交，开始需求梳理
          </Button>
        </div>
      </div>
    </div>
  )
}

/** 人工确认 ②：软硬件需求确认。 */
export function GateConfirm({ p, round, now, onOpen }: { p: Project; round: number; now: number; onOpen: (n: NodeKey) => void }) {
  const { dispatch } = useStore()
  const [back, setBack] = useState(false)
  const [note, setNote] = useState('')
  const id = `gate-confirm-${round}`
  const open = p.gate?.key === 'confirm' && p.gate.round === round
  if (!open) {
    const h = p.hist.find(x => x.key === 'confirm' && x.round === round)
    if (h && !h.ok) return <Resolved id={id} tone="warn" title={`已退回第 ${round} 版`} at={h.at} detail={h.note} />
    return <Resolved id={id} title="已确认软硬件需求" at={h?.at} detail={confShort(p.conf)} />
  }
  const busy = isBusy(p)
  const o = optsOf(p)
  const N = numsOf(p)
  return (
    <div id={id} className="rise ml-9 scroll-mt-6 overflow-hidden rounded-xl border border-warn/35 bg-panel">
      <GateHead verb="待你确认" node="confirm" due={p.gate!.due} now={now} />
      <div className="px-4 pt-3.5 pb-4">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-ink">软硬件需求确认</span>
          {round > 1 && <Pill>第 {round} 版</Pill>}
          <button type="button" onClick={() => onOpen('confirm')} className="ml-auto inline-flex items-center gap-1 text-xs text-ink-3 transition-colors hover:text-accent">
            逐项核对 <ArrowUpRight className="size-3.5" />
          </button>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-xs">
          <div className="bg-panel px-3 py-2.5">
            <div className="text-ink-3">硬件</div>
            <div className="mt-0.5 text-ink">
              选型 {N.list.length} 项 · 柜体 {N.cabs.length} 台
            </div>
          </div>
          <div className="bg-panel px-3 py-2.5">
            <div className="text-ink-3">软件</div>
            <div className="mt-0.5 text-ink">{SOFTWARE.length} 个模块 · 功能 12 项</div>
          </div>
        </div>
        <div className="mt-4 text-xs text-ink-3">需要你拍板 2 处，其余已按选型规则和招标要求校核通过</div>
        <div className="mt-2 space-y-2.5">
          {FLAGS.map((f, i) => (
            <div key={f.key} className="rounded-lg border border-line px-3.5 py-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-mono text-xs text-warn">{i === 0 ? '①' : '②'}</span>
                <span className="text-xs text-ink-3">{f.tag}</span>
                <span className="text-ink">{f.title}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-3">{f.desc(o)}</p>
              <Choice
                className="mt-2.5"
                label={f.title}
                value={p.conf[f.key]}
                rec={f.rec(o)}
                options={f.opts.map(x => ({ v: x.v, label: x.label, note: x.note?.(o) }))}
                disabled={busy}
                onChange={v => dispatch({ type: 'conf', id: p.id, patch: { [f.key]: v } })}
              />
            </div>
          ))}
        </div>
        {back ? (
          <div className="mt-3 rounded-lg border border-line p-3">
            <label htmlFor={`${id}-note`} className="text-xs text-ink-3">
              说明要改什么，AI 会按意见重新生成
            </label>
            <textarea
              id={`${id}-note`}
              rows={2}
              autoFocus
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="例如：冷却塔柜改成每塔一柜"
              className="mt-1.5 block w-full resize-none rounded-md border border-line bg-sunken px-3 py-2 text-sm text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none"
            />
            <div className="mt-2 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setBack(false)}>
                取消
              </Button>
              <Button
                size="sm"
                disabled={!note.trim()}
                onClick={() => {
                  dispatch({ type: 'reject', id: p.id, note: note.trim() })
                  setBack(false)
                  setNote('')
                }}
              >
                提交退回
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setBack(true)}>
              退回修改
            </Button>
            <Button size="sm" variant="primary" className="ml-auto" disabled={busy} onClick={() => dispatch({ type: 'submit', id: p.id })}>
              确认，开始询价
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

export function HandoffCard({ p, at, onOpen }: { p: Project; at: number; onOpen: (n: NodeKey) => void }) {
  const N = numsOf(p)
  const k = workDiff(p.T0, at)
  const backs = p.hist.filter(h => !h.ok).length
  const outs = ['商机信息', '需求拆解清单', '选型清单', '柜体型号清单', '询价清单', '已有清单', '报价清单（保利价）']
  const cells: [string, string, string][] = [
    ['保利价', wan(N.P), '万'],
    ['用时', `T+${k}`, '计划 T+5'],
    ['人工确认', `${p.hist.filter(h => h.ok).length}`, backs ? `次 · 退回 ${backs}` : '次'],
  ]
  return (
    <div className="rise flex gap-3">
      <AiAvatar />
      <div className="min-w-0 flex-1 rounded-xl border border-line-strong bg-panel p-4">
        <div className="flex items-center gap-2">
          <CircleCheck className="size-4 text-ok" strokeWidth={1.75} />
          <span className="text-sm font-medium text-ink">需求与技术阶段完成</span>
          <span className="num ml-auto font-mono text-xs text-ink-3">{hm(at)}</span>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line">
          {cells.map(([kk, v, u]) => (
            <div key={kk} className="bg-panel px-3 py-2.5">
              <dt className="text-xs text-ink-3">{kk}</dt>
              <dd className="num mt-0.5 flex items-baseline gap-1 whitespace-nowrap">
                <span className="text-base font-medium text-ink">{v}</span>
                <span className="truncate text-xs text-ink-3">{u}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {outs.map(o => (
            <span key={o} className="inline-flex h-6 items-center rounded-sm bg-white/[0.04] px-2 text-xs text-ink-2">
              {o}
            </span>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <span className="text-xs text-ink-3">
            已移交 <span className="text-ink-2">合同阶段 · 市场报价</span> · 负责人 林知远
          </span>
          <Button size="sm" onClick={() => onOpen('price')}>
            查看报价清单
          </Button>
        </div>
      </div>
    </div>
  )
}
