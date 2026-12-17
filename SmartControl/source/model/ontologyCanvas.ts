/**
 * 产品本体画布（图谱页「当前画布」）的导出与导入。
 * 导出的是用户拖动、展开或收起之后的当前视图，打成一个 zip：
 *   给程序读的（导入用）：view.json（节点、位置、是否钉住、由谁展开、缩放与平移）、manifest.json（格式、本体结构、文件清单）；
 *   给人看的：画布.png、画布.svg（画布上的全部节点）、表格/节点.csv、表格/链接.csv、说明.txt。
 * 导入时本体结构（版本号和结构指纹）必须与当前图谱一致，一致才在画布上显示导入的视图，不一致就不导入。
 */
import { ACTIONS, COUNTS, LINKS, META, NODES, TYPES, TYPE_BY_KEY, childrenOf, edgesAmong, type ONode } from './ontology'
import { canonical, sha256 } from './schema'
import { beijing, csv, fromUtf8, makeZip, readZip, safeName, timeText } from './files'

export const ONTO_CANVAS_FORMAT = 'smartcontrol.ontology-canvas/1'
const SCHEMA_CANVAS_FORMAT = 'smartcontrol.schema-canvas/1'

/** 画布上有哪些节点、谁展开了谁（收起时一起收）、哪些节点已展开。 */
export type CanvasState = { ids: number[]; owner: Map<number, number>; expanded: Set<number> }
/** 画布此刻的样子：画布尺寸、缩放与平移、每个节点的位置和是否钉住（拖动过的节点钉在放下的位置）。 */
export type NodePos = { x: number; y: number; pinned: boolean }
export type CanvasSnap = { w: number; h: number; view: { x: number; y: number; k: number }; pos: Map<number, NodePos> }
export type ViewMeta = { key: string; title: string; note: string; query: string }

type ViewNode = { id: string; name: string; x: number; y: number; pinned: boolean; open: boolean; under: string | null }
export type ViewFile = {
  format: string
  exportedAt: string
  schema: { version: string; fingerprint: string }
  data: { generated: string; objects: number; links: number }
  view: ViewMeta
  canvas: { width: number; height: number; x: number; y: number; zoom: number }
  nodes: ViewNode[]
}

// ---------------------------------------------------------------------------- 本体结构
let schemaId: { version: string; fingerprint: string } | null = null
/** 当前图谱的本体结构：版本号 + 结构指纹（对象类型、属性、链接类型、动作类型的定义，不含条数和实例）。 */
export function currentSchema() {
  if (!schemaId) {
    const types = TYPES.map(({ count: _c, quote: _q, ...t }) => t)
    const links = LINKS.map(({ count: _c, ...l }) => l)
    const actions = ACTIONS.map(({ rules: _r, paramObjs: _p, ...a }) => a)
    schemaId = { version: META.结构版本, fingerprint: sha256(canonical({ types, links, actions })).slice(0, 16) }
  }
  return schemaId
}

/** 节点在文件里的 ID：对象类型 type:键，动作 action:键，产品分组 group:名称，对象 object:对象 ID。 */
export const refOf = (n: ONode) => (n.kind === 'group' ? n.key : `${n.kind}:${n.key}`)
let refMap: Map<string, number> | null = null
const nodeByRef = (r: string) => (refMap ??= new Map(NODES.map(n => [refOf(n), n.i]))).get(r)

const KIND_ZH = { type: '对象类型', group: '产品分组', action: '动作类型', object: '对象' } as const
const STYLE_ZH = { schema: '结构（链接类型、子类型）', action: '动作（读取、产出、依据）', instance: '实例（类型 → 对象）', link: '对象之间的链接' } as const
const kindZh = (n: ONode) => (n.kind === 'type' ? n.zh : KIND_ZH[n.kind])
const r1 = (v: number) => Math.round(v * 10) / 10
const r4 = (v: number) => Math.round(v * 10000) / 10000

// ---------------------------------------------------------------------------- 导出
export type CanvasPicture = { svg: string; w: number; h: number }

export function buildCanvasZip(e: { state: CanvasState; snap: CanvasSnap; view: ViewMeta; picture: CanvasPicture | null; png: Uint8Array | null }) {
  const t = beijing()
  const schema = currentSchema()
  const ids = e.state.ids.filter(i => e.snap.pos.has(i))
  const edges = edgesAmong(new Set(ids))
  const nodes: ViewNode[] = ids.map(i => {
    const p = e.snap.pos.get(i)!
    const by = e.state.owner.get(i)
    return { id: refOf(NODES[i]), name: NODES[i].name, x: r1(p.x), y: r1(p.y), pinned: p.pinned, open: e.state.expanded.has(i), under: by !== undefined ? refOf(NODES[by]) : null }
  })
  const file: ViewFile = {
    format: ONTO_CANVAS_FORMAT,
    exportedAt: t.iso,
    schema,
    data: { generated: META.生成时间, objects: COUNTS.objects, links: COUNTS.links },
    view: e.view,
    canvas: { width: r1(e.snap.w), height: r1(e.snap.h), x: r1(e.snap.view.x), y: r1(e.snap.view.y), zoom: r4(e.snap.view.k) },
    nodes,
  }
  const pinned = nodes.filter(n => n.pinned).length
  const expanded = nodes.filter(n => n.open).length

  const nodeRows = ids.map((i, k) => {
    const n = NODES[i]
    const p = e.snap.pos.get(i)!
    const kids = childrenOf(i).length
    const by = e.state.owner.get(i)
    return [
      k + 1,
      refOf(n),
      n.name,
      kindZh(n),
      n.kind === 'object' ? (TYPE_BY_KEY[n.typeKey]?.zh ?? n.typeKey) : n.kind === 'type' && TYPE_BY_KEY[n.key]?.parent ? `产品 › ${TYPE_BY_KEY[n.key].basic || 'Excel 条目'}` : '',
      kids,
      kids ? (e.state.expanded.has(i) ? '已展开' : '未展开') : '',
      by !== undefined ? NODES[by].name : '',
      r1(p.x),
      r1(p.y),
      p.pinned,
      Object.entries(n.props)
        .map(([a, b]) => `${a}：${b}`)
        .join('；'),
      n.sources.join('；'),
    ]
  })
  const linkRows = edges.map((x, k) => [
    k + 1,
    NODES[x.s].name,
    refOf(NODES[x.s]),
    x.zh,
    NODES[x.t].name,
    refOf(NODES[x.t]),
    STYLE_ZH[x.style],
    Object.entries(x.props)
      .map(([a, b]) => `${a}：${b}`)
      .join('；'),
  ])
  const files: { path: string; data: Uint8Array | string; desc: string }[] = [{ path: 'view.json', data: JSON.stringify(file, null, 1) + '\n', desc: '视图数据，导入用' }]
  if (e.png) files.push({ path: '画布.png', data: e.png, desc: '当前画布上全部节点的图片' })
  if (e.picture) files.push({ path: '画布.svg', data: e.picture.svg, desc: '同一张图的矢量版，可在浏览器里打开，或插入 PPT、Word' })
  files.push(
    { path: '表格/节点.csv', data: csv(['序号', '节点 ID', '名称', '种类', '所属类型', '下层节点数', '展开状态', '由谁展开', 'X', 'Y', '拖动后钉住', '属性', '出处'], nodeRows), desc: '画布上的节点：种类、所属类型、展开状态、位置、属性、出处（Excel 可直接打开）' },
    { path: '表格/链接.csv', data: csv(['序号', '起点', '起点 ID', '链接', '终点', '终点 ID', '类别', '属性'], linkRows), desc: '这些节点之间的链接' },
  )
  const readme = [
    `产品本体画布（导出于 ${t.text}，北京时间）`,
    '',
    '这是 SmartControl 演示「产品本体」页的当前视图：拖动、展开或收起之后画布上的节点、位置、缩放和平移。',
    `本体结构：${schema.version}（结构指纹 ${schema.fingerprint}）`,
    `视图：${e.view.title}`,
    `节点 ${nodes.length} 个（拖动后钉住 ${pinned} 个，已展开 ${expanded} 个），链接 ${edges.length} 条。`,
    '',
    '文件',
    ...files.map(f => `  ${f.path}　${f.desc}`),
    '  manifest.json　文件清单、格式和本体结构',
    '',
    '怎么导入',
    '  打开产品本体页，在右栏「当前画布」（手机上点顶部的「画布」）里点「导入画布」，选这个 zip。',
    `  本体结构与导出时一致（版本 ${schema.version}、结构指纹相同）才会导入，画布按导出时的位置、展开状态和缩放显示；`,
    '  结构不一致时不导入，画布保持原样。',
    '',
  ].join('\r\n')
  files.push({ path: '说明.txt', data: '﻿' + readme, desc: '说明' })
  const enc = new TextEncoder()
  const manifest = {
    format: ONTO_CANVAS_FORMAT,
    title: '产品本体画布',
    app: 'SmartControl 高效机房群控演示',
    exportedAt: t.iso,
    schema,
    data: file.data,
    view: { key: e.view.key, title: e.view.title },
    counts: { nodes: nodes.length, links: edges.length, pinned, expanded },
    files: files.map(f => ({ path: f.path, bytes: typeof f.data === 'string' ? enc.encode(f.data).length : f.data.length, desc: f.desc })),
  }
  const bytes = makeZip([{ path: 'manifest.json', data: JSON.stringify(manifest, null, 1) + '\n' }, ...files.map(f => ({ path: f.path, data: f.data }))])
  const name = `产品本体画布-${safeName(e.view.title)}-${schema.version}-${t.stamp}.zip`
  return { name, bytes, nodes: nodes.length, links: edges.length, pinned, expanded, png: !!e.png }
}

// ---------------------------------------------------------------------------- 导入
const parse = (text: string, what: string) => {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${what} 不是有效的 JSON`)
  }
}

/** 读出 zip（或单独的 view.json）里的视图；格式不对时抛出说明原因的错误。 */
export function readCanvasFile(fileName: string, bytes: Uint8Array): ViewFile {
  const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
  let j: unknown
  if (isZip) {
    const files = readZip(bytes)
    const paths = [...files.keys()]
    const vPath = paths.filter(p => p === 'view.json' || p.endsWith('/view.json')).sort((a, b) => a.length - b.length)[0]
    const mPath = paths.filter(p => p === 'manifest.json' || p.endsWith('/manifest.json')).sort((a, b) => a.length - b.length)[0]
    const manifest = mPath ? (parse(fromUtf8(files.get(mPath)!), 'manifest.json') as { format?: string }) : null
    if (manifest?.format === SCHEMA_CANVAS_FORMAT) throw new Error('这是本体结构编辑器以前导出的结构草稿，不是图谱画布。结构草稿请在本体结构编辑器的「保存与回退 › 从文件导入」里导入')
    if (!vPath) throw new Error('压缩包里没有 view.json：不是从产品本体「导出画布」得到的文件')
    j = parse(fromUtf8(files.get(vPath)!), 'view.json')
  } else {
    try {
      j = JSON.parse(fromUtf8(bytes))
    } catch {
      throw new Error(/\.zip$/i.test(fileName) ? '这个文件不是有效的 zip 压缩包，或者已经损坏' : '认不出这个文件：请选产品本体「导出画布」得到的 zip')
    }
  }
  const f = (j ?? {}) as Partial<ViewFile>
  if (f.format !== ONTO_CANVAS_FORMAT) throw new Error(`认不出这个文件：请选产品本体「导出画布」得到的 zip${f.format ? `（这个文件的格式是 ${f.format}）` : ''}`)
  if (!Array.isArray(f.nodes) || !f.schema || !f.canvas) throw new Error('view.json 缺少节点、本体结构或画布信息')
  return f as ViewFile
}

export type CanvasLoad = { state: CanvasState; snap: CanvasSnap; view: ViewMeta; exportedAt: string; nodes: number; missing: number; notes: string[] }

const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

/** 核对本体结构并换算成画布的状态；结构不一致时抛出错误，不导入。 */
export function loadCanvas(f: ViewFile): CanvasLoad {
  const cur = currentSchema()
  const v = String(f.schema.version ?? '')
  if (v !== cur.version) throw new Error(`本体结构不一致。这个画布是在本体结构 ${v || '（未记录版本）'} 下导出的，当前图谱是 ${cur.version}，不能导入`)
  if (f.schema.fingerprint !== cur.fingerprint) throw new Error(`本体结构不一致。版本号同为 ${v}，但对象类型、链接类型或动作类型的定义不同（结构指纹 ${f.schema.fingerprint} ≠ ${cur.fingerprint}），不能导入`)
  const ids: number[] = []
  const pos = new Map<number, NodePos>()
  const seen = new Set<number>()
  let missing = 0
  for (const n of f.nodes.slice(0, 5000)) {
    const i = n && typeof n.id === 'string' ? nodeByRef(n.id) : undefined
    if (i === undefined || !num(n.x, -1e6, 1e6) || !num(n.y, -1e6, 1e6)) {
      missing++
      continue
    }
    if (seen.has(i)) continue
    seen.add(i)
    ids.push(i)
    pos.set(i, { x: n.x, y: n.y, pinned: !!n.pinned })
  }
  if (!ids.length) throw new Error('画布上的节点在当前数据里一个都找不到，不能导入')
  const owner = new Map<number, number>()
  const expanded = new Set<number>()
  for (const n of f.nodes) {
    const i = typeof n?.id === 'string' ? nodeByRef(n.id) : undefined
    if (i === undefined || !seen.has(i)) continue
    if (n.open) expanded.add(i)
    const by = typeof n.under === 'string' ? nodeByRef(n.under) : undefined
    if (by !== undefined && seen.has(by) && by !== i) owner.set(i, by)
  }
  const c = f.canvas
  const w = num(c.width, 50, 20000) ? c.width : 1000
  const h = num(c.height, 50, 20000) ? c.height : 700
  const k = num(c.zoom, 0.05, 5) ? c.zoom : 1
  const view = { x: num(c.x, -1e7, 1e7) ? c.x : 0, y: num(c.y, -1e7, 1e7) ? c.y : 0, k }
  const notes: string[] = []
  const gen = f.data?.generated
  if (missing) notes.push(`${missing} 个节点在当前数据里找不到，已略过${gen && gen !== META.生成时间 ? `（当前数据生成于 ${META.生成时间}，画布导出时的数据生成于 ${gen}）` : ''}。`)
  const meta = f.view ?? ({} as ViewMeta)
  return {
    state: { ids, owner, expanded },
    snap: { w, h, view, pos },
    view: { key: String(meta.key ?? ''), title: String(meta.title ?? '视图'), note: String(meta.note ?? ''), query: String(meta.query ?? '') },
    exportedAt: f.exportedAt ? timeText(f.exportedAt) : '',
    nodes: ids.length,
    missing,
    notes,
  }
}

// ---------------------------------------------------------------------------- 图片
/** OKLCH → sRGB：导出的 SVG 用 rgb() 写颜色，PPT、看图软件也能正确显示。 */
function oklchToRgb(L: number, C: number, H: number): [number, number, number] {
  const hr = (H * Math.PI) / 180
  const a = C * Math.cos(hr)
  const b = C * Math.sin(hr)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  const g = (x: number) => Math.round(Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)) * 255)
  return [g(lin[0]), g(lin[1]), g(lin[2])]
}
export const portableColors = (svg: string) =>
  svg.replace(/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)(%?))?\s*\)/g, (_m, L: string, C: string, H: string, A?: string, pct?: string) => {
    const [r, g, b] = oklchToRgb(Number(L), Number(C), Number(H))
    if (A === undefined) return `rgb(${r},${g},${b})`
    return `rgba(${r},${g},${b},${pct ? Number(A) / 100 : Number(A)})`
  })

/** 把 SVG 画成 PNG（最多约 1600 万像素）；画不出来时返回 null，导出照常进行。 */
export async function svgToPng(p: CanvasPicture): Promise<Uint8Array | null> {
  const scale = Math.max(0.25, Math.min(2, 8000 / p.w, 8000 / p.h, Math.sqrt(16_000_000 / (p.w * p.h))))
  const url = URL.createObjectURL(new Blob([p.svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    await new Promise((ok, no) => {
      img.onload = ok
      img.onerror = no
      img.src = url
    })
    const c = document.createElement('canvas')
    c.width = Math.round(p.w * scale)
    c.height = Math.round(p.h * scale)
    const g = c.getContext('2d')
    if (!g) return null
    g.scale(scale, scale)
    g.drawImage(img, 0, 0, p.w, p.h)
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png'))
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}
