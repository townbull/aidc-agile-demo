/**
 * 结构编辑器的编辑操作：都是纯函数，返回新的结构（不改原来的），方便撤销、重做和算差异。
 * 删除会顺带处理依赖：删类型时一并删它的子类型、约束、索引，并从链接类型、动作里去掉它；删属性时一并删用到它的约束、索引。
 */
import { COLLS, ancestors, effectiveProps, typeMap, type ActionType, type Constraint, type Index, type LinkType, type ObjectType, type Op, type Property, type Schema, type TopColl } from './schema'
import { newId } from './schemaCheck'

const replace = <T,>(lst: T[], i: number, v: T) => lst.map((x, j) => (j === i ? v : x))

export function descendantKeys(s: Schema, key: string): string[] {
  const tm = typeMap(s)
  return s.objectTypes.filter(t => t.key !== key && ancestors(s, t.key, tm).includes(key)).map(t => t.key)
}

// ---------------------------------------------------------------------------- 对象类型
export function addType(s: Schema, t: ObjectType): Schema {
  return { ...s, objectTypes: [...s.objectTypes, t] }
}
export function updateType(s: Schema, key: string, patch: Partial<ObjectType>): Schema {
  const i = s.objectTypes.findIndex(t => t.key === key)
  return i < 0 ? s : { ...s, objectTypes: replace(s.objectTypes, i, { ...s.objectTypes[i], ...patch }) }
}
export type TypeImpact = { types: string[]; links: string[]; linkEdits: string[]; actions: string[]; constraints: number; indexes: number }
export function typeRemovalImpact(s: Schema, key: string): TypeImpact {
  const gone = new Set([key, ...descendantKeys(s, key)])
  const links: string[] = [],
    linkEdits: string[] = []
  for (const l of s.linkTypes) {
    if (![...l.from, ...l.to].some(k => gone.has(k))) continue
    const from = l.from.filter(k => !gone.has(k)),
      to = l.to.filter(k => !gone.has(k))
    ;(from.length && to.length ? linkEdits : links).push(l.zh || l.key)
  }
  return {
    types: [...gone],
    links,
    linkEdits,
    actions: s.actionTypes.filter(a => [...a.reads, ...a.writes].some(k => gone.has(k))).map(a => a.zh || a.key),
    constraints: s.constraints.filter(c => gone.has(c.type)).length,
    indexes: s.indexes.filter(x => gone.has(x.type)).length,
  }
}
export function removeType(s: Schema, key: string): Schema {
  const gone = new Set([key, ...descendantKeys(s, key)])
  return {
    ...s,
    objectTypes: s.objectTypes.filter(t => !gone.has(t.key)),
    linkTypes: s.linkTypes
      .map(l => ([...l.from, ...l.to].some(k => gone.has(k)) ? { ...l, from: l.from.filter(k => !gone.has(k)), to: l.to.filter(k => !gone.has(k)) } : l))
      .filter(l => l.from.length && l.to.length),
    actionTypes: s.actionTypes.map(a => ([...a.reads, ...a.writes].some(k => gone.has(k)) ? { ...a, reads: a.reads.filter(k => !gone.has(k)), writes: a.writes.filter(k => !gone.has(k)) } : a)),
    constraints: s.constraints.filter(c => !gone.has(c.type)),
    indexes: s.indexes.filter(x => !gone.has(x.type)),
  }
}

// ---------------------------------------------------------------------------- 属性
export function propIdFor(s: Schema, typeKey: string, name: string): string {
  const used = new Set(effectiveProps(s, typeKey).map(([, p]) => p.id))
  for (const t of s.objectTypes) if (ancestors(s, t.key).includes(typeKey)) for (const p of t.properties) used.add(p.id)
  if (!used.has(name)) return name
  for (let i = 2; ; i++) if (!used.has(`${name}#${i}`)) return `${name}#${i}`
}
export function addProp(s: Schema, typeKey: string, p: Property): Schema {
  const i = s.objectTypes.findIndex(t => t.key === typeKey)
  if (i < 0) return s
  const t = s.objectTypes[i]
  return { ...s, objectTypes: replace(s.objectTypes, i, { ...t, properties: [...t.properties, p] }) }
}
export function updateProp(s: Schema, typeKey: string, id: string, patch: Partial<Property>): Schema {
  const i = s.objectTypes.findIndex(t => t.key === typeKey)
  if (i < 0) return s
  const t = s.objectTypes[i]
  return { ...s, objectTypes: replace(s.objectTypes, i, { ...t, properties: t.properties.map(p => (p.id === id ? { ...p, ...patch } : p)) }) }
}
/** 还没发布过的新属性改名时，标识跟着改（标识发布后就不能再改），并同步改引用它的约束、索引和标题属性。 */
export function renameNewProp(s: Schema, typeKey: string, oldId: string, name: string): Schema {
  const others = { ...s, objectTypes: s.objectTypes.map(t => (t.key === typeKey ? { ...t, properties: t.properties.filter(p => p.id !== oldId) } : t)) }
  const id = name.trim() ? propIdFor(others, typeKey, name.trim()) : oldId
  const scope = new Set([typeKey, ...descendantKeys(s, typeKey)])
  const swap = (ids: string[]) => ids.map(x => (x === oldId ? id : x))
  return {
    ...s,
    objectTypes: s.objectTypes.map(t =>
      t.key === typeKey
        ? { ...t, titleProperty: t.titleProperty === oldId ? id : t.titleProperty, properties: t.properties.map(p => (p.id === oldId ? { ...p, id, name } : p)) }
        : scope.has(t.key) && t.titleProperty === oldId
          ? { ...t, titleProperty: id }
          : t,
    ),
    constraints: s.constraints.map(c => (scope.has(c.type) && c.properties.includes(oldId) ? { ...c, properties: swap(c.properties) } : c)),
    indexes: s.indexes.map(x => (scope.has(x.type) && x.properties.includes(oldId) ? { ...x, properties: swap(x.properties) } : x)),
  }
}

export function propRemovalImpact(s: Schema, typeKey: string, id: string) {
  const scope = new Set([typeKey, ...descendantKeys(s, typeKey)])
  return {
    constraints: s.constraints.filter(c => scope.has(c.type) && c.properties.includes(id)).length,
    indexes: s.indexes.filter(x => scope.has(x.type) && x.properties.includes(id)).length,
  }
}
export function removeProp(s: Schema, typeKey: string, id: string): Schema {
  const scope = new Set([typeKey, ...descendantKeys(s, typeKey)])
  const i = s.objectTypes.findIndex(t => t.key === typeKey)
  if (i < 0) return s
  return {
    ...s,
    objectTypes: s.objectTypes.map(t =>
      t.key === typeKey ? { ...t, properties: t.properties.filter(p => p.id !== id), titleProperty: t.titleProperty === id ? '' : t.titleProperty } : scope.has(t.key) && t.titleProperty === id ? { ...t, titleProperty: '' } : t,
    ),
    constraints: s.constraints.filter(c => !(scope.has(c.type) && c.properties.includes(id))),
    indexes: s.indexes.filter(x => !(scope.has(x.type) && x.properties.includes(id))),
  }
}

// ---------------------------------------------------------------------------- 链接类型、动作类型
export const addLink = (s: Schema, l: LinkType): Schema => ({ ...s, linkTypes: [...s.linkTypes, l] })
export const updateLink = (s: Schema, key: string, patch: Partial<LinkType>): Schema => ({ ...s, linkTypes: s.linkTypes.map(l => (l.key === key ? { ...l, ...patch } : l)) })
export const removeLink = (s: Schema, key: string): Schema => ({ ...s, linkTypes: s.linkTypes.filter(l => l.key !== key) })
export const addAction = (s: Schema, a: ActionType): Schema => ({ ...s, actionTypes: [...s.actionTypes, a] })
export const updateAction = (s: Schema, key: string, patch: Partial<ActionType>): Schema => ({ ...s, actionTypes: s.actionTypes.map(a => (a.key === key ? { ...a, ...patch } : a)) })
export const removeAction = (s: Schema, key: string): Schema => ({ ...s, actionTypes: s.actionTypes.filter(a => a.key !== key) })

// ---------------------------------------------------------------------------- 约束、索引
export const blankConstraint = (type: string, kind: string, properties: string[], patch: Partial<Constraint> = {}): Constraint => ({
  id: newId('C'),
  type,
  kind,
  properties,
  values: [],
  min: '',
  max: '',
  pattern: '',
  severity: 'warning',
  desc: '',
  origin: '结构编辑器',
  ...patch,
})
export const addConstraint = (s: Schema, c: Constraint): Schema => ({ ...s, constraints: [...s.constraints, c] })
export const updateConstraint = (s: Schema, id: string, patch: Partial<Constraint>): Schema => ({ ...s, constraints: s.constraints.map(c => (c.id === id ? { ...c, ...patch } : c)) })
export const removeConstraint = (s: Schema, id: string): Schema => ({ ...s, constraints: s.constraints.filter(c => c.id !== id) })

export function indexNameFor(s: Schema, type: string, kind: string): string {
  const base = `${type.split('.').pop()!.replace(/[^A-Za-z0-9_]/g, '_')}_${kind}`.replace(/^([^A-Za-z])/, 'i_$1')
  const used = new Set(s.indexes.map(x => x.name))
  if (!used.has(base)) return base
  for (let i = 2; ; i++) if (!used.has(`${base}_${i}`)) return `${base}_${i}`
}
export const blankIndex = (s: Schema, type: string, kind: string, properties: string[], patch: Partial<Index> = {}): Index => ({
  id: newId('I'),
  type,
  kind,
  properties,
  name: indexNameFor(s, type, kind),
  desc: '',
  agent: kind !== 'fulltext',
  ...patch,
})
export const addIndex = (s: Schema, x: Index): Schema => ({ ...s, indexes: [...s.indexes, x] })
export const updateIndex = (s: Schema, id: string, patch: Partial<Index>): Schema => ({ ...s, indexes: s.indexes.map(x => (x.id === id ? { ...x, ...patch } : x)) })
export const removeIndex = (s: Schema, id: string): Schema => ({ ...s, indexes: s.indexes.filter(x => x.id !== id) })

// ---------------------------------------------------------------------------- 撤销一条改动（回到已发布版本里的样子）
export function revertOp(draft: Schema, base: Schema, op: Op): Schema {
  if (op.coll === 'schema') return { ...draft, [op.field!]: op.from }
  if (op.coll === 'properties') {
    const owner = op.owner!
    if (op.op === 'set') return updateProp(draft, owner, op.key!, { [op.field!]: op.from } as Partial<Property>)
    if (op.op === 'add') return { ...draft, objectTypes: draft.objectTypes.map(t => (t.key === owner ? { ...t, properties: t.properties.filter(p => p.id !== op.value.id) } : t)) }
    const bt = base.objectTypes.find(t => t.key === owner)
    const pos = bt?.properties.findIndex(p => p.id === op.key) ?? -1
    return {
      ...draft,
      objectTypes: draft.objectTypes.map(t => {
        if (t.key !== owner) return t
        const props = [...t.properties]
        props.splice(Math.max(0, Math.min(pos, props.length)), 0, op.value)
        return { ...t, properties: props }
      }),
    }
  }
  const coll = op.coll as TopColl
  const idk = COLLS[coll][0]
  const lst = draft[coll] as unknown as Record<string, unknown>[]
  if (op.op === 'set') return { ...draft, [coll]: lst.map(e => (e[idk] === op.key ? { ...e, [op.field!]: op.from } : e)) }
  if (op.op === 'add') return { ...draft, [coll]: lst.filter(e => e[idk] !== op.value[idk]) }
  const pos = (base[coll] as unknown as Record<string, unknown>[]).findIndex(e => e[idk] === op.key)
  const next = [...lst]
  next.splice(Math.max(0, Math.min(pos, next.length)), 0, op.value)
  return { ...draft, [coll]: next }
}

/** 给 AI 用的函数调用定义（与 aidc-agile 的 agent/tools.json 同一写法），在动作编辑里预览。 */
export function toolSpec(s: Schema, a: ActionType) {
  const tm = typeMap(s)
  const JT: Record<string, string> = { 数值: 'number', 布尔: 'boolean', 列表: 'array', 字符串: 'string', 枚举: 'string', 日期: 'string' }
  const props: Record<string, unknown> = {}
  const required: string[] = []
  for (const p of a.parameters) {
    const spec: Record<string, unknown> = { type: JT[p.type] ?? 'string', description: p.desc ? `${p.desc}（${p.type}）` : p.type }
    if (spec.type === 'array') spec.items = { type: 'string' }
    props[p.name] = spec
    if (p.required) required.push(p.name)
  }
  const tz = (ks: string[]) => ks.map(k => (tm.has(k) ? `${tm.get(k)!.zh}（${k}）` : k)).join('、') || '无'
  return {
    name: a.key,
    description: [`${a.zh}：${a.desc}`, `读取：${tz(a.reads)}；写入：${tz(a.writes)}`, `产出：${a.outputs}`, '步骤：' + a.steps.map((x, i) => `${i + 1}. ${x}`).join('；')].join('\n'),
    input_schema: { type: 'object', properties: props, ...(required.length ? { required } : {}) },
  }
}
