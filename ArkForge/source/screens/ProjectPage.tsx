import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { ArrowDown, ArrowUp, Paperclip, UserRound } from 'lucide-react'
import { NODE, NODES, STAGE_NAME, type NodeDef, type NodeKey, type StageKey } from '../model/data'
import { GATE_TITLE, GATE_VERB, isBusy, numsOf, useStore, type Project } from '../model/store'
import { rowOfProject } from '../model/rows'
import { dueAt, md } from '../model/time'
import { ProjectBar } from '../components/Nav'
import { Board } from '../components/Board'
import { AiMsg, DateDivider, GateConfirm, GateLead, HandoffCard, NodeDivider, Typing, UserMsg, Waiting, WorkBlock } from '../components/thread'
import { ProjectPanel } from '../components/ProjectPanel'
import { Due, StatusMark } from '../components/bits'
import { Dot, cn } from '../components/ui'

export default function ProjectPage() {
  const { id = '' } = useParams()
  const { state } = useStore()
  const p = state.projects[id]
  if (!p) return <Navigate to="/projects" replace />
  return <Workspace key={id} p={p} now={state.now} />
}

function Workspace({ p, now }: { p: Project; now: number }) {
  const { dispatch, toast } = useStore()
  const [sp, setSp] = useSearchParams()
  const [pane, setPane] = useState<'chat' | 'canvas'>('chat')
  const [info, setInfo] = useState(false)
  const [draft, setDraft] = useState('')
  const [unseen, setUnseen] = useState(false)
  const [gateSeen, setGateSeen] = useState(true)
  const scroller = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const busy = isBusy(p)
  const head = p.queue[0]?.t
  const gateId = p.gate ? `gate-${p.gate.key}-${p.gate.round}` : null

  const focusGate = useCallback(() => {
    setPane('chat')
    window.setTimeout(() => {
      const el = gateId ? document.getElementById(gateId) : null
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el.classList.remove('flash')
      void el.offsetWidth
      el.classList.add('flash')
    }, 60)
  }, [gateId])

  const openNode = useCallback(
    (n: NodeKey) => {
      dispatch({ type: 'view', id: p.id, node: n })
      setPane('canvas')
      setUnseen(false)
    },
    [dispatch, p.id],
  )

  // 从提醒或项目管理进来：?to=gate 定位到待确认卡片，?view= 打开某份产出。
  useLayoutEffect(() => {
    const to = sp.get('to')
    const view = sp.get('view') as NodeKey | null
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
    if (view && NODE[view] && p.outs[view] != null) openNode(view)
    if (to === 'gate') focusGate()
    if (to || view) setSp({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const last = p.entries[p.entries.length - 1]
  const progress = `${p.entries.length}-${last?.kind === 'work' ? last.done : ''}-${head ?? ''}`
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [progress])

  // 待确认卡片不在视野里时，输入框上方显示提醒条。
  useEffect(() => {
    if (!gateId) {
      setGateSeen(true)
      return
    }
    const el = document.getElementById(gateId)
    const root = scroller.current
    if (!el || !root) return
    const io = new IntersectionObserver(([e]) => setGateSeen(e.isIntersecting), { root, threshold: 0.15 })
    io.observe(el)
    return () => io.disconnect()
  }, [gateId, pane, p.entries.length])

  const outN = Object.keys(p.outs).length
  const outRef = useRef(outN)
  useEffect(() => {
    if (outN !== outRef.current) {
      outRef.current = outN
      if (pane === 'chat') setUnseen(true)
    }
  }, [outN, pane])

  const send = () => {
    const t = draft.trim()
    if (!t || busy) return
    dispatch({ type: 'free', id: p.id, text: t })
    setDraft('')
  }

  const placeholder = busy
    ? head === 'jump'
      ? '询价进行中，供应商回复后会自动继续…'
      : 'AI 正在处理，完成后可以继续对话…'
    : p.gate?.key === 'lead'
      ? '也可以直接说，比如「服务器乙方采购，质保 5 年，提交」'
      : p.gate?.key === 'confirm'
        ? '有修改直接说，比如「不加喷淋」，或者「确认」'
        : '可以继续问，比如「保利价怎么算的」'

  return (
    <div className="flex h-dvh flex-col bg-void">
      <ProjectBar p={p} onInfo={() => setInfo(true)} />
      <StageRail p={p} now={now} onPick={openNode} />

      <div className="flex shrink-0 border-b border-line lg:hidden" role="tablist">
        {(['chat', 'canvas'] as const).map(k => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={pane === k}
            onClick={() => {
              setPane(k)
              if (k === 'canvas') setUnseen(false)
            }}
            className={cn('relative flex h-11 flex-1 items-center justify-center gap-2 text-sm', pane === k ? 'text-ink' : 'text-ink-3')}
          >
            {k === 'chat' ? '对话' : '产出'}
            {k === 'chat' && p.gate && pane !== 'chat' && <span className="size-1.5 rounded-full bg-warn" />}
            {k === 'canvas' && unseen && <Dot />}
            {pane === k && <span className="absolute inset-x-6 bottom-0 h-px bg-accent" />}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1">
        <section className={cn('min-h-0 w-full flex-col lg:flex lg:w-[540px] lg:shrink-0 lg:border-r lg:border-line xl:w-[580px]', pane === 'chat' ? 'flex' : 'hidden')} aria-label="对话">
          <div ref={scroller} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            <div className="space-y-5">
              <DateDivider at={p.createdAt} />
              {p.entries.map(e => {
                switch (e.kind) {
                  case 'user':
                    return <UserMsg key={e.id} text={e.text} at={e.at} files={e.files} />
                  case 'ai':
                    return <AiMsg key={e.id} text={e.text} at={e.at} link={e.link} onOpen={openNode} />
                  case 'work':
                    return <WorkBlock key={e.id} e={e} />
                  case 'node':
                    return <NodeDivider key={e.id} node={e.node} />
                  case 'date':
                    return <DateDivider key={e.id} at={e.at} />
                  case 'gate':
                    return e.gate === 'lead' ? <GateLead key={e.id} p={p} round={e.round} now={now} /> : <GateConfirm key={e.id} p={p} round={e.round} now={now} onOpen={openNode} />
                  case 'handoff':
                    return <HandoffCard key={e.id} p={p} at={e.at} onOpen={openNode} />
                }
                return null
              })}
              {head === 'say' && <Typing />}
              {head === 'jump' && <Waiting total={numsOf(p).inquiries} />}
            </div>
          </div>

          {p.gate && !gateSeen && (
            <div className="shrink-0 px-4 pt-2 sm:px-6">
              <button
                type="button"
                onClick={focusGate}
                className="rise flex w-full items-center gap-2.5 rounded-lg border border-warn/35 bg-warn/[0.07] px-3.5 py-2 text-left text-xs transition-colors hover:bg-warn/[0.1]"
              >
                <span className="live-warn size-1.5 shrink-0 rounded-full bg-warn" />
                <span className="truncate text-ink">
                  {GATE_VERB[p.gate.key]}：{GATE_TITLE[p.gate.key]}
                </span>
                <Due due={p.gate.due} now={now} short className="hidden sm:inline-flex" />
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-warn">
                  定位 <ArrowDown className="size-3.5" />
                </span>
              </button>
            </div>
          )}

          <div className="shrink-0 px-4 pt-2 pb-4 sm:px-6">
            <div className="rounded-xl border border-line-strong bg-panel transition-colors focus-within:border-accent/60">
              <label htmlFor="composer" className="sr-only">
                在项目对话中发消息
              </label>
              <textarea
                id="composer"
                rows={2}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    send()
                  }
                }}
                placeholder={placeholder}
                className="block max-h-40 w-full resize-none bg-transparent px-4 pt-3 text-sm leading-relaxed text-ink placeholder:text-ink-3 focus:outline-none"
              />
              <div className="flex items-center gap-2 px-2 pb-2">
                <button
                  type="button"
                  onClick={() => file.current?.click()}
                  aria-label="附上文件"
                  className="grid size-8 place-items-center rounded-md text-ink-3 transition-colors hover:bg-hover hover:text-ink"
                >
                  <Paperclip className="size-4" strokeWidth={1.75} />
                </button>
                <input
                  ref={file}
                  type="file"
                  className="hidden"
                  onChange={e => {
                    const f = e.target.files?.[0]
                    if (f) toast(`已附上「${f.name}」，归档到项目资料`)
                    e.target.value = ''
                  }}
                />
                <span className="hidden font-mono text-xs text-ink-3 sm:inline">Enter 发送 · Shift+Enter 换行</span>
                <button
                  type="button"
                  onClick={send}
                  disabled={!draft.trim() || busy}
                  aria-label="发送"
                  className="ml-auto grid size-8 place-items-center rounded-md bg-accent text-on-accent transition-colors hover:bg-accent-strong disabled:bg-white/[0.06] disabled:text-ink-3"
                >
                  <ArrowUp className="size-4" strokeWidth={2.25} />
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className={cn('min-h-0 min-w-0 flex-1', pane === 'canvas' ? 'block' : 'hidden lg:block')} aria-label="产出">
          <Board p={p} now={now} onGoGate={focusGate} onOpen={openNode} />
        </section>
      </div>

      {info && (
        <ProjectPanel
          row={rowOfProject(p, now)}
          inWorkspace
          onClose={() => setInfo(false)}
          onGoGate={() => {
            setInfo(false)
            focusGate()
          }}
          onOpen={n => {
            setInfo(false)
            openNode(n)
          }}
        />
      )}
    </div>
  )
}

function StageRail({ p, now, onPick }: { p: Project; now: number; onPick: (n: NodeKey) => void }) {
  const rail = useRef<HTMLElement>(null)
  // 窄屏下把当前查看的节点滚到中间。
  useEffect(() => {
    const nav = rail.current
    const cell = nav?.querySelector<HTMLElement>('[aria-current="step"]')
    if (!nav || !cell || nav.scrollWidth <= nav.clientWidth) return
    const r = cell.getBoundingClientRect()
    const n = nav.getBoundingClientRect()
    nav.scrollTo({ left: nav.scrollLeft + r.left - n.left - (n.width - r.width) / 2, behavior: 'smooth' })
  }, [p.view])
  return (
    <nav ref={rail} aria-label="流程节点" className="no-scrollbar flex shrink-0 overflow-x-auto border-b border-line bg-void">
      {(['need', 'tech'] as StageKey[]).map(sk => (
        <div key={sk} className="flex min-w-max flex-auto flex-col border-r border-line">
          <div className="flex h-6 items-end px-4 pb-0.5 font-mono text-[11px] tracking-[0.08em] text-ink-3">{STAGE_NAME[sk]}</div>
          <div className="flex">
            {NODES.filter(n => n.stage === sk).map(n => (
              <RailCell key={n.key} p={p} n={n} now={now} onPick={onPick} />
            ))}
          </div>
        </div>
      ))}
      <div className="hidden w-[148px] shrink-0 flex-col px-4 xl:flex">
        <div className="flex h-6 items-end pb-0.5 font-mono text-[11px] tracking-[0.08em] text-ink-3">合同阶段</div>
        <div className="flex flex-1 flex-col justify-center">
          <span className={cn('text-sm', p.handoff ? 'text-ink' : 'text-ink-3/70')}>市场报价</span>
          <span className={cn('mt-0.5 text-xs', p.handoff ? 'text-ok' : 'text-ink-3/70')}>{p.handoff ? '已移交' : '保利价出具后移交'}</span>
        </div>
      </div>
    </nav>
  )
}

function RailCell({ p, n, now, onPick }: { p: Project; n: NodeDef; now: number; onPick: (n: NodeKey) => void }) {
  const st = p.st[n.key].s
  const due = dueAt(p.T0, n.t)
  const s = st === 'waiting' && now > due ? 'overdue' : st
  const ready = p.outs[n.key] != null
  const sel = p.view === n.key
  const sub =
    s === 'done'
      ? `T+${n.t} · 已完成`
      : s === 'waiting'
        ? n.key === 'lead'
          ? '待你补充'
          : '待你确认'
        : s === 'overdue'
          ? '已超时'
          : s === 'running'
            ? p.queue[0]?.t === 'jump'
              ? '等待供应商回复'
              : 'AI 处理中'
            : `T+${n.t} · ${md(due)}`
  return (
    <button
      type="button"
      disabled={!ready}
      onClick={() => onPick(n.key)}
      aria-current={sel ? 'step' : undefined}
      title={n.human ? '需要人工确认的节点' : 'AI 自动完成的节点'}
      className={cn(
        'relative flex min-w-max flex-auto items-start gap-2.5 border-r border-line px-4 pt-1.5 pb-2.5 text-left transition-colors last:border-r-0 disabled:cursor-default',
        ready && !sel && 'hover:bg-hover/50',
        sel && 'bg-hover/60',
      )}
    >
      <StatusMark s={s} className="mt-0.5" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm">
          <span className="num font-mono text-xs text-ink-3">{n.no}</span>
          <span className={cn('truncate', s === 'todo' ? 'text-ink-3' : 'text-ink', sel && 'font-medium')}>{n.name}</span>
          {n.human && <UserRound className="size-3 shrink-0 text-ink-3" strokeWidth={2} aria-label="人工确认" />}
        </span>
        <span className={cn('mt-0.5 block truncate text-xs', s === 'waiting' ? 'text-warn' : s === 'overdue' ? 'text-danger' : s === 'running' ? 'text-accent' : 'text-ink-3')}>{sub}</span>
      </span>
      <span className={cn('absolute inset-x-0 bottom-0 h-px', sel ? 'bg-accent' : 'bg-transparent')} />
    </button>
  )
}
