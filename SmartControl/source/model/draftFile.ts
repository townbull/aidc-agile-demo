/**
 * 结构草稿文件的读取：「保存与回退 › 从文件导入」用。
 * 接受：保存点文件（「下载」得到的 JSON）、发布包、改动列表、完整的结构文件（aidc-ontology-schema/1），
 * 以及 2026-12-17 当天版本「导出画布」得到的结构草稿压缩包（smartcontrol.schema-canvas/1，含草稿和保存点）。
 * 读出来的改动严格套用到当前的已发布版本，加成保存点，不直接改当前草稿。
 */
import { FORMAT, RELEASE_FORMAT, applyOps, diff, normalize, scopeHash, sha256, type Op, type Schema, type Scope } from './schema'
import { fromUtf8, readZip } from './files'
import { opsDigest, type SavePoint } from './workspace'

/** 「下载」保存点得到的文件 */
export const SAVE_FORMAT = 'smartcontrol.schema-ops/1'
/** 以前「导出画布」得到的结构草稿压缩包 */
const LEGACY_CANVAS_FORMAT = 'smartcontrol.schema-canvas/1'

type LegacyManifest = {
  format: string
  exportedAt: string
  exportedBy: string
  source?: { label?: string }
  scope: Scope
  base: { version: string; hash: string }
  draft: { hash: string; changes: number }
  counts: Record<string, number>
  files: { path: string; sha256: string }[]
}

export type DraftImport = {
  fileName: string
  kind: 'canvas' | 'release' | 'ops' | 'save' | 'schema'
  manifest: LegacyManifest | null
  scope: Scope | null
  baseVersion: string
  baseHash: string
  ops: Op[]
  /** schema/draft.json（或导入的完整结构文件） */
  draft: Schema | null
  /** draft.json 在导出后被改过（与 manifest 里记的哈希不同） */
  draftEdited: boolean
  saves: SavePoint[]
  /** 保存点文件里记的名称、备注、作者、来源 */
  save?: { name: string; note: string; author: string; source: string }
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

export function readImport(fileName: string, bytes: Uint8Array): DraftImport {
  const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
  if (!isZip) {
    let j: unknown
    try {
      j = JSON.parse(fromUtf8(bytes))
    } catch {
      throw new Error(/\.zip$/i.test(fileName) ? '这个文件不是有效的 zip 压缩包，或者已经损坏' : '认不出这个文件：请选保存点文件、发布包、改动列表或结构文件（JSON）')
    }
    return readJsonImport(fileName, j)
  }
  const files = readZip(bytes)
  const mPath = [...files.keys()].filter(p => p === 'manifest.json' || p.endsWith('/manifest.json')).sort((a, b) => a.length - b.length)[0]
  if (!mPath) throw new Error('认不出这个压缩包：结构草稿请用保存点文件、发布包、改动列表或结构文件（JSON）')
  const root = mPath.slice(0, -'manifest.json'.length)
  const text = (p: string) => {
    const b = files.get(root + p)
    return b ? new TextDecoder().decode(b) : null
  }
  const manifest = parse(text('manifest.json')!, 'manifest.json') as LegacyManifest
  if (manifest.format === 'smartcontrol.ontology-canvas/1') throw new Error('这是产品本体页导出的图谱画布，不是结构草稿：请在产品本体页右栏「当前画布」里导入')
  if (manifest.format !== LEGACY_CANVAS_FORMAT) throw new Error(`认不出这个压缩包（格式 ${manifest.format ?? '未知'}）`)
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
    note: `${manifest.exportedAt ? manifest.exportedAt.slice(0, 16).replace('T', ' ') : ''} 由 ${manifest.exportedBy || '未署名'} 从「${manifest.source?.label ?? '未知来源'}」导出`,
    warnings,
  }
}

function readJsonImport(fileName: string, j: unknown): DraftImport {
  const empty = { fileName, manifest: null, draft: null, draftEdited: false, saves: [], warnings: [] as string[] }
  if (Array.isArray(j)) return { ...empty, kind: 'ops', scope: null, baseVersion: '', baseHash: '', ops: j as Op[], note: `改动列表（${j.length} 处）` }
  const o = (j ?? {}) as Record<string, unknown>
  if (o.format === SAVE_FORMAT && Array.isArray(o.ops)) {
    const base = (o.base ?? {}) as { version?: string; hash?: string }
    const save = { name: String(o.name ?? ''), note: String(o.note ?? ''), author: String(o.author ?? ''), source: String(o.source ?? '') }
    return { ...empty, kind: 'save', scope: (o.scope as Scope) ?? null, baseVersion: base.version ?? '', baseHash: base.hash ?? '', ops: o.ops as Op[], save, note: `保存点「${save.name || '未命名'}」（${(o.ops as unknown[]).length} 处改动，基于 ${base.version ?? '未记录的版本'}）` }
  }
  if (o.format === 'smartcontrol.ontology-canvas/1') throw new Error('这是产品本体页导出的图谱画布，不是结构草稿：请在产品本体页右栏「当前画布」里导入')
  if (o.format === RELEASE_FORMAT) {
    const base = (o.base ?? {}) as { version?: string; hash?: string }
    return { ...empty, kind: 'release', scope: (o.scope as Scope) ?? null, baseVersion: base.version ?? '', baseHash: base.hash ?? '', ops: (o.ops as Op[]) ?? [], note: `发布包 ${o.id ?? ''}：${String(o.note ?? '').split('\n')[0]}（${o.author || '未署名'}，基于 ${base.version}）` }
  }
  if (o.format === FORMAT) {
    const draft = normalize(o)
    return { ...empty, kind: 'schema', scope: null, baseVersion: draft.version, baseHash: '', ops: [], draft, note: `完整的结构文件：${draft.title} ${draft.version}` }
  }
  if (Array.isArray(o.ops)) return { ...empty, kind: 'ops', scope: (o.scope as Scope) ?? null, baseVersion: ((o.base ?? {}) as { version?: string }).version ?? '', baseHash: ((o.base ?? {}) as { hash?: string }).hash ?? '', ops: o.ops as Op[], note: `改动列表（${(o.ops as unknown[]).length} 处）` }
  throw new Error('认不出这个文件：请选保存点文件、发布包、改动列表或结构文件（JSON）')
}

const hasPrivate = (s: Schema) => s.objectTypes.some(t => t.visibility === 'private' || t.properties.some(p => p.visibility === 'private')) || s.linkTypes.some(l => l.visibility === 'private') || s.actionTypes.some(a => a.visibility === 'private')

/** 算出导入后的草稿：同一个基线、draft.json 被改过时按 draft.json；否则按改动严格套用到当前的已发布版本。 */
export function planImport(imp: DraftImport, base: Schema, scope: Scope): { draft: Schema; ops: Op[]; notes: string[] } {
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
