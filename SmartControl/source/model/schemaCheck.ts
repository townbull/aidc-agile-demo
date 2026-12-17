/**
 * 本体结构编辑器的自动检查：对草稿结构做结构检查、对照现有数据检查约束和属性类型、评估改动的影响、检查业务逻辑，并给出优化建议。
 * 数据检查的口径与 aidc-agile 的 data/scripts/ontology_output.py（构建时写 quality/report.json）一致：
 *   必填 = 没有值；唯一 = 值完全相同的对象有多个；取值、范围、格式逐个值检查（列表逐项，数值、布尔、枚举、日期、列表类型的文字按「；」拆开）；
 *   数值范围取值开头的数字（「4.0KW」按 4.0 算）。错误级约束出现新的违反会阻止发布。
 */
import {
  CONSTRAINT_KINDS,
  INDEX_KINDS,
  ancestors,
  canonical,
  effectiveProps,
  propName,
  typeMap,
  validate,
  type Constraint,
  type Index,
  type ObjectType,
  type Property,
  type Schema,
  type Target,
} from './schema'

export type Level = 'error' | 'warning' | 'info'
export type Cat = '结构' | '数据' | '影响' | '业务' | '建议'
export type Fix = { label: string; run: (s: Schema) => Schema }
export type Issue = { id: string; level: Level; cat: Cat; title: string; detail?: string; target: Target; examples?: string[]; fixes?: Fix[] }

export type DataObj = { id: string; type: string; name: string; props: Record<string, unknown>; match?: Record<string, number | null> }
export type DataLink = { type: string; s: number; t: number }
export type DataView = { objects: DataObj[]; links: DataLink[]; undeclared: { type: string; field: string; count: number }[] }

export type PropFacts = {
  owner: string
  filled: number
  total: number
  distinct: number
  top: [string, number][]
  num?: { plain: number; units: [string, number][]; bad: number; multi: number; min: number | null; max: number | null; badExamples: string[] }
  dataKey: string | null
}
export type ConsFacts = { checked: number; violations: number; examples: string[] }
export type Facts = {
  total: Map<string, number>
  own: Map<string, number>
  prop: Map<string, PropFacts>
  cons: Map<string, ConsFacts>
  links: Map<string, number>
}

const SPLIT = new Set(['数值', '布尔', '枚举', '日期', '列表'])
const NUM_LEAD = /^\s*([-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(.*?)\s*$/
const BOOL = new Set(['是', '否', 'true', 'false', 'True', 'False', '1', '0'])
const DATE = /^\d{4}-\d{2}-\d{2}(?:[ T].*)?$/
const PRICE = /价|成本|费率|费用/
const KEEP_PRICE = new Set(['QuoteRange', 'BomTemplate'])
const EX = 5

export const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0)
export const textOf = (v: unknown): string => (Array.isArray(v) ? v.map(textOf).join('；') : v && typeof v === 'object' ? JSON.stringify(v) : v == null ? '' : String(v))
export function itemsOf(v: unknown, ptype: string): string[] {
  if (Array.isArray(v)) return v.filter(x => !isEmpty(x)).map(textOf)
  if (SPLIT.has(ptype) && typeof v === 'string' && v.includes('；')) return v.split('；').map(x => x.trim()).filter(Boolean)
  return [textOf(v)]
}
export function leadNumber(v: string): [number | null, string] {
  const m = NUM_LEAD.exec(v)
  return m ? [Number(m[1].replace(/,/g, '')), m[2]] : [null, '']
}
const fullRegex = (p: string) => {
  try {
    return new RegExp(`^(?:${p})$`, 'u')
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------- 结构里的属性 → 数据里的字段
/** 草稿属性在数据里的字段名：数据按已发布结构的属性名存值，所以按属性标识找已发布结构里同一属性的名称；新属性按来源字段找。 */
export function dataKeys(draft: Schema, base: Schema, data: DataView) {
  const btm = typeMap(base)
  const und = new Set(data.undeclared.map(u => `${u.type}/${u.field}`))
  return (owner: string, p: Property): string | null => {
    const bt = btm.get(owner)
    const bp = bt?.properties.find(x => x.id === p.id)
    if (bp) return bp.name
    if (p.source && und.has(`${owner}/${p.source}`)) return null // 数据里有这个字段，但构建时没输出，这里拿不到值
    return null
  }
}

export function descendantsOf(s: Schema) {
  const tm = typeMap(s)
  const out = new Map<string, Set<string>>()
  for (const t of s.objectTypes) for (const k of [t.key, ...ancestors(s, t.key, tm)]) (out.get(k) ?? out.set(k, new Set()).get(k)!).add(t.key)
  return out
}

// ---------------------------------------------------------------------------- 数据事实
export function computeFacts(s: Schema, base: Schema, data: DataView): Facts {
  const tm = typeMap(s)
  const desc = descendantsOf(s)
  const byType = new Map<string, DataObj[]>()
  for (const o of data.objects) (byType.get(o.type) ?? byType.set(o.type, []).get(o.type)!).push(o)
  const objsOf = (k: string) => [...(desc.get(k) ?? [k])].sort().flatMap(t => byType.get(t) ?? [])
  const keyOf = dataKeys(s, base, data)
  const f: Facts = { total: new Map(), own: new Map(), prop: new Map(), cons: new Map(), links: new Map() }
  for (const t of s.objectTypes) {
    f.own.set(t.key, byType.get(t.key)?.length ?? 0)
    f.total.set(t.key, objsOf(t.key).length)
  }
  for (const t of s.objectTypes) {
    const objs = objsOf(t.key)
    for (const p of t.properties) {
      const dk = keyOf(t.key, p)
      const counts = new Map<string, number>()
      let filled = 0
      const num = p.type === '数值' ? { plain: 0, units: new Map<string, number>(), bad: 0, multi: 0, min: null as number | null, max: null as number | null, badExamples: [] as string[] } : null
      if (dk)
        for (const o of objs) {
          const v = o.props[dk]
          if (isEmpty(v)) continue
          filled++
          const tv = textOf(v)
          counts.set(tv, (counts.get(tv) ?? 0) + 1)
          if (num) {
            const vs = itemsOf(v, p.type)
            if (typeof v === 'string' && vs.length > 1) num.multi++
            for (const x of vs) {
              const [n, unit] = leadNumber(x)
              if (n === null) {
                num.bad++
                if (num.badExamples.length < EX) num.badExamples.push(`${o.name}：${x}`)
                break
              }
              if (unit) num.units.set(unit, (num.units.get(unit) ?? 0) + 1)
              else num.plain++
              num.min = num.min === null ? n : Math.min(num.min, n)
              num.max = num.max === null ? n : Math.max(num.max, n)
            }
          }
        }
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 12)
      f.prop.set(`${t.key}/${p.id}`, {
        owner: t.key,
        filled,
        total: objs.length,
        distinct: counts.size,
        top,
        dataKey: dk,
        num: num ? { ...num, units: [...num.units.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) } : undefined,
      })
    }
  }
  for (const c of s.constraints) {
    if (!tm.has(c.type)) continue
    const eff = new Map(effectiveProps(s, c.type, tm).map(([o, p]) => [p.id, [o, p] as const]))
    const defs = c.properties.map(pid => eff.get(pid)).filter(Boolean) as (readonly [string, Property])[]
    if (defs.length !== c.properties.length) continue
    const keys = defs.map(([o, p]) => keyOf(o, p))
    const objs = objsOf(c.type)
    let bad = 0
    const ex: string[] = []
    if (keys.some(k => !k)) {
      f.cons.set(c.id, { checked: objs.length, violations: c.kind === 'required' ? objs.length : 0, examples: c.kind === 'required' ? objs.slice(0, EX).map(o => o.name) : [] })
      continue
    }
    if (c.kind === 'required') {
      for (const o of objs)
        if (isEmpty(o.props[keys[0]!])) {
          bad++
          if (ex.length < EX) ex.push(o.name)
        }
    } else if (c.kind === 'unique') {
      const groups = new Map<string, DataObj[]>()
      for (const o of objs) {
        const vals = keys.map(k => o.props[k!])
        if (vals.some(isEmpty)) continue
        const key = vals.map(v => canonical(v)).join('\u0001')
        ;(groups.get(key) ?? groups.set(key, []).get(key)!).push(o)
      }
      for (const [k, os] of [...groups.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)))
        if (os.length > 1) {
          bad += os.length
          if (ex.length < EX) ex.push(`「${k.split('\u0001').map(x => textOf(JSON.parse(x))).join(' / ')}」${os.length} 个：${os.slice(0, 3).map(o => o.name).join('、')}`)
        }
    } else {
      const allowed = new Set(c.values.map(String))
      const lo = c.min === '' ? null : Number(c.min),
        hi = c.max === '' ? null : Number(c.max)
      const re = c.kind === 'pattern' ? fullRegex(c.pattern) : null
      const ptype = defs[0][1].type
      for (const o of objs) {
        const v = o.props[keys[0]!]
        if (isEmpty(v)) continue
        let wrong: string | null = null
        for (const x of itemsOf(v, ptype)) {
          if (c.kind === 'enum' && !allowed.has(x)) wrong = x
          else if (c.kind === 'range') {
            const [n] = leadNumber(x)
            if (n !== null && ((lo !== null && n < lo) || (hi !== null && n > hi))) wrong = x
          } else if (c.kind === 'pattern' && re && !re.test(x)) wrong = x
          if (wrong !== null) break
        }
        if (wrong !== null) {
          bad++
          if (ex.length < EX) ex.push(`${o.name}：${wrong}`)
        }
      }
    }
    f.cons.set(c.id, { checked: objs.length, violations: bad, examples: ex })
  }
  for (const l of data.links) f.links.set(l.type, (f.links.get(l.type) ?? 0) + 1)
  return f
}

// ---------------------------------------------------------------------------- 检查
const T = (key: string): Target => ({ kind: 'type', key })
const P = (key: string, id: string): Target => ({ kind: 'prop', key, id })

function mutate(s: Schema, f: (d: Schema) => void): Schema {
  const d = JSON.parse(JSON.stringify(s)) as Schema
  f(d)
  return d
}
const setProp = (type: string, id: string, patch: Partial<Property>) => (s: Schema) =>
  mutate(s, d => {
    const p = d.objectTypes.find(t => t.key === type)?.properties.find(x => x.id === id)
    if (p) Object.assign(p, patch)
  })

let seq = 0
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36).slice(-5)}${(seq++ % 1296).toString(36).padStart(2, '0')}${Math.random().toString(36).slice(2, 5)}`

export type Analysis = { issues: Issue[]; facts: Facts; blocking: number }

export function analyze(draft: Schema, base: Schema, data: DataView, baseFacts: Facts): Analysis {
  const issues: Issue[] = []
  const push = (i: Issue) => issues.push(i)
  const tm = typeMap(draft)
  const btm = typeMap(base)
  const facts = computeFacts(draft, base, data)
  const zh = (k: string) => tm.get(k)?.zh || btm.get(k)?.zh || k
  const eff = new Map(draft.objectTypes.map(t => [t.key, effectiveProps(draft, t.key, tm)]))

  // 结构错误（发布时仓库会用同样的规则再查一遍）
  for (const e of validate(draft)) push({ id: `${e.code}:${canonical(e.target)}:${e.msg}`, level: 'error', cat: '结构', title: e.msg, target: e.target })

  // ------------------------------------------------------------ 结构建议
  const byZh = new Map<string, ObjectType[]>()
  for (const t of draft.objectTypes) if (t.zh) (byZh.get(t.zh) ?? byZh.set(t.zh, []).get(t.zh)!).push(t)
  for (const [name, ts] of byZh)
    if (ts.length > 1)
      push({ id: `W-ZH-DUP:${name}`, level: 'warning', cat: '结构', title: `${ts.length} 个对象类型都叫「${name}」`, detail: '中文名相同，人和 AI 都分不清，建议改成不同的名称。', target: T(ts[1].key), examples: ts.map(t => t.key) })
  const linkZh = new Map<string, string[]>()
  for (const l of draft.linkTypes) if (l.zh) (linkZh.get(l.zh) ?? linkZh.set(l.zh, []).get(l.zh)!).push(l.key)
  for (const [name, ks] of linkZh)
    if (ks.length > 1)
      push({ id: `I-LINK-ZH-DUP:${name}`, level: 'info', cat: '建议', title: `${ks.length} 种链接类型都叫「${name}」`, detail: '如果含义不同，建议改成能区分的名称。', target: { kind: 'link', key: ks[1] }, examples: ks })

  for (const t of draft.objectTypes) {
    if (!t.desc.trim()) push({ id: `I-DESC:${t.key}`, level: 'info', cat: '建议', title: `「${t.zh}」没有说明`, detail: 'AI 调用本体时靠说明理解这个类型，建议补一句它是什么、数据从哪来。', target: T(t.key) })
    const noDesc = t.properties.filter(p => !p.desc.trim())
    if (noDesc.length)
      push({
        id: `I-PROP-DESC:${t.key}`,
        level: 'info',
        cat: '建议',
        title: `「${t.zh}」有 ${noDesc.length} 个属性没有说明`,
        detail: '属性说明会写进给 AI 用的数据集（agent/schema.json），建议补上含义、单位或取值来源。',
        target: P(t.key, noDesc[0].id),
        examples: noDesc.slice(0, 8).map(p => p.name),
      })
    if (!t.abstract && ![t.key, ...ancestors(draft, t.key, tm)].some(k => tm.get(k)?.titleProperty))
      push({ id: `I-TITLE:${t.key}`, level: 'info', cat: '建议', title: `「${t.zh}」没有设标题属性`, detail: '标题属性用作对象的显示名称，也是 AI 识别对象时最先看的字段。', target: T(t.key) })
    const anc = [t.key, ...ancestors(draft, t.key, tm)]
    if (t.visibility === 'public' && anc.slice(1).some(k => tm.get(k)?.visibility === 'private'))
      push({ id: `I-PRIVATE-PARENT:${t.key}`, level: 'info', cat: '结构', title: `「${t.zh}」设为公开，但父类型不公开`, detail: '父类型不公开时子类型也不会导出到公开演示。', target: T(t.key) })
    if (!KEEP_PRICE.has(t.key) && t.visibility === 'public')
      for (const p of t.properties)
        if (p.visibility === 'public' && PRICE.test(p.name))
          push({
            id: `W-PRICE-PUBLIC:${t.key}/${p.id}`,
            level: 'warning',
            cat: '业务',
            title: `「${t.zh} › ${p.name}」名称像价格、费用，却设为公开`,
            detail: '公开演示会导出这个属性的值。单个产品的价格、费用一般不公开（报价区间、清单模板的合计除外）。',
            target: P(t.key, p.id),
            fixes: [{ label: '设为不公开', run: setProp(t.key, p.id, { visibility: 'private' }) }],
          })
  }
  for (const l of draft.linkTypes)
    if (!l.desc.trim()) push({ id: `I-DESC:link:${l.key}`, level: 'info', cat: '建议', title: `链接类型「${l.zh}」没有依据说明`, detail: '写明这条链接是按什么建立的（如「HICS 清单行的产品唯一码」），便于核对和让 AI 理解。', target: { kind: 'link', key: l.key } })
  for (const a of draft.actionTypes)
    if (!a.desc.trim()) push({ id: `I-DESC:action:${a.key}`, level: 'info', cat: '建议', title: `动作「${a.zh}」没有说明`, detail: '动作说明会成为 AI 函数调用定义（agent/tools.json）的描述。', target: { kind: 'action', key: a.key } })

  // 孤立类型：没有任何链接类型连到它（含父类型）
  const linked = new Set(draft.linkTypes.flatMap(l => [...l.from, ...l.to]))
  for (const t of draft.objectTypes)
    if (!t.abstract && ![t.key, ...ancestors(draft, t.key, tm)].some(k => linked.has(k)))
      push({ id: `I-ORPHAN:${t.key}`, level: 'info', cat: '结构', title: `「${t.zh}」没有任何链接类型连到它`, detail: '孤立的类型在图谱里找不到上下文，建议用链接类型把它和相关类型连起来。', target: T(t.key) })

  // 「下层」关系成环（不同类型之间）
  const contain = new Map<string, Set<string>>()
  const via = new Map<string, string[]>()
  for (const l of draft.linkTypes)
    if (l.containment)
      for (const a of l.from)
        for (const b of l.to)
          if (a !== b) {
            ;(contain.get(a) ?? contain.set(a, new Set()).get(a)!).add(b)
            ;(via.get(`${a}>${b}`) ?? via.set(`${a}>${b}`, []).get(`${a}>${b}`)!).push(l.zh)
          }
  const seenCycle = new Set<string>()
  for (const start of contain.keys()) {
    const stack: [string, string[]][] = [[start, [start]]]
    while (stack.length) {
      const [n, path] = stack.pop()!
      for (const m of contain.get(n) ?? []) {
        if (m === start && path.length > 1) {
          const key = [...path].sort().join('>')
          if (!seenCycle.has(key)) {
            seenCycle.add(key)
            const hops = [...path, start].slice(1).map((b, i) => `${zh(path[i])} →（${[...new Set(via.get(`${path[i]}>${b}`) ?? [])].join('/')}）→ ${zh(b)}`)
            const single = new Set(hops.map(h => h.split('（')[1]?.split('）')[0])).size === 1
            push({
              id: `W-CONTAIN-CYCLE:${key}`,
              level: 'warning',
              cat: '结构',
              title: `「下层」关系可以绕成环：${path.map(zh).join(' → ')} → ${zh(start)}`,
              detail: single
                ? `同一种链接类型的起点和终点都包含这几个类型，结构上允许它们互相包含（${hops.join('；')}）。实际数据可能没有这样连，但结构没说清楚：建议按类型拆成几种链接类型。`
                : `${hops.join('；')}。双击展开会一直往下走，也说不清谁包含谁：把其中一种链接类型的「下层关系」关掉。`,
              target: T(start),
            })
          }
        } else if (!path.includes(m) && path.length < 6) stack.push([m, [...path, m]])
      }
    }
  }

  // 约束重复、种类与属性类型不符
  const consKey = (c: Constraint) => canonical([c.type, c.kind, c.properties, c.values, c.min, c.max, c.pattern])
  const seenCons = new Map<string, Constraint>()
  for (const c of draft.constraints) {
    const k = consKey(c)
    const first = seenCons.get(k)
    if (first)
      push({
        id: `W-CON-DUP:${c.id}`,
        level: 'warning',
        cat: '结构',
        title: `「${zh(c.type)}」有重复的${CONSTRAINT_KINDS[c.kind] ?? c.kind}约束（${c.properties.map(p => propName(draft, c.type, p)).join('、')}）`,
        target: { kind: 'constraint', id: c.id, type: c.type },
        fixes: [{ label: '删除重复的这条', run: s => mutate(s, d => (d.constraints = d.constraints.filter(x => x.id !== c.id))) }],
      })
    else seenCons.set(k, c)
    if (c.kind === 'enum') {
      const p = eff.get(c.type)?.find(([, x]) => x.id === c.properties[0])?.[1]
      if (p && ['数值', '布尔', '日期'].includes(p.type))
        push({ id: `I-CON-ENUM-TYPE:${c.id}`, level: 'info', cat: '建议', title: `「${zh(c.type)} › ${p.name}」是${p.type}，却用了可选值约束`, detail: '数值一般用数值范围约束；布尔、日期不需要列可选值。', target: { kind: 'constraint', id: c.id, type: c.type } })
    }
  }

  // 索引：重复、前缀覆盖、唯一约束已带索引、全文索引用在非文字属性上
  const lookupish = (x: Index) => x.kind === 'lookup' || x.kind === 'range'
  const seenIdx = new Map<string, Index>()
  for (const x of draft.indexes) {
    const k = canonical([x.type, x.kind, x.properties])
    const label = `「${zh(x.type)}」的${INDEX_KINDS[x.kind] ?? x.kind}索引 ${x.name}`
    const I = { kind: 'index', id: x.id, type: x.type } as const
    if (seenIdx.has(k))
      push({ id: `W-IDX-DUP:${x.id}`, level: 'warning', cat: '结构', title: `${label}与 ${seenIdx.get(k)!.name} 重复`, target: I, fixes: [{ label: '删除这个索引', run: s => mutate(s, d => (d.indexes = d.indexes.filter(y => y.id !== x.id))) }] })
    else seenIdx.set(k, x)
    if (lookupish(x)) {
      const longer = draft.indexes.find(y => y.id !== x.id && y.type === x.type && lookupish(y) && y.properties.length > x.properties.length && x.properties.every((p, i) => y.properties[i] === p))
      if (longer) push({ id: `I-IDX-PREFIX:${x.id}`, level: 'info', cat: '建议', title: `${label}被 ${longer.name} 覆盖`, detail: `${longer.name} 的前几个属性就是这个索引的属性，图数据库查询时可以直接用它。`, target: I })
      if (x.properties.length === 1) {
        const uq = draft.constraints.find(c => c.type === x.type && c.kind === 'unique' && c.severity === 'error' && c.properties.length === 1 && c.properties[0] === x.properties[0] && !(facts.cons.get(c.id)?.violations ?? 0))
        if (uq) push({ id: `I-IDX-UNIQUE:${x.id}`, level: 'info', cat: '建议', title: `${label}和唯一约束重复`, detail: 'Neo4j 建唯一约束时会自带同样的索引。给 AI 用的查找表照常生成。', target: I })
      }
    }
    if (x.kind === 'text' || x.kind === 'fulltext') {
      const bad = x.properties.map(pid => eff.get(x.type)?.find(([, p]) => p.id === pid)?.[1]).filter(p => p && (p.type === '数值' || p.type === '布尔'))
      if (bad.length) push({ id: `W-IDX-TEXT-TYPE:${x.id}`, level: 'warning', cat: '结构', title: `${label}用在了${bad.map(p => `${p!.name}（${p!.type}）`).join('、')}上`, detail: '文本和全文索引只对文字有效，数值请用范围索引。', target: I })
      if (x.kind === 'fulltext' && x.agent) push({ id: `I-IDX-AGENT:${x.id}`, level: 'info', cat: '建议', title: `${label}勾了「生成 AI 查找表」`, detail: '全文索引不生成查找表；AI 可以直接在对象文件里检索。', target: I })
    }
  }

  // 动作：可试算的动作改了参数
  for (const a of draft.actionTypes) {
    const b = base.actionTypes.find(x => x.key === a.key)
    if (a.runnable && b && canonical(a.parameters) !== canonical(b.parameters))
      push({ id: `W-RUNNABLE:${a.key}`, level: 'warning', cat: '业务', title: `「${a.zh}」可以在页面上试算，参数改了`, detail: '页面上的试算是按原来的参数写的，参数改动要同步改试算程序，否则两边对不上。', target: { kind: 'action', key: a.key } })
  }

  // ------------------------------------------------------------ 改动的影响（对照已发布的版本）
  for (const t of base.objectTypes) {
    if (!tm.has(t.key)) {
      const n = baseFacts.total.get(t.key) ?? 0
      if (n) push({ id: `W-RM-TYPE:${t.key}`, level: 'warning', cat: '影响', title: `删除「${t.zh}」：发布后 ${n} 个对象不再输出`, detail: '原始资料里的数据还在；重新加回这个类型并发布即可恢复。', target: { kind: 'schema' } })
      continue
    }
    const dt = tm.get(t.key)!
    for (const p of t.properties) {
      const dp = dt.properties.find(x => x.id === p.id)
      const pf = baseFacts.prop.get(`${t.key}/${p.id}`)
      if (!dp) {
        if (pf?.filled) push({ id: `W-RM-PROP:${t.key}/${p.id}`, level: 'warning', cat: '影响', title: `删除「${t.zh} › ${p.name}」：${pf.filled} 个对象的这个值不再输出`, detail: '原始资料里的值还在；数据质量报告会把它列为「数据里有、结构没声明的字段」。', target: T(t.key) })
      } else if (dp.name !== p.name)
        push({ id: `I-RENAME:${t.key}/${p.id}`, level: 'info', cat: '影响', title: `「${t.zh}」的属性「${p.name}」改名为「${dp.name}」`, detail: '数据里的字段名随之改变（主版本升级）：按原名称查询、调用的程序和 AI 提示要改用新名称。', target: P(t.key, p.id) })
    }
    if (dt.abstract && !t.abstract && (baseFacts.own.get(t.key) ?? 0) > 0)
      push({ id: `W-ABSTRACT:${t.key}`, level: 'warning', cat: '影响', title: `「${dt.zh}」改成接口后，它自己的 ${baseFacts.own.get(t.key)} 个对象不再输出`, detail: '接口没有直接实例，只有子类型的对象会输出。', target: T(t.key) })
  }
  const dlinks = new Map(draft.linkTypes.map(l => [l.key, l]))
  const objType = (i: number) => data.objects[i]?.type
  const ancOf = (k: string) => new Set([k, ...ancestors(draft, k, tm)])
  const linksByType = new Map<string, typeof data.links>()
  for (const l of data.links) (linksByType.get(l.type) ?? linksByType.set(l.type, []).get(l.type)!).push(l)
  for (const l of base.linkTypes) {
    const n = baseFacts.links.get(l.key) ?? 0
    const d = dlinks.get(l.key)
    if (!d) {
      if (n) push({ id: `W-RM-LINK:${l.key}`, level: 'warning', cat: '影响', title: `删除链接类型「${l.zh}」：发布后 ${n} 条链接不再输出`, target: { kind: 'schema' } })
      continue
    }
    if (canonical(d.from) !== canonical(l.from) || canonical(d.to) !== canonical(l.to)) {
      const from = new Set(d.from),
        to = new Set(d.to)
      const bad = (linksByType.get(l.key) ?? []).filter(e => {
        const a = objType(e.s),
          b = objType(e.t)
        if (!a || !b || !tm.has(a) || !tm.has(b)) return false
        return ![...ancOf(a)].some(x => from.has(x)) || ![...ancOf(b)].some(x => to.has(x))
      }).length
      if (bad) push({ id: `W-LINK-NARROW:${l.key}`, level: 'warning', cat: '影响', title: `「${d.zh}」改了起点或终点类型：${bad} 条现有链接不再符合，发布后不输出`, target: { kind: 'link', key: l.key } })
    }
  }
  for (const t of draft.objectTypes) {
    const bt = btm.get(t.key)
    if (!bt) {
      if (!t.source) push({ id: `I-NEW-TYPE:${t.key}`, level: 'info', cat: '影响', title: `新类型「${t.zh}」暂时没有数据来源`, detail: '发布后结构里有这个类型，但构建脚本还没有抽取它的对象，数据集里是 0 个。要有数据需要在构建脚本里接入资料。', target: T(t.key) })
      continue
    }
    for (const p of t.properties)
      if (!bt.properties.some(x => x.id === p.id)) {
        const und = data.undeclared.find(u => u.type === t.key && u.field === p.source)
        push({
          id: `I-NEW-PROP:${t.key}/${p.id}`,
          level: 'info',
          cat: '影响',
          title: und ? `新属性「${t.zh} › ${p.name}」取数据里的字段「${p.source}」（${und.count} 个对象有值）` : `新属性「${t.zh} › ${p.name}」暂时没有数据来源`,
          detail: und ? '发布后构建时按这个字段输出值。' : '发布后结构里有这个属性，值为空；要有值需要在构建脚本里接入资料。',
          target: P(t.key, p.id),
        })
      }
  }

  // ------------------------------------------------------------ 约束与现有数据
  for (const c of draft.constraints) {
    const cf = facts.cons.get(c.id)
    if (!cf || !cf.violations) continue
    const was = base.constraints.find(x => x.id === c.id)
    const baseViol = was?.severity === 'error' ? (baseFacts.cons.get(c.id)?.violations ?? 0) : 0
    const blocking = c.severity === 'error' && cf.violations > baseViol
    const names = c.properties.map(p => propName(draft, c.type, p)).join('、')
    push({
      id: `D-CON:${c.id}`,
      level: blocking ? 'error' : 'warning',
      cat: '数据',
      title: `${zh(c.type)} › ${names}（${CONSTRAINT_KINDS[c.kind]}）：现有数据 ${cf.violations} / ${cf.checked} 个对象不满足`,
      detail: blocking
        ? '这是错误级约束：发布时仓库按新结构重建，出现新的违反会拒绝发布。可以改为警告级，或先修正数据。'
        : c.severity === 'error'
          ? '错误级约束，这些违反在已发布的版本里就有，不阻止发布。'
          : '警告级约束：违反会写进数据质量报告，不阻止发布。',
      target: { kind: 'constraint', id: c.id, type: c.type },
      examples: cf.examples,
      fixes: c.severity === 'error' ? [{ label: '改为警告级', run: s => mutate(s, d => Object.assign(d.constraints.find(x => x.id === c.id)!, { severity: 'warning' })) }] : undefined,
    })
  }

  // ------------------------------------------------------------ 属性取值与声明的类型
  const unitHints: [string, string, string, string][] = []
  for (const t of draft.objectTypes) {
    const emptyProps: string[] = []
    for (const p of t.properties) {
      const pf = facts.prop.get(`${t.key}/${p.id}`)
      if (!pf) continue
      if (pf.dataKey && pf.total && !pf.filled) emptyProps.push(p.name)
      if (!pf.filled) continue
      const label = `${t.zh} › ${p.name}`
      if (p.type === '数值' && pf.num) {
        const n = pf.num
        if (n.bad)
          push({ id: `D-TYPE:${t.key}/${p.id}`, level: 'warning', cat: '数据', title: `「${label}」声明为数值，有 ${n.bad} 个值不是数字`, target: P(t.key, p.id), examples: n.badExamples, fixes: [{ label: '改为字符串类型', run: setProp(t.key, p.id, { type: '字符串' }) }] })
        const unitTotal = n.units.reduce((a, [, c]) => a + c, 0)
        const norm = new Set(n.units.map(([u]) => u.toLowerCase()))
        if (unitTotal && n.plain >= 4 * unitTotal)
          push({ id: `D-UNIT-ODD:${t.key}/${p.id}`, level: 'warning', cat: '数据', title: `「${label}」个别值带单位，疑似录错`, detail: `${n.plain} 个值是纯数字，${unitTotal} 个带单位：${n.units.map(([u, c]) => `${u}（${c}）`).join('、')}。`, target: P(t.key, p.id) })
        else if (norm.size > 1)
          push({ id: `D-UNIT-MIX:${t.key}/${p.id}`, level: 'warning', cat: '数据', title: `「${label}」的单位不统一`, detail: `${n.units.map(([u, c]) => `${u}（${c}）`).join('、')}${n.plain ? `，另有 ${n.plain} 个纯数字` : ''}。统一单位后才能直接比较大小。`, target: P(t.key, p.id) })
        else if (norm.size === 1 && !p.unit && n.units.length) unitHints.push([t.key, p.id, label, n.units[0][0]])
        if (n.multi) push({ id: `I-MULTI:${t.key}/${p.id}`, level: 'info', cat: '数据', title: `「${label}」有 ${n.multi} 个对象有多个值（「；」连接）`, detail: '多条平台记录合并后值不一致，比较时要逐个看。', target: P(t.key, p.id) })
      }
      if (p.type === '布尔' || p.type === '日期') {
        const ok = p.type === '布尔' ? (x: string) => BOOL.has(x) : (x: string) => DATE.test(x)
        const bad = pf.top.filter(([v]) => itemsOf(v, p.type).some(x => !ok(x)))
        if (bad.length) push({ id: `D-TYPE:${t.key}/${p.id}`, level: 'warning', cat: '数据', title: `「${label}」声明为${p.type}，有值对不上`, target: P(t.key, p.id), examples: bad.slice(0, EX).map(([v]) => v), fixes: [{ label: '改为字符串类型', run: setProp(t.key, p.id, { type: '字符串' }) }] })
      }
      if (p.type === '字符串' && pf.distinct >= 3 && pf.distinct === pf.top.length && pf.top.every(([v]) => DATE.test(v)))
        push({ id: `I-DATE:${t.key}/${p.id}`, level: 'info', cat: '建议', title: `「${label}」的值都是日期`, target: P(t.key, p.id), fixes: [{ label: '改为日期类型', run: setProp(t.key, p.id, { type: '日期' }) }] })
      if (p.type === '枚举' && pf.distinct <= 20 && pf.distinct === pf.top.length && !draft.constraints.some(c => c.kind === 'enum' && c.properties[0] === p.id && [t.key, ...ancestors(draft, t.key, tm)].includes(c.type))) {
        const vals = [...new Set(pf.top.flatMap(([v]) => itemsOf(v, p.type)))].sort()
        push({
          id: `I-ENUM:${t.key}/${p.id}`,
          level: 'info',
          cat: '建议',
          title: `「${label}」是枚举，但没有列出可选值`,
          detail: `现有数据里的取值：${vals.join('、')}。列出可选值后，新数据里写错的值会在质量报告里被发现。`,
          target: P(t.key, p.id),
          fixes: [
            {
              label: '按现有取值加约束',
              run: s =>
                mutate(s, d => {
                  d.constraints.push({ id: newId('C'), type: t.key, kind: 'enum', properties: [p.id], values: vals, min: '', max: '', pattern: '', severity: 'warning', desc: '按现有数据的取值', origin: '结构编辑器建议' })
                }),
            },
          ],
        })
      }
    }
    if (emptyProps.length && (facts.total.get(t.key) ?? 0) > 0)
      push({ id: `I-EMPTY-PROPS:${t.key}`, level: 'info', cat: '数据', title: `「${t.zh}」有 ${emptyProps.length} 个属性在现有数据里一个值也没有`, detail: '可能是资料里没有这项，或者这个类型的对象都来自别的资料。', target: T(t.key), examples: emptyProps.slice(0, 8) })
    if (!t.abstract && btm.has(t.key) && !(facts.total.get(t.key) ?? 0))
      push({ id: `I-NO-DATA:${t.key}`, level: 'info', cat: '数据', title: `「${t.zh}」现在没有对象`, target: T(t.key) })
  }

  if (unitHints.length)
    push({
      id: 'I-UNIT',
      level: 'info',
      cat: '建议',
      title: `${unitHints.length} 个数值属性的值都带同一个单位，属性上没写单位`,
      detail: '把单位写进属性定义，AI 和程序就知道该怎么换算；数据里的值保持原文不变。',
      target: P(unitHints[0][0], unitHints[0][1]),
      examples: unitHints.slice(0, 8).map(([, , l, u]) => `${l}：${u}`),
      fixes: [
        {
          label: `把单位写进这 ${unitHints.length} 个属性`,
          run: s =>
            mutate(s, d => {
              for (const [k, id, , u] of unitHints) {
                const p = d.objectTypes.find(t => t.key === k)?.properties.find(x => x.id === id)
                if (p && !p.unit) p.unit = u
              }
            }),
        },
      ],
    })

  // 数据里有、结构没声明的字段
  for (const u of data.undeclared) {
    const t = tm.get(u.type)
    if (!t || effectiveProps(draft, u.type, tm).some(([, p]) => p.source === u.field || p.name === u.field)) continue
    push({
      id: `D-UNDECLARED:${u.type}/${u.field}`,
      level: 'warning',
      cat: '数据',
      title: `数据里有「${t.zh} › ${u.field}」（${u.count} 个对象），结构里没有声明`,
      detail: '构建时只输出结构里声明的属性，这个字段现在没有进数据集。',
      target: T(u.type),
      fixes: [
        {
          label: '加入结构',
          run: s =>
            mutate(s, d => {
              const tt = d.objectTypes.find(x => x.key === u.type)
              if (tt && !tt.properties.some(p => p.id === u.field)) tt.properties.push({ id: u.field, name: u.field, type: '字符串', unit: '', desc: '', visibility: 'public', source: u.field })
            }),
        },
      ],
    })
  }

  // ------------------------------------------------------------ 链接基数、多个上层
  const typeOk = (k: string | undefined) => !!k && tm.has(k)
  for (const l of draft.linkTypes) {
    const es = (linksByType.get(l.key) ?? []).filter(e => typeOk(objType(e.s)) && typeOk(objType(e.t)))
    const outDeg = new Map<number, number>(),
      inDeg = new Map<number, number>()
    for (const e of es) {
      outDeg.set(e.s, (outDeg.get(e.s) ?? 0) + 1)
      inDeg.set(e.t, (inDeg.get(e.t) ?? 0) + 1)
    }
    const multiOut = [...outDeg].filter(([, n]) => n > 1),
      multiIn = [...inDeg].filter(([, n]) => n > 1)
    const needOut = l.cardinality === '多对一' || l.cardinality === '一对一'
    const needIn = l.cardinality === '一对多' || l.cardinality === '一对一'
    const badOut = needOut ? multiOut : [],
      badIn = needIn ? multiIn : []
    if (badOut.length || badIn.length) {
      const fit = multiOut.length && multiIn.length ? '多对多' : multiOut.length ? '一对多' : '多对一'
      const ex = [...badOut, ...badIn].slice(0, EX).map(([i, n]) => `${data.objects[i]?.name}（${n} 条）`)
      push({
        id: `D-CARD:${l.key}`,
        level: 'warning',
        cat: '数据',
        title: `「${l.zh}」声明为${l.cardinality}，现有数据里${badOut.length ? `有 ${badOut.length} 个起点连了多个终点` : ''}${badOut.length && badIn.length ? '、' : ''}${badIn.length ? `有 ${badIn.length} 个终点被多个起点连着` : ''}`,
        detail: `按现有数据，至少应是「${fit}」。也可能是数据里有重复，需要人工确认。`,
        target: { kind: 'link', key: l.key },
        examples: ex,
        fixes: [{ label: `基数改为${fit}`, run: s => mutate(s, d => Object.assign(d.linkTypes.find(x => x.key === l.key)!, { cardinality: fit })) }],
      })
    }
  }
  const parents = new Map<number, Set<number>>()
  for (const l of draft.linkTypes) if (l.containment) for (const e of linksByType.get(l.key) ?? []) (parents.get(e.t) ?? parents.set(e.t, new Set()).get(e.t)!).add(e.s)
  const multiParent = [...parents].filter(([, s]) => s.size > 1)
  if (multiParent.length)
    push({
      id: 'I-MULTI-PARENT',
      level: 'info',
      cat: '数据',
      title: `${multiParent.length} 个对象有多个上层`,
      detail: '「下层」链接的终点被多个对象包含：双击展开时会在不同的上层下出现。一般是同一份清单对应了多个柜体，属正常情况；不是的话要查数据。',
      target: { kind: 'schema' },
      examples: multiParent.slice(0, EX).map(([i]) => data.objects[i]?.name ?? ''),
    })

  // ------------------------------------------------------------ 业务逻辑
  businessChecks(draft, base, data, push, zh)

  const order: Record<Level, number> = { error: 0, warning: 1, info: 2 }
  issues.sort((a, b) => order[a.level] - order[b.level])
  return { issues, facts, blocking: issues.filter(i => i.level === 'error').length }
}

/** 智控选型的业务规则：报价区间上下限、柜体匹配规则的遮蔽、清单行和规则明细对不上产品。属性按标识（首版时的名称）找，改了名也能对上。 */
function businessChecks(draft: Schema, base: Schema, data: DataView, push: (i: Issue) => void, zh: (k: string) => string) {
  const tm = typeMap(draft)
  const keyOf = dataKeys(draft, base, data)
  const field = (type: string, id: string) => {
    const hit = effectiveProps(draft, type, tm).find(([, p]) => p.id === id)
    return hit ? keyOf(hit[0], hit[1]) : null
  }
  const objs = (type: string) => data.objects.filter(o => o.type === type)
  const linked = (type: string) => {
    const s = new Set<number>()
    for (const l of data.links) if (l.type === type) s.add(l.s)
    return s
  }

  if (tm.has('QuoteRange')) {
    const lo = field('QuoteRange', '下限（元）'),
      hi = field('QuoteRange', '上限（元）'),
      n = field('QuoteRange', '样本数')
    if (lo && hi) {
      const bad = objs('QuoteRange').filter(o => {
        const a = leadNumber(textOf(o.props[lo]))[0],
          b = leadNumber(textOf(o.props[hi]))[0]
        return a !== null && b !== null && a > b
      })
      if (bad.length) push({ id: 'B-QUOTE-MINMAX', level: 'warning', cat: '业务', title: `${bad.length} 个报价区间的下限大于上限`, target: { kind: 'type', key: 'QuoteRange' }, examples: bad.slice(0, EX).map(o => o.name) })
    }
    if (n) {
      const few = objs('QuoteRange').filter(o => {
        const v = leadNumber(textOf(o.props[n]))[0]
        return v !== null && v < 3
      })
      if (few.length)
        push({
          id: 'B-QUOTE-FEW',
          level: 'info',
          cat: '业务',
          title: `${few.length} 个报价区间的样本少于 3 个`,
          detail: '只有一两个产品价格算出的区间不宜直接当报价参考。',
          target: { kind: 'type', key: 'QuoteRange' },
          examples: few.slice(0, EX).map(o => o.name),
        })
    }
  }

  // 柜体匹配规则：同一规则集里，前面一条明细的条件把后面一条完全包住，后面那条永远轮不到
  if (tm.has('Rule') && tm.has('RuleSet')) {
    const condKey = field('Rule', '条件'),
      sortKey = field('Rule', '排序')
    const idx = new Map(data.objects.map((o, i) => [o, i]))
    const members = new Map<number, number[]>()
    for (const l of data.links) if (l.type === 'HAS_RULE') (members.get(l.s) ?? members.set(l.s, []).get(l.s)!).push(l.t)
    type C = { logic: string; lhs: string; opMin: string; min: number | null; opMax: string; max: number | null }
    const box = (conds: C[]) => {
      if (conds.some(c => (c.logic || '').toUpperCase() === 'OR')) return null
      const m = new Map<string, [number, number]>()
      for (const c of conds) {
        const [a, b] = m.get(c.lhs) ?? [-Infinity, Infinity]
        const lo = c.min !== null && c.opMin ? (c.opMin.includes('=') ? c.min : c.min + 1e-9) : -Infinity
        const hi = c.max !== null && c.opMax ? (c.opMax.includes('=') ? c.max : c.max - 1e-9) : Infinity
        m.set(c.lhs, [Math.max(a, lo), Math.min(b, hi)])
      }
      return m
    }
    let checked = 0
    const shadowed: string[] = []
    if (condKey && sortKey)
      for (const [rs, kids] of members) {
        const rules = kids
          .map(i => data.objects[i])
          .filter(o => o && Array.isArray(o.props[condKey]))
          .sort((a, b) => Number(a.props[sortKey]) - Number(b.props[sortKey]))
        checked += rules.length
        for (let j = 1; j < rules.length; j++) {
          const bj = box(rules[j].props[condKey] as C[])
          if (!bj) continue
          for (let i = 0; i < j; i++) {
            if (canonical(rules[i].match ?? {}) !== canonical(rules[j].match ?? {})) continue
            const bi = box(rules[i].props[condKey] as C[])
            if (!bi) continue
            const covers = [...bi].every(([lhs, [a, b]]) => {
              const r = bj.get(lhs)
              return r ? r[0] >= a && r[1] <= b : a === -Infinity && b === Infinity
            })
            if (covers) {
              shadowed.push(`${data.objects[rs]?.name ?? ''}：第 ${rules[j].props[sortKey]} 条（${rules[j].name}）被第 ${rules[i].props[sortKey]} 条（${rules[i].name}）包住`)
              break
            }
          }
        }
      }
    void idx
    if (shadowed.length)
      push({
        id: 'B-RULE-SHADOW',
        level: 'warning',
        cat: '业务',
        title: `${shadowed.length} 条柜体匹配规则明细永远轮不到`,
        detail: `按排序逐条判断时，前面一条的条件把它完全包住（共检查 ${checked} 条明细）。要么调整排序，要么收窄前面那条的条件。`,
        target: { kind: 'type', key: 'Rule' },
        examples: shadowed.slice(0, EX),
      })
    const model = field('Rule', '关联产品型号')
    if (model) {
      const sel = linked('SELECTS')
      const miss = data.objects.map((o, i) => [o, i] as const).filter(([o, i]) => o.type === 'Rule' && !isEmpty(o.props[model]) && !sel.has(i))
      if (miss.length)
        push({ id: 'B-RULE-NO-PRODUCT', level: 'warning', cat: '业务', title: `${miss.length} 条匹配规则明细的柜体型号在产品里找不到`, detail: '规则选出的柜体没有对应的产品，套用清单和计价时会缺这一项。', target: { kind: 'type', key: 'Rule' }, examples: miss.slice(0, EX).map(([o]) => `${o.name}：${textOf(o.props[model])}`) })
    }
  }
  if (tm.has('BomLine')) {
    const model = field('BomLine', '产品型号')
    if (model) {
      const ref = linked('REFERS_TO')
      const miss = data.objects.map((o, i) => [o, i] as const).filter(([o, i]) => o.type === 'BomLine' && !isEmpty(o.props[model]) && !ref.has(i))
      if (miss.length)
        push({
          id: 'B-BOM-NO-PRODUCT',
          level: 'info',
          cat: '业务',
          title: `${miss.length} 行清单行写了型号，但没有对应到产品`,
          detail: '多数是「根据功率计算」这类需计算的行，或平台里没有这个型号；固定部分计价不含这些行。',
          target: { kind: 'type', key: 'BomLine' },
          examples: miss.slice(0, EX).map(([o]) => `${o.name}：${textOf(o.props[model])}`),
        })
    }
  }
  void zh
}
