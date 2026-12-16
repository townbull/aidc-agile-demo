import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Crosshair, Expand, LocateFixed, Minus, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react'
import { TopNav } from '../components/Nav'
import { GraphCanvas, type CanvasApi, type Pick } from '../components/GraphCanvas'
import { Label, cn } from '../components/ui'
import {
  ADJ,
  COUNT_BY_LABEL,
  COUNT_BY_TYPE,
  EDGES,
  LABELS,
  META,
  NODES,
  TYPES,
  color,
  edgesAmong,
  labelView,
  nodeView,
  presetViews,
  search,
  typeView,
  type KNode,
  type View,
} from '../model/kg'

const EXPAND_LIMIT = 40

function LabelChip({ label, children, onClick, active, className }: { label: string; children: ReactNode; onClick?: () => void; active?: boolean; className?: string }) {
  const body = (
    <>
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: color(label) }} />
      {children}
    </>
  )
  const cls = cn('inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border px-2 text-xs whitespace-nowrap transition-colors', active ? 'border-ink-3 bg-hover text-ink' : 'border-line bg-white/[0.02] text-ink-2', onClick && 'hover:border-ink-3/70 hover:text-ink', className)
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  )
}

function Prop({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[84px_1fr] gap-3 border-b border-line py-2 last:border-0">
      <dt className="text-xs break-all text-ink-3">{k}</dt>
      <dd className={cn('min-w-0 text-xs leading-relaxed break-words whitespace-pre-wrap text-ink', /^[\x20-\x7e]+$/.test(v) && 'font-mono')}>{v}</dd>
    </div>
  )
}

function NodeInspector({ n, onShow, onExpand, onRemove, onGo, hidden }: { n: KNode; onShow: () => void; onExpand: () => void; onRemove: () => void; onGo: (i: number) => void; hidden: number }) {
  const groups = useMemo(() => {
    const m = new Map<string, { zh: string; out: boolean; ns: number[] }>()
    for (const ei of ADJ[n.i]) {
      const e = EDGES[ei]
      const out = e.s === n.i
      const key = `${e.type}:${out}`
      const g = m.get(key) ?? { zh: e.zh, out, ns: [] }
      g.ns.push(out ? e.t : e.s)
      m.set(key, g)
    }
    return [...m.values()]
  }, [n])
  const props = Object.entries(n.props)
  return (
    <div className="space-y-5">
      <div>
        <LabelChip label={n.label}>{n.zh}</LabelChip>
        <h2 className="mt-2.5 text-base leading-snug font-medium break-words text-ink">{n.name}</h2>
        <div className="mt-1 font-mono text-[11px] text-ink-3">{n.id}</div>
        {n.props['待人工确认'] === '是' && <p className="mt-2 text-xs text-warn">这个零部件在《待人工确认》清单里，需要人工核对</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={onExpand} disabled={!hidden} className="inline-flex h-7 items-center gap-1.5 rounded-md bg-accent px-2.5 text-xs font-medium text-on-accent transition-colors hover:bg-accent-strong disabled:opacity-40">
            <Expand className="size-3.5" />
            展开相邻节点{hidden ? `（${Math.min(hidden, EXPAND_LIMIT)}）` : ''}
          </button>
          <button type="button" onClick={onShow} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-xs text-ink-2 transition-colors hover:bg-hover hover:text-ink">
            <Crosshair className="size-3.5" />
            只看它
          </button>
          <button type="button" onClick={onRemove} className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-ink-3 transition-colors hover:bg-hover hover:text-ink">
            <Trash2 className="size-3.5" />
            移出画布
          </button>
        </div>
      </div>
      {props.length > 0 && (
        <section>
          <Label>属性</Label>
          <dl className="mt-2">
            {props.map(([k, v]) => (
              <Prop key={k} k={k} v={v} />
            ))}
          </dl>
        </section>
      )}
      <section>
        <Label>关系 · {ADJ[n.i].length}</Label>
        <div className="mt-2 space-y-3">
          {groups.map(g => (
            <div key={`${g.zh}${g.out}`}>
              <div className="text-xs text-ink-2">
                {g.out ? `${g.zh} →` : `← ${g.zh}`} <span className="num text-ink-3">{g.ns.length}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {g.ns.slice(0, 24).map(i => (
                  <LabelChip key={i} label={NODES[i].label} onClick={() => onGo(i)} className="max-w-[240px]">
                    <span className="truncate">{NODES[i].name}</span>
                  </LabelChip>
                ))}
                {g.ns.length > 24 && <span className="self-center text-xs text-ink-3">等 {g.ns.length} 个</span>}
              </div>
            </div>
          ))}
        </div>
      </section>
      {n.sources.length > 0 && (
        <section>
          <Label>出处</Label>
          <ul className="mt-2 space-y-1.5">
            {n.sources.map(s => (
              <li key={s} className="text-xs leading-relaxed break-words text-ink-3">
                {s}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function EdgeInspector({ i, onGo }: { i: number; onGo: (i: number) => void }) {
  const e = EDGES[i]
  const t = TYPES.find(x => x.key === e.type)
  return (
    <div className="space-y-5">
      <div>
        <span className="inline-flex h-6 items-center rounded-full border border-line bg-white/[0.02] px-2 text-xs text-ink-2">关系</span>
        <h2 className="mt-2.5 text-base font-medium text-ink">{e.zh}</h2>
        <div className="mt-1 font-mono text-[11px] text-ink-3">{e.type}</div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <LabelChip label={NODES[e.s].label} onClick={() => onGo(e.s)} className="max-w-[200px]">
            <span className="truncate">{NODES[e.s].name}</span>
          </LabelChip>
          <ArrowRight className="size-3.5 text-ink-3" />
          <LabelChip label={NODES[e.t].label} onClick={() => onGo(e.t)} className="max-w-[200px]">
            <span className="truncate">{NODES[e.t].name}</span>
          </LabelChip>
        </div>
      </div>
      {Object.keys(e.props).length > 0 && (
        <section>
          <Label>属性</Label>
          <dl className="mt-2">
            {Object.entries(e.props).map(([k, v]) => (
              <Prop key={k} k={k} v={v} />
            ))}
          </dl>
        </section>
      )}
      {t && (
        <section>
          <Label>依据</Label>
          <p className="mt-2 text-xs leading-relaxed text-ink-3">{t.desc}</p>
        </section>
      )}
    </div>
  )
}

function Overview({ ids, onLabel }: { ids: number[]; onLabel: (l: string) => void }) {
  const set = useMemo(() => new Set(ids), [ids])
  const labels = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of ids) m.set(NODES[i].label, (m.get(NODES[i].label) ?? 0) + 1)
    return [...m.entries()]
  }, [ids])
  const types = useMemo(() => {
    const m = new Map<string, [string, number]>()
    for (const e of edgesAmong(set)) m.set(e.type, [e.zh, (m.get(e.type)?.[1] ?? 0) + 1])
    return [...m.values()]
  }, [set])
  const review = ids.filter(i => NODES[i].props['待人工确认'] === '是').length
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-medium text-ink">当前画布</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">点一个节点或一条关系查看属性和出处；双击节点展开相邻节点。</p>
      </div>
      <section>
        <Label>节点标签</Label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {labels.map(([l, n]) => (
            <LabelChip key={l} label={l} onClick={() => onLabel(l)}>
              {LABELS.find(x => x.key === l)?.zh} <span className="num text-ink-3">{n}</span>
            </LabelChip>
          ))}
        </div>
      </section>
      <section>
        <Label>关系类型</Label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {types.map(([zh, n]) => (
            <span key={zh} className="inline-flex h-6 items-center gap-1 rounded-sm bg-white/[0.05] px-2 text-xs text-ink-2">
              {zh} <span className="num text-ink-3">{n}</span>
            </span>
          ))}
        </div>
      </section>
      {review > 0 && (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-2">
          <span className="mt-1 size-2.5 shrink-0 rounded-full border border-dashed border-warn" />
          虚线琥珀色圈表示该零部件在《待人工确认》清单里（本画布 {review} 个）。
        </p>
      )}
    </div>
  )
}

export default function GraphPage() {
  const views = useMemo(presetViews, [])
  const [view, setView] = useState<View>(views[0])
  const [ids, setIds] = useState<number[]>(views[0].nodes)
  const [seed, setSeed] = useState<number | undefined>()
  const [layoutKey, setLayoutKey] = useState(0)
  const [pick, setPick] = useState<Pick>(null)
  const [q, setQ] = useState('')
  const [sheet, setSheet] = useState(false)
  const api = useRef<CanvasApi>(null)
  const hits = useMemo(() => search(q), [q])
  const idSet = useMemo(() => new Set(ids), [ids])
  const edgeCount = useMemo(() => edgesAmong(idSet).length, [idSet])

  const show = (v: View) => {
    setView(v)
    setIds(v.nodes)
    setSeed(undefined)
    setLayoutKey(k => k + 1)
    setPick(null)
    setSheet(false)
  }
  const onPick = useCallback((p: Pick) => {
    setPick(p)
    setSheet(p !== null)
    // 手机上属性面板从底部弹出，把选中的节点挪到上半屏
    if (p?.kind === 'node' && window.innerWidth < 1024) api.current?.center(p.i, -window.innerHeight * 0.2)
  }, [])
  const expand = useCallback((i: number) => {
    setIds(prev => {
      const have = new Set(prev)
      const add: number[] = []
      for (const ei of ADJ[i]) {
        const e = EDGES[ei]
        const o = e.s === i ? e.t : e.s
        if (!have.has(o) && !add.includes(o)) add.push(o)
        if (add.length >= EXPAND_LIMIT) break
      }
      return add.length ? [...prev, ...add] : prev
    })
    setSeed(i)
  }, [])
  const go = (i: number) => {
    if (!idSet.has(i)) {
      setIds(prev => [...prev, i])
      setSeed(pick?.kind === 'node' ? pick.i : undefined)
    }
    setPick({ kind: 'node', i })
    setTimeout(() => api.current?.center(i, window.innerWidth < 1024 ? -window.innerHeight * 0.2 : 0), 60)
  }
  const hiddenOf = (i: number) => {
    let n = 0
    const seen = new Set<number>()
    for (const ei of ADJ[i]) {
      const e = EDGES[ei]
      const o = e.s === i ? e.t : e.s
      if (!idSet.has(o) && !seen.has(o)) {
        seen.add(o)
        n++
      }
    }
    return n
  }

  const inspector =
    pick?.kind === 'node' ? (
      <NodeInspector
        n={NODES[pick.i]}
        hidden={hiddenOf(pick.i)}
        onExpand={() => expand(pick.i)}
        onShow={() => show(nodeView(pick.i))}
        onRemove={() => {
          setIds(prev => prev.filter(x => x !== pick.i))
          setPick(null)
          setSheet(false)
        }}
        onGo={go}
      />
    ) : pick?.kind === 'edge' ? (
      <EdgeInspector i={pick.i} onGo={go} />
    ) : (
      <Overview ids={ids} onLabel={l => show(labelView(l))} />
    )

  const searchBox = (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-3" />
      <input
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder="搜索名称、型号、规则原文…"
        aria-label="搜索知识图谱"
        className="h-8 w-full rounded-md border border-line-strong bg-sunken pr-7 pl-8 text-xs text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none"
      />
      {q && (
        <button type="button" aria-label="清空搜索" onClick={() => setQ('')} className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-ink-3 hover:text-ink">
          <X className="size-3.5" />
        </button>
      )}
      {q && (
        <div className="absolute inset-x-0 top-9 z-30 max-h-[50vh] overflow-y-auto rounded-lg border border-line-strong bg-panel p-1 shadow-pop">
          {hits.length ? (
            hits.map(n => (
              <button
                key={n.i}
                type="button"
                onClick={() => {
                  setQ('')
                  show(nodeView(n.i))
                  setPick({ kind: 'node', i: n.i })
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-hover"
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: color(n.label) }} />
                <span className="min-w-0 flex-1 truncate text-xs text-ink">{n.name}</span>
                <span className="shrink-0 text-[11px] text-ink-3">{n.zh}</span>
              </button>
            ))
          ) : (
            <p className="px-2 py-3 text-center text-xs text-ink-3">没有找到“{q}”</p>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className="flex h-dvh flex-col bg-void">
      <TopNav />
      <div className="flex min-h-0 flex-1">
        {/* 左栏：搜索、常用视图、节点标签、关系类型 */}
        <aside className="thin-scroll hidden w-[272px] shrink-0 flex-col gap-6 overflow-y-auto border-r border-line px-4 py-5 lg:flex">
          <div>
            <Label>Product Knowledge Graph</Label>
            <h1 className="mt-1.5 text-lg font-medium text-ink">产品知识图谱</h1>
            <p className="num mt-1 text-xs text-ink-3">
              {NODES.length} 个节点 · {EDGES.length} 条关系 · 零部件 {META.零部件} 条
            </p>
          </div>
          {searchBox}
          <section>
            <Label>常用视图</Label>
            <ul className="mt-2 space-y-1">
              {views.map(v => (
                <li key={v.key}>
                  <button
                    type="button"
                    onClick={() => show(v)}
                    className={cn('w-full rounded-md border px-2.5 py-2 text-left transition-colors', view.key === v.key ? 'border-accent/40 bg-accent/[0.06]' : 'border-transparent hover:bg-hover')}
                  >
                    <span className={cn('block text-sm', view.key === v.key ? 'text-accent' : 'text-ink')}>{v.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-3">{v.note}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <Label>节点标签</Label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {LABELS.map(l => (
                <LabelChip key={l.key} label={l.key} active={view.key === `label:${l.key}`} onClick={() => show(labelView(l.key))}>
                  {l.zh} <span className="num text-ink-3">{COUNT_BY_LABEL[l.key]}</span>
                </LabelChip>
              ))}
            </div>
          </section>
          <section>
            <Label>关系类型</Label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TYPES.map(t => (
                <button
                  key={t.key}
                  type="button"
                  title={t.desc}
                  onClick={() => show(typeView(t.key))}
                  className={cn('inline-flex h-6 items-center gap-1 rounded-sm px-2 text-xs transition-colors', view.key === `type:${t.key}` ? 'bg-hover text-ink' : 'bg-white/[0.05] text-ink-2 hover:text-ink')}
                >
                  {t.zh} <span className="num text-ink-3">{COUNT_BY_TYPE[t.key]}</span>
                </button>
              ))}
            </div>
          </section>
          <section>
            <Label>资料来源</Label>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-ink-3">
              {META.资料.map(s => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
        </aside>

        {/* 中间：查询栏 + 画布 */}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-line px-4 py-2.5 lg:px-5">
            <div className="flex items-center gap-2 lg:hidden">
              <div className="min-w-0 flex-1">{searchBox}</div>
            </div>
            <div className="no-scrollbar -mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 lg:hidden">
              {views.map(v => (
                <button key={v.key} type="button" onClick={() => show(v)} className={cn('h-7 shrink-0 rounded-full border px-3 text-xs transition-colors', view.key === v.key ? 'border-accent/50 text-accent' : 'border-line text-ink-2')}>
                  {v.title}
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-start gap-2 lg:mt-0">
              <span className="mt-px font-mono text-xs text-accent">$</span>
              <code className="min-w-0 flex-1 font-mono text-xs leading-relaxed break-all text-ink-2">{view.query}</code>
            </div>
            <p className="mt-1 hidden text-xs text-ink-3 sm:block">
              {view.title} · {view.note}
            </p>
          </div>
          <div className="grid-bg relative min-h-0 flex-1">
            <GraphCanvas ids={ids} seed={seed} layoutKey={layoutKey} pick={pick} onPick={onPick} onExpand={expand} apiRef={api} />
            <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-lg border border-line-strong bg-panel/90 shadow-pop backdrop-blur">
              {[
                { icon: <Plus className="size-4" />, label: '放大', f: () => api.current?.zoom(1.25) },
                { icon: <Minus className="size-4" />, label: '缩小', f: () => api.current?.zoom(0.8) },
                { icon: <LocateFixed className="size-4" />, label: '适应窗口', f: () => api.current?.fit() },
                { icon: <RotateCcw className="size-4" />, label: '重新布局', f: () => api.current?.relayout() },
              ].map(b => (
                <button key={b.label} type="button" title={b.label} aria-label={b.label} onClick={b.f} className="grid size-9 place-items-center border-b border-line text-ink-2 transition-colors last:border-0 hover:bg-hover hover:text-ink">
                  {b.icon}
                </button>
              ))}
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-24px)] space-y-1">
              <div className="num w-fit rounded-md bg-void/80 px-2 py-1 font-mono text-[11px] text-ink-2 backdrop-blur">
                显示 {ids.length} 个节点、{edgeCount} 条关系
              </div>
              <div className="hidden w-fit rounded-md bg-void/80 px-2 py-1 text-[11px] text-ink-3 backdrop-blur sm:block">拖动节点调整位置 · 双击节点展开相邻节点 · 滚轮缩放 · 拖动空白处平移</div>
            </div>
          </div>
        </main>

        {/* 右栏：属性面板 */}
        <aside className="thin-scroll hidden w-[330px] shrink-0 overflow-y-auto border-l border-line px-5 py-5 lg:block">{inspector}</aside>
      </div>

      {/* 手机：属性面板从底部弹出 */}
      {sheet && pick && (
        <div className="slide-in fixed inset-x-0 bottom-0 z-40 max-h-[52dvh] overflow-y-auto rounded-t-2xl border-t border-line-strong bg-panel px-5 pt-3 pb-6 shadow-pop lg:hidden">
          <div className="sticky top-0 -mx-5 mb-2 flex justify-end bg-panel px-3 pb-1">
            <button type="button" aria-label="关闭" onClick={() => setSheet(false)} className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink">
              <X className="size-4" />
            </button>
          </div>
          {inspector}
        </div>
      )}
    </div>
  )
}
