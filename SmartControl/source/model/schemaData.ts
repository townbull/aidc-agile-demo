/**
 * 结构编辑器的数据来源：
 *   公开演示：schema-data.json（本体结构的公开投影、版本记录、数据里未声明的字段）+ ontology-data.json（图谱页同一份对象和链接，用来做数据检查）；
 *   连接仓库后：直接读 aidc-agile 仓库里的完整结构 data/schema/schema.json、构建结果 data/ontology/ontology.json 和质量报告。
 * 两份数据都由 aidc-agile 的 data/scripts/export_demo_ontology.py 导出。
 */
import rawBundle from './schema-data.json'
import rawOnto from './ontology-data.json'
import { normalize, type Op, type Schema } from './schema'
import type { DataView } from './schemaCheck'

export type VersionInfo = {
  version: string
  at: string
  author: string
  note: string
  bump: string
  base: string
  scope: string
  changes: string[]
  hiddenChanges: number
  ops: Op[]
}
export type RepoConf = {
  owner: string
  repo: string
  branch: string
  schema: string
  inbox: string
  results: string
  ontology: string
  report: string
  releases: string
  workflow: string
}
type Bundle = {
  format: string
  repo: RepoConf
  schema: Schema
  publicHash: string
  hidden: { objectTypes: number; linkTypes: number; actionTypes: number; constraints: number; indexes: number; properties: Record<string, number> }
  versions: VersionInfo[]
  undeclared: { type: string; field: string; count: number }[]
}

export const BUNDLE = rawBundle as unknown as Bundle
export const BUNDLE_SCHEMA: Schema = normalize(BUNDLE.schema)
export const REPO_DEFAULT: RepoConf = BUNDLE.repo

type RawOnto = { types: { key: string }[]; links: { key: string }[]; nodes: [string, number, string, Record<string, unknown>, string[], string, Record<string, number | null>?][]; edges: [number, number, number, unknown][] }

let cached: DataView | null = null
/** 公开演示自带的数据（已去掉不公开的部分）。 */
export function bundleData(): DataView {
  if (cached) return cached
  const R = rawOnto as unknown as RawOnto
  cached = {
    objects: R.nodes.map(([id, ti, name, props, , , match]) => ({ id, type: R.types[ti].key, name, props, match })),
    links: R.edges.map(([s, t, li]) => ({ type: R.links[li].key, s, t })),
    undeclared: BUNDLE.undeclared,
  }
  return cached
}

type RepoOnto = { objects: { id: string; type: string; name: string; props: Record<string, unknown>; match?: Record<string, number | null> }[]; links: { type: string; source: string; target: string }[] }
type RepoReport = { undeclared: { type: string; field: string; count: number }[] }

/** 仓库里的完整数据（连接仓库后读取）。 */
export function repoData(onto: RepoOnto, report: RepoReport | null): DataView {
  const idx = new Map(onto.objects.map((o, i) => [o.id, i]))
  return {
    objects: onto.objects.map(o => ({ id: o.id, type: o.type, name: o.name, props: o.props, match: o.match })),
    links: onto.links.flatMap(l => {
      const s = idx.get(l.source),
        t = idx.get(l.target)
      return s === undefined || t === undefined ? [] : [{ type: l.type, s, t }]
    }),
    undeclared: (report?.undeclared ?? []).map(u => ({ type: u.type, field: u.field, count: u.count })),
  }
}

/** 仓库的发布记录（releases/<版本>.json）转成版本列表里的一项。 */
export function versionFromRelease(r: Record<string, unknown>): VersionInfo {
  const applied = (r.applied ?? {}) as { at?: string; changes?: string[] }
  return {
    version: String(r.version ?? ''),
    at: applied.at || String(r.createdAt ?? ''),
    author: String(r.author ?? ''),
    note: String(r.note ?? ''),
    bump: String(r.bump ?? ''),
    base: String(((r.base ?? {}) as { version?: string }).version ?? ''),
    scope: String(r.scope ?? ''),
    changes: applied.changes ?? [],
    hiddenChanges: 0,
    ops: (r.ops as Op[]) ?? [],
  }
}
