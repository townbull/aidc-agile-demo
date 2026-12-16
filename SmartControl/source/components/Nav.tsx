import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { ArrowRight, Bell, PanelRight } from 'lucide-react'
import { NODE, PEOPLE, ME } from '../model/data'
import { GATE_ASK, GATE_TITLE, GATE_VERB, pendingMine, statusOf, useStore, type Project } from '../model/store'
import { Due } from './bits'
import { Button, Glyph, Pill, Wordmark, cn } from './ui'

function Me({ className }: { className?: string }) {
  const me = PEOPLE[ME]
  return (
    <span title={`${me.name} · ${me.role}`} className={cn('grid size-7 shrink-0 place-items-center rounded-full border border-line-strong bg-raised text-xs text-ink-2', className)}>
      {me.name.slice(0, 1)}
    </span>
  )
}

/** 待我确认：铃铛 + 下拉清单。 */
export function BellMenu() {
  const { state } = useStore()
  const nav = useNavigate()
  const items = pendingMine(state)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', off)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', off)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={`待我处理 ${items.length} 项`}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={cn('relative grid size-9 place-items-center rounded-md transition-colors hover:bg-hover hover:text-ink', open ? 'bg-hover text-ink' : 'text-ink-2')}
      >
        <Bell className="size-4" strokeWidth={1.75} />
        {items.length > 0 && <span className="num absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-warn px-1 font-mono text-[10px] leading-none font-medium text-void">{items.length}</span>}
      </button>
      {open && (
        <div className="rise z-50 overflow-hidden rounded-xl border border-line-strong bg-panel shadow-pop max-sm:fixed max-sm:inset-x-3 max-sm:top-14 sm:absolute sm:top-11 sm:right-0 sm:w-[360px]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-sm font-medium text-ink">待我处理</span>
            <span className="num font-mono text-xs text-ink-3">{items.length} 项</span>
          </div>
          {items.length ? (
            <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
              {items.map(({ p, key, due }) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      nav(`/p/${p.id}?to=gate`)
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-hover/60"
                  >
                    <span className="live-warn mt-1.5 size-1.5 shrink-0 rounded-full bg-warn" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">{p.name}</span>
                      <span className="mt-0.5 block text-xs text-ink-2">
                        {GATE_VERB[key]} · {NODE[key].no} {NODE[key].name} · {GATE_ASK[key]}
                      </span>
                      <Due due={due} now={state.now} className="mt-1.5 text-xs" />
                    </span>
                    <ArrowRight className="mt-1 size-3.5 shrink-0 text-ink-3" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-xs text-ink-3">暂时没有需要你确认的事项</p>
          )}
          <div className="border-t border-line px-4 py-2.5">
            <Link to="/projects" onClick={() => setOpen(false)} className="inline-flex h-7 items-center gap-1 text-xs text-ink-3 transition-colors hover:text-accent">
              在项目管理中查看全部 <ArrowRight className="size-3" />
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

export function TopNav() {
  const item = ({ isActive }: { isActive: boolean }) =>
    cn('relative flex h-14 items-center text-sm whitespace-nowrap transition-colors', isActive ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-accent' : 'text-ink-3 hover:text-ink')
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-void/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-4 px-5 sm:gap-10 lg:px-10">
        <Link to="/" aria-label="SMARTCONTROL 首页">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-5 sm:gap-7">
          <NavLink to="/" end className={item}>
            首页
          </NavLink>
          <NavLink to="/projects" className={item}>
            项目管理
          </NavLink>
          <NavLink to="/ontology" className={item}>
            <span className="sm:hidden">产品本体</span>
            <span className="hidden sm:inline">产品认知本体</span>
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <BellMenu />
          <Me className="ml-1" />
        </div>
      </div>
    </header>
  )
}

export function StatusPill({ p, className }: { p: Project; className?: string }) {
  const s = statusOf(p)
  return (
    <Pill tone={s.tone} className={className}>
      {s.label}
    </Pill>
  )
}

export function ProjectBar({ p, onInfo }: { p: Project; onInfo: () => void }) {
  return (
    <header className="z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-void px-4 lg:px-5">
      <Link to="/" aria-label="首页" className="text-ink transition-colors hover:text-accent">
        <Glyph />
      </Link>
      <span className="text-line-strong" aria-hidden>
        /
      </span>
      <Link to="/projects" className="hidden text-sm whitespace-nowrap text-ink-3 transition-colors hover:text-ink sm:inline">
        项目管理
      </Link>
      <span className="hidden text-line-strong sm:inline" aria-hidden>
        /
      </span>
      <div className="flex min-w-0 items-center gap-2.5">
        <h1 className="truncate text-sm font-medium text-ink">{p.name}</h1>
        <StatusPill p={p} className="hidden md:inline-flex" />
      </div>
      <div className="ml-auto flex items-center gap-1">
        <Button size="sm" variant="ghost" onClick={onInfo} aria-label="项目详情">
          <PanelRight className="size-4" strokeWidth={1.75} />
          <span className="hidden sm:inline">项目详情</span>
        </Button>
        <BellMenu />
        <Me className="ml-1 hidden sm:grid" />
      </div>
    </header>
  )
}

export { GATE_TITLE }
