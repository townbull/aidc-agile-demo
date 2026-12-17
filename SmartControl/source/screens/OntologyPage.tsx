import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowRight, ChevronsDownUp, ChevronsUpDown, Crosshair, Download, Expand, Layers, Loader2, LocateFixed, Minus, PencilRuler, Play, Plus, RotateCcw, Search, Trash2, Upload, X } from 'lucide-react'
import { TopNav } from '../components/Nav'
import { OntologyCanvas, type CanvasApi, type CanvasPreset, type Pick as CanvasPick } from '../components/OntologyCanvas'
import { beijing, downloadFile, pickFile } from '../model/files'
import { buildCanvasZip, currentSchema, loadCanvas, readCanvasFile, svgToPng } from '../model/ontologyCanvas'
import { Label, cn } from '../components/ui'
import {
  ACTIONS,
  ADJ,
  COUNTS,
  DOMAINS,
  EDGES,
  LINKS,
  LINK_BY_KEY,
  META,
  NODES,
  SEL_LABEL,
  SUBTYPES,
  TOP_TYPES,
  TYPE_BY_KEY,
  actionsFor,
  childrenOf,
  color,
  edgesAmong,
  matchInputsOf,
  nodeOfAction,
  nodeOfType,
  nodeView,
  obj,
  presetViews,
  runCabinetMatch,
  search,
  typeView,
  type MatchResult,
  type MatchSel,
  type ONode,
  type View,
} from '../model/ontology'

const LIMIT = 40

type Canvas = { ids: number[]; owner: Map<number, number>; expanded: Set<number> }
const fromView = (v: View): Canvas => ({ ids: v.nodes, owner: new Map(v.owner), expanded: new Set(v.owner.map(([, p]) => p)) })

/** 节点形状的小图标：方形 = 对象类型，六边形 = 动作，圆 = 对象，虚线圆角 = 产品分组。 */
function Glyph({ n, size = 10 }: { n: Pick<ONode, 'kind' | 'colorKey'>; size?: number }) {
  const c = n.kind === 'group' ? color('group') : color(n.colorKey)
  if (n.kind === 'action')
    return (
      <svg width={size} height={size} viewBox="-6 -6 12 12" className="shrink-0">
        <path d="M6,0L3,5.2L-3,5.2L-6,0L-3,-5.2L3,-5.2Z" fill={c} />
      </svg>
    )
  if (n.kind === 'type' || n.kind === 'group') return <span className={cn('shrink-0', n.kind === 'group' ? 'rounded-full border border-dashed border-ink-3' : 'rounded-[3px]')} style={{ width: size, height: size, background: c }} />
  return <span className="shrink-0 rounded-full" style={{ width: size, height: size, background: c }} />
}

function Chip({ n, children, onClick, active, className }: { n: Pick<ONode, 'kind' | 'colorKey'>; children: ReactNode; onClick?: () => void; active?: boolean; className?: string }) {
  const cls = cn(
    'inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border px-2 text-xs whitespace-nowrap transition-colors',
    active ? 'border-ink-3 bg-hover text-ink' : 'border-line bg-white/[0.02] text-ink-2',
    onClick && 'hover:border-ink-3/70 hover:text-ink',
    className,
  )
  const body = (
    <>
      <Glyph n={n} />
      {children}
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  )
}
const nodeChip = (i: number, onGo: (i: number) => void, max = 'max-w-[240px]') => (
  <Chip key={i} n={NODES[i]} onClick={() => onGo(i)} className={max}>
    <span className="truncate">{NODES[i].name}</span>
  </Chip>
)

function Prop({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[88px_1fr] gap-3 border-b border-line py-2 last:border-0">
      <dt className="text-xs break-all text-ink-3">{k}</dt>
      <dd className={cn('min-w-0 text-xs leading-relaxed break-words whitespace-pre-wrap', strong ? 'num font-medium text-ink' : 'text-ink', /^[\x20-\x7e]+$/.test(v) && 'font-mono')}>{v}</dd>
    </div>
  )
}

function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section>
      <Label>{title}</Label>
      <div className="mt-2">{children}</div>
    </section>
  )
}

function Btn({ onClick, children, primary, disabled }: { onClick: () => void; children: ReactNode; primary?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs transition-colors disabled:opacity-40',
        primary ? 'bg-accent font-medium text-on-accent hover:bg-accent-strong' : 'border border-line-strong text-ink-2 hover:bg-hover hover:text-ink',
      )}
    >
      {children}
    </button>
  )
}

type Act = { toggle: () => void; more: () => void; neighbors: () => void; only: () => void; remove: () => void; open: boolean; hiddenKids: number; hiddenNb: number }

function NodeHeader({ n, act, kindLabel }: { n: ONode; act: Act; kindLabel: string }) {
  const kids = childrenOf(n.i).length
  return (
    <div>
      <Chip n={n}>{kindLabel}</Chip>
      <h2 className="mt-2.5 text-base leading-snug font-medium break-words text-ink">{n.name}</h2>
      <div className="mt-1 font-mono text-[11px] break-all text-ink-3">{n.key}</div>
      {n.props['待人工确认'] === '是' && <p className="mt-2 text-xs text-warn">这个产品在《待人工确认》清单里，需要人工核对</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {kids > 0 && (
          <Btn primary onClick={act.toggle}>
            {act.open ? <ChevronsDownUp className="size-3.5" /> : <ChevronsUpDown className="size-3.5" />}
            {act.open ? '收起下层' : `展开下层（${Math.min(kids, LIMIT)}${kids > LIMIT ? `/${kids}` : ''}）`}
          </Btn>
        )}
        {act.open && act.hiddenKids > 0 && (
          <Btn onClick={act.more}>
            <Plus className="size-3.5" />
            再展开 {Math.min(act.hiddenKids, LIMIT)} 个
          </Btn>
        )}
        <Btn onClick={act.neighbors} disabled={!act.hiddenNb}>
          <Expand className="size-3.5" />
          相邻节点{act.hiddenNb ? `（${Math.min(act.hiddenNb, LIMIT)}）` : ''}
        </Btn>
        <Btn onClick={act.only}>
          <Crosshair className="size-3.5" />
          只看它
        </Btn>
        <button type="button" onClick={act.remove} className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-ink-3 transition-colors hover:bg-hover hover:text-ink">
          <Trash2 className="size-3.5" />
          移出
        </button>
      </div>
    </div>
  )
}

function LinkGroups({ i, onGo }: { i: number; onGo: (i: number) => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, { zh: string; out: boolean; ns: number[] }>()
    for (const ei of ADJ[i]) {
      const e = EDGES[ei]
      const out = e.s === i
      const key = `${e.type}:${out}`
      const g = m.get(key) ?? { zh: e.zh, out, ns: [] }
      g.ns.push(out ? e.t : e.s)
      m.set(key, g)
    }
    return [...m.values()].sort((a, b) => Number(b.out) - Number(a.out))
  }, [i])
  if (!groups.length) return null
  return (
    <Section title={`链接 · ${ADJ[i].length}`}>
      <div className="space-y-3">
        {groups.map(g => (
          <div key={`${g.zh}${g.out}`}>
            <div className="text-xs text-ink-2">
              {g.out ? `${g.zh} →` : `← ${g.zh}`} <span className="num text-ink-3">{g.ns.length}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {g.ns.slice(0, 20).map(x => nodeChip(x, onGo))}
              {g.ns.length > 20 && <span className="self-center text-xs text-ink-3">等 {g.ns.length} 个</span>}
            </div>
          </div>
        ))}
      </div>
    </Section>
  )
}

function Sources({ list }: { list: string[] }) {
  if (!list.length) return null
  return (
    <Section title="出处">
      <ul className="space-y-1.5">
        {list.map(s => (
          <li key={s} className="text-xs leading-relaxed break-words text-ink-3">
            {s}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function QuoteSummary({ q, onGo }: { q: number; onGo: (i: number) => void }) {
  const p = NODES[q].props
  return (
    <button type="button" onClick={() => onGo(q)} className="block w-full rounded-lg border border-line bg-white/[0.02] px-3 py-2.5 text-left transition-colors hover:border-ink-3/60">
      <div className="flex items-center gap-1.5 text-xs text-ink-2">
        <Glyph n={NODES[q]} />
        {NODES[q].name}
      </div>
      <div className="num mt-1 font-mono text-sm text-ink">
        ¥{p['下限（元）']} ～ ¥{p['上限（元）']}
      </div>
      <div className="mt-0.5 text-[11px] text-ink-3">
        {p['样本数'] && `样本 ${p['样本数']} 个`}
        {p['中位数（元）'] && ` · 中位数 ¥${p['中位数（元）']}`}
      </div>
    </button>
  )
}

/** 到结构编辑器里改这个类型或动作。 */
function EditLink({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-xs text-ink-3 transition-colors hover:bg-hover hover:text-accent">
      <PencilRuler className="size-3.5" /> 在结构编辑器中编辑
    </Link>
  )
}

function TypeInspector({ n, act, onGo }: { n: ONode; act: Act; onGo: (i: number) => void }) {
  const t = TYPE_BY_KEY[n.key]
  const top = t.parent || t.key
  const lt = LINKS.filter(l => l.from.split('|').includes(top) || l.to.split('|').includes(top))
  const acts = actionsFor(top)
  return (
    <div className="space-y-5">
      <NodeHeader n={n} act={act} kindLabel={t.parent ? `产品子类型 · ${t.basic || 'Excel 条目'}` : `对象类型 · ${t.domain}`} />
      <p className="text-xs leading-relaxed text-ink-2">{t.desc}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="num text-xs text-ink-3">共 {t.count} 个对象</span>
        <EditLink to={`/ontology/schema?type=${encodeURIComponent(t.key)}`} />
      </div>
      {t.quote >= 0 && <QuoteSummary q={obj(t.quote)} onGo={onGo} />}
      <Section title={`属性 · ${t.props.length + (t.parent ? (TYPE_BY_KEY.Product?.props.length ?? 0) : 0)}`}>
        <table className="w-full text-xs">
          <tbody>
            {(t.parent ? [...(TYPE_BY_KEY.Product?.props ?? []), ...t.props] : t.props).map(([name, type, desc], k) => (
              <tr key={`${name}${k}`} className="border-b border-line align-top last:border-0">
                <td className="py-1.5 pr-2 whitespace-nowrap text-ink">{name}</td>
                <td className="py-1.5 pr-2 whitespace-nowrap text-ink-3">{type}</td>
                <td className="py-1.5 leading-relaxed text-ink-3">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {t.parent && <p className="mt-2 text-[11px] leading-relaxed text-ink-3">前 {TYPE_BY_KEY.Product?.props.length} 项继承自「产品」接口，其余是 HICS 产品类型自己的属性定义。</p>}
      </Section>
      {!t.parent && lt.length > 0 && (
        <Section title={`链接类型 · ${lt.length}`}>
          <ul className="space-y-1.5">
            {lt.map(l => {
              const out = l.from.split('|').includes(top)
              const other = (out ? l.to : l.from).split('|').filter(k => k !== top || l.from === l.to)
              return (
                <li key={`${l.key}${out}`} className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2" title={l.basis}>
                  <span className="text-ink-3">{out ? '→' : '←'}</span>
                  <span>{l.zh}</span>
                  <span className="text-ink-3">· {l.card}</span>
                  {other.map(k => (
                    <Chip key={k} n={NODES[nodeOfType(k)]} onClick={() => onGo(nodeOfType(k))}>
                      {TYPE_BY_KEY[k]?.zh ?? k}
                    </Chip>
                  ))}
                </li>
              )
            })}
          </ul>
        </Section>
      )}
      {acts.length > 0 && (
        <Section title="相关动作">
          <div className="flex flex-wrap gap-1.5">
            {acts.map(a => (
              <Chip key={a.key} n={NODES[nodeOfAction(a.key)]} onClick={() => onGo(nodeOfAction(a.key))}>
                {a.zh} <span className="text-ink-3">{a.reads.includes(top) ? '读取' : ''}{a.reads.includes(top) && a.writes.includes(top) ? '/' : ''}{a.writes.includes(top) ? '产出' : ''}</span>
              </Chip>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

function ActionInspector({ n, act, onGo }: { n: ONode; act: Act; onGo: (i: number) => void }) {
  const a = ACTIONS.find(x => x.key === n.key)!
  return (
    <div className="space-y-5">
      <NodeHeader n={n} act={act} kindLabel="动作类型" />
      <p className="text-xs leading-relaxed text-ink-2">{a.desc}</p>
      <EditLink to={`/ontology/schema?action=${encodeURIComponent(a.key)}`} />
      {a.runnable === 'cabinet-match' && <CabinetMatchRunner onGo={onGo} />}
      <Section title={`输入参数 · ${a.params.length}`}>
        <table className="w-full text-xs">
          <tbody>
            {a.params.map(([name, type, src]) => (
              <tr key={name} className="border-b border-line align-top last:border-0">
                <td className="py-1.5 pr-2 text-ink">{name}</td>
                <td className="py-1.5 pr-2 whitespace-nowrap text-ink-3">{type}</td>
                <td className="py-1.5 leading-relaxed text-ink-3">{src}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="读取 → 产出">
        <div className="flex flex-wrap items-center gap-1.5">
          {a.reads.length ? a.reads.map(k => <Chip key={k} n={NODES[nodeOfType(k)]} onClick={() => onGo(nodeOfType(k))}>{TYPE_BY_KEY[k]?.zh}</Chip>) : <span className="text-xs text-ink-3">（平台数据）</span>}
          <ArrowRight className="size-3.5 text-ink-3" />
          {a.writes.length ? a.writes.map(k => <Chip key={k} n={NODES[nodeOfType(k)]} onClick={() => onGo(nodeOfType(k))}>{TYPE_BY_KEY[k]?.zh}</Chip>) : <span className="text-xs text-ink-3">（结果交给下一个动作）</span>}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-ink-2">{a.outputs}</p>
      </Section>
      <Section title="执行步骤">
        <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-ink-2">
          {a.steps.map(s => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </Section>
      {a.rules.length > 0 && (
        <Section title={`依据的规则 · ${a.rules.length}`}>
          <div className="flex flex-wrap gap-1.5">{a.rules.slice(0, 16).map(r => nodeChip(obj(r), onGo))}</div>
        </Section>
      )}
      <Sources list={a.sources} />
    </div>
  )
}

function GroupInspector({ n, act, onGo }: { n: ONode; act: Act; onGo: (i: number) => void }) {
  const kids = childrenOf(n.i)
  return (
    <div className="space-y-5">
      <NodeHeader n={n} act={act} kindLabel="产品分组" />
      <p className="text-xs leading-relaxed text-ink-2">
        {n.name === 'Excel 条目' ? 'Excel、选型逻辑里有、HICS 产品管理里没有对应产品类型的条目。' : `HICS 产品类型的基础属性为「${n.name}」的 ${kids.length} 个产品类型。`}
      </p>
      <Section title={`产品子类型 · ${kids.length}`}>
        <div className="flex flex-wrap gap-1.5">
          {kids.map(k => (
            <Chip key={k} n={NODES[k]} onClick={() => onGo(k)}>
              {NODES[k].name} <span className="num text-ink-3">{TYPE_BY_KEY[NODES[k].key]?.count}</span>
            </Chip>
          ))}
        </div>
      </Section>
    </div>
  )
}

function ObjectInspector({ n, act, onGo }: { n: ONode; act: Act; onGo: (i: number) => void }) {
  const t = TYPE_BY_KEY[n.typeKey]
  const acts = actionsFor(n.typeKey)
  const isQuote = n.typeKey === 'QuoteRange'
  const props = Object.entries(n.props)
  return (
    <div className="space-y-5">
      <NodeHeader n={n} act={act} kindLabel={t.parent ? `产品 · ${t.zh}` : t.zh} />
      {isQuote && (
        <div className="rounded-lg border border-line bg-white/[0.02] px-3 py-2.5">
          <div className="text-xs text-ink-3">{n.props['计价对象']}</div>
          <div className="num mt-1 font-mono text-lg text-ink">
            ¥{n.props['下限（元）']} ～ ¥{n.props['上限（元）']}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-3">{n.props['口径']}</p>
        </div>
      )}
      {acts.length > 0 && (
        <Section title="可用动作">
          <div className="flex flex-wrap gap-1.5">
            {acts.map(a => (
              <Chip key={a.key} n={NODES[nodeOfAction(a.key)]} onClick={() => onGo(nodeOfAction(a.key))}>
                {a.zh}
              </Chip>
            ))}
          </div>
        </Section>
      )}
      {props.length > 0 && (
        <Section title="属性">
          <dl>
            {props
              .filter(([k]) => !(isQuote && ['计价对象', '口径'].includes(k)))
              .map(([k, v]) => (
                <Prop key={k} k={k} v={v} strong={/（元）/.test(k)} />
              ))}
          </dl>
        </Section>
      )}
      {n.cond && n.cond.length > 0 && (
        <Section title="条件（结构化）">
          <ul className="space-y-1 font-mono text-xs text-ink-2">
            {n.cond.map((c, k) => (
              <li key={k}>
                {k > 0 && <span className="text-ink-3">{c.logic || 'AND'} </span>}
                {c.lhs} {c.opMin && c.min !== null ? `${c.opMin} ${c.min}` : ''} {c.opMax && c.max !== null ? `${c.opMax} ${c.max}` : ''}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <LinkGroups i={n.i} onGo={onGo} />
      <Sources list={n.sources} />
    </div>
  )
}

function EdgeInspector({ i, onGo }: { i: number; onGo: (i: number) => void }) {
  const e = EDGES[i]
  const lk = LINK_BY_KEY[e.type.replace(/^schema:/, '')]
  const kind = e.style === 'schema' ? '链接类型' : e.style === 'action' ? '动作关系' : e.style === 'instance' ? '实例' : '链接'
  return (
    <div className="space-y-5">
      <div>
        <span className="inline-flex h-6 items-center rounded-full border border-line bg-white/[0.02] px-2 text-xs text-ink-2">{kind}</span>
        <h2 className="mt-2.5 text-base font-medium text-ink">{e.zh}</h2>
        <div className="mt-1 font-mono text-[11px] text-ink-3">{e.type}</div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {nodeChip(e.s, onGo, 'max-w-[200px]')}
          <ArrowRight className="size-3.5 text-ink-3" />
          {nodeChip(e.t, onGo, 'max-w-[200px]')}
        </div>
      </div>
      {Object.keys(e.props).length > 0 && (
        <Section title="属性">
          <dl>
            {Object.entries(e.props).map(([k, v]) => (
              <Prop key={k} k={k} v={v} />
            ))}
          </dl>
        </Section>
      )}
      {lk && e.style !== 'schema' && (
        <Section title="链接类型">
          <p className="text-xs leading-relaxed text-ink-3">
            {lk.zh}（{lk.card}）：{lk.basis}
          </p>
        </Section>
      )}
    </div>
  )
}

function Legend() {
  return (
    <ul className="space-y-1.5 text-xs text-ink-2">
      <li className="flex items-center gap-2"><Glyph n={{ kind: 'type', colorKey: 'CabinetType' }} size={11} />方形：对象类型（产品下按 HICS 产品类型分子类型）</li>
      <li className="flex items-center gap-2"><Glyph n={{ kind: 'group', colorKey: 'Product' }} size={11} />虚线圆角：产品分组（零件、整机……）</li>
      <li className="flex items-center gap-2"><Glyph n={{ kind: 'action', colorKey: 'action' }} size={11} />六边形：动作类型</li>
      <li className="flex items-center gap-2"><Glyph n={{ kind: 'object', colorKey: 'CabinetType' }} size={11} />圆形：对象，属性在右侧</li>
      <li className="flex items-center gap-2"><span className="w-5 border-t border-dashed border-ink-3" />虚线：链接类型（本体结构）</li>
      <li className="flex items-center gap-2"><span className="w-5 border-t border-dotted border-ink-3" />点线：实例（类型 → 对象）</li>
      <li className="flex items-center gap-2"><span className="w-5 border-t" style={{ borderColor: 'oklch(0.62 0.12 320)', borderStyle: 'dashed' }} />紫色：动作的读取、产出、依据</li>
      <li className="flex items-center gap-2"><span className="grid size-4 place-items-center rounded-full bg-white text-[8px] font-bold text-void">+3</span>可展开的下层节点数；「−」表示已展开</li>
    </ul>
  )
}

type Msg = { tone: 'ok' | 'warn' | 'err'; text: string }

/** 「当前画布」里的导出、导入：导出拖动、展开或收起之后的当前视图；导入时本体结构须与当前一致。 */
function CanvasTools({ busy, msg, onExport, onImport }: { busy: 'export' | 'import' | null; msg: Msg | null; onExport: () => void; onImport: () => void }) {
  return (
    <div className="rounded-lg border border-line px-3 py-3">
      <div className="flex flex-wrap gap-2">
        <Btn onClick={onExport} disabled={!!busy}>
          {busy === 'export' ? <Loader2 className="spin size-3.5" /> : <Download className="size-3.5" />}
          导出画布
        </Btn>
        <Btn onClick={onImport} disabled={!!busy}>
          {busy === 'import' ? <Loader2 className="spin size-3.5" /> : <Upload className="size-3.5" />}
          导入画布…
        </Btn>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-3">
        导出拖动、展开或收起之后的当前视图（zip，附画布图片和节点、链接表格）。导入时本体结构须与当前一致（<span className="font-mono text-ink-2">{currentSchema().version}</span>），不一致不导入。
      </p>
      {msg && (
        <p role={msg.tone === 'err' ? 'alert' : 'status'} className={cn('mt-2 rounded-md px-2.5 py-2 text-xs leading-relaxed break-words', msg.tone === 'ok' ? 'bg-ok/10 text-ok' : msg.tone === 'warn' ? 'bg-warn/10 text-warn' : 'bg-danger/10 text-danger')}>
          {msg.text}
        </p>
      )}
    </div>
  )
}

function Overview({ ids, onType, tools }: { ids: number[]; onType: (k: string) => void; tools: ReactNode }) {
  const set = useMemo(() => new Set(ids), [ids])
  const kinds = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of ids) {
      const n = NODES[i]
      const k = n.kind === 'object' ? (TYPE_BY_KEY[n.typeKey]?.parent || n.typeKey) : n.kind
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return [...m.entries()]
  }, [ids])
  const nE = useMemo(() => edgesAmong(set).length, [set])
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-medium text-ink">当前画布</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">点节点或链接看属性、链接和出处；双击节点展开或收起下层节点，可以拖动。</p>
        <p className="num mt-2 text-xs text-ink-2">
          {ids.length} 个节点 · {nE} 条链接
        </p>
      </div>
      {tools}
      <Section title="画布上的对象">
        <div className="flex flex-wrap gap-1.5">
          {kinds.map(([k, c]) =>
            TYPE_BY_KEY[k] ? (
              <Chip key={k} n={NODES[nodeOfType(k)]} onClick={() => onType(k)}>
                {TYPE_BY_KEY[k].zh} <span className="num text-ink-3">{c}</span>
              </Chip>
            ) : (
              <span key={k} className="inline-flex h-6 items-center gap-1 rounded-sm bg-white/[0.05] px-2 text-xs text-ink-2">
                {k === 'type' ? '对象类型' : k === 'action' ? '动作类型' : '产品分组'} <span className="num text-ink-3">{c}</span>
              </span>
            ),
          )}
        </div>
      </Section>
      <Section title="图例">
        <Legend />
      </Section>
    </div>
  )
}

// ------------------------------------------------------------------ 动作试算：匹配柜体尺寸
const SEL_TEXT: Partial<Record<keyof MatchSel, Record<number, string>>> = { inverterType: { 1: '工频', 2: '变频' }, hasVfdFan: { 0: '否', 1: '是' } }
const HICS_RULESETS = NODES.filter(n => n.kind === 'object' && n.typeKey === 'RuleSet' && n.props['来源'] === 'HICS').map(n => n.i)

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] text-ink-3">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        value={Number.isFinite(value) ? value : 0}
        onChange={e => onChange(Number(e.target.value))}
        className="h-8 w-full rounded-md border border-line-strong bg-sunken px-2 font-mono text-xs text-ink focus:border-accent/60 focus:outline-none"
      />
    </label>
  )
}

function CabinetMatchRunner({ onGo }: { onGo: (i: number) => void }) {
  const [rs, setRs] = useState(HICS_RULESETS[0])
  const inputs = useMemo(() => matchInputsOf(rs), [rs])
  const [values, setValues] = useState<Record<string, number>>({ 点位总数: 36, 功率: 7.5, '变/工频器总数': 1 })
  const [points, setPoints] = useState<Record<string, number>>({ DI: 20, DO: 12, AI: 8, AO: 4 })
  const [sel, setSel] = useState<Partial<Record<keyof MatchSel, number>>>({})
  const [res, setRes] = useState<MatchResult | null>(null)
  const selFor = (k: keyof MatchSel) => sel[k] ?? inputs.first?.[k] ?? inputs.sel[k]?.[0]
  const run = () => {
    const s: Partial<Record<keyof MatchSel, number>> = {}
    for (const k of Object.keys(inputs.sel) as (keyof MatchSel)[]) s[k] = selFor(k)
    setRes(runCabinetMatch(rs, { values, points, sel: s }))
  }
  const product = res?.rule != null ? EDGES.find(e => e.s === res.rule && e.type === 'SELECTS')?.t : undefined
  return (
    <div className="rounded-lg border border-accent/30 bg-accent/[0.04] p-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-accent">
        <Play className="size-3.5" />
        试运行（按 HICS 规则数据试算，演示用）
      </div>
      <label className="mt-3 flex flex-col gap-1">
        <span className="text-[11px] text-ink-3">规则集</span>
        <select
          value={rs}
          onChange={e => {
            setRs(Number(e.target.value))
            setSel({})
            setRes(null)
          }}
          className="h-8 rounded-md border border-line-strong bg-sunken px-2 text-xs text-ink focus:border-accent/60 focus:outline-none"
        >
          {HICS_RULESETS.map(i => (
            <option key={i} value={i}>
              {NODES[i].name}（{NODES[i].props['应用柜体']}）
            </option>
          ))}
        </select>
      </label>
      {Object.keys(inputs.sel).length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(Object.keys(inputs.sel) as (keyof MatchSel)[]).map(k => (
            <label key={k} className="flex flex-col gap-1">
              <span className="text-[11px] text-ink-3">{SEL_LABEL[k]}</span>
              <select value={selFor(k)} onChange={e => setSel(s => ({ ...s, [k]: Number(e.target.value) }))} className="h-8 rounded-md border border-line-strong bg-sunken px-2 text-xs text-ink focus:border-accent/60 focus:outline-none">
                {inputs.sel[k]!.map(v => (
                  <option key={v} value={v}>
                    {SEL_TEXT[k]?.[v] ?? v}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {inputs.fields.map(f => (
          <NumberField key={f} label={f} value={values[f] ?? 0} onChange={v => setValues(s => ({ ...s, [f]: v }))} />
        ))}
      </div>
      {inputs.points.length > 0 && (
        <div className="mt-2 grid grid-cols-4 gap-2">
          {inputs.points.map(p => (
            <NumberField key={p} label={`${p} 点数`} value={points[p] ?? 0} onChange={v => setPoints(s => ({ ...s, [p]: v }))} />
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center gap-2">
        <Btn primary onClick={run}>
          <Play className="size-3.5" />
          试算
        </Btn>
        <span className="text-[11px] text-ink-3">{inputs.rules.length} 条明细，按排序逐条判断</span>
      </div>
      {res && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          {res.rule != null ? (
            <>
              <p className="text-xs text-ink-2">
                第 {res.checked} 条满足：<span className="font-mono text-ink">{NODES[res.rule].props['规则描述']}</span>
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-ink-3">选用柜体</span>
                {product !== undefined ? nodeChip(product, onGo) : <span className="font-mono text-xs text-ink">{NODES[res.rule].props['关联产品型号']}</span>}
                <button type="button" onClick={() => onGo(res.rule!)} className="text-xs text-accent hover:underline">
                  看这条规则
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-warn">{res.checked} 条明细都不满足，没有匹配到柜体。</p>
          )}
          {res.trace.filter(t => !t.ok).length > 0 && (
            <details className="text-[11px] text-ink-3">
              <summary className="cursor-pointer">不满足的明细（{res.trace.filter(t => !t.ok).length}）</summary>
              <ul className="mt-1 space-y-0.5">
                {res.trace
                  .filter(t => !t.ok)
                  .slice(0, 12)
                  .map(t => (
                    <li key={t.rule}>
                      {NODES[t.rule].props['排序']}. {t.why}
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ 页面
export default function OntologyPage() {
  const views = useMemo(presetViews, [])
  const [view, setView] = useState<View>(views[0])
  const [cv, setCv] = useState<Canvas>(() => fromView(views[0]))
  const [seed, setSeed] = useState<number | undefined>()
  const [layoutKey, setLayoutKey] = useState(0)
  const [pick, setPick] = useState<CanvasPick>(null)
  const [q, setQ] = useState('')
  const [sheet, setSheet] = useState(false)
  const [preset, setPreset] = useState<CanvasPreset | null>(null)
  const [busy, setBusy] = useState<'export' | 'import' | null>(null)
  const [msg, setMsg] = useState<Msg | null>(null)
  const [toast, setToast] = useState('')
  const api = useRef<CanvasApi>(null)
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    // 从结构编辑器「在图谱中查看」跳过来：#/ontology?type=<类型键>
    const k = params.get('type')
    if (!k || nodeOfType(k) === undefined) return
    show(typeView(k))
    setPick({ kind: 'node', i: nodeOfType(k) })
    setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])
  const hits = useMemo(() => search(q), [q])
  const idSet = useMemo(() => new Set(cv.ids), [cv.ids])
  const edgeCount = useMemo(() => edgesAmong(idSet).length, [idSet])

  const show = (v: View) => {
    setView(v)
    setCv(fromView(v))
    setSeed(undefined)
    setLayoutKey(k => k + 1)
    setPick(null)
    setSheet(false)
    setMsg(null)
  }
  const onPick = useCallback((p: CanvasPick) => {
    setPick(p)
    setSheet(p !== null)
    // 手机上属性面板从底部弹出，把选中的节点挪到上半屏
    if (p?.kind === 'node' && window.innerWidth < 1024) api.current?.center(p.i, -window.innerHeight * 0.2)
  }, [])

  /** 加入一批节点，记下是谁展开的（收起时一起收）。 */
  const addUnder = (c: Canvas, parent: number, kids: number[]): Canvas => {
    const have = new Set(c.ids)
    const add = kids.filter(k => !have.has(k)).slice(0, LIMIT)
    const owner = new Map(c.owner)
    for (const k of add) owner.set(k, parent)
    return { ids: [...c.ids, ...add], owner, expanded: new Set(c.expanded).add(parent) }
  }
  const removeUnder = (c: Canvas, parent: number, self = false): Canvas => {
    const gone = new Set<number>(self ? [parent] : [])
    const walk = (p: number) => {
      for (const [k, par] of c.owner) if (par === p && !gone.has(k)) {
        gone.add(k)
        walk(k)
      }
    }
    walk(parent)
    const owner = new Map([...c.owner].filter(([k]) => !gone.has(k)))
    const expanded = new Set([...c.expanded].filter(k => !gone.has(k) && k !== parent))
    return { ids: c.ids.filter(k => !gone.has(k)), owner, expanded }
  }
  const toggle = useCallback((i: number) => {
    setCv(c => (c.expanded.has(i) ? removeUnder(c, i) : addUnder(c, i, childrenOf(i))))
    setSeed(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const neighborsOf = (i: number) => [...new Set(ADJ[i].map(ei => (EDGES[ei].s === i ? EDGES[ei].t : EDGES[ei].s)))]
  const go = (i: number) => {
    if (!idSet.has(i)) {
      const from = pick?.kind === 'node' ? pick.i : undefined
      setCv(c => (from !== undefined ? addUnder(c, from, [i]) : { ...c, ids: [...c.ids, i] }))
      setSeed(from)
    }
    setPick({ kind: 'node', i })
    setTimeout(() => api.current?.center(i, window.innerWidth < 1024 ? -window.innerHeight * 0.2 : 0), 60)
  }

  const actFor = (i: number): Act => ({
    toggle: () => toggle(i),
    more: () => {
      setCv(c => addUnder(c, i, childrenOf(i)))
      setSeed(i)
    },
    neighbors: () => {
      setCv(c => addUnder(c, i, neighborsOf(i)))
      setSeed(i)
    },
    only: () => {
      const n = NODES[i]
      show(n.kind === 'type' ? typeView(n.key) : nodeView(i))
      setPick({ kind: 'node', i })
    },
    remove: () => {
      setCv(c => removeUnder(c, i, true))
      setPick(null)
      setSheet(false)
    },
    open: cv.expanded.has(i),
    hiddenKids: childrenOf(i).filter(k => !idSet.has(k)).length,
    hiddenNb: neighborsOf(i).filter(k => !idSet.has(k)).length,
  })

  // ------------------------------------------------------------ 导出、导入当前画布
  const flash = (t: string) => {
    setToast(t)
    window.setTimeout(() => setToast(x => (x === t ? '' : x)), 4000)
  }
  const exportCanvas = async () => {
    const snap = api.current?.snapshot()
    if (!snap) return setMsg({ tone: 'err', text: '画布还没有准备好，稍后再试。' })
    setBusy('export')
    setMsg(null)
    try {
      const sc = currentSchema()
      const picture = api.current?.picture(`产品本体 · ${view.title}`, `本体结构 ${sc.version} · ${cv.ids.length} 个节点、${edgeCount} 条链接 · 导出于 ${beijing().text}`) ?? null
      const png = picture ? await svgToPng(picture) : null
      const r = buildCanvasZip({ state: cv, snap, view: { key: view.key, title: view.title, note: view.note, query: view.query }, picture, png })
      downloadFile(r.name, r.bytes, 'application/zip')
      setMsg({ tone: 'ok', text: `已导出 ${r.name}：${r.nodes} 个节点（拖动后钉住 ${r.pinned} 个，已展开 ${r.expanded} 个）、${r.links} 条链接，附${r.png ? '画布图片、' : ''}矢量图和节点、链接表格。` })
    } catch (e) {
      setMsg({ tone: 'err', text: `导出没有成功：${(e as Error).message}` })
    } finally {
      setBusy(null)
    }
  }
  const importCanvas = async () => {
    const f = await pickFile('.zip,.json,application/zip,application/json')
    if (!f) return
    setBusy('import')
    setMsg(null)
    try {
      const r = loadCanvas(readCanvasFile(f.name, f.bytes))
      const key = layoutKey + 1
      setPreset({ key, snap: r.snap })
      setView({ key: `import:${r.view.key}`, title: r.view.title, note: `导入的画布：${f.name}${r.exportedAt ? `，导出于 ${r.exportedAt}` : ''}`, query: r.view.query, nodes: r.state.ids, owner: [...r.state.owner] })
      setCv(r.state)
      setSeed(undefined)
      setLayoutKey(key)
      setPick(null)
      const links = edgesAmong(new Set(r.state.ids)).length
      setMsg({ tone: r.notes.length ? 'warn' : 'ok', text: `已导入画布「${r.view.title}」：${r.nodes} 个节点、${links} 条链接，按导出时的位置、展开状态和缩放显示。本体结构 ${currentSchema().version} 一致。${r.notes.join('')}` })
      if (window.innerWidth < 1024) {
        setSheet(false)
        flash(`已导入画布「${r.view.title}」`)
      }
    } catch (e) {
      setMsg({ tone: 'err', text: `导入失败：${(e as Error).message}。画布保持原样。` })
    } finally {
      setBusy(null)
    }
  }
  const tools = <CanvasTools busy={busy} msg={msg} onExport={() => void exportCanvas()} onImport={() => void importCanvas()} />

  let inspector: ReactNode
  if (pick?.kind === 'node') {
    const n = NODES[pick.i]
    const act = actFor(pick.i)
    inspector =
      n.kind === 'type' ? <TypeInspector n={n} act={act} onGo={go} /> : n.kind === 'action' ? <ActionInspector n={n} act={act} onGo={go} /> : n.kind === 'group' ? <GroupInspector n={n} act={act} onGo={go} /> : <ObjectInspector n={n} act={act} onGo={go} />
  } else if (pick?.kind === 'edge') inspector = <EdgeInspector i={pick.i} onGo={go} />
  else inspector = <Overview ids={cv.ids} onType={k => show(typeView(k))} tools={tools} />

  const searchBox = (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-3" />
      <input
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder="搜索对象、型号、规则、动作…"
        aria-label="搜索产品本体"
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
                  show(n.kind === 'type' ? typeView(n.key) : nodeView(n.i))
                  setPick({ kind: 'node', i: n.i })
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-hover"
              >
                <Glyph n={n} />
                <span className="min-w-0 flex-1 truncate text-xs text-ink">{n.name}</span>
                <span className="shrink-0 text-[11px] text-ink-3">{n.kind === 'object' ? n.zh : n.zh}</span>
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
        {/* 左栏：搜索、常用视图、对象类型、动作类型、链接类型 */}
        <aside className="thin-scroll hidden w-[280px] shrink-0 flex-col gap-6 overflow-y-auto border-r border-line px-4 py-5 lg:flex">
          <div>
            <Label>Product Ontology</Label>
            <h1 className="mt-1.5 text-lg font-medium text-ink">产品本体</h1>
            <p className="num mt-1 text-xs leading-relaxed text-ink-3">
              对象类型 {TOP_TYPES.length}（产品子类型 {SUBTYPES.length}）· 链接类型 {LINKS.length} · 动作 {ACTIONS.length}
              <br />
              对象 {COUNTS.objects} · 链接 {COUNTS.links} · 价格日期 {META.价格日期}
            </p>
            <Link to="/ontology/schema" className="mt-3 flex items-center gap-2 rounded-md border border-line-strong px-2.5 py-2 text-xs text-ink-2 transition-colors hover:border-accent/50 hover:text-ink">
              <PencilRuler className="size-3.5 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block text-ink">本体结构编辑器</span>
                <span className="block text-[11px] text-ink-3">查看、检索、编辑结构，检查冲突，发布版本</span>
              </span>
              <ArrowRight className="size-3.5 text-ink-3" />
            </Link>
          </div>
          {searchBox}
          <Section title="常用视图">
            <ul className="space-y-1">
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
          </Section>
          <Section title="对象类型">
            <div className="space-y-2.5">
              {DOMAINS.map(d => (
                <div key={d}>
                  <div className="text-[11px] text-ink-3">{d}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {TOP_TYPES.filter(t => t.domain === d).map(t => (
                      <Chip key={t.key} n={NODES[nodeOfType(t.key)]} active={view.key === `type:${t.key}`} onClick={() => show(typeView(t.key))}>
                        {t.zh} <span className="num text-ink-3">{t.count}</span>
                      </Chip>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>
          <Section title="动作类型">
            <div className="flex flex-wrap gap-1.5">
              {ACTIONS.map(a => (
                <Chip
                  key={a.key}
                  n={NODES[nodeOfAction(a.key)]}
                  onClick={() => {
                    show(views[3])
                    setPick({ kind: 'node', i: nodeOfAction(a.key) })
                    setSheet(true)
                  }}
                >
                  {a.zh}
                </Chip>
              ))}
            </div>
          </Section>
          <Section title="链接类型">
            <div className="flex flex-wrap gap-1.5">
              {LINKS.map(l => (
                <span key={l.key} title={`${l.basis}（${l.card}）`} className="inline-flex h-6 items-center gap-1 rounded-sm bg-white/[0.05] px-2 text-xs text-ink-2">
                  {l.zh} <span className="num text-ink-3">{l.count}</span>
                </span>
              ))}
            </div>
          </Section>
          <Section title="资料来源">
            <ul className="space-y-1 text-xs leading-relaxed text-ink-3">
              {Object.entries(META.资料简称).map(([k, v]) => (
                <li key={k}>
                  <span className="text-ink-2">{k}</span>：{v}
                </li>
              ))}
            </ul>
          </Section>
        </aside>

        {/* 中间：查询栏 + 画布 */}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-line px-4 py-2.5 lg:px-5">
            <div className="flex items-center gap-2 lg:hidden">
              <div className="min-w-0 flex-1">{searchBox}</div>
              <button
                type="button"
                aria-label="当前画布：导出、导入"
                onClick={() => {
                  setPick(null)
                  setSheet(true)
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-line-strong px-2.5 text-xs text-ink-2 hover:text-ink"
              >
                <Layers className="size-3.5 text-accent" /> 画布
              </button>
              <Link to="/ontology/schema" aria-label="本体结构编辑器" className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-line-strong px-2.5 text-xs text-ink-2 hover:text-ink">
                <PencilRuler className="size-3.5 text-accent" /> 结构
              </Link>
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
            <OntologyCanvas ids={cv.ids} seed={seed} layoutKey={layoutKey} pick={pick} onPick={onPick} onToggle={toggle} expanded={cv.expanded} apiRef={api} preset={preset} />
            {toast && (
              <div role="status" className="slide-in pointer-events-none absolute top-3 left-3 max-w-[calc(100%-72px)] rounded-md bg-panel/95 px-3 py-1.5 text-xs text-ok shadow-pop backdrop-blur">
                {toast}
              </div>
            )}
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
                显示 {cv.ids.length} 个节点、{edgeCount} 条链接
              </div>
              <div className="hidden w-fit rounded-md bg-void/80 px-2 py-1 text-[11px] text-ink-3 backdrop-blur sm:block">拖动节点调整位置 · 双击节点展开或收起下层节点 · 滚轮缩放 · 拖动空白处平移</div>
            </div>
          </div>
        </main>

        {/* 右栏：属性面板 */}
        <aside className="thin-scroll hidden w-[340px] shrink-0 overflow-y-auto border-l border-line px-5 py-5 lg:block">{inspector}</aside>
      </div>

      {/* 手机：属性面板从底部弹出 */}
      {sheet && (
        <div className="slide-in fixed inset-x-0 bottom-0 z-40 max-h-[56dvh] overflow-y-auto rounded-t-2xl border-t border-line-strong bg-panel px-5 pt-3 pb-6 shadow-pop lg:hidden">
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
