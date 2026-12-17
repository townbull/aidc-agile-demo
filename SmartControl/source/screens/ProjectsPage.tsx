import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowRight, BellRing, Check, ChevronRight, Plus } from 'lucide-react'
import { NODE, PEOPLE } from '../model/data'
import { useStore } from '../model/store'
import { allRows, tPlus, type Row } from '../model/rows'
import { md, rel, stamp } from '../model/time'
import { wan } from '../model/calc'
import { TopNav } from '../components/Nav'
import { ProjectPanel, RowPill } from '../components/ProjectPanel'
import { AiTag, Avatar, Due, Track } from '../components/bits'
import { Band, Segmented } from '../components/kit'
import { Button, Label, cn } from '../components/ui'

type Filter = 'all' | 'mine' | 'active' | 'done'
const match = (r: Row, k: Filter) => k === 'all' || (k === 'mine' && r.kind === 'mine') || (k === 'active' && r.kind !== 'handoff') || (k === 'done' && r.kind === 'handoff')
const COLS = 'lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1.35fr)_128px_150px_96px_96px]'

function Owner({ r }: { r: Row }) {
  const cur = r.nodes.find(n => n.s !== 'done')
  if (r.kind === 'handoff' || !cur) {
    const who = r.member ? 'lin' : 'chen'
    return (
      <span className="flex min-w-0 items-center gap-2 text-xs text-ink-2">
        <Avatar who={who} className="size-5 text-[10px]" />
        <span className="truncate">{who === 'lin' ? '我' : PEOPLE[who].name}</span>
      </span>
    )
  }
  if (cur.who === 'ai')
    return (
      <span className="flex min-w-0 items-center gap-2 text-xs text-ink-2">
        <AiTag />
        <span className="truncate">{cur.acct ? `负责人 ${PEOPLE[cur.acct].name}` : 'AI 生成'}</span>
      </span>
    )
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs text-ink-2">
      <Avatar who={cur.who} className="size-5 text-[10px]" />
      <span className="truncate">{cur.who === 'lin' ? '我' : PEOPLE[cur.who].name}</span>
    </span>
  )
}

function When({ r, now }: { r: Row; now: number }) {
  if (r.kind === 'handoff') return <span className="num text-xs text-ink-3">移交 {md(r.handoffAt!)} · T+{tPlus(r)}</span>
  const cur = r.nodes.find(n => n.s !== 'done')
  if (!cur) return <span className="text-xs text-accent">移交中</span>
  return <Due due={r.ask?.due ?? cur.due} now={now} short className="text-xs" />
}

function Action({ r, nudgedAt, now, onNudge }: { r: Row; nudgedAt?: number; now: number; onNudge: (r: Row) => void }) {
  if (r.kind === 'mine')
    return (
      <Link
        to={`/p/${r.id}?to=gate`}
        onClick={e => e.stopPropagation()}
        className="inline-flex h-8 items-center gap-1 rounded-md bg-accent px-3 text-xs font-medium text-on-accent transition-colors hover:bg-accent-strong"
      >
        去处理
      </Link>
    )
  if (r.kind === 'theirs')
    return nudgedAt != null ? (
      <span className="inline-flex h-8 items-center gap-1 text-xs whitespace-nowrap text-ink-3" title={`已提醒 · ${stamp(nudgedAt, now)}`}>
        <Check className="size-3.5 text-ok" strokeWidth={2.25} />
        已提醒
      </span>
    ) : (
      <Button
        size="sm"
        onClick={e => {
          e.stopPropagation()
          onNudge(r)
        }}
      >
        <BellRing className="size-3.5" />
        提醒
      </Button>
    )
  return <ChevronRight className="size-4 text-ink-3" />
}

export default function ProjectsPage() {
  const { state, dispatch, toast } = useStore()
  const [sp, setSp] = useSearchParams()
  const now = state.now
  const rows = useMemo(() => allRows(state), [state])
  const f = ((sp.get('f') as Filter) || 'all') as Filter
  const sel = rows.find(r => r.id === sp.get('p'))
  const set = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) n.delete(k)
      else n.set(k, v)
    }
    setSp(n, { replace: true })
  }
  const count = (k: Filter) => rows.filter(r => match(r, k)).length
  const shown = rows.filter(r => match(r, f))
  const live = rows.filter(r => r.kind !== 'handoff')
  const inTech = live.filter(r => {
    const c = r.nodes.find(n => n.s !== 'done')
    return c && NODE[c.key].stage === 'tech'
  }).length
  const mine = rows.filter(r => r.kind === 'mine')
  const late = rows.filter(r => r.overdue)
  const done = rows.filter(r => r.kind === 'handoff')
  const avg = done.length ? done.reduce((a, r) => a + (tPlus(r) ?? 0), 0) / done.length : 0
  const soon = mine.map(r => r.ask!.due).sort((a, b) => a - b)[0]
  const nudge = (r: Row) => {
    dispatch({ type: 'nudge', pid: r.id })
    toast(`已提醒${PEOPLE[r.ask!.who].name}${r.ask!.title}${state.wecom ? '（站内消息 + 企业微信）' : ''}`)
  }

  return (
    <div className="min-h-dvh">
      <TopNav />
      <main className="mx-auto max-w-[1200px] px-5 pt-10 pb-20 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Label>需求阶段 · 技术阶段</Label>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink">项目管理</h1>
            <p className="mt-1.5 text-sm text-ink-3">从商机到保利价，计划 T+5。AI 自动推进，人工只在两处确认。</p>
          </div>
          <Link to="/" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-medium text-on-accent transition-colors hover:bg-accent-strong">
            <Plus className="size-4" strokeWidth={2} />
            新建项目
          </Link>
        </div>

        <Band
          className="mt-7"
          items={[
            { k: '在途项目', v: String(live.length), u: '个', note: `需求阶段 ${live.length - inTech} · 技术阶段 ${inTech}` },
            { k: '待我处理', v: String(mine.length), u: '项', note: soon != null ? `最早 ${rel(soon, now).short}` : '暂无', tone: mine.length ? 'warn' : undefined },
            { k: '已超时', v: String(late.length), u: '项', note: late.length ? '已自动抄送项目经理' : '无', tone: late.length ? 'danger' : 'ok' },
            { k: '平均出价', v: `T+${avg.toFixed(1)}`, note: `计划 T+5 · 已移交 ${done.length} 个`, tone: 'ok' },
          ]}
        />

        <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
          <div className="no-scrollbar max-w-full overflow-x-auto">
            <Segmented
              label="筛选项目"
              value={f}
              onChange={v => set({ f: v === 'all' ? null : v })}
              options={[
                ['all', `全部 ${count('all')}`],
                ['mine', `待我处理 ${count('mine')}`],
                ['active', `进行中 ${count('active')}`],
                ['done', `已移交 ${count('done')}`],
              ]}
            />
          </div>
          <div className="hidden items-center gap-4 text-xs text-ink-3 md:flex">
            {[
              ['bg-ink-3/70', '已完成'],
              ['bg-accent', 'AI 处理中'],
              ['bg-warn', '待人工确认'],
              ['bg-danger', '已超时'],
            ].map(([c, t]) => (
              <span key={t} className="flex items-center gap-1.5">
                <span className={cn('h-1 w-3 rounded-full', c)} />
                {t}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-line bg-panel/40" role="table" aria-label="项目列表">
          <div role="row" className={cn('hidden gap-4 border-b border-line bg-white/[0.015] px-5 py-2.5 text-xs text-ink-3 lg:grid', COLS)}>
            <span role="columnheader">项目</span>
            <span role="columnheader">当前节点 · 进度</span>
            <span role="columnheader">负责人</span>
            <span role="columnheader">截止</span>
            <span role="columnheader" className="text-right">
              保利价（万）
            </span>
            <span role="columnheader" className="text-right">
              操作
            </span>
          </div>
          {shown.length === 0 && <p className="px-5 py-10 text-center text-sm text-ink-3">没有符合条件的项目</p>}
          {shown.map(r => (
            <div
              key={r.id}
              role="row"
              onClick={() => set({ p: r.id })}
              className={cn('cursor-pointer border-b border-line px-4 py-4 transition-colors last:border-b-0 hover:bg-hover/40 sm:px-5', sel?.id === r.id && 'bg-hover/60')}
            >
              <div className={cn('grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3', COLS)}>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation()
                      set({ p: r.id })
                    }}
                    className="block max-w-full truncate text-left text-sm font-medium text-ink transition-colors hover:text-accent"
                  >
                    {r.name}
                  </button>
                  <div className="num mt-0.5 truncate text-xs text-ink-3">
                    {r.client} · {r.code}
                  </div>
                </div>
                <div className="lg:hidden">
                  <RowPill row={r} />
                </div>
                <div className="col-span-2 min-w-0 lg:col-span-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="truncate text-ink-2">{r.where}</span>
                    {r.progress && <span className="shrink-0 text-accent">{r.progress}</span>}
                  </div>
                  <Track nodes={r.nodes} className="mt-2" />
                </div>
                <div className="hidden min-w-0 lg:block">
                  <Owner r={r} />
                </div>
                <div className="hidden lg:block">
                  <When r={r} now={now} />
                </div>
                <div className="num hidden text-right text-sm lg:block">{r.price != null ? <span className="text-ink">{wan(r.price)}</span> : <span className="text-ink-3">—</span>}</div>
                <div className="hidden justify-end lg:flex">
                  <Action r={r} nudgedAt={state.nudged[r.id]} now={now} onNudge={nudge} />
                </div>
                <div className="col-span-2 flex items-center gap-3 lg:hidden">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Owner r={r} />
                    <When r={r} now={now} />
                  </div>
                  <Action r={r} nudgedAt={state.nudged[r.id]} now={now} onNudge={nudge} />
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-xs text-ink-3">
          点一行查看项目详情、节点时间线和交付物
          <ArrowRight className="size-3" />
        </p>
      </main>
      {sel && <ProjectPanel row={sel} onClose={() => set({ p: null })} />}
    </div>
  )
}
