import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, BellRing, Check, FileText, Lock, X } from 'lucide-react'
import { LIFECYCLE, NODE, PEOPLE, STAGE_NAME, type NodeKey, type StageKey } from '../model/data'
import { useStore } from '../model/store'
import type { NodeRow, Row } from '../model/rows'
import { hm, md, rel, stamp } from '../model/time'
import { wan } from '../model/calc'
import { SectionHead } from './kit'
import { AiTag, Avatar, Due, StatusMark, Switch, TONE_TEXT } from './bits'
import { Button, Pill, cn } from './ui'

export function RowPill({ row }: { row: Row }) {
  if (row.kind === 'handoff') return <Pill tone="ok">已移交</Pill>
  if (row.overdue) return <Pill tone="danger">已超时</Pill>
  if (row.kind === 'mine') return <Pill tone="warn">待我处理</Pill>
  if (row.kind === 'theirs') return <Pill tone="warn">待{PEOPLE[row.ask!.who].name}处理</Pill>
  return <Pill tone="accent">AI 处理中</Pill>
}

function nodeText(n: NodeRow, now: number): { t: string; c: string } {
  if (n.s === 'done') return { t: `完成 ${md(n.at!)} ${hm(n.at!)}`, c: 'text-ink-3' }
  if (n.s === 'waiting' || n.s === 'overdue') {
    const r = rel(n.due, now)
    return { t: r.short, c: TONE_TEXT[r.tone === 'neutral' ? 'warn' : r.tone] }
  }
  if (n.s === 'running') return { t: '进行中', c: 'text-accent' }
  return { t: '未开始', c: 'text-ink-3/70' }
}

/** 项目详情：项目管理页和项目工作台共用。 */
export function ProjectPanel({ row, onClose, inWorkspace, onGoGate, onOpen }: { row: Row; onClose: () => void; inWorkspace?: boolean; onGoGate?: () => void; onOpen?: (n: NodeKey) => void }) {
  const { state, dispatch, toast } = useStore()
  const nav = useNavigate()
  const now = state.now
  const nudgedAt = state.nudged[row.id]
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  const cur = row.nodes.find(n => n.s !== 'done')
  const stageIdx = row.kind === 'handoff' ? 2 : cur && NODE[cur.key].stage === 'tech' ? 1 : 0
  const ready = row.outs.filter(o => o.ready).length
  const go = (q = '') => {
    onClose()
    nav(`/p/${row.id}${q}`)
  }
  const nudge = () => {
    dispatch({ type: 'nudge', pid: row.id })
    toast(`已提醒${PEOPLE[row.ask!.who].name}${state.wecom ? '（站内消息 + 企业微信）' : '（站内消息）'}`)
  }
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`${row.name} · 项目详情`}>
      <button type="button" aria-label="关闭" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <aside className="slide-in absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col border-l border-line-strong bg-panel shadow-pop">
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <RowPill row={row} />
              <span className="num font-mono text-xs text-ink-3">{row.code}</span>
            </div>
            <h2 className="mt-2 text-base font-medium text-ink">{row.name}</h2>
            <p className="mt-0.5 text-xs text-ink-3">
              {row.client} · {row.spec}
              {row.price != null && <span className="text-ink-2"> · 保利价 {wan(row.price)} 万</span>}
            </p>
          </div>
          <button type="button" aria-label="关闭详情" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-hover hover:text-ink">
            <X className="size-4" />
          </button>
        </header>

        <div className="thin-scroll min-h-0 flex-1 space-y-7 overflow-y-auto px-5 py-5">
          {row.ask && (
            <div className={cn('rounded-lg border px-4 py-3.5', row.overdue ? 'border-danger/35 bg-danger/[0.05]' : 'border-warn/35 bg-warn/[0.05]')}>
              <div className="flex items-center gap-2">
                <Avatar who={row.ask.who} className="size-5 text-[10px]" />
                <span className="text-sm text-ink">
                  {row.kind === 'mine' ? '待你' : `待${PEOPLE[row.ask.who].name}`}
                  {row.ask.title}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-3">{row.ask.detail}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Due due={row.ask.due} now={now} className="text-xs" />
                {row.kind === 'mine' ? (
                  <Button size="sm" variant="primary" className="ml-auto" onClick={() => (inWorkspace ? onGoGate?.() : go('?to=gate'))}>
                    去处理
                    <ArrowRight className="size-3.5" />
                  </Button>
                ) : nudgedAt != null ? (
                  <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-ink-3">
                    <Check className="size-3.5 text-ok" strokeWidth={2.25} />
                    已提醒 · {stamp(nudgedAt, now)}
                  </span>
                ) : (
                  <Button size="sm" className="ml-auto" onClick={nudge}>
                    <BellRing className="size-3.5" />
                    提醒{PEOPLE[row.ask.who].name}
                  </Button>
                )}
              </div>
            </div>
          )}

          <section>
            <SectionHead title="全周期" aside="本系统覆盖需求与技术阶段" />
            <div className="mt-3 grid grid-cols-8 gap-1">
              {LIFECYCLE.map((l, i) => (
                <div key={l.name} className="min-w-0">
                  <div className={cn('h-1 rounded-full', i < stageIdx ? 'bg-ink-3/70' : i === stageIdx ? 'bg-accent' : 'bg-line')} />
                  <div className={cn('mt-1.5 text-xs', i === stageIdx ? 'text-ink' : i < 2 ? 'text-ink-2' : 'text-ink-3')}>{l.name}</div>
                  <div className="num font-mono text-[10px] text-ink-3/80">{l.t}</div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <SectionHead title="节点" aside={`T 日 ${md(row.T0)}`} />
            {(['need', 'tech'] as StageKey[]).map(sk => (
              <div key={sk} className="mt-3">
                <div className="mb-1.5 text-xs text-ink-3">{STAGE_NAME[sk]}</div>
                <ol className="divide-y divide-line rounded-lg border border-line">
                  {row.nodes
                    .filter(n => NODE[n.key].stage === sk)
                    .map(n => {
                      const d = NODE[n.key]
                      const s = nodeText(n, now)
                      return (
                        <li key={n.key} className="grid grid-cols-[16px_1fr_auto] items-start gap-3 px-3.5 py-2.5">
                          <StatusMark s={n.s} className="mt-0.5" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm">
                              <span className="num font-mono text-xs text-ink-3">{d.no}</span>
                              <span className={cn('truncate', n.s === 'todo' ? 'text-ink-3' : 'text-ink')}>{d.name}</span>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 text-xs text-ink-3">
                              {n.who === 'ai' ? (
                                <>
                                  <AiTag />
                                  {n.acct && <span>负责人 {PEOPLE[n.acct].name}</span>}
                                </>
                              ) : (
                                <>
                                  <Avatar who={n.who} className="size-4 text-[9px]" />
                                  <span>
                                    {PEOPLE[n.who].name} · {d.role}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="text-right text-xs">
                            <div className="num font-mono text-ink-3">
                              T+{d.t} · {md(n.due)}
                            </div>
                            <div className={cn('num mt-1', s.c)}>{s.t}</div>
                          </div>
                        </li>
                      )
                    })}
                </ol>
              </div>
            ))}
          </section>

          <section>
            <SectionHead title="交付物" aside={`${ready}/${row.outs.length}`} />
            <ul className="mt-3 grid grid-cols-2 gap-1.5">
              {row.outs.map(o => (
                <li key={o.name}>
                  <button
                    type="button"
                    disabled={!o.ready || !row.member}
                    onClick={() => (inWorkspace ? onOpen?.(o.node) : go(`?view=${o.node}`))}
                    className="flex h-9 w-full items-center gap-2 rounded-md border border-line px-2.5 text-left text-xs transition-colors enabled:hover:border-line-strong enabled:hover:bg-hover disabled:cursor-default"
                  >
                    <FileText className={cn('size-3.5 shrink-0', o.ready ? 'text-accent' : 'text-ink-3/50')} strokeWidth={1.75} />
                    <span className={cn('truncate', o.ready ? 'text-ink-2' : 'text-ink-3/60')}>{o.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <SectionHead title="成员" />
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              {row.members.map(m => (
                <li key={m} className="flex min-w-0 items-center gap-2">
                  <Avatar who={m} />
                  <span className="text-sm text-ink">{PEOPLE[m].name}</span>
                  <span className="truncate text-xs text-ink-3">{PEOPLE[m].role}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <SectionHead title="确认提醒" />
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-ink-2">
              <li className="flex gap-2">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-ink-3" />节点需要人工确认时，立即通知负责人
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-ink-3" />截止前 4 小时再提醒一次
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-ink-3" />超时后每 4 小时提醒，超时 24 小时抄送项目经理
              </li>
            </ul>
            <div className="mt-3 flex items-center justify-between gap-4 rounded-lg border border-line px-3.5 py-2.5">
              <span className="text-sm text-ink-2">同步到企业微信</span>
              <Switch on={state.wecom} onChange={v => dispatch({ type: 'wecom', on: v })} label="同步到企业微信" />
            </div>
          </section>

          <section>
            <SectionHead title="动态" />
            <ol className="mt-3 space-y-3 border-l border-line pl-4">
              {row.log.slice(0, 6).map((l, i) => (
                <li key={i} className="relative text-xs">
                  <span className="absolute top-1.5 -left-[19px] size-1.5 rounded-full bg-line-strong" />
                  <div className="text-ink-2">{l.text}</div>
                  <div className="num mt-0.5 font-mono text-ink-3">
                    {md(l.at)} {hm(l.at)}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {!inWorkspace &&
          (row.member ? (
            <footer className="border-t border-line p-4">
              <Button variant="primary" className="w-full" onClick={() => go()}>
                打开项目
                <ArrowRight className="size-4" />
              </Button>
            </footer>
          ) : (
            <footer className="flex items-center gap-2 border-t border-line px-5 py-3.5 text-xs text-ink-3">
              <Lock className="size-3.5 shrink-0" />
              你不是该项目成员，可以查看进度、提醒负责人
            </footer>
          ))}
      </aside>
    </div>
  )
}
