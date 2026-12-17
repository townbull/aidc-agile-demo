/** 结构编辑器的表单控件和小部件：沿用 SMARTCONTROL 的深色设计令牌。 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, AlertTriangle, Check, ChevronDown, Info, Plus, X } from 'lucide-react'
import { cn } from '../ui'
import type { Level } from '../../model/schemaCheck'

export const inputCls =
  'h-8 w-full min-w-0 rounded-md border border-line-strong bg-sunken px-2.5 text-xs text-ink placeholder:text-ink-3 transition-colors focus:border-accent/60 focus:outline-none disabled:opacity-50'

export function Field({ label, hint, children, className, wide }: { label: string; hint?: ReactNode; children: ReactNode; className?: string; wide?: boolean }) {
  const id = useId()
  return (
    <div className={cn('min-w-0', wide && 'sm:col-span-2', className)}>
      <label htmlFor={id} className="mb-1 block text-[11px] text-ink-3">
        {label}
      </label>
      <div id={id}>{children}</div>
      {hint && <div className="mt-1 text-[11px] leading-relaxed text-ink-3">{hint}</div>}
    </div>
  )
}

/** 失焦或回车时才提交的文本框：输入过程中不会每个字都产生一次改动。 */
export function Text({ value, onCommit, placeholder, mono, className, disabled, ariaLabel }: { value: string; onCommit: (v: string) => void; placeholder?: string; mono?: boolean; className?: string; disabled?: boolean; ariaLabel?: string }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const commit = () => v !== value && onCommit(v)
  return (
    <input
      value={v}
      disabled={disabled}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={e => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') {
          setV(value)
          setTimeout(() => (e.target as HTMLInputElement).blur())
        }
      }}
      className={cn(inputCls, mono && 'font-mono', className)}
    />
  )
}

export function Area({ value, onCommit, placeholder, rows = 3, ariaLabel }: { value: string; onCommit: (v: string) => void; placeholder?: string; rows?: number; ariaLabel?: string }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <textarea
      value={v}
      rows={rows}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={e => setV(e.target.value)}
      onBlur={() => v !== value && onCommit(v)}
      className="thin-scroll w-full min-w-0 resize-y rounded-md border border-line-strong bg-sunken px-2.5 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none"
    />
  )
}

export function Select({ value, options, onChange, className, ariaLabel, disabled }: { value: string; options: (string | [string, string])[]; onChange: (v: string) => void; className?: string; ariaLabel?: string; disabled?: boolean }) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <select value={value} aria-label={ariaLabel} disabled={disabled} onChange={e => onChange(e.target.value)} className={cn(inputCls, 'appearance-none pr-7')}>
        {options.map(o => {
          const [v, l] = Array.isArray(o) ? o : [o, o]
          return (
            <option key={v} value={v}>
              {l}
            </option>
          )
        })}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-ink-3" />
    </div>
  )
}

export function Check2({ on, onChange, label, disabled, title }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      disabled={disabled}
      title={title}
      onClick={() => onChange(!on)}
      className={cn('inline-flex h-7 items-center gap-1.5 rounded-md px-1.5 text-xs transition-colors disabled:opacity-40', on ? 'text-ink' : 'text-ink-2 hover:text-ink')}
    >
      <span className={cn('grid size-3.5 shrink-0 place-items-center rounded-[3px] border', on ? 'border-accent bg-accent text-on-accent' : 'border-line-strong')}>{on && <Check className="size-2.5" strokeWidth={3} />}</span>
      {label}
    </button>
  )
}

export function Btn({ onClick, children, tone = 'line', disabled, title, className, type = 'button' }: { onClick?: () => void; children: ReactNode; tone?: 'line' | 'primary' | 'ghost' | 'danger'; disabled?: boolean; title?: string; className?: string; type?: 'button' | 'submit' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs whitespace-nowrap transition-colors disabled:opacity-40',
        tone === 'primary' && 'bg-accent font-medium text-on-accent hover:bg-accent-strong disabled:hover:bg-accent',
        tone === 'line' && 'border border-line-strong text-ink-2 hover:bg-hover hover:text-ink',
        tone === 'ghost' && 'text-ink-3 hover:bg-hover hover:text-ink',
        tone === 'danger' && 'border border-danger/40 text-danger hover:bg-danger/10',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** 字符串列表编辑：一行一个，或回车添加的标签。 */
export function Tags({ values, onChange, placeholder, mono, suggest }: { values: string[]; onChange: (v: string[]) => void; placeholder?: string; mono?: boolean; suggest?: string[] }) {
  const [v, setV] = useState('')
  const add = (x: string) => {
    const t = x.trim()
    if (t && !values.includes(t)) onChange([...values, t])
    setV('')
  }
  const listId = useId()
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-1 rounded-md border border-line-strong bg-sunken px-1.5 py-1">
      {values.map(x => (
        <span key={x} className={cn('inline-flex h-6 max-w-full items-center gap-1 rounded bg-white/[0.06] pr-1 pl-1.5 text-xs text-ink', mono && 'font-mono')}>
          <span className="truncate">{x}</span>
          <button type="button" aria-label={`去掉 ${x}`} onClick={() => onChange(values.filter(y => y !== x))} className="grid size-4 place-items-center rounded text-ink-3 hover:text-ink">
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={v}
        list={suggest ? listId : undefined}
        onChange={e => setV(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === '，' || e.key === ',') {
            e.preventDefault()
            add(v)
          } else if (e.key === 'Backspace' && !v && values.length) onChange(values.slice(0, -1))
        }}
        onBlur={() => v && add(v)}
        placeholder={values.length ? '' : placeholder}
        className={cn('h-6 min-w-[80px] flex-1 bg-transparent px-1 text-xs text-ink placeholder:text-ink-3 focus:outline-none', mono && 'font-mono')}
      />
      {suggest && (
        <datalist id={listId}>
          {suggest.map(x => (
            <option key={x} value={x} />
          ))}
        </datalist>
      )}
    </div>
  )
}

/** 一行一项的列表（步骤、依据资料）。 */
export function Lines({ values, onChange, placeholder }: { values: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  return <Area value={values.join('\n')} onCommit={t => onChange(t.split('\n').map(x => x.trim()).filter(Boolean))} placeholder={placeholder} rows={Math.min(8, Math.max(3, values.length + 1))} />
}

/** 选择对象类型（多选）：已选的显示成标签，下拉里按中文名或键搜索。 */
export function TypePicker({ values, options, onChange, placeholder = '添加类型…' }: { values: string[]; options: { key: string; zh: string }[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [open])
  const zh = new Map(options.map(o => [o.key, o.zh]))
  const hits = options.filter(o => !values.includes(o.key) && (!q || o.zh.includes(q) || o.key.toLowerCase().includes(q.toLowerCase()))).slice(0, 40)
  return (
    <div ref={box} className="relative">
      <div className="flex min-h-8 flex-wrap items-center gap-1 rounded-md border border-line-strong bg-sunken px-1.5 py-1">
        {values.map(k => (
          <span key={k} className="inline-flex h-6 items-center gap-1 rounded bg-white/[0.06] pr-1 pl-1.5 text-xs text-ink" title={k}>
            {zh.get(k) ?? <span className="text-danger">{k}（不存在）</span>}
            <button type="button" aria-label={`去掉 ${zh.get(k) ?? k}`} onClick={() => onChange(values.filter(x => x !== k))} className="grid size-4 place-items-center rounded text-ink-3 hover:text-ink">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          value={q}
          onChange={e => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="h-6 min-w-[90px] flex-1 bg-transparent px-1 text-xs text-ink placeholder:text-ink-3 focus:outline-none"
        />
      </div>
      {open && hits.length > 0 && (
        <div className="thin-scroll absolute inset-x-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-lg border border-line-strong bg-panel p-1 shadow-pop">
          {hits.map(o => (
            <button
              key={o.key}
              type="button"
              onClick={() => {
                onChange([...values, o.key])
                setQ('')
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-hover"
            >
              <Plus className="size-3 text-ink-3" />
              <span className="text-ink">{o.zh}</span>
              <span className="ml-auto font-mono text-[11px] text-ink-3">{o.key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function LevelIcon({ level, className }: { level: Level; className?: string }) {
  const I = level === 'error' ? AlertCircle : level === 'warning' ? AlertTriangle : Info
  return <I className={cn('size-3.5 shrink-0', level === 'error' ? 'text-danger' : level === 'warning' ? 'text-warn' : 'text-ink-3', className)} strokeWidth={2} />
}

/** 列表项右侧的状态：错误/警告数、改动标记。 */
export function Marks({ err, warn, change }: { err?: number; warn?: number; change?: 'add' | 'edit' | null }) {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1">
      {change && <span className={cn('rounded-sm px-1 font-mono text-[10px] leading-4', change === 'add' ? 'bg-ok/15 text-ok' : 'bg-accent/15 text-accent')}>{change === 'add' ? '新' : '改'}</span>}
      {!!err && <span className="num rounded-sm bg-danger/15 px-1 font-mono text-[10px] leading-4 text-danger">{err}</span>}
      {!!warn && <span className="num rounded-sm bg-warn/15 px-1 font-mono text-[10px] leading-4 text-warn">{warn}</span>}
    </span>
  )
}

export function Tag({ children, tone = 'neutral', title, className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'warn' | 'danger' | 'ok' | 'muted'; title?: string; className?: string }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1 rounded-sm px-1.5 text-[11px] leading-none whitespace-nowrap',
        tone === 'neutral' && 'bg-white/[0.06] text-ink-2',
        tone === 'accent' && 'bg-accent/10 text-accent',
        tone === 'warn' && 'bg-warn/10 text-warn',
        tone === 'danger' && 'bg-danger/10 text-danger',
        tone === 'ok' && 'bg-ok/10 text-ok',
        tone === 'muted' && 'border border-line text-ink-3',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-void/70 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal className={cn('rise flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line-strong bg-panel shadow-pop sm:rounded-xl', wide ? 'sm:max-w-[760px]' : 'sm:max-w-[520px]')}>
        <div className="flex shrink-0 items-center gap-3 border-b border-line px-5 py-3.5">
          <h2 className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{title}</h2>
          <button type="button" aria-label="关闭" onClick={onClose} className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink">
            <X className="size-4" />
          </button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export type MenuItem = { label: string; hint?: string; icon?: ReactNode; onClick: () => void; disabled?: boolean } | 'sep'

/** 下拉菜单：按按钮的位置定位（手机上也不会超出屏幕），点外面、按 Esc 或窗口变化时关闭。 */
export function Menu({ label, items, title, className }: { label: ReactNode; items: MenuItem[]; title?: string; className?: string }) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const open = !!pos
  const toggle = () => {
    if (pos || !box.current) return setPos(null)
    const r = box.current.getBoundingClientRect()
    const vw = window.innerWidth
    const width = Math.min(280, vw - 24)
    setPos({ top: r.bottom + 4, left: Math.max(12, Math.min(r.right - width, vw - width - 12)), width })
  }
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setPos(null)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPos(null)
    const close = () => setPos(null)
    document.addEventListener('mousedown', off)
    document.addEventListener('keydown', esc)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', off)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('resize', close)
    }
  }, [open])
  return (
    <div ref={box} className={cn('relative', className)}>
      <Btn tone="ghost" onClick={toggle} title={title}>
        {label}
        <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} />
      </Btn>
      {pos && (
        <div role="menu" style={{ top: pos.top, left: pos.left, width: pos.width }} className="fixed z-40 rounded-lg border border-line-strong bg-panel p-1 shadow-pop">
          {items.map((it, i) =>
            it === 'sep' ? (
              <div key={i} className="my-1 h-px bg-line" />
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                onClick={() => {
                  setPos(null)
                  it.onClick()
                }}
                className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-hover disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <span className="mt-0.5 grid size-4 shrink-0 place-items-center text-ink-3">{it.icon}</span>
                <span className="min-w-0">
                  <span className="block text-xs text-ink">{it.label}</span>
                  {it.hint && <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-3">{it.hint}</span>}
                </span>
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}

export function Bar({ value, total, className }: { value: number; total: number; className?: string }) {
  const pct = total ? value / total : 0
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)} title={`${value} / ${total}`}>
      <span className="relative h-1 w-10 overflow-hidden rounded-full bg-white/[0.08]">
        <span className={cn('absolute inset-y-0 left-0 rounded-full', pct >= 0.999 ? 'bg-ok/80' : pct > 0 ? 'bg-accent/70' : 'bg-transparent')} style={{ width: `${Math.round(pct * 100)}%` }} />
      </span>
      <span className="num font-mono text-[10px] text-ink-3">{total ? `${Math.round(pct * 100)}%` : '—'}</span>
    </span>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line px-3 py-4 text-center text-xs text-ink-3">{children}</p>
}
