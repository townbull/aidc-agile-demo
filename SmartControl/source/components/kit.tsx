import type { ReactNode } from 'react'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import { cn } from './ui'

export type BandItem = { k: string; v: string; u?: string; note?: string; tone?: 'ok' | 'warn' | 'danger' }
const COLS: Record<number, string> = { 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4', 5: 'sm:grid-cols-3 xl:grid-cols-5' }

/** 指标带：发丝线分隔的一排关键数字。 */
export function Band({ items, className }: { items: BandItem[]; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line max-sm:[&>*:last-child:nth-child(odd)]:col-span-2', COLS[items.length], className)}>
      {items.map(i => (
        <div key={i.k} className="bg-panel px-4 py-3.5">
          <div className="text-xs text-ink-3">{i.k}</div>
          <div className="num mt-1 flex items-baseline gap-1 whitespace-nowrap text-xl font-medium tracking-tight text-ink">
            {i.v}
            {i.u && <span className="text-xs font-normal tracking-normal text-ink-3">{i.u}</span>}
          </div>
          {i.note && <div className={cn('mt-0.5 text-xs', i.tone === 'warn' ? 'text-warn' : i.tone === 'ok' ? 'text-ok' : i.tone === 'danger' ? 'text-danger' : 'text-ink-3')}>{i.note}</div>}
        </div>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-panel p-0.5">
      {options.map(([k, t]) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={value === k}
          onClick={() => onChange(k)}
          className={cn('h-7 rounded-md px-3 text-xs transition-colors', value === k ? 'bg-raised text-ink shadow-edge' : 'text-ink-3 hover:text-ink')}
        >
          {t}
        </button>
      ))}
    </div>
  )
}

export function Note({ tone, children, className }: { tone: 'ok' | 'warn'; children: ReactNode; className?: string }) {
  const Icon = tone === 'warn' ? TriangleAlert : CircleCheck
  return (
    <div className={cn('flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs leading-relaxed text-ink-2', tone === 'warn' ? 'border-warn/30 bg-warn/[0.06]' : 'border-ok/25 bg-ok/[0.05]', className)}>
      <Icon className={cn('mt-px size-3.5 shrink-0', tone === 'warn' ? 'text-warn' : 'text-ok')} strokeWidth={2} />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function SectionHead({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h3 className="font-mono text-xs tracking-[0.08em] text-ink-3 uppercase">{title}</h3>
      {aside && <div className="text-xs text-ink-3">{aside}</div>}
    </div>
  )
}
