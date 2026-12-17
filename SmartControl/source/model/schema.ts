/**
 * 本体结构（schema）的公共函数：规范化与哈希、公开投影、差异（变更操作）、应用、版本号、结构检查、变更说明。
 *
 * 与 aidc-agile 仓库 data/scripts/schema_lib.py 是同一套规则：编辑器在这里算出发布包的基线哈希、变更操作和结果哈希，
 * 仓库的 schema_release.py 用 Python 版重算一遍，对不上就拒绝发布。改规则时两边要一起改。
 * 本文件不引用其他模块，可以直接用 Node 运行做比对测试。
 */

export const FORMAT = 'aidc-ontology-schema/1'
export const RELEASE_FORMAT = 'aidc-ontology-schema-release/1'
export const PROP_TYPES = ['字符串', '数值', '布尔', '枚举', '列表', '日期'] as const
export const CARDINALITIES = ['一对一', '一对多', '多对一', '多对多'] as const
export const CONSTRAINT_KINDS: Record<string, string> = { unique: '唯一', required: '必填', enum: '取值范围（枚举）', range: '数值范围', pattern: '格式（正则）' }
export const CONSTRAINT_SHORT: Record<string, string> = { unique: '唯一', required: '必填', enum: '可选值', range: '范围', pattern: '格式' }
export const INDEX_KINDS: Record<string, string> = { lookup: '精确查找', range: '范围查询', text: '文本包含', fulltext: '全文检索' }
export const BUMPS = ['patch', 'minor', 'major'] as const
export const BUMP_ZH: Record<string, string> = { major: '主版本', minor: '次版本', patch: '修订版本' }

export type Visibility = 'public' | 'private'
export type Property = { id: string; name: string; type: string; unit: string; desc: string; visibility: Visibility; source: string }
export type ObjectType = {
  key: string
  zh: string
  domain: string
  desc: string
  parent: string
  abstract: boolean
  titleProperty: string
  visibility: Visibility
  source: string
  hics: { typeId: number; signId: string; basic: string } | null
  properties: Property[]
}
export type LinkType = { key: string; zh: string; from: string[]; to: string[]; cardinality: string; containment: boolean; desc: string; visibility: Visibility; source: string }
export type Param = { name: string; type: string; required: boolean; desc: string }
export type ActionType = {
  key: string
  zh: string
  desc: string
  parameters: Param[]
  reads: string[]
  writes: string[]
  outputs: string
  steps: string[]
  sources: string[]
  rulesets: string[]
  runnable: string
  visibility: Visibility
}
export type Constraint = {
  id: string
  type: string
  kind: string
  properties: string[]
  values: string[]
  min: string
  max: string
  pattern: string
  severity: 'error' | 'warning'
  desc: string
  origin: string
}
export type Index = { id: string; type: string; kind: string; properties: string[]; name: string; desc: string; agent: boolean }
export type Schema = {
  format: string
  version: string
  title: string
  desc: string
  objectTypes: ObjectType[]
  linkTypes: LinkType[]
  actionTypes: ActionType[]
  constraints: Constraint[]
  indexes: Index[]
}
export type TopColl = 'objectTypes' | 'linkTypes' | 'actionTypes' | 'constraints' | 'indexes'
export type Coll = TopColl | 'properties'
export type Op = {
  op: 'add' | 'remove' | 'set'
  coll: Coll | 'schema'
  key?: string
  owner?: string
  field?: string
  from?: unknown
  to?: unknown
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value?: any
  index?: number
  /** 新增时排在哪个元素后面（标识）；null 表示排第一。公开投影上的新增套到完整结构时按它定位 */
  after?: string | null
}
export type Scope = 'public' | 'full'

export const TOP_COLLS: TopColl[] = ['objectTypes', 'linkTypes', 'actionTypes', 'constraints', 'indexes']
export const COLLS: Record<Coll, [string, string]> = {
  objectTypes: ['key', '对象类型'],
  properties: ['id', '属性'],
  linkTypes: ['key', '链接类型'],
  actionTypes: ['key', '动作类型'],
  constraints: ['id', '约束'],
  indexes: ['id', '索引'],
}
const TOP_FIELDS = ['title', 'desc']
const LOCKED = new Set(['key', 'id', 'properties', 'source', 'hics', 'runnable'])

const DEFAULTS: Record<Coll, Record<string, unknown>> = {
  objectTypes: { zh: '', domain: '', desc: '', parent: '', abstract: false, titleProperty: '', visibility: 'public', source: '', hics: null, properties: [] },
  properties: { name: '', type: '字符串', unit: '', desc: '', visibility: 'public', source: '' },
  linkTypes: { zh: '', from: [], to: [], cardinality: '多对多', containment: false, desc: '', visibility: 'public', source: '' },
  actionTypes: { zh: '', desc: '', parameters: [], reads: [], writes: [], outputs: '', steps: [], sources: [], rulesets: [], runnable: '', visibility: 'public' },
  constraints: { type: '', kind: 'required', properties: [], values: [], min: '', max: '', pattern: '', severity: 'warning', desc: '', origin: '' },
  indexes: { type: '', kind: 'lookup', properties: [], name: '', desc: '', agent: false },
}
const PARAM_DEFAULTS = { name: '', type: '字符串', required: false, desc: '' }

const MAJOR_SET = new Set(['properties.name', 'properties.type', 'objectTypes.parent', 'objectTypes.abstract', 'linkTypes.from', 'linkTypes.to', 'linkTypes.cardinality', 'actionTypes.parameters'])
const PATCH_FIELDS = new Set(['zh', 'desc', 'domain', 'outputs', 'sources', 'steps', 'origin', 'title'])

export const KEY_RE = {
  objectTypes: /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/,
  linkTypes: /^[A-Z][A-Z0-9_]*$/,
  actionTypes: /^[A-Za-z][A-Za-z0-9_]*$/,
  indexName: /^[A-Za-z][A-Za-z0-9_]*$/,
}
const NUM_RE = /^-?\d+(\.\d+)?$/
// eslint-disable-next-line no-control-regex
const BAD_NAME = /[`\x00-\x1f]/

export class SchemaError extends Error {}

// ---------------------------------------------------------------------------- 规范化、哈希
const clone = <T,>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)))

function fill<T extends Record<string, unknown>>(e: T, d: Record<string, unknown>): T {
  for (const [k, v] of Object.entries(d)) if (e[k] === undefined) (e as Record<string, unknown>)[k] = clone(v)
  return e
}

export function normalize(input: unknown): Schema {
  const s = clone(input) as Record<string, unknown>
  if (s.format === undefined) s.format = FORMAT
  if (s.version === undefined) s.version = '0.0.0'
  for (const f of TOP_FIELDS) if (s[f] === undefined) s[f] = ''
  for (const c of TOP_COLLS) {
    if (!Array.isArray(s[c])) s[c] = []
    for (const e of s[c] as Record<string, unknown>[]) {
      fill(e, DEFAULTS[c])
      if (c === 'objectTypes') for (const p of e.properties as Record<string, unknown>[]) fill(p, DEFAULTS.properties)
      if (c === 'actionTypes') for (const p of e.parameters as Record<string, unknown>[]) fill(p, PARAM_DEFAULTS)
    }
  }
  return s as unknown as Schema
}

export function normalizeElem(coll: Coll, v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v
  if (coll === 'properties') return normalize({ objectTypes: [{ key: '_', properties: [v] }] }).objectTypes[0].properties[0]
  return (normalize({ [coll]: [v] }) as unknown as Record<string, unknown[]>)[coll][0]
}

/** 规范化 JSON：键按字母排序、无空白、中文不转义（与 Python json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False) 相同）。 */
export function canonical(x: unknown): string {
  if (x === undefined || x === null) return 'null'
  if (typeof x === 'string') return JSON.stringify(x)
  if (typeof x === 'number') return Number.isInteger(x) ? String(x) : JSON.stringify(x)
  if (typeof x === 'boolean') return x ? 'true' : 'false'
  if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']'
  const o = x as Record<string, unknown>
  return (
    '{' +
    Object.keys(o)
      .filter(k => o[k] !== undefined)
      .sort()
      .map(k => JSON.stringify(k) + ':' + canonical(o[k]))
      .join(',') +
    '}'
  )
}

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
  0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

/** SHA-256（十六进制），同步计算，file:// 打开时也能用。 */
export function sha256(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const len = bytes.length
  const total = (((len + 9 + 63) / 64) | 0) * 64
  const buf = new Uint8Array(total)
  buf.set(bytes)
  buf[len] = 0x80
  const dv = new DataView(buf.buffer)
  dv.setUint32(total - 8, Math.floor(len / 0x20000000))
  dv.setUint32(total - 4, (len * 8) >>> 0)
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  const w = new Uint32Array(64)
  const ror = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15],
        b = w[i - 2]
      w[i] = (w[i - 16] + (ror(a, 7) ^ ror(a, 18) ^ (a >>> 3)) + w[i - 7] + (ror(b, 17) ^ ror(b, 19) ^ (b >>> 10))) >>> 0
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0
      const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      hh = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    h[0] = (h[0] + a) >>> 0
    h[1] = (h[1] + b) >>> 0
    h[2] = (h[2] + c) >>> 0
    h[3] = (h[3] + d) >>> 0
    h[4] = (h[4] + e) >>> 0
    h[5] = (h[5] + f) >>> 0
    h[6] = (h[6] + g) >>> 0
    h[7] = (h[7] + hh) >>> 0
  }
  return Array.from(h, x => x.toString(16).padStart(8, '0')).join('')
}

export const digest = (x: unknown) => sha256(canonical(x))

// ---------------------------------------------------------------------------- 继承、公开投影
export const typeMap = (s: Schema) => new Map(s.objectTypes.map(t => [t.key, t]))

/** 父类型链（不含自己），遇到环或不存在的父类型就停。 */
export function ancestors(s: Schema, key: string, tm = typeMap(s)): string[] {
  const out: string[] = []
  let k = key
  for (;;) {
    const p = tm.get(k)?.parent || ''
    if (!p || p === key || out.includes(p) || !tm.has(p)) return out
    out.push(p)
    k = p
  }
}

/** 类型的全部属性（先父类型的，再自己的）：[所属类型键, 属性]。 */
export function effectiveProps(s: Schema, key: string, tm = typeMap(s)): [string, Property][] {
  const out: [string, Property][] = []
  for (const k of [...ancestors(s, key, tm).reverse(), key]) for (const p of tm.get(k)?.properties ?? []) out.push([k, p])
  return out
}

export function hiddenTypes(s: Schema): Set<string> {
  const tm = typeMap(s)
  return new Set(s.objectTypes.filter(t => [t.key, ...ancestors(s, t.key, tm)].some(k => tm.get(k)?.visibility === 'private')).map(t => t.key))
}

/** 公开投影：去掉不公开的类型（含子类型）、属性、链接类型（端点含不公开类型的也去掉）、动作，以及引用它们的约束、索引。 */
export function project(s: Schema): Schema {
  const ht = hiddenTypes(s)
  const tm = typeMap(s)
  const out = clone({ format: s.format, version: s.version, title: s.title, desc: s.desc }) as Schema
  out.objectTypes = s.objectTypes.filter(t => !ht.has(t.key)).map(t => ({ ...clone(t), properties: clone(t.properties.filter(p => p.visibility !== 'private')) }))
  out.linkTypes = clone(s.linkTypes.filter(l => l.visibility !== 'private' && ![...l.from, ...l.to].some(k => ht.has(k))))
  out.actionTypes = clone(s.actionTypes.filter(a => a.visibility !== 'private'))
  const visible = (c: { type: string; properties: string[] }) => {
    if (ht.has(c.type)) return false
    const hidden = new Set(effectiveProps(s, c.type, tm).filter(([, p]) => p.visibility === 'private').map(([, p]) => p.id))
    return !c.properties.some(p => hidden.has(p))
  }
  out.constraints = clone(s.constraints.filter(visible))
  out.indexes = clone(s.indexes.filter(visible))
  // 与 Python 版一致：投影保留原结构里的其他顶层字段
  for (const [k, v] of Object.entries(s)) if (!(k in out) && !(TOP_COLLS as string[]).includes(k)) (out as Record<string, unknown>)[k] = clone(v)
  return out
}

export const scopeHash = (s: Schema, scope: Scope) => digest(scope === 'public' ? project(s) : s)

// ---------------------------------------------------------------------------- 差异、应用
const byId = <T extends Record<string, unknown>>(lst: T[], idk: string) => new Map(lst.map(e => [e[idk] as string, e]))

export function diff(a: Schema, b: Schema): Op[] {
  const removes: Op[] = [],
    adds: Op[] = [],
    sets: Op[] = []
  for (const f of TOP_FIELDS) {
    const fa = (a as Record<string, unknown>)[f],
      fb = (b as Record<string, unknown>)[f]
    if (canonical(fa) !== canonical(fb)) sets.push({ op: 'set', coll: 'schema', field: f, from: fa, to: fb })
  }
  for (const coll of TOP_COLLS) {
    const idk = COLLS[coll][0]
    const A = byId(a[coll] as unknown as Record<string, unknown>[], idk)
    const B = byId(b[coll] as unknown as Record<string, unknown>[], idk)
    for (const [k, e] of A) if (!B.has(k)) removes.push({ op: 'remove', coll, key: k, value: e })
    ;(b[coll] as unknown as Record<string, unknown>[]).forEach((e, i) => {
      const k = e[idk] as string
      const ea = A.get(k)
      if (!ea) {
        adds.push({ op: 'add', coll, index: i, after: i ? ((b[coll] as unknown as Record<string, unknown>[])[i - 1][idk] as string) : null, value: e })
        return
      }
      for (const f of [...new Set([...Object.keys(ea), ...Object.keys(e)])].sort()) {
        if (f === idk || f === 'properties') continue
        if (canonical(ea[f]) !== canonical(e[f])) sets.push({ op: 'set', coll, key: k, field: f, from: ea[f], to: e[f] })
      }
      if (coll === 'objectTypes') {
        const pa = byId(ea.properties as Record<string, unknown>[], 'id')
        const pb = byId(e.properties as Record<string, unknown>[], 'id')
        for (const [pid, p] of pa) if (!pb.has(pid)) removes.push({ op: 'remove', coll: 'properties', owner: k, key: pid, value: p })
        ;(e.properties as Record<string, unknown>[]).forEach((p, j) => {
          const old = pa.get(p.id as string)
          if (!old) {
            adds.push({ op: 'add', coll: 'properties', owner: k, index: j, after: j ? ((e.properties as Record<string, unknown>[])[j - 1].id as string) : null, value: p })
            return
          }
          for (const f of [...new Set([...Object.keys(old), ...Object.keys(p)])].sort())
            if (f !== 'id' && canonical(old[f]) !== canonical(p[f])) sets.push({ op: 'set', coll: 'properties', owner: k, key: p.id as string, field: f, from: old[f], to: p[f] })
        })
      }
    })
  }
  return [...removes, ...adds, ...sets]
}

function target(s: Schema, op: Op): [Record<string, unknown>[], string, string] {
  const coll = op.coll as Coll
  if (!(coll in COLLS)) throw new SchemaError(`不认识的集合「${op.coll}」`)
  const [idk, zh] = COLLS[coll]
  if (coll === 'properties') {
    const owner = s.objectTypes.find(t => t.key === (op.owner || ''))
    if (!owner) throw new SchemaError(`属性所在的对象类型「${op.owner}」不存在`)
    return [owner.properties as unknown as Record<string, unknown>[], idk, `${owner.zh || owner.key} 的属性`]
  }
  return [s[coll] as unknown as Record<string, unknown>[], idk, zh]
}

const COLL_ORDER: Coll[] = ['objectTypes', 'properties', 'linkTypes', 'actionTypes', 'constraints', 'indexes']

/** 严格应用变更操作：删除要求与原样完全一致，改字段要求当前值等于原值，否则抛 SchemaError。 */
export function applyOps(input: Schema, ops: Op[]): Schema {
  const s = normalize(input)
  const removes = ops.filter(o => o.op === 'remove')
  const adds = ops.filter(o => o.op === 'add')
  const sets = ops.filter(o => o.op === 'set')
  if (removes.length + adds.length + sets.length !== ops.length) throw new SchemaError('有不认识的操作（只能是 add、remove、set）')
  for (const op of removes) {
    const [lst, idk, where] = target(s, op)
    const pos = lst.findIndex(e => e[idk] === op.key)
    if (pos < 0) throw new SchemaError(`要删除的${where}「${op.key}」不存在`)
    if (canonical(lst[pos]) !== canonical(normalizeElem(op.coll as Coll, op.value))) throw new SchemaError(`要删除的${where}「${op.key}」和发布包里的不一致（可能已被别人改过，或含有公开演示里看不到的内容）`)
    lst.splice(pos, 1)
  }
  const ord = (o: Op) => COLL_ORDER.indexOf(o.coll as Coll)
  const sorted = [...adds].sort((x, y) => ord(x) - ord(y) || (x.owner || '').localeCompare(y.owner || '') || (x.index ?? 0) - (y.index ?? 0))
  for (const op of sorted) {
    const [lst, idk, where] = target(s, op)
    const v = normalizeElem(op.coll as Coll, op.value) as Record<string, unknown>
    if (!v || !v[idk]) throw new SchemaError(`要新增的${where}缺少标识「${idk}」`)
    if (lst.some(e => e[idk] === v[idk])) throw new SchemaError(`要新增的${where}「${v[idk]}」已经存在`)
    let pos: number
    if (op.after !== undefined) {
      if (op.after === null) pos = 0
      else {
        const a = lst.findIndex(e => e[idk] === op.after)
        if (a < 0) throw new SchemaError(`要新增的${where}「${v[idk]}」应排在「${op.after}」后面，但「${op.after}」不存在`)
        pos = a + 1
      }
    } else pos = Math.max(0, Math.min(op.index ?? lst.length, lst.length))
    lst.splice(pos, 0, v)
  }
  for (const op of sets) {
    const f = op.field || ''
    if (op.coll === 'schema') {
      if (!TOP_FIELDS.includes(f)) throw new SchemaError(`不能修改结构的「${f}」`)
      const cur = (s as Record<string, unknown>)[f]
      if (canonical(cur) !== canonical(op.from)) throw new SchemaError(`结构的「${f}」已被改过`)
      ;(s as Record<string, unknown>)[f] = clone(op.to)
      continue
    }
    const [lst, idk, where] = target(s, op)
    if (LOCKED.has(f) || !(f in DEFAULTS[op.coll as Coll])) throw new SchemaError(`不能修改${where}的「${f}」`)
    const e = lst.find(x => x[idk] === op.key)
    if (!e) throw new SchemaError(`要修改的${where}「${op.key}」不存在`)
    if (canonical(e[f]) !== canonical(op.from)) throw new SchemaError(`${where}「${op.key}」的「${f}」已被改过：基于 ${canonical(op.from)}，当前是 ${canonical(e[f])}`)
    e[f] = clone(op.to)
  }
  return normalize(s)
}

/** Python 的 dict 比较顺序与这里一致：按集合字母序排序（localeCompare 只用于 owner，类型键都是 ASCII）。 */
export function bumpOf(ops: Op[], result: Schema): (typeof BUMPS)[number] | null {
  let level = -1
  const cons = new Map(result.constraints.map(c => [c.id, c]))
  for (const op of ops) {
    let lv: (typeof BUMPS)[number]
    if (op.op === 'remove') lv = op.coll === 'constraints' || op.coll === 'indexes' ? 'minor' : 'major'
    else if (op.op === 'add') lv = op.coll === 'constraints' && op.value?.severity === 'error' ? 'major' : 'minor'
    else {
      const f = op.field || ''
      if (op.coll === 'constraints') {
        if (f === 'desc' || f === 'origin') lv = 'patch'
        else if (f === 'severity') lv = op.to === 'error' ? 'major' : 'minor'
        else lv = cons.get(op.key || '')?.severity === 'error' ? 'major' : 'minor'
      } else if (MAJOR_SET.has(`${op.coll}.${f}`)) lv = 'major'
      else if (PATCH_FIELDS.has(f)) lv = 'patch'
      else lv = 'minor'
    }
    level = Math.max(level, BUMPS.indexOf(lv))
  }
  return level >= 0 ? BUMPS[level] : null
}

export function parseVersion(v: string): [number, number, number] {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v || '')
  if (!m) throw new SchemaError(`版本号「${v}」不是 主.次.修订 的写法`)
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}
export function nextVersion(v: string, bump: string): string {
  const [a, b, c] = parseVersion(v)
  return bump === 'major' ? `${a + 1}.0.0` : bump === 'minor' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`
}
export function compareVersion(x: string, y: string): number {
  const a = parseVersion(x),
    b = parseVersion(y)
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
}

// ---------------------------------------------------------------------------- 结构检查（会阻止发布的错误）
export type StructError = { code: string; msg: string; target: Target }
export type Target =
  | { kind: 'schema' }
  | { kind: 'type'; key: string }
  | { kind: 'prop'; key: string; id: string }
  | { kind: 'link'; key: string }
  | { kind: 'action'; key: string }
  | { kind: 'constraint'; id: string; type: string }
  | { kind: 'index'; id: string; type: string }

const num = (x: string) => (x === '' || x == null ? null : NUM_RE.test(String(x).trim()) ? Number(x) : null)

export function validRegex(p: string): string | null {
  try {
    new RegExp(p, 'u')
    return null
  } catch (e) {
    return (e as Error).message
  }
}

export function validate(s: Schema): StructError[] {
  const errs: StructError[] = []
  const add = (code: string, msg: string, target: Target = { kind: 'schema' }) => errs.push({ code, msg, target })
  if (s.format !== FORMAT) add('E-FORMAT', `结构文件格式应为 ${FORMAT}`)
  const tm = new Map<string, ObjectType>()
  for (const t of s.objectTypes) {
    const k = t.key
    if (!KEY_RE.objectTypes.test(k || '')) add('E-KEY', `对象类型键「${k}」写法不对：只能用英文字母、数字、下划线，子类型用「父.子」`, { kind: 'type', key: k })
    if (tm.has(k)) add('E-KEY', `对象类型键「${k}」重复`, { kind: 'type', key: k })
    tm.set(k, t)
    if (!(t.zh || '').trim()) add('E-ZH', `对象类型「${k}」没有中文名`, { kind: 'type', key: k })
  }
  for (const t of s.objectTypes) {
    const k = t.key
    const T = { kind: 'type', key: k } as const
    if (t.parent) {
      if (!tm.has(t.parent)) add('E-PARENT', `对象类型「${k}」的父类型「${t.parent}」不存在`, T)
      else {
        const seen = new Set([k])
        let p = t.parent
        while (p) {
          if (seen.has(p)) {
            add('E-PARENT', `对象类型「${k}」的父类型形成了环`, T)
            break
          }
          seen.add(p)
          p = tm.get(p)?.parent || ''
        }
      }
    }
    const ids = new Set<string>()
    for (const p of t.properties) {
      const P = { kind: 'prop', key: k, id: p.id } as const
      if (!(p.id || '').trim()) add('E-PROP-ID', `「${t.zh}」有属性没有标识`, T)
      else if (ids.has(p.id)) add('E-PROP-ID', `「${t.zh}」的属性标识「${p.id}」重复`, P)
      ids.add(p.id)
      if (!(PROP_TYPES as readonly string[]).includes(p.type)) add('E-PROP-TYPE', `「${t.zh}」的属性「${p.name}」类型「${p.type}」不在 ${PROP_TYPES.join('、')} 里`, P)
      if (p.visibility !== 'public' && p.visibility !== 'private') add('E-VIS', `「${t.zh}」的属性「${p.name}」公开设置不对`, P)
    }
    const names = new Map<string, string>()
    const pids = new Map<string, string>()
    for (const [owner, p] of effectiveProps(s, k)) {
      const nm = p.name
      const P = { kind: 'prop', key: k, id: p.id } as const
      if (!nm || nm !== nm.trim() || BAD_NAME.test(nm)) {
        if (owner === k) add('E-PROP-NAME', `「${t.zh}」的属性名「${nm}」为空、首尾有空格或含反引号、控制字符`, P)
      } else if (names.has(nm) && owner === k) {
        const src = names.get(nm) !== k ? `父类型「${tm.get(names.get(nm)!)?.zh}」` : '本类型'
        add('E-PROP-NAME', `「${t.zh}」的属性名「${nm}」和${src}的属性重名`, P)
      }
      if (!names.has(nm)) names.set(nm, owner)
      if (pids.has(p.id) && owner === k && pids.get(p.id) !== k) add('E-PROP-ID', `「${t.zh}」的属性标识「${p.id}」和父类型的属性重复`, P)
      if (!pids.has(p.id)) pids.set(p.id, owner)
    }
    if (t.titleProperty && !pids.has(t.titleProperty)) add('E-TITLE', `「${t.zh}」的标题属性「${t.titleProperty}」不存在`, T)
    if (t.visibility !== 'public' && t.visibility !== 'private') add('E-VIS', `对象类型「${k}」公开设置不对`, T)
  }
  const lks = new Set<string>()
  for (const l of s.linkTypes) {
    const k = l.key
    const L = { kind: 'link', key: k } as const
    if (!KEY_RE.linkTypes.test(k || '')) add('E-LINK-KEY', `链接类型键「${k}」写法不对：只能用大写字母、数字、下划线，以字母开头`, L)
    if (lks.has(k)) add('E-LINK-KEY', `链接类型键「${k}」重复`, L)
    lks.add(k)
    if (!(l.zh || '').trim()) add('E-ZH', `链接类型「${k}」没有中文名`, L)
    for (const [side, zh] of [
      ['from', '起点'],
      ['to', '终点'],
    ] as const) {
      if (!l[side].length) add('E-LINK-END', `链接类型「${l.zh || k}」没有${zh}类型`, L)
      for (const x of l[side]) if (!tm.has(x)) add('E-LINK-END', `链接类型「${l.zh || k}」的${zh}类型「${x}」不存在`, L)
      if (new Set(l[side]).size !== l[side].length) add('E-LINK-END', `链接类型「${l.zh || k}」的${zh}类型有重复`, L)
    }
    if (!(CARDINALITIES as readonly string[]).includes(l.cardinality)) add('E-LINK-CARD', `链接类型「${l.zh || k}」的基数「${l.cardinality}」不对`, L)
    if (l.visibility !== 'public' && l.visibility !== 'private') add('E-VIS', `链接类型「${k}」公开设置不对`, L)
  }
  const aks = new Set<string>()
  for (const a of s.actionTypes) {
    const k = a.key
    const A = { kind: 'action', key: k } as const
    if (!KEY_RE.actionTypes.test(k || '')) add('E-ACTION-KEY', `动作类型键「${k}」写法不对：只能用英文字母、数字、下划线`, A)
    if (aks.has(k)) add('E-ACTION-KEY', `动作类型键「${k}」重复`, A)
    aks.add(k)
    if (!(a.zh || '').trim()) add('E-ZH', `动作类型「${k}」没有中文名`, A)
    for (const [side, zh] of [
      ['reads', '读取'],
      ['writes', '写入'],
    ] as const)
      for (const x of a[side]) if (!tm.has(x)) add('E-ACTION-REF', `动作「${a.zh || k}」${zh}的类型「${x}」不存在`, A)
    const pn = new Set<string>()
    for (const p of a.parameters) {
      if (!(p.name || '').trim()) add('E-ACTION-PARAM', `动作「${a.zh || k}」有参数没有名称`, A)
      else if (pn.has(p.name)) add('E-ACTION-PARAM', `动作「${a.zh || k}」的参数「${p.name}」重复`, A)
      pn.add(p.name)
      if (!(PROP_TYPES as readonly string[]).includes(p.type)) add('E-ACTION-PARAM', `动作「${a.zh || k}」的参数「${p.name}」类型「${p.type}」不对`, A)
    }
    if (a.visibility !== 'public' && a.visibility !== 'private') add('E-VIS', `动作类型「${k}」公开设置不对`, A)
  }
  const cids = new Set<string>()
  for (const c of s.constraints) {
    const C = { kind: 'constraint', id: c.id, type: c.type } as const
    const where = `约束「${c.id}」`
    if (!c.id) add('E-CON-ID', '有约束没有标识')
    else if (cids.has(c.id)) add('E-CON-ID', `约束标识「${c.id}」重复`, C)
    cids.add(c.id)
    const t = tm.get(c.type)
    if (!t) {
      add('E-CON-TYPE', `${where}所在的对象类型「${c.type}」不存在`, C)
      continue
    }
    if (!(c.kind in CONSTRAINT_KINDS)) {
      add('E-CON-KIND', `${where}的种类「${c.kind}」不对`, C)
      continue
    }
    const eff = new Map(effectiveProps(s, c.type).map(([, p]) => [p.id, p]))
    if (!c.properties.length) add('E-CON-PROP', `${where}没有选属性`, C)
    for (const pid of c.properties) if (!eff.has(pid)) add('E-CON-PROP', `${where}用到的属性「${pid}」在「${t.zh}」里不存在`, C)
    if (new Set(c.properties).size !== c.properties.length) add('E-CON-PROP', `${where}的属性有重复`, C)
    if (c.kind !== 'unique' && c.properties.length > 1) add('E-CON-ARITY', `${where}：「${CONSTRAINT_KINDS[c.kind]}」只能针对一个属性`, C)
    if (c.kind === 'enum') {
      const vals = c.values.map(String)
      if (!vals.length) add('E-CON-PARAM', `${where}没有列出可选值`, C)
      if (new Set(vals).size !== vals.length) add('E-CON-PARAM', `${where}的可选值有重复`, C)
      if (vals.some(v => !v.trim())) add('E-CON-PARAM', `${where}有空的可选值`, C)
    }
    if (c.kind === 'range') {
      const lo = num(c.min),
        hi = num(c.max)
      if ((c.min !== '' && c.min != null && lo === null) || (c.max !== '' && c.max != null && hi === null)) add('E-CON-PARAM', `${where}的上下限不是数字`, C)
      else if (lo === null && hi === null) add('E-CON-PARAM', `${where}没有填上下限`, C)
      else if (lo !== null && hi !== null && lo > hi) add('E-CON-PARAM', `${where}的下限大于上限`, C)
      for (const pid of c.properties) {
        const p = eff.get(pid)
        if (p && p.type !== '数值') add('E-CON-PARAM', `${where}：数值范围只能用在数值属性上，「${p.name}」是${p.type}`, C)
      }
    }
    if (c.kind === 'pattern') {
      if (!c.pattern) add('E-CON-PARAM', `${where}没有填格式`, C)
      else {
        const bad = validRegex(c.pattern)
        if (bad) add('E-CON-PARAM', `${where}的格式（正则）写法不对：${bad}`, C)
      }
    }
    if (c.severity !== 'error' && c.severity !== 'warning') add('E-CON-SEV', `${where}的级别「${c.severity}」不对`, C)
  }
  const iids = new Set<string>(),
    inames = new Set<string>()
  for (const x of s.indexes) {
    const I = { kind: 'index', id: x.id, type: x.type } as const
    const where = `索引「${x.name || x.id}」`
    if (!x.id) add('E-IDX-ID', '有索引没有标识')
    else if (iids.has(x.id)) add('E-IDX-ID', `索引标识「${x.id}」重复`, I)
    iids.add(x.id)
    if (!KEY_RE.indexName.test(x.name || '')) add('E-IDX-NAME', `${where}的名称写法不对：只能用英文字母、数字、下划线，以字母开头`, I)
    else if (inames.has(x.name)) add('E-IDX-NAME', `索引名称「${x.name}」重复`, I)
    inames.add(x.name)
    const t = tm.get(x.type)
    if (!t) {
      add('E-IDX-TYPE', `${where}所在的对象类型「${x.type}」不存在`, I)
      continue
    }
    if (!(x.kind in INDEX_KINDS)) add('E-IDX-KIND', `${where}的种类「${x.kind}」不对`, I)
    const eff = new Set(effectiveProps(s, x.type).map(([, p]) => p.id))
    if (!x.properties.length) add('E-IDX-PROP', `${where}没有选属性`, I)
    for (const pid of x.properties) if (!eff.has(pid)) add('E-IDX-PROP', `${where}用到的属性「${pid}」在「${t.zh}」里不存在`, I)
    if (new Set(x.properties).size !== x.properties.length) add('E-IDX-PROP', `${where}的属性有重复`, I)
    if (x.kind === 'text' && x.properties.length > 1) add('E-IDX-PROP', `${where}：文本包含索引只能针对一个属性`, I)
  }
  return errs
}

// ---------------------------------------------------------------------------- 变更说明
export const FIELD_ZH: Record<string, string> = {
  zh: '中文名',
  domain: '领域',
  desc: '说明',
  parent: '父类型',
  abstract: '接口（无直接实例）',
  titleProperty: '标题属性',
  visibility: '公开演示',
  name: '名称',
  type: '类型',
  unit: '单位',
  from: '起点类型',
  to: '终点类型',
  cardinality: '基数',
  containment: '下层关系',
  parameters: '参数',
  reads: '读取',
  writes: '写入',
  outputs: '产出',
  steps: '步骤',
  sources: '依据资料',
  rulesets: '对应规则集',
  kind: '种类',
  properties: '属性',
  values: '可选值',
  min: '下限',
  max: '上限',
  pattern: '格式',
  severity: '级别',
  origin: '出处',
  agent: '生成 AI 查找表',
  title: '标题',
}

export function short(v: unknown): string {
  if (typeof v === 'boolean') return v ? '是' : '否'
  if (Array.isArray(v)) return v.map(x => (x && typeof x === 'object' ? (x as { name?: string }).name || canonical(x) : short(x))).join('、') || '（空）'
  if (v === null || v === undefined || v === '') return '（空）'
  if (v === 'public') return '公开'
  if (v === 'private') return '不公开'
  if (v === 'error') return '错误'
  if (v === 'warning') return '警告'
  const t = String(v)
  return t.length <= 40 ? t : t.slice(0, 39) + '…'
}

const typeZh = (s: Schema, key: string) => s.objectTypes.find(t => t.key === key)?.zh || key
export const propName = (s: Schema, tkey: string, pid: string) => effectiveProps(s, tkey).find(([, p]) => p.id === pid)?.[1].name ?? pid

export function describe(op: Op, base: Schema, result: Schema): string {
  const ctx = op.op !== 'remove' ? result : base
  if (op.coll === 'schema') return `修改结构${FIELD_ZH[op.field || ''] || op.field}`
  if (op.coll === 'properties') {
    const owner = typeZh(ctx, op.owner || '')
    if (op.op === 'add') return `新增属性：${owner} › ${op.value.name}（${op.value.type}）`
    if (op.op === 'remove') return `删除属性：${owner} › ${op.value.name}`
    const name = base.objectTypes.find(t => t.key === op.owner)?.properties.find(p => p.id === op.key)?.name ?? op.key
    return `修改属性${FIELD_ZH[op.field || ''] || op.field}：${owner} › ${name}：${short(op.from)} → ${short(op.to)}`
  }
  const zh = COLLS[op.coll as Coll][1]
  const label = (v: Record<string, unknown>): string => {
    if (op.coll === 'objectTypes' || op.coll === 'linkTypes' || op.coll === 'actionTypes') return `${v.zh}（${v.key}）`
    const props = (v.properties as string[]).map(p => propName(ctx, v.type as string, p)).join('、')
    if (op.coll === 'constraints') return `${typeZh(ctx, v.type as string)} › ${CONSTRAINT_KINDS[v.kind as string] || v.kind}（${props}）`
    return `${typeZh(ctx, v.type as string)} › ${INDEX_KINDS[v.kind as string] || v.kind} ${v.name}（${props}）`
  }
  if (op.op === 'add') return `新增${zh}：${label(op.value)}`
  if (op.op === 'remove') return `删除${zh}：${label(op.value)}`
  const idk = COLLS[op.coll as Coll][0]
  const cur = (base[op.coll as TopColl] as unknown as Record<string, unknown>[]).find(e => e[idk] === op.key)
  return `修改${zh}${FIELD_ZH[op.field || ''] || op.field}：${cur ? label(cur) : op.key}：${short(op.from)} → ${short(op.to)}`
}
