import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export const cn = (...a: ClassValue[]) => twMerge(clsx(a))

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
}

export function Button({ variant = 'secondary', size = 'md', className, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors duration-150 disabled:opacity-40',
        size === 'sm' && 'h-8 rounded-md px-3 text-xs',
        size === 'md' && 'h-9 rounded-md px-3.5 text-sm',
        size === 'lg' && 'h-11 rounded-lg px-5 text-sm',
        variant === 'primary' && 'bg-accent text-on-accent hover:bg-accent-strong disabled:hover:bg-accent',
        variant === 'secondary' && 'border border-line-strong bg-white/[0.02] text-ink hover:border-ink-3/60 hover:bg-hover',
        variant === 'ghost' && 'text-ink-2 hover:bg-hover hover:text-ink',
        className,
      )}
    />
  )
}

export function Pill({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'ok' | 'warn' | 'accent' | 'danger'; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm px-1.5 font-mono text-xs leading-none',
        tone === 'neutral' && 'bg-white/[0.05] text-ink-2',
        tone === 'ok' && 'bg-ok/10 text-ok',
        tone === 'warn' && 'bg-warn/10 text-warn',
        tone === 'accent' && 'bg-accent/10 text-accent',
        tone === 'danger' && 'bg-danger/10 text-danger',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** 等宽小标签：节标题、编号、单位说明。 */
export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('font-mono text-xs tracking-[0.08em] text-ink-3 uppercase', className)}>{children}</div>
}

export function Kpi({ label, value, unit, note, tone, className }: { label: string; value: string; unit?: string; note?: string; tone?: 'ok' | 'warn'; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-xs text-ink-3">{label}</div>
      <div className="num mt-1.5 flex items-baseline gap-1 whitespace-nowrap">
        <span className="text-2xl font-medium tracking-tight text-ink">{value}</span>
        {unit && <span className="text-xs text-ink-3">{unit}</span>}
      </div>
      {note && <div className={cn('mt-1 text-xs', tone === 'warn' ? 'text-warn' : tone === 'ok' ? 'text-ok' : 'text-ink-3')}>{note}</div>}
    </div>
  )
}

export function Dot({ tone = 'accent', live = false }: { tone?: 'accent' | 'ok' | 'warn' | 'muted'; live?: boolean }) {
  return (
    <span
      className={cn(
        'inline-block size-1.5 shrink-0 rounded-full',
        tone === 'accent' && 'bg-accent',
        tone === 'ok' && 'bg-ok',
        tone === 'warn' && 'bg-warn',
        tone === 'muted' && 'bg-ink-3',
        live && 'live-dot',
      )}
    />
  )
}

/** 品牌：智控柜图形（屏幕 + 指示灯）+ 字标。 */
export function Glyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6', className)} aria-hidden>
      <rect x="7" y="4" width="18" height="24" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="10.5" y="8" width="11" height="7" rx="1" fill="var(--color-accent)" />
      <circle cx="12" cy="19.5" r="1.3" fill="currentColor" />
      <circle cx="16" cy="19.5" r="1.3" fill="currentColor" />
      <circle cx="20" cy="19.5" r="1.3" fill="currentColor" opacity="0.5" />
      <path d="M11 24h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export function Wordmark({ sub = true }: { sub?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 text-ink">
      <Glyph />
      <span className="hidden font-mono text-[13px] font-medium tracking-[0.1em] min-[400px]:inline sm:text-sm sm:tracking-[0.18em]">SMARTCONTROL</span>
      {sub && <span className="hidden border-l border-line pl-2.5 text-xs text-ink-3 sm:inline">楼宇智控</span>}
    </span>
  )
}
