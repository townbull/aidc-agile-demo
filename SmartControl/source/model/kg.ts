/**
 * 产品知识图谱：数据来自 aidc-agile 仓库 data/kg（由 data/scripts/export_demo_kg.py 导出成 kg-data.json）。
 * 这里只做索引、配色、预设视图和搜索；图谱内容一律以导出文件为准，不在前端补写。
 */
import raw from './kg-data.json'

type RawNode = [string, number, string, Record<string, string>, string[], string]
type RawEdge = [number, number, number, Record<string, string>]
type Raw = {
  meta: { 生成时间: string; 资料: string[]; 零部件: number; 待人工确认: number }
  labels: { key: string; zh: string; desc: string }[]
  types: { key: string; zh: string; desc: string }[]
  nodes: RawNode[]
  edges: RawEdge[]
}

export type KNode = { i: number; id: string; label: string; zh: string; name: string; caption: string; props: Record<string, string>; sources: string[] }
export type KEdge = { i: number; s: number; t: number; type: string; zh: string; props: Record<string, string> }

const R = raw as unknown as Raw
export const META = R.meta
export const LABELS = R.labels
export const TYPES = R.types
export const NODES: KNode[] = R.nodes.map(([id, l, name, props, sources, caption], i) => ({ i, id, label: R.labels[l].key, zh: R.labels[l].zh, name, caption: caption || name, props, sources }))
export const EDGES: KEdge[] = R.edges.map(([s, t, y, props], i) => ({ i, s, t, type: R.types[y].key, zh: R.types[y].zh, props }))
export const LABEL_ZH: Record<string, string> = Object.fromEntries(R.labels.map(l => [l.key, l.zh]))
export const TYPE_ZH: Record<string, string> = Object.fromEntries(R.types.map(t => [t.key, t.zh]))

/** 每个节点的相邻关系。 */
export const ADJ: number[][] = NODES.map(() => [])
for (const e of EDGES) {
  ADJ[e.s].push(e.i)
  ADJ[e.t].push(e.i)
}

export const COUNT_BY_LABEL: Record<string, number> = {}
for (const n of NODES) COUNT_BY_LABEL[n.label] = (COUNT_BY_LABEL[n.label] ?? 0) + 1
export const COUNT_BY_TYPE: Record<string, number> = {}
for (const e of EDGES) COUNT_BY_TYPE[e.type] = (COUNT_BY_TYPE[e.type] ?? 0) + 1

/** 图数据库界面式配色：每个标签一种颜色。琥珀色留给“待人工确认”。 */
const PALETTE: Record<string, [number, number, number]> = {
  Product: [0.86, 0.12, 195],
  RuleSection: [0.78, 0.11, 262],
  Rule: [0.7, 0.07, 262],
  Parameter: [0.8, 0.12, 305],
  CabinetType: [0.8, 0.13, 160],
  StandardList: [0.74, 0.1, 145],
  Part: [0.76, 0.1, 232],
  PartCategory: [0.84, 0.07, 222],
  Series: [0.74, 0.12, 285],
  Brand: [0.78, 0.12, 345],
  PointType: [0.74, 0.14, 22],
  MonitorGroup: [0.8, 0.1, 185],
  MonitorItem: [0.72, 0.07, 185],
  Function: [0.82, 0.13, 125],
  Algorithm: [0.7, 0.09, 125],
  ManualSection: [0.74, 0.06, 55],
  Term: [0.8, 0.03, 240],
}
export const color = (label: string, a = 1) => {
  const [l, c, h] = PALETTE[label] ?? [0.7, 0.02, 240]
  return a === 1 ? `oklch(${l} ${c} ${h})` : `oklch(${l} ${c} ${h} / ${a})`
}
export const RADIUS: Record<string, number> = { Product: 30, RuleSection: 24, CabinetType: 25, StandardList: 25, Series: 23, Brand: 21 }
export const radius = (n: KNode) => RADIUS[n.label] ?? (n.label === 'Part' || n.label === 'Rule' || n.label === 'MonitorItem' ? 17 : 19)

const byName = (label: string, name: string) => NODES.find(n => n.label === label && n.name === name)
const ofLabel = (label: string, f?: (n: KNode) => boolean) => NODES.filter(n => n.label === label && (!f || f(n))).map(n => n.i)
const neighbors = (i: number, types?: string[]) => {
  const out: number[] = []
  for (const ei of ADJ[i]) {
    const e = EDGES[ei]
    if (types && !types.includes(e.type)) continue
    out.push(e.s === i ? e.t : e.s)
  }
  return out
}
const uniq = (xs: (number | undefined)[]) => [...new Set(xs.filter((x): x is number => x !== undefined))]

export type View = { key: string; title: string; note: string; query: string; nodes: number[] }

/** 预设视图：像图数据库里常用的几条查询。 */
export function presetViews(): View[] {
  const cab = byName('Product', '群控柜')
  const sys = byName('Product', '群控系统')
  const plat = byName('Product', '海尔高效机房智控平台')
  const central = byName('CabinetType', '中央智控柜')
  // 规则原文点名了柜体的那些规则，把章节树和各柜体的标准清单连起来
  const cabRules = ofLabel('Rule', n => neighbors(n.i, ['MENTIONS']).some(m => NODES[m].label === 'CabinetType'))
  const ruleRoot = cab ? [cab.i, ...ofLabel('RuleSection'), ...cabRules, ...ofLabel('CabinetType'), ...ofLabel('StandardList')] : []
  const ctrlSeries = ofLabel('Series', n => n.name.includes('系列'))
  const ctrlParts = uniq(ctrlSeries.flatMap(s => neighbors(s, ['IN_SERIES'])))
  const vfdSeries = ofLabel('Series', n => !n.name.includes('系列'))
  const sizes = ofLabel('Part', n => n.props['条目类型'] === '柜体规格' && neighbors(n.i, ['FITS']).length > 0)
  const pointRoot = NODES.find(n => n.label === 'RuleSection' && n.name === '点表生成逻辑')
  const pointSecs = pointRoot ? neighbors(pointRoot.i, ['HAS_SECTION']) : []
  const groups = uniq(pointSecs.flatMap(s => neighbors(s, ['HAS_ITEM'])))
  const items = uniq(groups.flatMap(g => neighbors(g, ['HAS_ITEM'])))
  const centralList = central ? neighbors(central.i, ['HAS_LIST']).find(i => NODES[i].props['方案品牌'] === '正泰') : undefined
  const listParts = centralList !== undefined ? neighbors(centralList, ['CONTAINS']) : []
  const funcs = sys ? [sys.i, ...neighbors(sys.i, ['HAS_FUNCTION'])] : []
  const l1 = funcs.slice(1)
  const manual = plat ? [plat.i, ...neighbors(plat.i, ['HAS_MANUAL'])] : []
  const manual2 = uniq(manual.slice(1).flatMap(m => neighbors(m, ['HAS_SECTION'])))
  return [
    {
      key: 'rules',
      title: '选型规则主干',
      note: '群控柜选型逻辑的章节、点名柜体的规则、柜体类型和各柜体的标准清单',
      query: 'MATCH (p:产品 {name:"群控柜"})-[*1..4]-(n) WHERE n:规则章节 OR (n:选型规则)-[:提及]->(:柜体类型) OR n:柜体类型 OR n:标准清单 RETURN p, n',
      nodes: uniq(ruleRoot),
    },
    {
      key: 'controller',
      title: '控制器与点位类型',
      note: '西门子 1200 / 200SMART 与 PCS-600 / PCS-200 的系列、型号，以及可拆分使用的点位类型',
      query: 'MATCH (s:产品系列)<-[:属于系列]-(m:零部件) WHERE s.name CONTAINS "系列" RETURN s, m, (:点位类型)',
      nodes: uniq([...ctrlSeries, ...ctrlParts, ...ofLabel('PointType'), ...uniq(ctrlSeries.flatMap(s => neighbors(s, ['SERIES_OF'])))]),
    },
    {
      key: 'vfd',
      title: '变频器与柜体尺寸',
      note: '变频器各系列、品牌，以及每种柜体尺寸能容纳的变频器功率台数',
      query: 'MATCH (s:产品系列)-[:系列品牌]->(b:品牌)<-[:可容纳]-(c:零部件 {条目类型:"柜体规格"}) RETURN s, b, c',
      nodes: uniq([...vfdSeries, ...uniq(vfdSeries.flatMap(s => neighbors(s, ['SERIES_OF']))), ...sizes]),
    },
    {
      key: 'points',
      title: '点表生成逻辑',
      note: '主控、水泵、冷却塔三组点位：监控对象、监控点、点位类型和用到的选型参数',
      query: 'MATCH (r:规则章节 {name:"点表生成逻辑"})-[*1..3]->(m:监控点)-[:产生点位]->(t:点位类型) RETURN r, m, t',
      nodes: uniq([pointRoot?.i, ...pointSecs, ...groups, ...items, ...ofLabel('PointType', n => ['AI', 'AO', 'DI', 'DO'].includes(n.name))]),
    },
    {
      key: 'bom',
      title: '中央智控柜标准清单（正泰）',
      note: '一张标准清单里的全部零部件，关系上带序号、数量和备注',
      query: 'MATCH (c:柜体类型 {name:"中央智控柜"})-[:标准清单]->(l:标准清单 {方案品牌:"正泰"})-[r:包含]->(p:零部件) RETURN c, l, r, p',
      nodes: uniq([central?.i, centralList, ...listParts]),
    },
    {
      key: 'platform',
      title: '平台功能与使用说明',
      note: '群控系统一级功能菜单，与使用说明书里同名章节的对应',
      query: 'MATCH (f:平台功能)<-[:说明功能]-(m:说明书章节) RETURN f, m',
      nodes: uniq([...funcs, ...manual, ...manual2.filter(m => neighbors(m, ['DESCRIBES']).length > 0), ...l1]),
    },
  ]
}

export function labelView(label: string, limit = 40): View {
  const ids = ofLabel(label).slice(0, limit)
  return { key: `label:${label}`, title: LABEL_ZH[label], note: `${LABEL_ZH[label]}，共 ${COUNT_BY_LABEL[label]} 个${COUNT_BY_LABEL[label] > limit ? `，先显示 ${limit} 个` : ''}`, query: `MATCH (n:${LABEL_ZH[label]}) RETURN n LIMIT ${limit}`, nodes: ids }
}

export function typeView(type: string, limit = 30): View {
  const es = EDGES.filter(e => e.type === type).slice(0, limit)
  return {
    key: `type:${type}`,
    title: TYPE_ZH[type],
    note: `关系「${TYPE_ZH[type]}」，共 ${COUNT_BY_TYPE[type]} 条${COUNT_BY_TYPE[type] > limit ? `，先显示 ${limit} 条` : ''}`,
    query: `MATCH p=()-[r:${TYPE_ZH[type]}]->() RETURN p LIMIT ${limit}`,
    nodes: uniq(es.flatMap(e => [e.s, e.t])),
  }
}

export function nodeView(i: number, limit = 40): View {
  const n = NODES[i]
  const nb = uniq(neighbors(i)).slice(0, limit)
  return { key: `node:${n.id}`, title: n.name, note: `${n.zh}「${n.name}」和它的相邻节点`, query: `MATCH (n:${n.zh} {name:"${n.name}"})-[r]-(m) RETURN n, r, m LIMIT ${limit}`, nodes: [i, ...nb] }
}

const norm = (s: string) => s.toLowerCase().replace(/[\s\-_/()（）]/g, '')

/** 按名称、型号和属性搜索：名称命中排前。 */
export function search(q: string, limit = 12): KNode[] {
  const k = norm(q)
  if (!k) return []
  const hits: [number, KNode][] = []
  for (const n of NODES) {
    const name = norm(n.name)
    let score = name === k ? 0 : name.startsWith(k) ? 1 : name.includes(k) ? 2 : -1
    if (score < 0) {
      const p = Object.values(n.props).find(v => norm(v).includes(k))
      if (p) score = 3
    }
    if (score >= 0) hits.push([score * 1000 + n.name.length, n])
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, limit).map(h => h[1])
}

/** 一组节点之间的全部关系（图数据库返回节点后自动连上它们之间的关系）。 */
export function edgesAmong(ids: Set<number>) {
  return EDGES.filter(e => ids.has(e.s) && ids.has(e.t))
}

export { neighbors }
