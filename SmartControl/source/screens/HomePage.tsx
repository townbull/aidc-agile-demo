import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ACTIONS as ONTO_ACTIONS, COUNTS as ONTO_COUNTS, SUBTYPES as ONTO_SUBTYPES, TOP_TYPES as ONTO_TYPES } from '../model/ontology'
import { ArrowRight, ArrowUpRight, Paperclip, TriangleAlert } from 'lucide-react'
import { LIFECYCLE, LIVE, NODE, SEED_DONE, sampleFiles, type FileRef } from '../model/data'
import { GATE_ASK, GATE_TITLE, GATE_VERB, newMeta, numsOf, pendingMine, useStore } from '../model/store'
import { allRows, rowOfProject } from '../model/rows'
import { ptsSum } from '../model/calc'
import { workDiff } from '../model/time'
import { StatusPill, TopNav } from '../components/Nav'
import { SampleCase } from '../components/SampleCase'
import { Due, FileChip, Track } from '../components/bits'
import { Button, Label, cn } from '../components/ui'

/** 首页下方进入模块的卡片：项目管理、产品本体用同一种样式。 */
function ModuleCard({ to, title, desc, meta, children }: { to: string; title: string; desc: string; meta: string; children?: ReactNode }) {
  return (
    <Link to={to} className="group block rounded-xl border border-line bg-panel p-4 shadow-edge transition-colors hover:border-accent/40 sm:p-5">
      <div className="flex items-center justify-between">
        <Label>{title}</Label>
        <ArrowUpRight className="size-4 text-ink-3 transition-colors group-hover:text-accent" />
      </div>
      <p className="mt-2 text-sm text-ink">{desc}</p>
      {children}
      <p className="num mt-1.5 text-xs text-ink-3">{meta}</p>
    </Link>
  )
}

export default function HomePage() {
  const nav = useNavigate()
  const { state, dispatch } = useStore()
  const [text, setText] = useState('')
  const [files, setFiles] = useState<FileRef[]>([])
  const [err, setErr] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  // 点「试试」填入样例后让「创建项目」按钮外圈扩散几次（每次填入重新播放）
  const [ring, setRing] = useState(0)
  const pend = pendingMine(state)
  const mine = state.order.map(id => state.projects[id])
  const done = state.projects[SEED_DONE.id]
  const DN = numsOf(done)
  const ready = !!text.trim() && files.length > 0
  // 与项目管理页同一口径：全部项目（含同事的），已移交的算完成
  const rows = useMemo(() => allRows(state), [state])
  const handed = rows.filter(r => r.kind === 'handoff').length

  /** 「试试」：填入样例项目（海岳医疗，含 4 份资料）。 */
  const trySample = () => {
    setText(LIVE.prompt)
    setFiles(sampleFiles(LIVE.tender))
    setErr('')
    setRing(r => r + 1)
    area.current?.focus()
  }

  const create = () => {
    if (!text.trim() && !files.length) {
      area.current?.focus()
      return
    }
    if (!files.length) {
      setErr('请附上暖通图纸和招标文件：AI 要靠它们拆点表、选柜体。')
      return
    }
    const meta = newMeta(state, text.trim())
    dispatch({ type: 'create', meta, prompt: text.trim() || '资料见附件。', files })
    nav(`/p/${meta.id}`)
  }

  return (
    <div className="min-h-dvh">
      <TopNav />
      <main className="relative overflow-hidden">
        <div className="grid-bg pointer-events-none absolute inset-x-0 top-0 h-[680px] [mask-image:radial-gradient(ellipse_65%_60%_at_68%_32%,black,transparent)]" />

        <section className="relative mx-auto grid max-w-[1200px] items-center gap-12 px-5 pt-12 pb-14 sm:pt-16 lg:grid-cols-[1.06fr_1fr] lg:gap-14 lg:px-10 lg:pt-20">
          <div className="rise min-w-0">
            <Label>高效机房群控 · 项目敏捷平台</Label>
            <h1 className="mt-5 text-[length:clamp(28px,8.6vw,34px)] leading-[1.2] font-semibold tracking-[-0.03em] text-ink sm:text-5xl sm:leading-[1.14] sm:tracking-[-0.02em] xl:text-[56px] xl:leading-[1.12]">
              选型点位不用数，
              <br />
              报价核算<span className="text-accent">「智」有数</span>
            </h1>
            <p className="mt-5 max-w-[34em] text-base leading-relaxed text-pretty text-ink-2">
              上传暖通图纸和招标文件，AI 拆点表、选柜体、询价定价，你只拍板两次，最快一个工作日拿到保利价。没有图纸？点「试试」，用样例走一遍。
            </p>

            <div className="mt-8 rounded-xl border border-line-strong bg-panel shadow-edge transition-colors focus-within:border-accent/70">
              <label htmlFor="brief" className="sr-only">
                描述项目
              </label>
              <textarea
                id="brief"
                ref={area}
                rows={3}
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    create()
                  }
                }}
                placeholder="描述项目：客户、地点、机房规模、交付期……把暖通图纸和招标文件一起附上"
                className="block w-full resize-none bg-transparent px-5 pt-4 pb-2 text-base leading-relaxed text-ink placeholder:text-ink-3 focus:outline-none"
              />
              {files.length > 0 && (
                <div className="flex flex-wrap gap-1.5 px-4 pb-2">
                  {files.map(f => (
                    <FileChip key={f.name} name={f.name} meta={f.meta} onRemove={() => setFiles(fs => fs.filter(x => x !== f))} />
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-3 px-3 pb-3">
                <button
                  type="button"
                  onClick={() => file.current?.click()}
                  className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-xs text-ink-3 transition-colors hover:bg-hover hover:text-ink"
                >
                  <Paperclip className="size-4" strokeWidth={1.75} />
                  附上暖通图纸与招标文件
                </button>
                <input
                  ref={file}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={e => {
                    const fs = Array.from(e.target.files ?? []).map(f => ({ name: f.name, meta: `${Math.max(1, Math.round(f.size / 1024))} KB` }))
                    setFiles(x => [...x, ...fs])
                    setErr('')
                    e.target.value = ''
                  }}
                />
                <Button key={ring} variant="primary" onClick={create} disabled={!text.trim() && !files.length} className={ring > 0 && ready ? 'cta-ring' : undefined}>
                  创建项目
                  <ArrowRight className="size-4" strokeWidth={2} />
                </Button>
              </div>
            </div>
            {err && (
              <p role="alert" className="mt-2.5 flex items-center gap-1.5 text-xs text-warn">
                <TriangleAlert className="size-3.5" />
                {err}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-xs text-ink-3">试试</span>
              <button
                type="button"
                onClick={trySample}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-3 text-xs text-ink-2 transition-colors hover:border-line-strong hover:bg-hover hover:text-ink"
              >
                海岳医疗 · 东院区制冷机房
                <span className="text-ink-3">含 4 份资料</span>
                <ArrowUpRight className="size-3.5" />
              </button>
            </div>
          </div>

          <div className="relative min-w-0">
            <div className="pointer-events-none absolute -inset-8 bg-[radial-gradient(55%_50%_at_50%_45%,oklch(0.86_0.12_195/0.08),transparent)]" />
            <SampleCase
              project={{ id: done.id, name: done.name }}
              cabs={DN.cabs}
              wall={DN.wall}
              stats={[
                { k: '点表', v: String(ptsSum(DN.raw)), u: '点', tip: 'AI 从图纸拆出的点位' },
                { k: '柜体', v: String(DN.cabs.length), u: `台 · 非标 ${DN.nNs}`, tip: '按选型规则选出的柜体' },
                { k: '出保利价', v: `T+${done.handoff ? workDiff(done.T0, done.handoff) : 0}`, u: '计划 T+5', tip: '从创建项目到出保利价用的工作日（计划 5 个）' },
              ]}
              step={ready ? 1 : 0}
            />
          </div>
        </section>

        <section className="relative mx-auto grid max-w-[1200px] gap-12 border-t border-line px-5 pt-10 pb-20 lg:grid-cols-[1.06fr_1fr] lg:gap-14 lg:px-10">
          <div>
            <Label>待你处理 · {pend.length}</Label>
            <div className="mt-4 space-y-3">
              {pend.length ? (
                pend.map(({ p, key, due }) => (
                  <article key={p.id} className="rounded-xl border border-warn/30 bg-panel p-4 shadow-edge sm:p-5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="live-warn size-1.5 rounded-full bg-warn" />
                      <span className="text-xs text-warn">{GATE_VERB[key]}</span>
                      <span className="text-xs text-ink-3">
                        {NODE[key].no} {NODE[key].name}
                      </span>
                      <Due due={due} now={state.now} className="ml-auto text-xs" />
                    </div>
                    <h3 className="mt-2.5 text-base font-medium text-ink">{p.name}</h3>
                    <p className="mt-1 text-xs text-ink-3">
                      {GATE_TITLE[key]} · {GATE_ASK[key]}
                    </p>
                    <Link
                      to={`/p/${p.id}?to=gate`}
                      className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-on-accent transition-colors hover:bg-accent-strong"
                    >
                      去处理
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </article>
                ))
              ) : (
                <p className="rounded-xl border border-dashed border-line px-5 py-6 text-center text-xs text-ink-3">暂时没有需要你确认的事项</p>
              )}
            </div>

            <Label className="mt-10">我的项目</Label>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {mine.map(p => {
                const r = rowOfProject(p, state.now)
                return (
                  <li key={p.id}>
                    <Link to={`/p/${p.id}`} className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-3.5 sm:grid-cols-[1fr_120px_auto]">
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-ink transition-colors group-hover:text-accent">{p.name}</span>
                        <span className="num text-xs text-ink-3">
                          {p.client} · {p.code}
                        </span>
                      </span>
                      <Track nodes={r.nodes} className="hidden sm:flex" />
                      <StatusPill p={p} />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="space-y-4">
            <ModuleCard to="/projects" title="项目管理" desc="按全周期跟踪每个项目：需求、技术阶段由 AI 推进，人工只确认两次" meta={`${rows.length} 个项目（在途 ${rows.length - handed}，已移交 ${handed}）· 进度、负责人、截止时间一览 · 超时可以提醒`}>
              <ol aria-label="项目全周期" className="mt-3 grid grid-cols-8 gap-1">
                {LIFECYCLE.map((l, i) => (
                  <li key={l.name} className="min-w-0">
                    <div className={cn('h-1 rounded-full', i < 2 ? 'bg-accent' : 'bg-line-strong')} />
                    <div className={cn('mt-1.5 truncate text-xs', i < 2 ? 'text-ink' : 'text-ink-3')}>{l.name}</div>
                  </li>
                ))}
              </ol>
            </ModuleCard>
            <ModuleCard
              to="/ontology"
              title="产品本体"
              desc="按对象、属性、链接、动作组织智控产品：产品线、柜体、清单模板、HICS 产品、选型规则和报价区间"
              meta={`${ONTO_TYPES.length} 个对象类型（${ONTO_SUBTYPES.length} 个产品子类型）· ${ONTO_ACTIONS.length} 个动作 · ${ONTO_COUNTS.objects} 个对象 · 双击展开或收起 · 含本体结构编辑器`}
            />
          </div>
        </section>
      </main>
    </div>
  )
}
