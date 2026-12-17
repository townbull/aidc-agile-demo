/**
 * 结构报告：把当前画布（含未发布改动的草稿，或已发布版本）整理成一份文档模型，再输出成 PDF（pdf.ts）、Word（docx.ts）、网页或 Markdown。
 * 四种格式由同一份文档模型生成，内容逐项一致。
 */
import { BUMP_ZH, COLLS, CONSTRAINT_KINDS, CONSTRAINT_SHORT, INDEX_KINDS, bumpOf, describe, nextVersion, typeMap, type Constraint, type Op, type Schema, type Scope, type Target } from './schema'
import type { Analysis, Facts, Issue, Level } from './schemaCheck'
import type { VersionInfo } from './schemaData'

// ---------------------------------------------------------------------------- 文档模型
export type Tone = 'muted' | 'accent' | 'ok' | 'warn' | 'danger'
export type Run = { text: string; bold?: boolean; mono?: boolean; tone?: Tone }
export type Inl = string | Run
export type Col = { title: string; w: number; mono?: boolean }
export type Block =
  | { k: 'h'; level: 1 | 2 | 3; text: string; sub?: string; tag?: { text: string; tone: Tone } }
  | { k: 'p'; runs: Inl[]; small?: boolean; tone?: Tone }
  | { k: 'list'; items: Inl[][] }
  | { k: 'kv'; rows: [string, Inl[]][] }
  | { k: 'table'; cols: Col[]; rows: Inl[][][] }
  | { k: 'note'; tone: Tone; runs: Inl[] }
  | { k: 'stats'; items: [string, string][] }
export type ReportDoc = { title: string; subtitle: string; meta: [string, string][]; blocks: Block[]; footer: string }

export const runOf = (x: Inl): Run => (typeof x === 'string' ? { text: x } : x)
export const plain = (xs: Inl[]) => xs.map(x => runOf(x).text).join('')

// ---------------------------------------------------------------------------- 选项
export type ReportSection = 'overview' | 'changes' | 'checks' | 'detail' | 'versions'
export const SECTION_ZH: Record<ReportSection, string> = { overview: '概况', changes: '未发布的改动', checks: '自动检查结果', detail: '结构明细', versions: '版本记录' }
export type DetailScope = 'all' | 'top' | 'changed'
export const DETAIL_ZH: Record<DetailScope, string> = { all: '全部要素', top: '顶层类型（产品子类型只列总表）', changed: '只含有改动或问题的类型' }

export type ReportInput = {
  title: string
  author: string
  /** 报告内容：当前草稿（含未发布改动），或已发布版本 */
  subject: 'draft' | 'base'
  sections: ReportSection[]
  detail: DetailScope
  /** 数据来源：公开演示，或仓库和分支 */
  source: string
  scope: Scope
  base: Schema
  draft: Schema
  ops: Op[]
  /** 与 subject 对应的检查结果 */
  analysis: Analysis
  /** 已发布版本里就有的检查结果 ID（标出「本次改动带来」） */
  baseIssueIds: Set<string>
  dataCounts: { objects: number; links: number }
  versions: VersionInfo[]
  hidden?: { objectTypes: number; linkTypes: number; actionTypes: number; constraints: number; indexes: number; properties: Record<string, number> } | null
  generatedAt: string
}

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
const LEVEL_ZH: Record<Level, string> = { error: '错误', warning: '警告', info: '提示' }
const OP_ZH: Record<string, string> = { add: '新增', remove: '删除', set: '修改' }
const yes = (b: boolean) => (b ? '是' : '否')
const clip = (s: string, n: number) => (Array.from(s).length <= n ? s : Array.from(s).slice(0, n).join('') + '…')

function typeOfTarget(t: Target): string | null {
  if (t.kind === 'type' || t.kind === 'prop') return t.key
  if (t.kind === 'constraint' || t.kind === 'index') return t.type
  return null
}

/** 改动涉及的对象类型、链接类型、动作类型。 */
function touched(ops: Op[], base: Schema, draft: Schema) {
  const types = new Map<string, 'add' | 'edit' | 'remove'>(),
    links = new Map<string, 'add' | 'edit' | 'remove'>(),
    actions = new Map<string, 'add' | 'edit' | 'remove'>()
  const mark = (m: Map<string, 'add' | 'edit' | 'remove'>, k: string | undefined, v: 'add' | 'edit' | 'remove') => {
    if (!k) return
    if (v !== 'edit' || !m.has(k)) m.set(k, v)
  }
  for (const op of ops) {
    const kind = op.op === 'add' ? 'add' : op.op === 'remove' ? 'remove' : 'edit'
    if (op.coll === 'objectTypes') mark(types, op.key ?? op.value?.key, kind)
    else if (op.coll === 'properties') mark(types, op.owner, 'edit')
    else if (op.coll === 'linkTypes') mark(links, op.key ?? op.value?.key, kind)
    else if (op.coll === 'actionTypes') mark(actions, op.key ?? op.value?.key, kind)
    else if (op.coll === 'constraints' || op.coll === 'indexes') {
      const lst = (op.coll === 'constraints' ? [...draft.constraints, ...base.constraints] : [...draft.indexes, ...base.indexes]) as { id: string; type: string }[]
      mark(types, op.value?.type ?? lst.find(x => x.id === op.key)?.type, 'edit')
    }
  }
  return { types, links, actions }
}

function ruleText(c: Constraint): string {
  if (c.kind === 'enum') return c.values.length > 40 ? `${c.values.slice(0, 40).join('、')} 等 ${c.values.length} 个` : c.values.join('、')
  if (c.kind === 'range') return `${c.min === '' ? '不限' : c.min} ～ ${c.max === '' ? '不限' : c.max}`
  if (c.kind === 'pattern') return c.pattern
  return ''
}

const issueCells = (i: Issue, n: number, mark: boolean): Inl[][] => {
  const detail: Inl[] = []
  if (i.detail) detail.push(i.detail)
  if (i.examples?.length) detail.push({ text: `${i.detail ? '\n' : ''}例子：${i.examples.slice(0, 3).join('；')}${i.examples.length > 3 ? ` 等 ${i.examples.length} 个` : ''}`, tone: 'muted' })
  return [[String(n)], [i.cat], [i.title, ...(mark ? [{ text: '（本次改动带来）', tone: 'accent' as Tone }] : [])], detail.length ? detail : ['']]
}

// ---------------------------------------------------------------------------- 生成文档
export function buildReport(o: ReportInput): ReportDoc {
  const s = o.subject === 'draft' ? o.draft : o.base
  const ops = o.subject === 'draft' ? o.ops : []
  const tm = typeMap(s)
  const facts: Facts = o.analysis.facts
  const blocks: Block[] = []
  const tc = touched(ops, o.base, o.draft)
  const issueTypes = new Map<string, number>()
  for (const i of o.analysis.issues) {
    if (i.level === 'info') continue
    const k = typeOfTarget(i.target)
    if (k) issueTypes.set(k, (issueTypes.get(k) ?? 0) + 1)
  }
  const counts = { error: 0, warning: 0, info: 0 } as Record<Level, number>
  for (const i of o.analysis.issues) counts[i.level]++
  const bump = ops.length ? bumpOf(ops, o.draft) : null
  const next = bump ? nextVersion(o.base.version, bump) : null
  const tops = s.objectTypes.filter(t => !t.parent)
  const subs = s.objectTypes.filter(t => t.parent)
  const nProps = s.objectTypes.reduce((a, t) => a + t.properties.length, 0)
  const sections = (['overview', 'changes', 'checks', 'detail', 'versions'] as ReportSection[]).filter(x => o.sections.includes(x) && (x !== 'changes' || o.subject === 'draft'))
  let sec = 0
  const h1 = (x: ReportSection) => blocks.push({ k: 'h', level: 1, text: `${CN_NUM[sec++]}、${SECTION_ZH[x]}` })
  const hiddenTotal = o.hidden ? o.hidden.objectTypes + o.hidden.linkTypes + o.hidden.actionTypes + o.hidden.constraints + o.hidden.indexes + Object.values(o.hidden.properties).reduce((a, b) => a + b, 0) : 0

  // 一、概况 ------------------------------------------------------------
  if (sections.includes('overview')) {
    h1('overview')
    if (s.desc) blocks.push({ k: 'p', runs: [s.desc] })
    blocks.push({
      k: 'stats',
      items: [
        ['对象类型', `${tops.length}`],
        ['产品子类型', `${subs.length}`],
        ['属性', `${nProps}`],
        ['链接类型', `${s.linkTypes.length}`],
        ['动作类型', `${s.actionTypes.length}`],
        ['约束', `${s.constraints.length}`],
        ['索引', `${s.indexes.length}`],
        ['对象 / 链接', `${o.dataCounts.objects} / ${o.dataCounts.links}`],
      ],
    })
    const lines: Inl[][] = [
      [{ text: '版本：', bold: true }, o.subject === 'draft' ? `基于已发布的 ${o.base.version} 版；草稿有 ${ops.length} 处未发布的改动${next ? `，发布后为 ${next}（${BUMP_ZH[bump!]}）` : ''}。` : `已发布的 ${o.base.version} 版。`],
      [{ text: '自动检查：', bold: true }, { text: `错误 ${counts.error} 条`, tone: counts.error ? 'danger' : undefined }, '，', { text: `警告 ${counts.warning} 条`, tone: counts.warning ? 'warn' : undefined }, `，提示 ${counts.info} 条。错误会阻止发布；警告和提示帮助发现冲突、数据问题和优化点。`],
      [{ text: '数据来源：', bold: true }, `${o.source}；${o.scope === 'full' ? '完整结构' : `公开部分${hiddenTotal ? `（不公开的 ${hiddenTotal} 个元素没有列出）` : ''}`}。`],
    ]
    blocks.push({ k: 'list', items: lines })
    const domains = [...new Set(tops.map(t => t.domain))]
    blocks.push({ k: 'h', level: 2, text: '按领域' })
    blocks.push({
      k: 'table',
      cols: [
        { title: '领域', w: 2 },
        { title: '对象类型', w: 5 },
        { title: '属性', w: 1 },
        { title: '对象数', w: 1.2 },
      ],
      rows: domains.map(d => {
        const ts = tops.filter(t => t.domain === d)
        const all = s.objectTypes.filter(t => ts.some(x => x.key === t.key || x.key === t.parent))
        return [[d || '（无领域）'], [ts.map(t => t.zh || t.key).join('、')], [String(all.reduce((a, t) => a + t.properties.length, 0))], [String(ts.reduce((a, t) => a + (facts.total.get(t.key) ?? 0), 0))]]
      }),
    })
  }

  // 二、未发布的改动 ------------------------------------------------------
  if (sections.includes('changes')) {
    h1('changes')
    if (!ops.length) blocks.push({ k: 'p', runs: [`草稿与已发布的 ${o.base.version} 版相同，没有未发布的改动。`] })
    else {
      blocks.push({ k: 'p', runs: [`相对已发布的 ${o.base.version} 版共 ${ops.length} 处改动（新增 ${ops.filter(x => x.op === 'add').length}、删除 ${ops.filter(x => x.op === 'remove').length}、修改 ${ops.filter(x => x.op === 'set').length}），`, { text: `发布后版本 ${next}（${BUMP_ZH[bump!]}）`, bold: true }, '。删除、改名、改类型等不兼容的改动升主版本；新增结构升次版本；只改说明文字升修订版本。'] })
      blocks.push({
        k: 'table',
        cols: [
          { title: '序号', w: 0.7 },
          { title: '操作', w: 0.9 },
          { title: '内容', w: 8 },
        ],
        rows: ops.map((op, i) => [[String(i + 1)], [{ text: OP_ZH[op.op], tone: op.op === 'add' ? 'ok' : op.op === 'remove' ? 'danger' : 'accent' }], [describe(op, o.base, o.draft)]]),
      })
    }
  }

  // 三、自动检查结果 -------------------------------------------------------
  if (sections.includes('checks')) {
    h1('checks')
    const cats = new Map<string, number>()
    for (const i of o.analysis.issues) cats.set(i.cat, (cats.get(i.cat) ?? 0) + 1)
    blocks.push({
      k: 'p',
      runs: [
        `共 ${o.analysis.issues.length} 条：`,
        { text: `错误 ${counts.error}`, tone: counts.error ? 'danger' : undefined },
        '、',
        { text: `警告 ${counts.warning}`, tone: counts.warning ? 'warn' : undefined },
        `、提示 ${counts.info}。按类别：${[...cats].map(([c, n]) => `${c} ${n}`).join('、') || '无'}。`,
        ...(o.subject === 'draft' && ops.length ? ['标「本次改动带来」的是已发布版本里没有、由这次改动带来的。'] : []),
      ],
    })
    for (const lv of ['error', 'warning', 'info'] as Level[]) {
      const list = o.analysis.issues.filter(i => i.level === lv)
      if (!list.length) continue
      blocks.push({ k: 'h', level: 2, text: `${LEVEL_ZH[lv]}（${list.length} 条）` })
      blocks.push({
        k: 'table',
        cols: [
          { title: '序号', w: 0.6 },
          { title: '类别', w: 0.8 },
          { title: '问题', w: 4 },
          { title: '说明与例子', w: 5 },
        ],
        rows: list.map((i, n) => issueCells(i, n + 1, o.subject === 'draft' && ops.length > 0 && !o.baseIssueIds.has(i.id))),
      })
    }
    if (!o.analysis.issues.length) blocks.push({ k: 'p', runs: ['没有发现问题。'] })
  }

  // 四、结构明细 -----------------------------------------------------------
  if (sections.includes('detail')) {
    h1('detail')
    const mark = (k: string, m: Map<string, 'add' | 'edit' | 'remove'>): { text: string; tone: Tone } | undefined => {
      const v = m.get(k)
      return v === 'add' ? { text: '新增', tone: 'ok' } : v === 'edit' ? { text: '有改动', tone: 'accent' } : undefined
    }
    const wanted = (k: string, isSub: boolean) => (o.detail === 'all' ? true : o.detail === 'top' ? !isSub : tc.types.has(k) || issueTypes.has(k))
    blocks.push({
      k: 'p',
      runs: [`明细范围：${DETAIL_ZH[o.detail]}。对象类型 ${s.objectTypes.length} 个（顶层 ${tops.length}、产品子类型 ${subs.length}），属性 ${nProps} 个，链接类型 ${s.linkTypes.length} 个，动作类型 ${s.actionTypes.length} 个，约束 ${s.constraints.length} 条，索引 ${s.indexes.length} 个。`],
      small: true,
      tone: 'muted',
    })

    blocks.push({ k: 'h', level: 2, text: '对象类型总表' })
    blocks.push({
      k: 'table',
      cols: [
        { title: '名称', w: 2.2 },
        { title: '标识', w: 2.6, mono: true },
        { title: '领域 / 上级', w: 1.8 },
        { title: '属性', w: 0.7 },
        { title: '对象', w: 0.8 },
        { title: '说明', w: 4.5 },
      ],
      rows: (o.detail === 'top' ? tops : s.objectTypes).map(t => [
        [t.zh || t.key, ...(tc.types.get(t.key) === 'add' ? [{ text: '（新增）', tone: 'ok' as Tone }] : tc.types.has(t.key) ? [{ text: '（有改动）', tone: 'accent' as Tone }] : [])],
        [{ text: t.key, mono: true }],
        [t.parent ? `${tm.get(t.parent)?.zh ?? t.parent}的子类型` : t.domain || ''],
        [String(t.properties.length)],
        [String(facts.total.get(t.key) ?? 0)],
        [clip(t.desc, 120)],
      ]),
    })
    if (o.detail === 'top' && subs.length) {
      blocks.push({ k: 'h', level: 2, text: `产品子类型（${subs.length} 个）` })
      blocks.push({
        k: 'table',
        cols: [
          { title: '名称', w: 2.4 },
          { title: '标识', w: 3, mono: true },
          { title: '基础属性', w: 1.4 },
          { title: '属性', w: 0.7 },
          { title: '对象', w: 0.7 },
          { title: '约束', w: 0.7 },
        ],
        rows: subs.map(t => [[t.zh || t.key], [{ text: t.key, mono: true }], [t.hics?.basic || 'Excel 条目'], [String(t.properties.length)], [String(facts.total.get(t.key) ?? 0)], [String(s.constraints.filter(c => c.type === t.key).length)]]),
      })
    }

    const typeList = s.objectTypes.filter(t => wanted(t.key, !!t.parent))
    if (typeList.length) blocks.push({ k: 'h', level: 2, text: o.detail === 'changed' ? `有改动或问题的对象类型（${typeList.length} 个）` : `各对象类型（${typeList.length} 个）` })
    else if (o.detail === 'changed') blocks.push({ k: 'p', runs: ['没有有改动或问题的对象类型。'], tone: 'muted' })
    for (const t of typeList) {
      blocks.push({ k: 'h', level: 3, text: t.zh || t.key, sub: t.key, tag: mark(t.key, tc.types) })
      const kv: [string, Inl[]][] = []
      if (t.parent) kv.push(['上级类型', [`${tm.get(t.parent)?.zh ?? t.parent}（`, { text: t.parent, mono: true }, '）']])
      else kv.push(['领域', [t.domain || '（无）']])
      kv.push(['对象数', [`${facts.own.get(t.key) ?? 0}${t.abstract || (facts.total.get(t.key) ?? 0) !== (facts.own.get(t.key) ?? 0) ? `（含子类型 ${facts.total.get(t.key) ?? 0}）` : ''}`]])
      if (t.abstract) kv.push(['接口', ['是：没有直接实例，由子类型实现']])
      if (t.titleProperty) kv.push(['标题属性', [t.properties.find(p => p.id === t.titleProperty)?.name ?? t.titleProperty]])
      if (t.hics) kv.push(['HICS', [`产品类型 ${t.hics.typeId}${t.hics.basic ? ` · ${t.hics.basic}` : ''}`]])
      if (t.visibility === 'private') kv.push(['公开演示', [{ text: '不公开', tone: 'warn' }]])
      if (t.source) kv.push(['出处', [t.source]])
      if (t.desc) kv.push(['说明', [t.desc]])
      blocks.push({ k: 'kv', rows: kv })
      const cons = s.constraints.filter(c => c.type === t.key)
      if (t.properties.length) {
        blocks.push({
          k: 'table',
          cols: [
            { title: '属性', w: 2 },
            { title: '标识', w: 1.9, mono: true },
            { title: '类型', w: 0.8 },
            { title: '单位', w: 0.8 },
            { title: '约束', w: 1.6 },
            { title: '说明', w: 3.6 },
          ],
          rows: t.properties.map(p => {
            const pc = cons.filter(c => c.properties.includes(p.id))
            return [
              [p.name, ...(p.visibility === 'private' ? [{ text: '（不公开）', tone: 'warn' as Tone }] : [])],
              [{ text: p.id, mono: true }],
              [p.type],
              [p.unit],
              pc.length ? pc.map((c, i) => ({ text: `${i ? '、' : ''}${CONSTRAINT_SHORT[c.kind] ?? c.kind}${c.severity === 'error' ? '（错误级）' : ''}`, tone: c.severity === 'error' ? ('danger' as Tone) : undefined })) : [''],
              [clip(p.desc, 160)],
            ]
          }),
        })
      } else blocks.push({ k: 'p', runs: ['没有自己的属性（继承上级类型的属性）。'], small: true, tone: 'muted' })
      if (cons.length) {
        blocks.push({
          k: 'table',
          cols: [
            { title: '约束', w: 1.9 },
            { title: '属性', w: 2.1 },
            { title: '规则', w: 3.4 },
            { title: '级别', w: 0.8 },
            { title: '说明', w: 2.5 },
          ],
          rows: cons.map(c => [[CONSTRAINT_KINDS[c.kind] ?? c.kind], [c.properties.map(pid => t.properties.find(p => p.id === pid)?.name ?? pid).join('、')], [c.kind === 'pattern' ? { text: ruleText(c), mono: true } : ruleText(c)], [{ text: c.severity === 'error' ? '错误' : '警告', tone: c.severity === 'error' ? 'danger' : 'warn' }], [c.desc || c.origin]]),
        })
      }
      const idx = s.indexes.filter(x => x.type === t.key)
      if (idx.length) {
        blocks.push({
          k: 'table',
          cols: [
            { title: '索引', w: 2 },
            { title: '种类', w: 1.2 },
            { title: '属性', w: 2.4 },
            { title: '给 AI 用', w: 1 },
            { title: '说明', w: 3.4 },
          ],
          rows: idx.map(x => [[{ text: x.name, mono: true }], [INDEX_KINDS[x.kind] ?? x.kind], [x.properties.map(pid => t.properties.find(p => p.id === pid)?.name ?? pid).join('、')], [yes(x.agent)], [x.desc]]),
        })
      }
    }

    blocks.push({ k: 'h', level: 2, text: `链接类型（${s.linkTypes.length} 个）` })
    const tz = (k: string) => tm.get(k)?.zh ?? k
    blocks.push({
      k: 'table',
      cols: [
        { title: '名称', w: 1.6 },
        { title: '标识', w: 1.8, mono: true },
        { title: '起点 → 终点', w: 3.2 },
        { title: '基数', w: 0.9 },
        { title: '下层', w: 0.6 },
        { title: '链接数', w: 0.8 },
        { title: '说明', w: 3 },
      ],
      rows: s.linkTypes.map(l => [
        [l.zh || l.key, ...(tc.links.get(l.key) === 'add' ? [{ text: '（新增）', tone: 'ok' as Tone }] : tc.links.has(l.key) ? [{ text: '（有改动）', tone: 'accent' as Tone }] : [])],
        [{ text: l.key, mono: true }],
        [`${l.from.map(tz).join('、')} → ${l.to.map(tz).join('、')}`],
        [l.cardinality],
        [yes(l.containment)],
        [String(facts.links.get(l.key) ?? 0)],
        [clip(l.desc, 140)],
      ]),
    })

    blocks.push({ k: 'h', level: 2, text: `动作类型（${s.actionTypes.length} 个）` })
    for (const a of s.actionTypes) {
      blocks.push({ k: 'h', level: 3, text: a.zh || a.key, sub: a.key, tag: mark(a.key, tc.actions) })
      const kv: [string, Inl[]][] = []
      if (a.desc) kv.push(['说明', [a.desc]])
      if (a.reads.length) kv.push(['读取', [a.reads.map(tz).join('、')]])
      if (a.writes.length) kv.push(['写入', [a.writes.map(tz).join('、')]])
      if (a.outputs) kv.push(['产出', [a.outputs]])
      if (a.rulesets.length) kv.push(['对应规则集', [a.rulesets.join('、')]])
      if (a.sources.length) kv.push(['依据资料', [a.sources.join('；')]])
      if (a.runnable) kv.push(['试算', ['可以在产品本体页试运行']])
      if (kv.length) blocks.push({ k: 'kv', rows: kv })
      if (a.parameters.length)
        blocks.push({
          k: 'table',
          cols: [
            { title: '参数', w: 2.2 },
            { title: '类型', w: 1 },
            { title: '必填', w: 0.7 },
            { title: '说明', w: 5 },
          ],
          rows: a.parameters.map(p => [[p.name], [p.type], [yes(p.required)], [p.desc]]),
        })
      if (a.steps.length) blocks.push({ k: 'list', items: a.steps.map((x, i) => [`${i + 1}. ${x}`]) })
    }

    blocks.push({ k: 'h', level: 2, text: '约束汇总' })
    const ctypes = [...new Set(s.constraints.map(c => c.type))]
    const kinds = Object.keys(CONSTRAINT_SHORT)
    blocks.push({
      k: 'table',
      cols: [{ title: '对象类型', w: 3 }, ...kinds.map(k => ({ title: CONSTRAINT_SHORT[k], w: 0.9 })), { title: '其中错误级', w: 1.1 }],
      rows: ctypes.map(k => {
        const cs = s.constraints.filter(c => c.type === k)
        return [[tz(k)], ...kinds.map(kind => [String(cs.filter(c => c.kind === kind).length || '')]), [String(cs.filter(c => c.severity === 'error').length || '')]]
      }),
    })
    blocks.push({ k: 'h', level: 2, text: `索引（${s.indexes.length} 个）` })
    blocks.push({
      k: 'table',
      cols: [
        { title: '对象类型', w: 2 },
        { title: '名称', w: 2.2, mono: true },
        { title: '种类', w: 1.1 },
        { title: '属性', w: 2.2 },
        { title: 'AI', w: 0.6 },
        { title: '说明', w: 3 },
      ],
      rows: s.indexes.map(x => [[tz(x.type)], [{ text: x.name, mono: true }], [INDEX_KINDS[x.kind] ?? x.kind], [x.properties.map(pid => tm.get(x.type)?.properties.find(p => p.id === pid)?.name ?? pid).join('、')], [yes(x.agent)], [x.desc]]),
    })
  }

  // 五、版本记录 -----------------------------------------------------------
  if (sections.includes('versions')) {
    h1('versions')
    if (!o.versions.length) blocks.push({ k: 'p', runs: ['没有版本记录。'] })
    else {
      blocks.push({
        k: 'table',
        cols: [
          { title: '版本', w: 0.9 },
          { title: '发布时间', w: 1.6 },
          { title: '发布人', w: 1 },
          { title: '级别', w: 1 },
          { title: '改动', w: 0.7 },
          { title: '发布说明', w: 5 },
        ],
        rows: o.versions.map(v => [[{ text: v.version, bold: true }], [v.at.slice(0, 16).replace('T', ' ')], [v.author], [BUMP_ZH[v.bump] ?? v.bump], [String(v.changes.length + v.hiddenChanges)], [v.note]]),
      })
      for (const v of o.versions) {
        if (!v.changes.length) continue
        blocks.push({ k: 'h', level: 3, text: `${v.version} 的改动${v.base ? `（基于 ${v.base}）` : ''}` })
        blocks.push({ k: 'list', items: [...v.changes.slice(0, 60).map(c => [c] as Inl[]), ...(v.changes.length > 60 ? [[{ text: `……另有 ${v.changes.length - 60} 处`, tone: 'muted' as Tone }]] : []), ...(v.hiddenChanges ? [[{ text: `另有 ${v.hiddenChanges} 处改动涉及不公开的部分`, tone: 'muted' as Tone }]] : [])] })
      }
    }
  }

  const subtitle = o.subject === 'draft' ? `${o.base.version} 版 + 草稿（${ops.length} 处未发布的改动）` : `${o.base.version} 版（已发布）`
  return {
    title: o.title.trim() || `${s.title}结构报告`,
    subtitle,
    meta: [
      ['生成时间', o.generatedAt],
      ['编写人', o.author.trim() || '未填写'],
      ['数据来源', o.source],
      ['结构范围', o.scope === 'full' ? '完整结构' : `公开部分${hiddenTotal ? `（另有 ${hiddenTotal} 个不公开的元素没有列出）` : ''}`],
      ['报告内容', sections.map(x => SECTION_ZH[x]).join('、') + (sections.includes('detail') ? `（明细：${DETAIL_ZH[o.detail]}）` : '')],
    ],
    blocks,
    footer: `${s.title} · ${o.subject === 'draft' ? `草稿（基于 ${o.base.version}）` : o.base.version}`,
  }
}

// ---------------------------------------------------------------------------- Markdown
const mdEsc = (t: string) => t.replace(/([\\`*[\]<|])/g, '\\$1')
function mdRuns(xs: Inl[], cell = false): string {
  return xs
    .map(x => {
      const r = runOf(x)
      let t = r.mono ? '`' + r.text.replace(/`/g, "'") + '`' : mdEsc(r.text)
      if (cell) t = t.replace(/\r?\n/g, '<br>')
      return r.bold && r.text.trim() ? `**${t}**` : t
    })
    .join('')
}
export function toMarkdown(d: ReportDoc): string {
  const out: string[] = [`# ${mdEsc(d.title)}`, '', `**${mdEsc(d.subtitle)}**`, '', ...d.meta.map(([k, v]) => `- ${k}：${mdEsc(v)}`), '']
  for (const b of d.blocks) {
    if (b.k === 'h') out.push(`${'#'.repeat(b.level + 1)} ${mdEsc(b.text)}${b.sub ? ` \`${b.sub}\`` : ''}${b.tag ? `（${b.tag.text}）` : ''}`, '')
    else if (b.k === 'p') out.push(mdRuns(b.runs), '')
    else if (b.k === 'note') out.push(`> ${mdRuns(b.runs)}`, '')
    else if (b.k === 'list') out.push(...b.items.map(it => `- ${mdRuns(it)}`), '')
    else if (b.k === 'kv') out.push(...b.rows.map(([k, v]) => `- **${k}**：${mdRuns(v)}`), '')
    else if (b.k === 'stats') out.push(`| ${b.items.map(x => x[0]).join(' | ')} |`, `| ${b.items.map(() => '---').join(' | ')} |`, `| ${b.items.map(x => x[1]).join(' | ')} |`, '')
    else if (b.k === 'table') {
      out.push(`| ${b.cols.map(c => mdEsc(c.title)).join(' | ')} |`, `| ${b.cols.map(() => '---').join(' | ')} |`)
      for (const r of b.rows) out.push(`| ${r.map(c => mdRuns(c, true) || ' ').join(' | ')} |`)
      out.push('')
    }
  }
  out.push('---', '', `*${mdEsc(d.footer)}。由 SmartControl 本体结构编辑器生成。*`, '')
  return out.join('\n')
}

// ---------------------------------------------------------------------------- 网页
const hEsc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const TONE_CLS: Record<Tone, string> = { muted: 'muted', accent: 'accent', ok: 'ok', warn: 'warn', danger: 'danger' }
function hRuns(xs: Inl[]): string {
  return xs
    .map(x => {
      const r = runOf(x)
      let t = hEsc(r.text).replace(/\r?\n/g, '<br>')
      if (r.mono) t = `<code>${t}</code>`
      if (r.bold) t = `<strong>${t}</strong>`
      if (r.tone) t = `<span class="${TONE_CLS[r.tone]}">${t}</span>`
      return t
    })
    .join('')
}
export function toHtml(d: ReportDoc): string {
  const body: string[] = []
  let n = 0
  const toc: string[] = []
  for (const b of d.blocks) {
    if (b.k === 'h') {
      const id = `s${++n}`
      if (b.level === 1) toc.push(`<li><a href="#${id}">${hEsc(b.text)}</a></li>`)
      body.push(`<h${b.level + 1} id="${id}">${hEsc(b.text)}${b.sub ? ` <code>${hEsc(b.sub)}</code>` : ''}${b.tag ? ` <span class="tag ${TONE_CLS[b.tag.tone]}">${hEsc(b.tag.text)}</span>` : ''}</h${b.level + 1}>`)
    } else if (b.k === 'p') body.push(`<p class="${[b.small ? 'small' : '', b.tone ? TONE_CLS[b.tone] : ''].join(' ').trim()}">${hRuns(b.runs)}</p>`)
    else if (b.k === 'note') body.push(`<div class="note ${TONE_CLS[b.tone]}">${hRuns(b.runs)}</div>`)
    else if (b.k === 'list') body.push(`<ul>${b.items.map(it => `<li>${hRuns(it)}</li>`).join('')}</ul>`)
    else if (b.k === 'kv') body.push(`<table class="kv"><tbody>${b.rows.map(([k, v]) => `<tr><th>${hEsc(k)}</th><td>${hRuns(v)}</td></tr>`).join('')}</tbody></table>`)
    else if (b.k === 'stats') body.push(`<div class="stats">${b.items.map(([k, v]) => `<div><span>${hEsc(k)}</span><b>${hEsc(v)}</b></div>`).join('')}</div>`)
    else if (b.k === 'table') {
      const total = b.cols.reduce((a, c) => a + c.w, 0)
      body.push(
        `<table><colgroup>${b.cols.map(c => `<col style="width:${((c.w / total) * 100).toFixed(1)}%">`).join('')}</colgroup><thead><tr>${b.cols.map(c => `<th>${hEsc(c.title)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${hRuns(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
      )
    }
  }
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${hEsc(d.title)}</title>
<style>
:root{--ink:#1f2328;--ink2:#4b5563;--muted:#6b7280;--line:#d9dee5;--soft:#f3f5f8;--accent:#2563eb;--ok:#15803d;--warn:#b45309;--danger:#b91c1c}
*{box-sizing:border-box}body{margin:0;background:#eef1f5;color:var(--ink);font:14px/1.65 -apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif}
main{max-width:960px;margin:24px auto;background:#fff;padding:48px 56px;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
header h1{font-size:26px;margin:0 0 6px}header .sub{color:var(--ink2);font-size:15px;margin:0 0 16px}
header dl{display:grid;grid-template-columns:88px 1fr;gap:4px 12px;margin:0 0 20px;font-size:13px}header dt{color:var(--muted)}header dd{margin:0}
nav.toc{border:1px solid var(--line);border-radius:8px;padding:10px 16px;margin:0 0 24px;font-size:13px}nav.toc ol{margin:4px 0;padding-left:0;list-style:none}nav.toc a{color:var(--accent);text-decoration:none}
h2{font-size:20px;margin:36px 0 12px;padding-bottom:6px;border-bottom:2px solid var(--ink)}h3{font-size:16px;margin:26px 0 10px}h4{font-size:14px;margin:20px 0 8px}
h3 code,h4 code{font-size:12px;color:var(--muted);font-weight:400}
p{margin:8px 0}p.small{font-size:12.5px}ul{margin:6px 0;padding-left:22px}
code{font-family:"SFMono-Regular",Consolas,"Liberation Mono",monospace;font-size:.92em;color:#374151}
table{width:100%;border-collapse:collapse;margin:8px 0 14px;font-size:12.5px;table-layout:fixed}
th,td{border:1px solid var(--line);padding:5px 8px;text-align:left;vertical-align:top;word-break:break-word}thead th{background:var(--soft);font-weight:600}
table.kv th{width:110px;background:var(--soft);font-weight:500;color:var(--ink2)}
.stats{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);border-radius:8px;overflow:hidden;margin:10px 0 14px}
.stats div{padding:10px 14px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}.stats span{display:block;font-size:12px;color:var(--muted)}.stats b{font-size:18px;font-weight:600}
.note{border-left:3px solid var(--accent);background:var(--soft);padding:8px 12px;margin:10px 0}
.muted{color:var(--muted)}.accent{color:var(--accent)}.ok{color:var(--ok)}.warn{color:var(--warn)}.danger{color:var(--danger)}
.tag{font-size:11px;font-weight:500;border:1px solid currentColor;border-radius:4px;padding:0 5px;vertical-align:2px}
footer{margin-top:40px;padding-top:10px;border-top:1px solid var(--line);color:var(--muted);font-size:12px}
@media (max-width:700px){main{margin:0;border-radius:0;padding:24px 18px}.stats{grid-template-columns:repeat(2,1fr)}}
@media print{body{background:#fff}main{margin:0;padding:0;box-shadow:none;max-width:none}thead{display:table-header-group}tr,.stats{break-inside:avoid}h2,h3,h4{break-after:avoid}nav.toc{display:none}}
</style></head>
<body><main>
<header><h1>${hEsc(d.title)}</h1><p class="sub">${hEsc(d.subtitle)}</p><dl>${d.meta.map(([k, v]) => `<dt>${hEsc(k)}</dt><dd>${hEsc(v)}</dd>`).join('')}</dl></header>
${toc.length > 1 ? `<nav class="toc"><b>目录</b><ol>${toc.join('')}</ol></nav>` : ''}
${body.join('\n')}
<footer>${hEsc(d.footer)}。由 SmartControl 本体结构编辑器生成。</footer>
</main></body></html>
`
}

/** 改动按集合计数（导出说明里用）。 */
export function opStats(ops: Op[]): string {
  const m = new Map<string, number>()
  for (const o of ops) {
    const k = `${OP_ZH[o.op]}${o.coll === 'schema' ? '结构信息' : COLLS[o.coll as keyof typeof COLLS][1]}`
    m.set(k, (m.get(k) ?? 0) + 1)
  }
  return [...m].map(([k, n]) => `${k} ${n}`).join('、')
}
