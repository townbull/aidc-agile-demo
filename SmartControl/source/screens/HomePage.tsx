import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ACTIONS as ONTO_ACTIONS, COUNTS as ONTO_COUNTS, SUBTYPES as ONTO_SUBTYPES, TOP_TYPES as ONTO_TYPES } from '../model/ontology'
import { ArrowRight, ArrowUpRight, Paperclip, TriangleAlert } from 'lucide-react'
import { LIVE, NODE, NODES, SEED_DONE, STAGE_NAME, sampleFiles, type FileRef, type StageKey } from '../model/data'
import { GATE_ASK, GATE_TITLE, GATE_VERB, newMeta, numsOf, pendingMine, useStore } from '../model/store'
import { rowOfProject } from '../model/rows'
import { ptsSum } from '../model/calc'
import { workDiff } from '../model/time'
import { StatusPill, TopNav } from '../components/Nav'
import { IsoCabs } from '../components/Iso'
import { AiTag, Due, FileChip, HumanTag, Track } from '../components/bits'
import { Button, Label } from '../components/ui'

export default function HomePage() {
  const nav = useNavigate()
  const { state, dispatch } = useStore()
  const [text, setText] = useState('')
  const [files, setFiles] = useState<FileRef[]>([])
  const [err, setErr] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const pend = pendingMine(state)
  const mine = state.order.map(id => state.projects[id])
  const done = state.projects[SEED_DONE.id]
  const DN = numsOf(done)
  const cnt = (k: string) => DN.cabs.filter(c => c.kind === k).length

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
          <div className="rise">
            <Label>高效机房群控 · 项目敏捷平台</Label>
            <h1 className="mt-5 text-[32px] leading-[1.22] font-semibold tracking-[-0.03em] text-ink sm:text-5xl sm:leading-[1.14] sm:tracking-[-0.02em]">
              从暖通图纸到保利价，
              <br />
              只需确认两次
            </h1>
            <p className="mt-5 max-w-[34em] text-base leading-relaxed text-ink-2">
              上传暖通图纸与招标文件，AI 完成点表拆解、群控柜选型、OEM 询价和成本定价。补齐商机信息、确认软硬件需求，这两步由你拍板。
            </p>

            <div className="mt-8 rounded-xl border border-line-strong bg-panel shadow-edge transition-colors focus-within:border-accent/70">
              <label htmlFor="brief" className="sr-only">
                描述商机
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
                placeholder="描述商机：客户、地点、机房规模、交付期……把暖通图纸和招标文件一起附上"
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
                <Button variant="primary" onClick={create} disabled={!text.trim() && !files.length}>
                  创建商机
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
                onClick={() => {
                  setText(LIVE.prompt)
                  setFiles(sampleFiles(LIVE.tender))
                  setErr('')
                  area.current?.focus()
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-3 text-xs text-ink-2 transition-colors hover:border-line-strong hover:bg-hover hover:text-ink"
              >
                海岳医疗 · 东院区制冷机房
                <span className="text-ink-3">含 4 份资料</span>
                <ArrowUpRight className="size-3.5" />
              </button>
            </div>
          </div>

          <div className="relative">
            <div className="pointer-events-none absolute -inset-8 bg-[radial-gradient(55%_50%_at_50%_45%,oklch(0.86_0.12_195/0.08),transparent)]" />
            <figure className="relative rounded-xl border border-line bg-panel/70 p-5 shadow-edge sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <Label>群控柜排布 · {DN.cabs.length} 台</Label>
                <span className="num hidden font-mono text-xs text-ink-3 sm:inline">
                  主控 ×{cnt('main')} · 水泵 ×{cnt('pump')} · 冷却塔 ×{cnt('tower')} · 阀门箱 ×{cnt('valve')}
                </span>
              </div>
              <IsoCabs cabs={DN.cabs} wall={DN.wall} className="mt-3" />
              <div className="mt-2 grid grid-cols-3 divide-x divide-line border-t border-line pt-4">
                {[
                  ['点表', String(ptsSum(DN.raw)), '点'],
                  ['柜体', String(DN.cabs.length), `台 · 非标 ${DN.nNs}`],
                  ['出保利价', `T+${done.handoff ? workDiff(done.T0, done.handoff) : 0}`, '计划 T+5'],
                ].map(([k, v, u]) => (
                  <div key={k} className="px-4 first:pl-0">
                    <div className="text-xs text-ink-3">{k}</div>
                    <div className="num mt-1 flex items-baseline gap-1.5 whitespace-nowrap">
                      <span className="text-xl font-medium text-ink">{v}</span>
                      <span className="text-xs text-ink-3">{u}</span>
                    </div>
                  </div>
                ))}
              </div>
              <figcaption className="mt-4 text-xs text-ink-3">澜湾数据中心一期：技术参数确认节点按选型规则生成的柜体排布</figcaption>
            </figure>
          </div>
        </section>

        <section className="relative mx-auto grid max-w-[1200px] gap-12 border-t border-line px-5 pt-10 pb-20 lg:grid-cols-[1.06fr_1fr] lg:gap-14 lg:px-10">
          <div>
            <div className="flex items-center justify-between">
              <Label>待你处理 · {pend.length}</Label>
              <Link to="/projects" className="inline-flex items-center gap-1 text-xs text-ink-3 transition-colors hover:text-accent">
                项目管理 <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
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

          <div>
            <Label>流程 · 需求与技术阶段</Label>
            <div className="mt-4 space-y-5">
              {(['need', 'tech'] as StageKey[]).map(sk => (
                <div key={sk}>
                  <div className="text-xs text-ink-2">{STAGE_NAME[sk]}</div>
                  <ol className="mt-2 border-t border-line">
                    {NODES.filter(n => n.stage === sk).map(n => (
                      <li key={n.key} className="grid grid-cols-[28px_1fr_auto] items-start gap-3 border-b border-line py-3">
                        <span className="num pt-0.5 font-mono text-xs text-ink-3">{n.no}</span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm text-ink">
                            {n.name}
                            {n.human ? <HumanTag /> : <AiTag />}
                          </div>
                          <div className="mt-0.5 text-xs leading-relaxed text-ink-3">
                            {n.does} → <span className="text-ink-2">{n.out}</span>
                          </div>
                        </div>
                        <span className="num pt-0.5 font-mono text-xs text-ink-3">T+{n.t}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-ink-3">AI 生成的每一条都标注出处；只有标「人工」的两个节点需要你确认，其余节点自动流转，超时会提醒。</p>

            <Link to="/ontology" className="group mt-8 block rounded-xl border border-line bg-panel p-4 shadow-edge transition-colors hover:border-accent/40 sm:p-5">
              <div className="flex items-center justify-between">
                <Label>产品认知本体</Label>
                <ArrowUpRight className="size-4 text-ink-3 transition-colors group-hover:text-accent" />
              </div>
              <p className="mt-2 text-sm text-ink">按对象、属性、链接、动作组织智控产品：产品线、柜体、清单模板、HICS 产品、选型规则和报价区间</p>
              <p className="num mt-1 text-xs text-ink-3">
                {ONTO_TYPES.length} 个对象类型（{ONTO_SUBTYPES.length} 个产品子类型）· {ONTO_ACTIONS.length} 个动作 · {ONTO_COUNTS.objects} 个对象 · 双击展开或收起 · 含本体结构编辑器
              </p>
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
