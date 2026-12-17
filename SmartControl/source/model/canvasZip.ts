/**
 * 「当前画布」的导出与导入：结构编辑器里的全部要素打成一个 zip。
 *   给程序读的（导入用）：manifest.json、schema/draft.json、schema/base.json、changes/ops.json、saves/saves.json、checks/issues.json、view.json；
 *   给人看的：表格/*.csv（Excel 直接打开）、报告.md、说明.txt。
 * 导入也接受单个 JSON：发布包、「下载原来的改动」得到的改动列表、完整的结构文件（aidc-ontology-schema/1）。
 */
import { CONSTRAINT_KINDS, FORMAT, INDEX_KINDS, RELEASE_FORMAT, applyOps, bumpOf, describe, diff, nextVersion, normalize, scopeHash, sha256, type Op, type Schema, type Scope } from './schema'
import type { Analysis, Facts } from './schemaCheck'
import type { VersionInfo } from './schemaData'
import { beijing, csv, fromUtf8, makeZip, readZip, safeName } from './files'
import { buildReport, opStats, toMarkdown, type ReportInput } from './report'
import { opsDigest, type SavePoint } from './workspace'

export const CANVAS_FORMAT = 'smartcontrol.schema-canvas/1'

export type CanvasSource = { kind: 'public' | 'repo'; label: string; repo?: string; branch?: string }
export type Manifest = {
  format: string
  title: string
  exportedAt: string
  exportedBy: string
  source: CanvasSource
  scope: Scope
  base: { version: string; hash: string }
  draft: { hash: string; changes: number; nextVersion: string | null }
  counts: Record<string, number>
  files: { path: string; bytes: number; sha256: string; desc: string }[]
}

export type CanvasExport = {
  base: Schema
  draft: Schema
  scope: Scope
  ops: Op[]
  analysis: Analysis
  baseIssueIds: Set<string>
  dataCounts: { objects: number; links: number }
  source: CanvasSource
  saves: SavePoint[]
  versions: VersionInfo[]
  author: string
  view: unknown
  hidden: ReportInput['hidden']
}

const json = (x: unknown) => JSON.stringify(x, null, 1) + '\n'
const enc = new TextEncoder()

function tables(e: CanvasExport): { path: string; data: string; desc: string }[] {
  const s = e.draft
  const facts: Facts = e.analysis.facts
  const tm = new Map(s.objectTypes.map(t => [t.key, t]))
  const tz = (k: string) => tm.get(k)?.zh ?? k
  const changed = new Map<string, string>()
  for (const op of e.ops) {
    const k = op.coll === 'objectTypes' ? (op.key ?? op.value?.key) : op.coll === 'properties' ? op.owner : null
    if (k) changed.set(k, op.coll === 'objectTypes' && op.op === 'add' ? '新增' : '有改动')
  }
  const pname = (t: string, id: string) => tm.get(t)?.properties.find(p => p.id === id)?.name ?? id
  const yes = (b: boolean) => (b ? '是' : '否')
  return [
    {
      path: '表格/1-对象类型.csv',
      desc: '全部对象类型（含产品子类型）',
      data: csv(
        ['标识', '名称', '领域', '上级类型', '接口', '标题属性', '公开演示', '出处', 'HICS 产品类型', 'HICS 基础属性', '属性数', '对象数（含子类型）', '本次改动', '说明'],
        s.objectTypes.map(t => [t.key, t.zh, t.domain, t.parent ? `${tz(t.parent)}（${t.parent}）` : '', yes(t.abstract), t.titleProperty, t.visibility === 'public' ? '公开' : '不公开', t.source, t.hics?.typeId ?? '', t.hics?.basic ?? '', t.properties.length, facts.total.get(t.key) ?? 0, changed.get(t.key) ?? '', t.desc]),
      ),
    },
    {
      path: '表格/2-属性.csv',
      desc: '每个对象类型自己的属性',
      data: csv(
        ['对象类型标识', '对象类型', '属性标识', '属性名称', '类型', '单位', '公开演示', '约束', '有值的对象', '对象数', '出处', '说明'],
        s.objectTypes.flatMap(t =>
          t.properties.map(p => {
            const pf = facts.prop.get(`${t.key}/${p.id}`)
            const cons = s.constraints.filter(c => c.type === t.key && c.properties.includes(p.id)).map(c => `${CONSTRAINT_KINDS[c.kind] ?? c.kind}${c.severity === 'error' ? '（错误级）' : ''}`)
            return [t.key, t.zh, p.id, p.name, p.type, p.unit, p.visibility === 'public' ? '公开' : '不公开', cons.join('、'), pf?.filled ?? '', pf?.total ?? '', p.source, p.desc]
          }),
        ),
      ),
    },
    {
      path: '表格/3-链接类型.csv',
      desc: '链接类型',
      data: csv(
        ['标识', '名称', '起点类型', '终点类型', '基数', '下层关系', '公开演示', '链接数', '出处', '说明'],
        s.linkTypes.map(l => [l.key, l.zh, l.from.map(tz).join('、'), l.to.map(tz).join('、'), l.cardinality, yes(l.containment), l.visibility === 'public' ? '公开' : '不公开', facts.links.get(l.key) ?? 0, l.source, l.desc]),
      ),
    },
    {
      path: '表格/4-动作类型.csv',
      desc: '动作类型',
      data: csv(
        ['标识', '名称', '参数数', '读取', '写入', '产出', '步骤', '依据资料', '对应规则集', '可试算', '公开演示', '说明'],
        s.actionTypes.map(a => [a.key, a.zh, a.parameters.length, a.reads.map(tz).join('、'), a.writes.map(tz).join('、'), a.outputs, a.steps.map((x, i) => `${i + 1}. ${x}`).join('\n'), a.sources.join('\n'), a.rulesets.join('、'), yes(!!a.runnable), a.visibility === 'public' ? '公开' : '不公开', a.desc]),
      ),
    },
    {
      path: '表格/5-动作参数.csv',
      desc: '动作的输入参数',
      data: csv(
        ['动作标识', '动作', '参数', '类型', '必填', '说明'],
        s.actionTypes.flatMap(a => a.parameters.map(p => [a.key, a.zh, p.name, p.type, yes(p.required), p.desc])),
      ),
    },
    {
      path: '表格/6-约束.csv',
      desc: '约束（唯一、必填、可选值、数值范围、格式）及现有数据的检查结果',
      data: csv(
        ['标识', '对象类型标识', '对象类型', '种类', '属性', '可选值', '下限', '上限', '格式', '级别', '检查的对象', '违反', '出处', '说明'],
        s.constraints.map(c => {
          const cf = facts.cons.get(c.id)
          return [c.id, c.type, tz(c.type), CONSTRAINT_KINDS[c.kind] ?? c.kind, c.properties.map(p => pname(c.type, p)).join('、'), c.values.join('、'), c.min, c.max, c.pattern, c.severity === 'error' ? '错误' : '警告', cf?.checked ?? '', cf?.violations ?? '', c.origin, c.desc]
        }),
      ),
    },
    {
      path: '表格/7-索引.csv',
      desc: '索引',
      data: csv(
        ['标识', '对象类型标识', '对象类型', '名称', '种类', '属性', '生成 AI 查找表', '说明'],
        s.indexes.map(x => [x.id, x.type, tz(x.type), x.name, INDEX_KINDS[x.kind] ?? x.kind, x.properties.map(p => pname(x.type, p)).join('、'), yes(x.agent), x.desc]),
      ),
    },
    {
      path: '表格/8-未发布的改动.csv',
      desc: '相对已发布版本的每一处改动',
      data: csv(
        ['序号', '操作', '集合', '内容'],
        e.ops.map((o, i) => [i + 1, o.op === 'add' ? '新增' : o.op === 'remove' ? '删除' : '修改', o.coll, describe(o, e.base, e.draft)]),
      ),
    },
    {
      path: '表格/9-检查结果.csv',
      desc: '自动检查的错误、警告和提示',
      data: csv(
        ['级别', '类别', '问题', '说明', '例子', '本次改动带来'],
        e.analysis.issues.map(i => [i.level === 'error' ? '错误' : i.level === 'warning' ? '警告' : '提示', i.cat, i.title, i.detail ?? '', (i.examples ?? []).join('；'), e.ops.length ? yes(!e.baseIssueIds.has(i.id)) : '']),
      ),
    },
  ]
}

/** 打包当前画布。 */
export function exportCanvas(e: CanvasExport): { name: string; bytes: Uint8Array; manifest: Manifest } {
  const t = beijing()
  const bump = e.ops.length ? bumpOf(e.ops, e.draft) : null
  const next = bump ? nextVersion(e.base.version, bump) : null
  const issues = e.analysis.issues.map(i => ({ id: i.id, level: i.level, cat: i.cat, title: i.title, detail: i.detail ?? '', target: i.target, examples: i.examples ?? [], new: e.ops.length > 0 && !e.baseIssueIds.has(i.id) }))
  const report = toMarkdown(
    buildReport({
      title: `${e.draft.title}结构报告`,
      author: e.author,
      subject: 'draft',
      sections: ['overview', 'changes', 'checks', 'detail', 'versions'],
      detail: 'all',
      source: e.source.label,
      scope: e.scope,
      base: e.base,
      draft: e.draft,
      ops: e.ops,
      analysis: e.analysis,
      baseIssueIds: e.baseIssueIds,
      dataCounts: e.dataCounts,
      versions: e.versions,
      hidden: e.hidden,
      generatedAt: t.text,
    }),
  )
  const machine: { path: string; data: string; desc: string }[] = [
    { path: 'schema/draft.json', data: json(e.draft), desc: '当前画布上的完整结构（含未发布的改动）。可以改这个文件再导入' },
    { path: 'schema/base.json', data: json(e.base), desc: `草稿所基于的已发布版本 ${e.base.version}` },
    { path: 'changes/ops.json', data: json({ format: 'smartcontrol.schema-ops/1', scope: e.scope, base: { version: e.base.version, hash: scopeHash(e.base, e.scope) }, ops: e.ops }), desc: '相对已发布版本的改动（变更操作），导入时按它严格套用' },
    { path: 'saves/saves.json', data: json({ list: e.saves }), desc: `保存点 ${e.saves.length} 个` },
    { path: 'checks/issues.json', data: json({ issues }), desc: '自动检查的结果' },
    { path: 'view.json', data: json({ sel: e.view }), desc: '导出时在编辑器里打开的位置' },
  ]
  const human = tables(e)
  const counts: Record<string, number> = {
    objectTypes: e.draft.objectTypes.length,
    properties: e.draft.objectTypes.reduce((a, x) => a + x.properties.length, 0),
    linkTypes: e.draft.linkTypes.length,
    actionTypes: e.draft.actionTypes.length,
    constraints: e.draft.constraints.length,
    indexes: e.draft.indexes.length,
    changes: e.ops.length,
    saves: e.saves.length,
    errors: e.analysis.issues.filter(i => i.level === 'error').length,
    warnings: e.analysis.issues.filter(i => i.level === 'warning').length,
  }
  const readme = [
    `${e.draft.title} · 本体结构编辑器画布`,
    '',
    `导出时间：${t.text}（北京时间）`,
    `导出人：${e.author || '未填写'}`,
    `数据来源：${e.source.label}（${e.scope === 'full' ? '完整结构' : '公开部分'}）`,
    `已发布版本：${e.base.version}`,
    `未发布的改动：${e.ops.length} 处${e.ops.length ? `（${opStats(e.ops)}），发布后为 ${next}` : ''}`,
    `保存点：${e.saves.length} 个`,
    `自动检查：错误 ${counts.errors} 条，警告 ${counts.warnings} 条`,
    '',
    '怎么用',
    '  · 导入：在 SmartControl「产品本体 › 本体结构编辑器」点「文件 › 导入画布」，选这个 zip，就能恢复这里的草稿和保存点。',
    '  · 看内容：「报告.md」是可读的结构报告；「表格」文件夹里的 CSV 可以直接用 Excel 打开。',
    '  · 改结构：可以改 schema/draft.json 再导入（导入时与当前的已发布版本比对，算出改动）。',
    '',
    '文件',
    ...[...machine, ...human, { path: '报告.md', desc: '结构报告（概况、改动、检查结果、全部要素明细、版本记录）' }].map(f => `  ${f.path}　${f.desc}`),
    '',
  ].join('\r\n')
  const files = [...machine, ...human, { path: '报告.md', data: report, desc: '结构报告' }, { path: '说明.txt', data: '﻿' + readme, desc: '这个压缩包里有什么、怎么导入' }]
  const manifest: Manifest = {
    format: CANVAS_FORMAT,
    title: `${e.draft.title} · 本体结构编辑器画布`,
    exportedAt: t.iso,
    exportedBy: e.author,
    source: e.source,
    scope: e.scope,
    base: { version: e.base.version, hash: scopeHash(e.base, e.scope) },
    draft: { hash: scopeHash(e.draft, e.scope), changes: e.ops.length, nextVersion: next },
    counts,
    files: files.map(f => ({ path: f.path, bytes: enc.encode(f.data).length, sha256: sha256(f.data), desc: f.desc })),
  }
  const bytes = makeZip([{ path: 'manifest.json', data: json(manifest) }, ...files.map(f => ({ path: f.path, data: f.data }))])
  const name = `${safeName(e.draft.title)}-画布-${e.base.version}${e.ops.length ? `-草稿${e.ops.length}处` : ''}-${t.stamp}.zip`
  return { name, bytes, manifest }
}

// ---------------------------------------------------------------------------- 导入
export type CanvasImport = {
  fileName: string
  kind: 'canvas' | 'release' | 'ops' | 'schema'
  manifest: Manifest | null
  scope: Scope | null
  baseVersion: string
  baseHash: string
  ops: Op[]
  /** schema/draft.json（或导入的完整结构文件） */
  draft: Schema | null
  /** draft.json 在导出后被改过（与 manifest 里记的哈希不同） */
  draftEdited: boolean
  saves: SavePoint[]
  view: unknown
  note: string
  warnings: string[]
}

const parse = (t: string, what: string) => {
  try {
    return JSON.parse(t)
  } catch {
    throw new Error(`${what} 不是有效的 JSON`)
  }
}

export function readImport(fileName: string, bytes: Uint8Array): CanvasImport {
  const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
  if (!isZip) return readJsonImport(fileName, parse(fromUtf8(bytes), fileName))
  const files = readZip(bytes)
  const mPath = [...files.keys()].filter(p => p === 'manifest.json' || p.endsWith('/manifest.json')).sort((a, b) => a.length - b.length)[0]
  if (!mPath) throw new Error('压缩包里没有 manifest.json：不是从本体结构编辑器「导出画布」得到的文件')
  const root = mPath.slice(0, -'manifest.json'.length)
  const text = (p: string) => {
    const b = files.get(root + p)
    return b ? new TextDecoder().decode(b) : null
  }
  const manifest = parse(text('manifest.json')!, 'manifest.json') as Manifest
  if (manifest.format !== CANVAS_FORMAT) throw new Error(`manifest.json 的格式是「${manifest.format}」，这个版本的编辑器只认 ${CANVAS_FORMAT}`)
  const warnings: string[] = []
  const recorded = new Map(manifest.files.map(f => [f.path, f.sha256]))
  const changedFiles = (paths: string[]) => paths.filter(p => text(p) !== null && recorded.has(p) && sha256(text(p)!) !== recorded.get(p))
  const opsTxt = text('changes/ops.json')
  if (!opsTxt) throw new Error('压缩包里缺少 changes/ops.json')
  const opsJ = parse(opsTxt, 'changes/ops.json') as { ops: Op[]; base?: { version: string; hash: string }; scope?: Scope }
  if (!Array.isArray(opsJ.ops)) throw new Error('changes/ops.json 里没有改动列表')
  const draftTxt = text('schema/draft.json')
  let draft: Schema | null = null
  if (draftTxt) {
    try {
      draft = normalize(parse(draftTxt, 'schema/draft.json'))
    } catch (e) {
      warnings.push(`schema/draft.json 读不出来（${(e as Error).message}），按 changes/ops.json 导入`)
    }
  }
  const edited = changedFiles(['schema/draft.json', 'changes/ops.json', 'saves/saves.json'])
  const draftEdited = !!draft && edited.includes('schema/draft.json')
  if (edited.includes('changes/ops.json')) warnings.push('changes/ops.json 在导出后被改过')
  const savesTxt = text('saves/saves.json')
  const saves = savesTxt ? ((parse(savesTxt, 'saves/saves.json') as { list?: SavePoint[] }).list ?? []) : []
  const viewTxt = text('view.json')
  const view = viewTxt ? (parse(viewTxt, 'view.json') as { sel?: unknown }).sel : null
  return {
    fileName,
    kind: 'canvas',
    manifest,
    scope: manifest.scope,
    baseVersion: manifest.base.version,
    baseHash: manifest.base.hash,
    ops: opsJ.ops,
    draft,
    draftEdited,
    saves: saves.filter(x => x && Array.isArray(x.ops)).map(x => ({ ...x, digest: x.digest || opsDigest(x.ops) })),
    view,
    note: `${manifest.exportedAt ? manifest.exportedAt.slice(0, 16).replace('T', ' ') : ''} 由 ${manifest.exportedBy || '未署名'} 从「${manifest.source?.label ?? '未知来源'}」导出`,
    warnings,
  }
}

function readJsonImport(fileName: string, j: unknown): CanvasImport {
  const empty = { fileName, manifest: null, draft: null, draftEdited: false, saves: [], view: null, warnings: [] as string[] }
  if (Array.isArray(j)) return { ...empty, kind: 'ops', scope: null, baseVersion: '', baseHash: '', ops: j as Op[], note: `改动列表（${j.length} 处）` }
  const o = (j ?? {}) as Record<string, unknown>
  if (o.format === RELEASE_FORMAT) {
    const base = (o.base ?? {}) as { version?: string; hash?: string }
    return { ...empty, kind: 'release', scope: (o.scope as Scope) ?? null, baseVersion: base.version ?? '', baseHash: base.hash ?? '', ops: (o.ops as Op[]) ?? [], note: `发布包 ${o.id ?? ''}：${String(o.note ?? '').split('\n')[0]}（${o.author || '未署名'}，基于 ${base.version}）` }
  }
  if (o.format === FORMAT) {
    const draft = normalize(o)
    return { ...empty, kind: 'schema', scope: null, baseVersion: draft.version, baseHash: '', ops: [], draft, note: `完整的结构文件：${draft.title} ${draft.version}` }
  }
  if (Array.isArray(o.ops)) return { ...empty, kind: 'ops', scope: (o.scope as Scope) ?? null, baseVersion: ((o.base ?? {}) as { version?: string }).version ?? '', baseHash: ((o.base ?? {}) as { hash?: string }).hash ?? '', ops: o.ops as Op[], note: `改动列表（${(o.ops as unknown[]).length} 处）` }
  throw new Error('认不出这个文件：请选「导出画布」得到的 zip，或发布包、改动列表、结构文件（JSON）')
}

const hasPrivate = (s: Schema) => s.objectTypes.some(t => t.visibility === 'private' || t.properties.some(p => p.visibility === 'private')) || s.linkTypes.some(l => l.visibility === 'private') || s.actionTypes.some(a => a.visibility === 'private')

/** 算出导入后的草稿：同一个基线、draft.json 被改过时按 draft.json；否则按改动严格套用到当前的已发布版本。 */
export function planImport(imp: CanvasImport, base: Schema, scope: Scope): { draft: Schema; ops: Op[]; notes: string[] } {
  const notes: string[] = []
  const impScope = imp.scope ?? scope
  const sameBase = !!imp.baseHash && imp.baseHash === scopeHash(base, impScope)
  const useDraft = !!imp.draft && (imp.kind === 'schema' || (imp.draftEdited && sameBase && impScope === scope))
  if (imp.draftEdited && !useDraft) notes.push(sameBase ? 'schema/draft.json 被改过，但它是在公开演示里导出的，现在连着仓库：按 changes/ops.json 导入，draft.json 里的修改没有导入。' : 'schema/draft.json 被改过，但它基于别的版本：按 changes/ops.json 导入，draft.json 里的修改没有导入。')
  if (useDraft) {
    if (scope === 'public' && hasPrivate(imp.draft!)) throw new Error('这份结构含有不公开的部分：请先连接仓库（读取完整结构）再导入')
    const next = normalize({ ...imp.draft!, version: base.version })
    const ops = diff(base, next)
    notes.push(imp.kind === 'schema' ? `按结构文件与当前的 ${base.version} 版比对，得到 ${ops.length} 处改动。` : `按改过的 schema/draft.json 导入，与 ${base.version} 版比对得到 ${ops.length} 处改动。`)
    return { draft: applyOps(base, ops), ops, notes }
  }
  const fromRepo = impScope === 'full' && scope === 'public'
  let draft: Schema
  try {
    draft = applyOps(base, imp.ops)
  } catch (e) {
    throw new Error(fromRepo ? `这些改动是连着仓库时（完整结构）做的，有的涉及公开演示里看不到的部分：请先连接仓库再导入（${(e as Error).message}）` : `改动套不上当前的 ${base.version} 版结构：${(e as Error).message}`)
  }
  if (imp.baseVersion && !sameBase)
    notes.push(
      fromRepo
        ? `这些改动是连着仓库时（完整结构，${imp.baseVersion} 版）做的，已严格套用到公开演示的 ${base.version} 版，请核对。`
        : imp.baseVersion === base.version
          ? `这些改动的基线与当前的 ${base.version} 版内容不同（可能来自别的仓库或分支），已严格套用，请核对。`
          : `这些改动是在 ${imp.baseVersion} 版上做的，已严格套用到当前的 ${base.version} 版，请核对。`,
    )
  if (sameBase && imp.manifest && imp.manifest.scope === scope && scopeHash(draft, scope) !== imp.manifest.draft.hash) notes.push('导入后的结构与导出时记录的哈希不一致，请核对改动。')
  return { draft, ops: diff(base, draft), notes }
}
