/**
 * 智控产品本体：数据来自 aidc-agile 仓库 data/ontology（由 data/scripts/export_demo_ontology.py 导出成 ontology-data.json）。
 * 这里只做索引、配色、层级（双击展开/收起的下层节点）、预设视图、搜索和「匹配柜体尺寸」试算；本体内容一律以导出文件为准。
 *
 * 画布上的节点有四种：
 *   type   对象类型（含「产品」的子类型，即 HICS 产品类型）
 *   group  产品分组（按 HICS 产品类型的基础属性：零件、整机……）
 *   action 动作类型
 *   object 对象实例
 */
import raw from './ontology-data.json'

type Prop = [string, string, string]
type RawType = { key: string; zh: string; domain: string; desc: string; parent: string; props: Prop[]; count: number; basic: string; quote: number }
type RawLink = { key: string; zh: string; from: string; to: string; card: string; contain: boolean; basis: string; count: number }
type RawAction = {
  key: string
  zh: string
  desc: string
  params: Prop[]
  reads: string[]
  writes: string[]
  outputs: string
  steps: string[]
  sources: string[]
  rules: number[]
  paramObjs: number[]
  runnable: string
}
export type Cond = { logic: string; lhs: string; field: string; fields: string[]; opMin: string; min: number | null; opMax: string; max: number | null }
export type MatchSel = { inverterType: number | null; hasVfdFan: number | null; fixedFanCount: number | null; vfdFanCount: number | null; ecFanCount: number | null }
type RawNode = [string, number, string, Record<string, unknown>, string[], string, MatchSel?]
type RawEdge = [number, number, number, Record<string, string>]
type Raw = {
  meta: { 结构版本: string; 价格日期: string; 生成时间: string; 资料: string[]; 资料简称: Record<string, string>; 零部件: number; 待人工确认: number; 条数: Record<string, number> }
  types: RawType[]
  links: RawLink[]
  actions: RawAction[]
  nodes: RawNode[]
  edges: RawEdge[]
}
const R = raw as unknown as Raw

export type Kind = 'type' | 'group' | 'action' | 'object'
export type ONode = {
  i: number
  kind: Kind
  key: string
  name: string
  caption: string
  /** 节点所属的类型（对象：它的对象类型；类型：它自己；动作：action） */
  typeKey: string
  /** 配色用的顶层对象类型 */
  colorKey: string
  zh: string
  props: Record<string, string>
  sources: string[]
  cond?: Cond[]
  match?: MatchSel
}
export type OEdge = { i: number; s: number; t: number; type: string; zh: string; props: Record<string, string>; style: 'schema' | 'action' | 'instance' | 'link' }

export const META = R.meta
/** 演示页里的对象数和链接数（已去掉不公开的部分） */
export const COUNTS = { objects: R.nodes.length, links: R.edges.length }
export const TYPES = R.types
export const LINKS = R.links
export const ACTIONS = R.actions
export const TYPE_BY_KEY: Record<string, RawType> = Object.fromEntries(R.types.map(t => [t.key, t]))
export const TOP_TYPES = R.types.filter(t => !t.parent)
export const SUBTYPES = R.types.filter(t => t.parent)
export const DOMAINS = [...new Set(TOP_TYPES.map(t => t.domain))]

const topOf = (key: string) => (TYPE_BY_KEY[key]?.parent ? TYPE_BY_KEY[key].parent : key)
const str = (v: unknown) => (typeof v === 'string' ? v : Array.isArray(v) ? v.join('；') : v == null ? '' : String(v))

// ------------------------------------------------------------------ 节点
export const NODES: ONode[] = []
const typeNode: Record<string, number> = {}
for (const t of R.types) {
  typeNode[t.key] = NODES.length
  NODES.push({ i: NODES.length, kind: 'type', key: t.key, name: t.zh, caption: t.zh, typeKey: t.key, colorKey: topOf(t.key), zh: t.parent ? '产品子类型' : '对象类型', props: {}, sources: [] })
}
const GROUP_ORDER = ['整机', '零件', '软硬一体', '软件', '系统', '服务', '柜体清单模版使用', '']
const groupNode: Record<string, number> = {}
for (const g of GROUP_ORDER) {
  const members = SUBTYPES.filter(t => (t.basic || '') === g)
  if (!members.length) continue
  const name = g || 'Excel 条目'
  groupNode[g] = NODES.length
  NODES.push({ i: NODES.length, kind: 'group', key: `group:${g}`, name, caption: name, typeKey: 'Product', colorKey: 'Product', zh: '产品分组', props: {}, sources: [] })
}
const actionNode: Record<string, number> = {}
for (const a of R.actions) {
  actionNode[a.key] = NODES.length
  NODES.push({ i: NODES.length, kind: 'action', key: a.key, name: a.zh, caption: a.zh, typeKey: 'action', colorKey: 'action', zh: '动作类型', props: {}, sources: a.sources })
}
const OBJ0 = NODES.length
for (const [id, ti, name, props, sources, caption, match] of R.nodes) {
  const t = R.types[ti]
  const p: Record<string, string> = {}
  let cond: Cond[] | undefined
  for (const [k, v] of Object.entries(props)) {
    if (k === '条件' && Array.isArray(v)) cond = v as Cond[]
    else p[k] = str(v)
  }
  NODES.push({ i: NODES.length, kind: 'object', key: id, name, caption: caption || name, typeKey: t.key, colorKey: topOf(t.key), zh: t.parent ? t.zh : t.zh, props: p, sources, cond, match })
}
export const obj = (k: number) => OBJ0 + k
export const nodeOfType = (key: string) => typeNode[key]
export const nodeOfAction = (key: string) => actionNode[key]

// ------------------------------------------------------------------ 关系
export const EDGES: OEdge[] = []
const addEdge = (s: number | undefined, t: number | undefined, type: string, zh: string, style: OEdge['style'], props: Record<string, string> = {}) => {
  if (s === undefined || t === undefined || s === t) return
  EDGES.push({ i: EDGES.length, s, t, type, zh, props, style })
}
// 本体结构：对象类型之间的链接类型
for (const l of R.links) {
  for (const f of l.from.split('|'))
    for (const t of l.to.split('|')) addEdge(typeNode[f], typeNode[t], `schema:${l.key}`, l.zh, 'schema', { 基数: l.card, 依据: l.basis })
}
// 产品接口 → 分组 → 子类型
for (const [g, gi] of Object.entries(groupNode)) {
  addEdge(typeNode.Product, gi, 'subtype-group', '分组', 'schema')
  for (const t of SUBTYPES.filter(x => (x.basic || '') === g)) addEdge(gi, typeNode[t.key], 'subtype', '子类型', 'schema', { 基础属性: t.basic || '（Excel 条目）' })
}
// 动作 → 读取、产出的对象类型；依据的规则、输入参数对象
for (const a of R.actions) {
  for (const t of a.reads) addEdge(actionNode[a.key], typeNode[t], 'reads', '读取', 'action')
  for (const t of a.writes) addEdge(actionNode[a.key], typeNode[t], 'writes', '产出', 'action')
  for (const r of a.rules) addEdge(actionNode[a.key], obj(r), 'basis', '依据', 'action')
  for (const p of a.paramObjs) addEdge(actionNode[a.key], obj(p), 'param', '输入参数', 'action')
}
// 实例：对象类型 → 对象；产品子类型 → 报价区间
R.nodes.forEach(([, ti], k) => addEdge(typeNode[R.types[ti].key], obj(k), 'instance', '实例', 'instance'))
for (const t of SUBTYPES) if (t.quote >= 0) addEdge(typeNode[t.key], obj(t.quote), 'type-quote', '报价区间', 'link')
// 对象之间的链接
const LINK_ZH: Record<string, RawLink> = Object.fromEntries(R.links.map(l => [l.key, l]))
for (const [s, t, li, props] of R.edges) addEdge(obj(s), obj(t), R.links[li].key, R.links[li].zh, 'link', props)
export const LINK_BY_KEY = LINK_ZH

/** 每个节点的相邻关系。 */
export const ADJ: number[][] = NODES.map(() => [])
for (const e of EDGES) {
  ADJ[e.s].push(e.i)
  ADJ[e.t].push(e.i)
}

// ------------------------------------------------------------------ 下层节点（双击展开 / 收起）
const sortByName = (a: number, b: number) => NODES[a].name.localeCompare(NODES[b].name, 'zh-Hans-CN', { numeric: true })
const CHILDREN: number[][] = NODES.map(() => [])
{
  const containChild = new Set<number>() // 被同类型对象「包含」的对象，不作为类型节点的直接下层
  for (const [s, t, li] of R.edges) {
    if (!R.links[li].contain) continue
    CHILDREN[obj(s)].push(obj(t))
    if (R.nodes[s][1] === R.nodes[t][1]) containChild.add(obj(t))
  }
  for (const t of R.types) {
    const ti = typeNode[t.key]
    if (t.key === 'Product') CHILDREN[ti] = Object.values(groupNode)
    else if (t.parent) {
      const items = R.nodes.map((n, k) => [n, k] as const).filter(([n]) => R.types[n[1]].key === t.key).map(([, k]) => obj(k)).sort(sortByName)
      CHILDREN[ti] = t.quote >= 0 ? [obj(t.quote), ...items] : items
    } else {
      CHILDREN[ti] = R.nodes
        .map((n, k) => [n, k] as const)
        .filter(([n]) => R.types[n[1]].key === t.key)
        .map(([, k]) => obj(k))
        .filter(i => !containChild.has(i))
        .sort(sortByName)
    }
  }
  for (const [g, gi] of Object.entries(groupNode)) CHILDREN[gi] = SUBTYPES.filter(x => (x.basic || '') === g).sort((a, b) => b.count - a.count).map(t => typeNode[t.key])
  for (const a of R.actions) CHILDREN[actionNode[a.key]] = [...a.rules.map(obj), ...a.paramObjs.map(obj)]
  // 清单模板的行、规则集的规则按序号排
  for (const n of NODES) {
    if (n.kind !== 'object') continue
    const c = CHILDREN[n.i]
    if (c.length > 1) c.sort((a, b) => (Number(NODES[a].props['序号'] ?? NODES[a].props['排序'] ?? 0) - Number(NODES[b].props['序号'] ?? NODES[b].props['排序'] ?? 0)) || sortByName(a, b))
  }
}
export const childrenOf = (i: number) => CHILDREN[i]

// ------------------------------------------------------------------ 配色与大小
const PALETTE: Record<string, [number, number, number]> = {
  ProductLine: [0.86, 0.12, 195],
  CabinetType: [0.8, 0.13, 160],
  BomTemplate: [0.76, 0.1, 145],
  BomLine: [0.72, 0.06, 150],
  Product: [0.76, 0.1, 232],
  Brand: [0.78, 0.12, 345],
  RuleSet: [0.78, 0.11, 262],
  Rule: [0.7, 0.07, 262],
  Parameter: [0.8, 0.12, 305],
  PointType: [0.74, 0.14, 22],
  MonitorGroup: [0.8, 0.1, 185],
  MonitorPoint: [0.72, 0.07, 185],
  QuoteRange: [0.82, 0.14, 120],
  PlatformFunction: [0.82, 0.1, 100],
  ManualSection: [0.74, 0.06, 55],
  Term: [0.8, 0.03, 240],
  action: [0.74, 0.17, 320],
  group: [0.88, 0.05, 232],
}
export const color = (key: string, a = 1) => {
  const [l, c, h] = PALETTE[key] ?? [0.7, 0.02, 240]
  return a === 1 ? `oklch(${l} ${c} ${h})` : `oklch(${l} ${c} ${h} / ${a})`
}
const OBJ_R: Record<string, number> = { ProductLine: 26, CabinetType: 22, BomTemplate: 20, QuoteRange: 20, RuleSet: 21, Brand: 18 }
export const radius = (n: ONode) =>
  n.kind === 'type' ? (TYPE_BY_KEY[n.key]?.parent ? 22 : 30) : n.kind === 'group' ? 25 : n.kind === 'action' ? 27 : (OBJ_R[n.typeKey] ?? (n.typeKey === 'BomLine' || n.typeKey.startsWith('Product.') ? 15 : 17))

// ------------------------------------------------------------------ 视图
export type View = { key: string; title: string; note: string; query: string; nodes: number[]; owner: [number, number][] }
const objsOf = (key: string, f?: (n: ONode) => boolean) => NODES.filter(n => n.kind === 'object' && n.typeKey === key && (!f || f(n))).map(n => n.i)
const named = (key: string, name: string) => NODES.find(n => n.kind === 'object' && n.typeKey === key && n.name === name)?.i
const linked = (i: number, type: string) => EDGES.filter(e => e.s === i && e.type === type).map(e => e.t)
const uniq = (xs: (number | undefined)[]) => [...new Set(xs.filter((x): x is number => x !== undefined))]
/** 把 parent → children 的下层关系记下来，收起时一起收。 */
const own = (parent: number | undefined, kids: number[]): [number, number][] => (parent === undefined ? [] : kids.map(k => [k, parent] as [number, number]))

export function presetViews(): View[] {
  const tops = TOP_TYPES.map(t => typeNode[t.key])
  const acts = R.actions.map(a => actionNode[a.key])
  const lines = objsOf('ProductLine')
  const hicsLines = lines.filter(i => NODES[i].props['HICS项目类型编码'])
  const cabs = hicsLines.flatMap(l => linked(l, 'HAS_CABINET'))
  const quoted = objsOf('CabinetType', n => linked(n.i, 'PRICED_AS').length > 0)
  const central = named('CabinetType', '中央智控柜')
  const ctpl = central !== undefined ? linked(central, 'HAS_TEMPLATE') : []
  const zt = ctpl.find(i => NODES[i].props['来源'] === 'HICS' && NODES[i].props['方案品牌'] === '正泰')
  const ztLines = zt !== undefined ? linked(zt, 'HAS_LINE') : []
  const cq = central !== undefined ? linked(central, 'PRICED_AS') : []
  const hicsRules = objsOf('RuleSet', n => n.props['来源'] === 'HICS')
  const applied = uniq(hicsRules.flatMap(r => linked(r, 'APPLIES_TO')))
  const weak = hicsRules.find(r => NODES[r].name === '专业版弱电柜匹配规则')
  const weakRules = weak !== undefined ? linked(weak, 'HAS_RULE') : []
  const weakSel = uniq(weakRules.flatMap(r => linked(r, 'SELECTS')))
  return [
    {
      key: 'schema',
      title: '本体结构',
      note: '对象类型和它们之间的链接类型，以及读取、产出这些对象的动作类型',
      query: `ONTOLOGY 智控产品 · 对象类型 ${TOP_TYPES.length}（产品子类型 ${SUBTYPES.length}）· 链接类型 ${R.links.length} · 动作类型 ${R.actions.length}`,
      nodes: [...tops, ...acts],
      owner: [],
    },
    {
      key: 'lines',
      title: '产品线与柜体',
      note: 'HICS 三个项目类型下的柜体与配套包，以及功能清单、说明书所属的平台',
      query: 'OBJECTS 产品线 → 包含柜体 → 柜体类型',
      nodes: uniq([...lines, ...cabs]),
      owner: hicsLines.flatMap(l => own(l, linked(l, 'HAS_CABINET'))),
    },
    {
      key: 'quote',
      title: '柜体报价区间',
      note: '按 HICS 价格算出的标柜（整机）区间和清单固定部分区间，点开看口径和未计入的行',
      query: 'OBJECTS 柜体类型 → 报价区间 → 报价区间（计价依据：清单模板）',
      nodes: uniq([...quoted, ...quoted.flatMap(c => linked(c, 'PRICED_AS'))]),
      owner: quoted.flatMap(c => own(c, linked(c, 'PRICED_AS'))),
    },
    {
      key: 'actions',
      title: '选型动作链',
      note: '生成点表 → 选控制器、选变频器、匹配柜体 → 套用清单模板 → 估算报价；每个动作读取和产出的对象类型',
      query: 'ACTIONS 动作类型 -[读取|产出]-> 对象类型',
      nodes: uniq([...acts, ...R.actions.flatMap(a => [...a.reads, ...a.writes].map(k => typeNode[k]))]),
      owner: [],
    },
    {
      key: 'match',
      title: '柜体匹配规则',
      note: 'HICS 四套柜体匹配规则和应用的柜体；展开了专业版弱电柜规则的明细和选用的柜体（右侧可试算）',
      query: 'OBJECTS 规则集(HICS) -[应用柜体]-> 柜体类型；规则 -[匹配结果]-> 产品(柜体)',
      nodes: uniq([nodeOfAction('MatchCabinetSize'), ...hicsRules, ...applied, ...weakRules, ...weakSel]),
      owner: [...own(weak, weakRules), ...own(nodeOfAction('MatchCabinetSize'), hicsRules)],
    },
    {
      key: 'central',
      title: '中央智控柜：清单与报价',
      note: '中央智控柜的清单模板（HICS 正泰/施耐德方案、Excel 标准清单）、报价区间，以及正泰方案的每一行',
      query: 'OBJECTS 柜体类型 {名称:"中央智控柜"} → 清单模板 → 清单行；→ 报价区间',
      nodes: uniq([central, ...ctpl, ...cq, ...ztLines]),
      owner: [...own(central, [...ctpl, ...cq]), ...own(zt, ztLines)],
    },
  ]
}

export function typeView(key: string, limit = 40): View {
  const ti = typeNode[key]
  const kids = CHILDREN[ti].slice(0, limit)
  const t = TYPE_BY_KEY[key]
  return {
    key: `type:${key}`,
    title: t.zh,
    note: `${t.parent ? '产品子类型' : '对象类型'}「${t.zh}」${t.count ? `，共 ${t.count} 个对象` : ''}${CHILDREN[ti].length > limit ? `，先显示 ${limit} 个` : ''}`,
    query: `OBJECTS ${t.zh}${CHILDREN[ti].length > limit ? ` LIMIT ${limit}` : ''}`,
    nodes: [ti, ...kids],
    owner: own(ti, kids),
  }
}

export function nodeView(i: number, limit = 40): View {
  const n = NODES[i]
  const nb = uniq(ADJ[i].map(ei => (EDGES[ei].s === i ? EDGES[ei].t : EDGES[ei].s))).slice(0, limit)
  return { key: `node:${n.key}`, title: n.name, note: `${n.zh}「${n.name}」和它的相邻节点`, query: `MATCH (n {name:"${n.name}"})-[r]-(m) RETURN n, r, m LIMIT ${limit}`, nodes: [i, ...nb], owner: own(i, nb) }
}

// ------------------------------------------------------------------ 搜索
const norm = (s: string) => s.toLowerCase().replace(/[\s\-_/()（）]/g, '')
export function search(q: string, limit = 14): ONode[] {
  const k = norm(q)
  if (!k) return []
  const hits: [number, ONode][] = []
  for (const n of NODES) {
    const name = norm(n.name)
    const cap = norm(n.caption)
    let score = name === k || cap === k ? 0 : name.startsWith(k) || cap.startsWith(k) ? 1 : name.includes(k) || cap.includes(k) ? 2 : -1
    if (score < 0 && Object.values(n.props).some(v => norm(v).includes(k))) score = 3
    if (score >= 0) hits.push([score * 1000 + (n.kind === 'object' ? 100 : 0) + n.name.length, n])
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, limit).map(h => h[1])
}

/** 一组节点之间的全部关系。 */
export function edgesAmong(ids: Set<number>) {
  return EDGES.filter(e => ids.has(e.s) && ids.has(e.t))
}

/** 动作：读取或产出某个对象类型的动作。 */
export function actionsFor(typeKey: string) {
  const top = topOf(typeKey)
  return R.actions.filter(a => a.reads.includes(top) || a.writes.includes(top))
}

// ------------------------------------------------------------------ 动作试算：匹配柜体尺寸
export type MatchInput = { values: Record<string, number>; points: Record<string, number>; sel: Partial<Record<keyof MatchSel, number>> }
export type MatchResult = { rule: number | null; checked: number; trace: { rule: number; ok: boolean; why: string }[] }

const cmp = (v: number, op: string, x: number) => (op === '<=' ? v <= x : op === '<' ? v < x : op === '>=' ? v >= x : op === '>' ? v > x : op === '=' || op === '==' ? v === x : true)

/** 规则集里的明细按排序逐条判断：先按变频器类型、风机配置筛选，再看全部条件；取第一条满足的。 */
export function runCabinetMatch(ruleSet: number, input: MatchInput): MatchResult {
  const rules = (CHILDREN[ruleSet] ?? []).filter(i => NODES[i].typeKey === 'Rule')
  const trace: MatchResult['trace'] = []
  for (const r of rules) {
    const n = NODES[r]
    const m = n.match
    if (m) {
      const bad = (Object.keys(m) as (keyof MatchSel)[]).find(k => m[k] !== null && input.sel[k] !== undefined && input.sel[k] !== m[k])
      if (bad) {
        trace.push({ rule: r, ok: false, why: `${SEL_LABEL[bad]}不符` })
        continue
      }
    }
    let ok: boolean | null = null
    let why = ''
    for (const c of n.cond ?? []) {
      const v = c.field ? (input.values[c.lhs] ?? 0) : c.fields.reduce((s, f) => s + (input.points[f] ?? 0), 0)
      const pass = (!c.opMin || c.min === null || cmp(v, c.opMin, c.min)) && (!c.opMax || c.max === null || cmp(v, c.opMax, c.max))
      if (!pass && !why) why = `${c.lhs} = ${v}，不满足 ${c.opMax || c.opMin} ${c.max ?? c.min}`
      ok = ok === null ? pass : c.logic === 'OR' ? ok || pass : ok && pass
    }
    if (ok !== false) {
      trace.push({ rule: r, ok: true, why: '全部条件满足' })
      return { rule: r, checked: trace.length, trace }
    }
    trace.push({ rule: r, ok: false, why })
  }
  return { rule: null, checked: trace.length, trace }
}
export const SEL_LABEL: Record<keyof MatchSel, string> = { inverterType: '变频器类型', hasVfdFan: '是否有变频风机', fixedFanCount: '工频风机数量', vfdFanCount: '变频风机数量', ecFanCount: 'EC风机数量' }

/** 一个规则集用到的输入：条件字段、点位、筛选项及其可选值。 */
export function matchInputsOf(ruleSet: number) {
  const rules = (CHILDREN[ruleSet] ?? []).filter(i => NODES[i].typeKey === 'Rule')
  const fields = new Set<string>()
  const points = new Set<string>()
  const sel: Partial<Record<keyof MatchSel, Set<number>>> = {}
  for (const r of rules) {
    for (const c of NODES[r].cond ?? []) {
      if (c.field) fields.add(c.lhs)
      else c.fields.forEach(f => points.add(f))
    }
    const m = NODES[r].match
    if (m) for (const k of Object.keys(m) as (keyof MatchSel)[]) if (m[k] !== null) (sel[k] ??= new Set()).add(m[k] as number)
  }
  const order = ['DI', 'DO', 'AI', 'AO', 'UI', 'UO', 'DIO', 'UIO']
  return {
    rules,
    /** 第一条明细的筛选项：作为试算的默认值，默认输入能匹配到柜体 */
    first: (rules.length ? NODES[rules[0]].match : undefined) ?? null,
    fields: [...fields],
    points: order.filter(p => points.has(p)),
    sel: Object.fromEntries(Object.entries(sel).map(([k, v]) => [k, [...v].sort((a, b) => a - b)])) as Partial<Record<keyof MatchSel, number[]>>,
  }
}
