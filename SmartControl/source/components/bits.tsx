import type { ReactNode } from 'react'
import { Check, Clock, FileText, LoaderCircle, X } from 'lucide-react'
import { PEOPLE, type PersonKey } from '../model/data'
import type { NodeRow, NodeState } from '../model/rows'
import { rel, type Tone } from '../model/time'
import { Button, cn } from './ui'

export const TONE_TEXT: Record<Tone, string> = { neutral: 'text-ink-3', warn: 'text-warn', danger: 'text-danger', ok: 'text-ok' }

export function Avatar({ who, className }: { who: PersonKey; className?: string }) {
  const p = PEOPLE[who]
  return (
    <span title={`${p.name} · ${p.role}`} className={cn('grid size-6 shrink-0 place-items-center rounded-full border border-line-strong bg-raised text-xs text-ink-2', className)}>
      {p.name.slice(0, 1)}
    </span>
  )
}

/** AI 生成的节点或产出。 */
export function AiTag({ className }: { className?: string }) {
  return <span className={cn('inline-flex h-[18px] shrink-0 items-center rounded-sm border border-accent/30 bg-accent/[0.07] px-1 font-mono text-[10px] font-medium tracking-wider text-accent', className)}>AI</span>
}

/** 需要人工录入或确认的节点。 */
export function HumanTag({ className }: { className?: string }) {
  return <span className={cn('inline-flex h-[18px] shrink-0 items-center rounded-sm border border-warn/30 bg-warn/[0.07] px-1 text-[11px] leading-none text-warn', className)}>人工</span>
}

export function Due({ due, now, short, className }: { due: number; now: number; short?: boolean; className?: string }) {
  const r = rel(due, now)
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', TONE_TEXT[r.tone], className)}>
      <Clock className="size-3.5 shrink-0" strokeWidth={1.75} />
      {short ? r.short : r.text}
    </span>
  )
}

export function StatusMark({ s, className }: { s: NodeState; className?: string }) {
  return (
    <span className={cn('grid size-4 shrink-0 place-items-center', className)} aria-hidden>
      {s === 'done' && <Check className="size-3.5 text-ok" strokeWidth={2.25} />}
      {s === 'running' && <LoaderCircle className="spin size-3.5 text-accent" />}
      {s === 'waiting' && <span className="live-warn size-2 rounded-full bg-warn" />}
      {s === 'overdue' && <span className="size-2 rounded-full bg-danger" />}
      {s === 'todo' && <span className="size-2 rounded-full border border-line-strong" />}
    </span>
  )
}

/** 六个节点的进度条。 */
export function Track({ nodes, className }: { nodes: NodeRow[]; className?: string }) {
  return (
    <div className={cn('flex gap-1', className)} aria-hidden>
      {nodes.map(n => (
        <span
          key={n.key}
          className={cn(
            'h-1 flex-1 rounded-full',
            n.s === 'done' && 'bg-ink-3/70',
            n.s === 'running' && 'bg-accent',
            n.s === 'waiting' && 'bg-warn',
            n.s === 'overdue' && 'bg-danger',
            n.s === 'todo' && 'bg-line',
          )}
        />
      ))}
    </div>
  )
}

export function FileChip({ name, meta, onRemove }: { name: string; meta?: string; onRemove?: () => void }) {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border border-line bg-white/[0.02] pr-1 pl-2 text-xs text-ink-2">
      <FileText className="size-3.5 shrink-0 text-ink-3" strokeWidth={1.75} />
      <span className="truncate">{name}</span>
      {meta && <span className="shrink-0 text-ink-3">{meta}</span>}
      {onRemove ? (
        <button type="button" aria-label={`移除 ${name}`} onClick={onRemove} className="grid size-5 shrink-0 place-items-center rounded text-ink-3 transition-colors hover:bg-hover hover:text-ink">
          <X className="size-3" />
        </button>
      ) : (
        <span className="w-1" />
      )}
    </span>
  )
}

export function Tabs<T extends string>({ value, items, onChange, label }: { value: T; items: { k: T; label: string; n?: string }[]; onChange: (k: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar flex gap-6 overflow-x-auto border-b border-line">
      {items.map(i => (
        <button
          key={i.k}
          type="button"
          role="tab"
          aria-selected={value === i.k}
          onClick={() => onChange(i.k)}
          className={cn('relative flex h-10 shrink-0 items-center gap-2 text-sm transition-colors', value === i.k ? 'text-ink' : 'text-ink-3 hover:text-ink-2')}
        >
          {i.label}
          {i.n && <span className="num font-mono text-xs text-ink-3">{i.n}</span>}
          {value === i.k && <span className="absolute inset-x-0 -bottom-px h-px bg-accent" />}
        </button>
      ))}
    </div>
  )
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn('relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors', on ? 'border-accent/60 bg-accent/80' : 'border-line-strong bg-raised')}
    >
      <span className={cn('size-3.5 rounded-full transition-transform duration-150', on ? 'translate-x-[18px] bg-on-accent' : 'translate-x-[3px] bg-ink-3')} />
    </button>
  )
}

/** 二选一：rec 为推荐值（不给时第一项为推荐），每项可带一句影响说明。 */
export function Choice({ value, options, onChange, disabled, label, rec, className }: { value: string; options: { v: string; label: string; note?: string }[]; onChange: (v: string) => void; disabled?: boolean; label: string; rec?: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-1.5 sm:grid-cols-2', className)}>
      {options.map((o, i) => {
        const on = value === o.v
        return (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.v)}
            className={cn(
              'flex min-h-11 min-w-0 flex-col items-start justify-center rounded-md border px-3 py-1.5 text-left transition-colors',
              on ? 'border-accent/60 bg-accent/[0.08]' : 'border-line hover:border-line-strong hover:bg-hover',
            )}
          >
            <span className={cn('flex w-full items-center gap-1.5 text-xs', on ? 'text-ink' : 'text-ink-2')}>
              <span className={cn('grid size-3 shrink-0 place-items-center rounded-full border', on ? 'border-accent' : 'border-line-strong')}>{on && <span className="size-1.5 rounded-full bg-accent" />}</span>
              <span className="truncate">{o.label}</span>
              {(rec ? o.v === rec : i === 0) && <span className="ml-auto shrink-0 text-[11px] text-accent/90">推荐</span>}
            </span>
            {o.note && <span className="mt-0.5 w-full truncate pl-[18px] text-[11px] text-ink-3">{o.note}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Banner({ tone, title, children, action, onAction }: { tone: 'warn' | 'ok'; title: string; children?: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-4 py-3', tone === 'warn' ? 'border-warn/35 bg-warn/[0.06]' : 'border-ok/25 bg-ok/[0.05]')}>
      <span className={cn('size-1.5 shrink-0 rounded-full', tone === 'warn' ? 'live-warn bg-warn' : 'bg-ok')} />
      <span className="text-sm text-ink">{title}</span>
      {children}
      {action && (
        <Button size="sm" variant="secondary" className="ml-auto" onClick={onAction}>
          {action}
        </Button>
      )}
    </div>
  )
}
