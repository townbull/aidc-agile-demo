/**
 * 结构报告输出成 PDF：自己排版（A4，表格跨页重复表头、过长的行跨页续排，页眉页脚，书签）。
 * 中文用 PDF 的标准中文字体 STSong-Light（UniGB-UCS2-H，不嵌入字体：阅读器用系统宋体显示，文件小，文字可以选中、搜索），
 * 英文和数字用 Helvetica，标识用 Courier；内容流用 Flate 压缩。不在 GBK 里的字符换成近似字符。
 */
import { zlibSync } from 'fflate'
import { runOf, type Block, type Inl, type ReportDoc, type Tone } from './report'

const PW = 595.28,
  PH = 841.89
const ML = 50,
  MR = 50,
  MT = 62,
  MB = 56
const CW = PW - ML - MR
const BOTTOM = PH - MB

type RGB = [number, number, number]
const hex = (h: string): RGB => [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]
const C = { ink: hex('1F2328'), ink2: hex('4B5563'), muted: hex('6B7280'), line: hex('D0D5DD'), soft: hex('F1F3F6'), accent: hex('2563EB'), ok: hex('15803D'), warn: hex('B45309'), danger: hex('B91C1C') }
const TONE: Record<Tone, RGB> = { muted: C.muted, accent: C.accent, ok: C.ok, warn: C.warn, danger: C.danger }
const n3 = (v: number) => (Math.round(v * 1000) / 1000).toString()
const rgb = (c: RGB) => c.map(n3).join(' ')

// Helvetica 的字宽（AFM，字符 32～126，WinAnsiEncoding）
const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
]

type Font = 'cjk' | 'sans' | 'mono'
const FONT_RES: Record<Font, string> = { cjk: 'F1', sans: 'F2', mono: 'F3' }

// ---------------------------------------------------------------------------- 字符：GBK 范围外的换成近似字符
let GBK: Set<number> | null = null
function gbk(): Set<number> {
  if (GBK) return GBK
  const set = new Set<number>()
  try {
    const dec = new TextDecoder('gbk')
    const pairs: number[] = []
    for (let a = 0x81; a <= 0xfe; a++) for (let b = 0x40; b <= 0xfe; b++) if (b !== 0x7f) pairs.push(a, b)
    const s = dec.decode(new Uint8Array(pairs))
    for (const ch of s) {
      const c = ch.codePointAt(0)!
      if (c !== 0xfffd && c <= 0xffff && !(c >= 0xe000 && c <= 0xf8ff)) set.add(c)
    }
  } catch {
    /* 浏览器没有 gbk 解码器：只认常用汉字和全角符号 */
  }
  GBK = set
  return set
}
const ALT: Record<string, string> = { '›': '>', '‹': '<', '»': '>>', '«': '<<', '•': '·', '‣': '·', '✓': '√', '✔': '√', '✗': '×', '✕': '×', '✘': '×', '–': '-', '−': '-', '‐': '-', '↳': '-', ' ': ' ', ' ': ' ', '​': '', '﻿': '' }
function clean(text: string): string {
  const set = gbk()
  let out = ''
  for (const ch of text.replace(/\t/g, '    ')) {
    const c = ch.codePointAt(0)!
    if (c === 10) out += '\n'
    else if (c < 32 || c === 127) continue
    else if (c < 127) out += ch
    else if (ALT[ch] !== undefined) out += ALT[ch]
    else if (c <= 0xffff && (set.size ? set.has(c) : (c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3000 && c <= 0x303f) || (c >= 0xff00 && c <= 0xffef))) out += ch
    else out += '?'
  }
  return out
}

// ---------------------------------------------------------------------------- 排版：断行
type Style = { size: number; color: RGB; bold: boolean; mono: boolean }
type Item = { ch: string; code: number; font: Font; w: number; st: Style }
type Seg = { text: string; font: Font; st: Style; x: number }
type Line = { segs: Seg[]; w: number }

const NO_START = new Set('，。、；：！？）】」』》〉”’…%,.;:!?)]}～·'.split(''))
const NO_END = new Set('（【「『《〈“‘([{'.split(''))

const widthOf = (code: number, font: Font, size: number) => (font === 'cjk' ? size : font === 'mono' ? 0.6 * size : (HELV[code - 32] / 1000) * size)

function itemsOf(runs: { text: string; st: Style }[]): Item[][] {
  const paras: Item[][] = [[]]
  for (const r of runs)
    for (const ch of clean(r.text)) {
      if (ch === '\n') {
        paras.push([])
        continue
      }
      const code = ch.charCodeAt(0)
      const font: Font = code >= 32 && code <= 126 ? (r.st.mono ? 'mono' : 'sans') : 'cjk'
      paras[paras.length - 1].push({ ch, code, font, w: widthOf(code, font, r.st.size), st: r.st })
    }
  return paras
}

const isSpace = (it: Item) => it.ch === ' '
function canBreakBefore(a: Item[], i: number): boolean {
  if (i <= 0 || i >= a.length) return false
  const p = a[i - 1],
    c = a[i]
  if (NO_START.has(c.ch) || NO_END.has(p.ch)) return false
  if (isSpace(p)) return true
  if (isSpace(c)) return false
  if (p.font === 'cjk' || c.font === 'cjk') return true
  return '/-_.,;'.includes(p.ch) // 很长的英文（路径、标识）在这些符号后可以断开
}

function wrap(runs: { text: string; st: Style }[], maxW: number): Line[] {
  const lines: Line[] = []
  for (const items of itemsOf(runs)) {
    if (!items.length) {
      lines.push({ segs: [], w: 0 })
      continue
    }
    let start = 0
    while (start < items.length) {
      while (start < items.length && isSpace(items[start])) start++
      if (start >= items.length) break
      let w = 0,
        i = start,
        cut = -1
      for (; i < items.length; i++) {
        if (i > start && canBreakBefore(items, i)) cut = i
        if (w + items[i].w > maxW && i > start) break
        w += items[i].w
      }
      let end = i >= items.length ? items.length : cut > start ? cut : i
      if (end <= start) end = start + 1
      lines.push(toLine(items.slice(start, end)))
      start = end
    }
  }
  return lines
}

function toLine(items: Item[]): Line {
  while (items.length && isSpace(items[items.length - 1])) items = items.slice(0, -1)
  const segs: Seg[] = []
  let x = 0
  for (const it of items) {
    const last = segs[segs.length - 1]
    if (last && last.font === it.font && last.st === it.st) last.text += it.ch
    else segs.push({ text: it.ch, font: it.font, st: it.st, x })
    x += it.w
  }
  return { segs, w: x }
}

// ---------------------------------------------------------------------------- 页面
type Outline = { title: string; level: number; page: number; y: number }

class Pager {
  pages: string[][] = []
  outlines: Outline[] = []
  y = MT
  constructor() {
    this.newPage()
  }
  get ops() {
    return this.pages[this.pages.length - 1]
  }
  newPage() {
    this.pages.push([])
    this.y = MT
  }
  room() {
    return BOTTOM - this.y
  }
  ensure(h: number) {
    if (this.y + h > BOTTOM && this.y > MT + 0.5) this.newPage()
  }
  /** 在 (x, 行顶 top) 画一行，行高 lead。 */
  line(l: Line, x: number, top: number, lead: number) {
    if (!l.segs.length) return
    const out: string[] = ['BT']
    for (const s of l.segs) {
      const base = PH - (top + lead / 2 + s.st.size * 0.36)
      out.push(`/${FONT_RES[s.font]} ${n3(s.st.size)} Tf`, `${rgb(s.st.color)} rg`)
      if (s.st.bold) out.push(`2 Tr ${n3(Math.max(0.12, s.st.size * 0.017))} w ${rgb(s.st.color)} RG`)
      else out.push('0 Tr')
      out.push(`1 0 0 1 ${n3(x + s.x)} ${n3(base)} Tm`, `${encode(s.text, s.font)} Tj`)
    }
    out.push('ET')
    this.ops.push(out.join('\n'))
  }
  rect(x: number, top: number, w: number, h: number, fill: RGB) {
    this.ops.push(`${rgb(fill)} rg ${n3(x)} ${n3(PH - top - h)} ${n3(w)} ${n3(h)} re f`)
  }
  hline(x1: number, x2: number, top: number, color: RGB, width = 0.5) {
    this.ops.push(`${rgb(color)} RG ${n3(width)} w ${n3(x1)} ${n3(PH - top)} m ${n3(x2)} ${n3(PH - top)} l S`)
  }
  vline(x: number, t1: number, t2: number, color: RGB, width = 0.5) {
    this.ops.push(`${rgb(color)} RG ${n3(width)} w ${n3(x)} ${n3(PH - t1)} m ${n3(x)} ${n3(PH - t2)} l S`)
  }
  dot(cx: number, cy: number, r: number, color: RGB) {
    const k = 0.5523 * r,
      y = PH - cy
    this.ops.push(
      `${rgb(color)} rg ${n3(cx + r)} ${n3(y)} m ${n3(cx + r)} ${n3(y + k)} ${n3(cx + k)} ${n3(y + r)} ${n3(cx)} ${n3(y + r)} c ${n3(cx - k)} ${n3(y + r)} ${n3(cx - r)} ${n3(y + k)} ${n3(cx - r)} ${n3(y)} c ${n3(cx - r)} ${n3(y - k)} ${n3(cx - k)} ${n3(y - r)} ${n3(cx)} ${n3(y - r)} c ${n3(cx + k)} ${n3(y - r)} ${n3(cx + r)} ${n3(y - k)} ${n3(cx + r)} ${n3(y)} c f`,
    )
  }
}

function encode(text: string, font: Font): string {
  if (font === 'cjk') {
    let h = '<'
    for (const ch of text) h += ch.charCodeAt(0).toString(16).padStart(4, '0')
    return h + '>'
  }
  return '(' + text.replace(/[\\()]/g, m => '\\' + m) + ')'
}

// ---------------------------------------------------------------------------- 块
const ST = (size: number, o: Partial<Style> = {}): Style => ({ size, color: C.ink, bold: false, mono: false, ...o })
const styleCache = new Map<string, Style>()
function styled(xs: Inl[], base: Style): { text: string; st: Style }[] {
  return xs.map(i => {
    const r = runOf(i)
    const st: Style = { size: r.mono ? base.size * 0.94 : base.size, color: r.tone ? TONE[r.tone] : r.mono ? C.ink2 : base.color, bold: !!r.bold || base.bold, mono: !!r.mono }
    const k = `${st.size}|${st.color.join(',')}|${st.bold}|${st.mono}`
    let s = styleCache.get(k)
    if (!s) styleCache.set(k, (s = st))
    return { text: r.text, st: s }
  })
}

function paragraph(pg: Pager, xs: Inl[], o: { size: number; color?: RGB; bold?: boolean; lead?: number; x?: number; w?: number; after?: number }) {
  const lead = o.lead ?? o.size * 1.6
  const x = o.x ?? ML,
    w = o.w ?? CW
  for (const l of wrap(styled(xs, ST(o.size, { color: o.color ?? C.ink, bold: o.bold })), w)) {
    pg.ensure(lead)
    pg.line(l, x, pg.y, lead)
    pg.y += lead
  }
  pg.y += o.after ?? 0
}

type Cell = { lines: Line[]; fill: RGB | null }
const PAD_H = 4.5,
  PAD_V = 3.5

/** 表格：列宽按比例；表头每页重复；一行太长时跨页续排。 */
function drawTable(pg: Pager, widths: number[], head: Inl[][] | null, rows: { cells: Inl[][]; fills?: (RGB | null)[]; size?: number; bold?: boolean[] }[], o: { size?: number } = {}) {
  const size = o.size ?? 8.4
  const lead = size * 1.45
  const total = widths.reduce((a, b) => a + b, 0)
  const cols = widths.map(w => (w / total) * CW)
  const xs = cols.reduce<number[]>((a, w, i) => [...a, a[i] + w], [ML])
  const layout = (cells: Inl[][], fills: (RGB | null)[] | undefined, bold: boolean, sz: number): Cell[] =>
    cells.map((c, i) => ({ lines: wrap(styled(c, ST(sz, { bold })), cols[i] - 2 * PAD_H), fill: fills?.[i] ?? null }))
  const headCells = head ? layout(head, head.map(() => C.soft), false, size) : null
  const headH = headCells ? Math.max(...headCells.map(c => c.lines.length)) * lead + 2 * PAD_V : 0

  const drawPart = (cells: Cell[], from: number, count: number, lead2: number) => {
    const h = count * lead2 + 2 * PAD_V
    const top = pg.y
    cells.forEach((c, i) => {
      if (c.fill) pg.rect(xs[i], top, cols[i], h, c.fill)
    })
    cells.forEach((c, i) => {
      c.lines.slice(from, from + count).forEach((l, k) => pg.line(l, xs[i] + PAD_H, top + PAD_V + k * lead2, lead2))
    })
    pg.hline(ML, ML + CW, top, C.line)
    pg.hline(ML, ML + CW, top + h, C.line)
    for (const x of xs) pg.vline(x, top, top + h, C.line)
    pg.y += h
  }
  const drawHead = () => {
    if (headCells) drawPart(headCells, 0, Math.max(...headCells.map(c => c.lines.length)), lead)
  }
  pg.ensure(headH + lead + 2 * PAD_V)
  drawHead()
  for (const r of rows) {
    const sz = r.size ?? size
    const lead2 = sz * 1.45
    const cells = r.cells.map((c, i) => ({ lines: wrap(styled(c, ST(sz, { bold: r.bold?.[i] })), cols[i] - 2 * PAD_H), fill: r.fills?.[i] ?? null }))
    const n = Math.max(1, ...cells.map(c => c.lines.length))
    let from = 0
    while (from < n) {
      const fit = Math.floor((pg.room() - 2 * PAD_V) / lead2)
      const rest = n - from
      // 放得下整行就整行放；放不下时，矮的行整行挪到下一页，高的行先放一部分
      if (fit >= rest) {
        drawPart(cells, from, rest, lead2)
        break
      }
      if (fit >= 3 && rest > 6) {
        drawPart(cells, from, fit, lead2)
        from += fit
      }
      pg.newPage()
      drawHead()
    }
  }
  pg.y += 8
}

function block(pg: Pager, b: Block) {
  switch (b.k) {
    case 'h': {
      const size = b.level === 1 ? 15 : b.level === 2 ? 12 : 10.5
      const before = b.level === 1 ? 20 : b.level === 2 ? 12 : 9
      const keep = b.level === 1 ? 110 : b.level === 2 ? 80 : 64
      if (pg.room() < keep + before) pg.newPage()
      else if (pg.y > MT + 1) pg.y += before
      const lead = size * 1.5
      const xs: Inl[] = [{ text: b.text, bold: true }]
      if (b.sub) xs.push({ text: `  ${b.sub}`, mono: true, tone: 'muted' })
      if (b.tag) xs.push({ text: `  ${b.tag.text}`, tone: b.tag.tone })
      pg.outlines.push({ title: b.text + (b.sub ? `（${b.sub}）` : ''), level: b.level, page: pg.pages.length - 1, y: pg.y })
      const lines = wrap(styled(xs, ST(size)), CW)
      for (const l of lines) {
        pg.line(l, ML, pg.y, lead)
        pg.y += lead
      }
      if (b.level === 1) {
        pg.hline(ML, ML + CW, pg.y + 2, C.ink, 1)
        pg.y += 10
      } else pg.y += b.level === 2 ? 4 : 2
      return
    }
    case 'p':
      paragraph(pg, b.runs, { size: b.small ? 8.4 : 9.4, color: b.tone ? TONE[b.tone] : C.ink, after: 5 })
      return
    case 'note': {
      const size = 9
      const lead = size * 1.55
      const lines = wrap(styled(b.runs, ST(size)), CW - 18)
      const h = lines.length * lead + 10
      pg.ensure(Math.min(h, 3 * lead + 10))
      const top = pg.y
      pg.rect(ML, top, CW, h, C.soft)
      pg.rect(ML, top, 2.2, h, TONE[b.tone])
      lines.forEach((l, i) => pg.line(l, ML + 12, top + 5 + i * lead, lead))
      pg.y += h + 8
      return
    }
    case 'list': {
      const size = 9.4
      const lead = size * 1.55
      for (const it of b.items) {
        const lines = wrap(styled(it, ST(size)), CW - 14)
        lines.forEach((l, i) => {
          pg.ensure(lead)
          if (i === 0) pg.dot(ML + 4.5, pg.y + lead / 2, 1.4, C.ink2)
          pg.line(l, ML + 14, pg.y, lead)
          pg.y += lead
        })
        pg.y += 1.5
      }
      pg.y += 4
      return
    }
    case 'kv':
      drawTable(
        pg,
        [1.25, 6],
        null,
        b.rows.map(([k, v]) => ({ cells: [[{ text: k, tone: 'muted' }], v], fills: [C.soft, null] })),
        { size: 8.8 },
      )
      return
    case 'stats': {
      const per = 4
      const rows: { cells: Inl[][]; size?: number; bold?: boolean[] }[] = []
      for (let i = 0; i < b.items.length; i += per) {
        const chunk = b.items.slice(i, i + per)
        while (chunk.length < per) chunk.push(['', ''])
        rows.push({ cells: chunk.map(([k]) => [{ text: k, tone: 'muted' }]), size: 8 })
        rows.push({ cells: chunk.map(([, v]) => [{ text: v, bold: true }]), size: 13 })
      }
      drawStats(pg, rows)
      return
    }
    case 'table':
      drawTable(
        pg,
        b.cols.map(c => c.w),
        b.cols.map(c => [c.title]),
        b.rows.map(r => ({ cells: r })),
      )
      return
  }
}

/** 统计数字：标签和数字两行一组，不画中间的横线。 */
function drawStats(pg: Pager, rows: { cells: Inl[][]; size?: number }[]) {
  const cols = 4,
    w = CW / cols
  for (let r = 0; r < rows.length; r += 2) {
    const label = rows[r],
      value = rows[r + 1]
    const h = 8 * 1.5 + 13 * 1.45 + 14
    pg.ensure(h)
    const top = pg.y
    for (let i = 0; i < cols; i++) {
      const x = ML + i * w
      const l1 = wrap(styled(label.cells[i], ST(8)), w - 16)[0]
      const l2 = wrap(styled(value.cells[i], ST(13)), w - 16)[0]
      if (l1) pg.line(l1, x + 9, top + 6, 8 * 1.5)
      if (l2) pg.line(l2, x + 9, top + 6 + 8 * 1.5, 13 * 1.45)
    }
    pg.hline(ML, ML + CW, top, C.line)
    pg.hline(ML, ML + CW, top + h, C.line)
    for (let i = 0; i <= cols; i++) pg.vline(ML + i * w, top, top + h, C.line)
    pg.y += h
  }
  pg.y += 10
}

// ---------------------------------------------------------------------------- 文件
const latin1 = (s: string) => {
  const b = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff
  return b
}
const utf16 = (s: string) => {
  let h = '<FEFF'
  for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase()
  return h + '>'
}
function pdfDate(d: Date) {
  const b = new Date(d.getTime() + 8 * 3600_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `(D:${b.getUTCFullYear()}${p(b.getUTCMonth() + 1)}${p(b.getUTCDate())}${p(b.getUTCHours())}${p(b.getUTCMinutes())}${p(b.getUTCSeconds())}+08'00')`
}

function toUnicodeCMap(): string {
  const ranges: string[] = []
  for (let hi = 0; hi < 256; hi++) {
    if (hi >= 0xd8 && hi <= 0xdf) continue
    const h = hi.toString(16).padStart(2, '0').toUpperCase()
    ranges.push(`<${h}00> <${h}FF> <${h}00>`)
  }
  const blocks: string[] = []
  for (let i = 0; i < ranges.length; i += 100) blocks.push(`${Math.min(100, ranges.length - i)} beginbfrange\n${ranges.slice(i, i + 100).join('\n')}\nendbfrange`)
  return `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
${blocks.join('\n')}
endcmap
CMapName currentdict /CMap defineresource pop
end
end`
}

export function toPdf(d: ReportDoc, at = new Date()): Uint8Array {
  const pg = new Pager()
  // 封面信息：标题、副标题、元信息
  paragraph(pg, [{ text: d.title, bold: true }], { size: 20, lead: 30 })
  paragraph(pg, [d.subtitle], { size: 11.5, color: C.ink2, lead: 20, after: 8 })
  drawTable(
    pg,
    [1.25, 6],
    null,
    d.meta.map(([k, v]) => ({ cells: [[{ text: k, tone: 'muted' }], [v]], fills: [C.soft, null] })),
    { size: 8.8 },
  )
  pg.y += 4
  for (const b of d.blocks) block(pg, b)

  // 页眉、页脚
  const total = pg.pages.length
  const small = ST(7.6, { color: C.muted })
  pg.pages.forEach((ops, i) => {
    const save = pg.pages
    pg.pages = [ops]
    if (i > 0) {
      const t = wrap([{ text: d.title, st: small }], CW * 0.7)[0]
      if (t) pg.line(t, ML, 30, 12)
      pg.hline(ML, ML + CW, 44, C.line)
    }
    const f = wrap([{ text: d.footer, st: small }], CW * 0.7)[0]
    if (f) pg.line(f, ML, PH - 38, 12)
    const num = wrap([{ text: `第 ${i + 1} 页，共 ${total} 页`, st: small }], CW)[0]
    if (num) pg.line(num, ML + CW - num.w, PH - 38, 12)
    pg.pages = save
  })

  // 对象：1 目录 2 页树 3 中文字体 4 CID 字体 5 字体描述 6 ToUnicode 7 Helvetica 8 Courier 9 信息 10 书签根，之后每页两个对象，再之后是书签
  const objs: (string | { dict: string; data: Uint8Array })[] = []
  const pageObj = (i: number) => 11 + i * 2
  const kids = pg.pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ')
  const outlineStart = 11 + total * 2
  const ol = pg.outlines
  objs[1] = `<< /Type /Catalog /Pages 2 0 R${ol.length ? ' /Outlines 10 0 R /PageMode /UseOutlines' : ''} /Lang (zh-CN) /ViewerPreferences << /DisplayDocTitle true >> >>`
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${total} >>`
  objs[3] = '<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [4 0 R] /ToUnicode 6 0 R >>'
  objs[4] = '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 2 >> /FontDescriptor 5 0 R /DW 1000 /W [1 95 500] >>'
  objs[5] = '<< /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [-25 -254 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 93 >>'
  objs[6] = { dict: '', data: zlibSync(latin1(toUnicodeCMap())) }
  objs[7] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objs[8] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'
  const author = d.meta.find(m => m[0] === '编写人')?.[1] ?? ''
  objs[9] = `<< /Title ${utf16(d.title)} /Subject ${utf16(d.subtitle)} /Author ${utf16(author)} /Creator ${utf16('SmartControl 本体结构编辑器')} /Producer (SmartControl) /CreationDate ${pdfDate(at)} >>`
  const res = '<< /Font << /F1 3 0 R /F2 7 0 R /F3 8 0 R >> /ProcSet [/PDF /Text] >>'
  pg.pages.forEach((ops, i) => {
    objs[pageObj(i)] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources ${res} /Contents ${pageObj(i) + 1} 0 R >>`
    objs[pageObj(i) + 1] = { dict: '', data: zlibSync(latin1(ops.join('\n'))) }
  })

  // 书签：按标题级别建树
  if (ol.length) {
    type Node = { o: Outline | null; id: number; kids: Node[]; parent: Node | null }
    const root: Node = { o: null, id: 10, kids: [], parent: null }
    const stack: Node[] = [root]
    ol.forEach((o, i) => {
      while (stack.length > 1 && (stack[stack.length - 1].o as Outline).level >= o.level) stack.pop()
      const n: Node = { o, id: outlineStart + i, kids: [], parent: stack[stack.length - 1] }
      stack[stack.length - 1].kids.push(n)
      stack.push(n)
    })
    const count = (n: Node): number => n.kids.reduce((a, k) => a + 1 + count(k), 0)
    const emit = (n: Node) => {
      n.kids.forEach((k, i) => {
        const o = k.o!
        const parts = [`/Title ${utf16(o.title)}`, `/Parent ${n.id} 0 R`, `/Dest [${pageObj(o.page)} 0 R /XYZ 0 ${n3(PH - o.y + 6)} 0]`]
        if (i > 0) parts.push(`/Prev ${n.kids[i - 1].id} 0 R`)
        if (i < n.kids.length - 1) parts.push(`/Next ${n.kids[i + 1].id} 0 R`)
        if (k.kids.length) parts.push(`/First ${k.kids[0].id} 0 R /Last ${k.kids[k.kids.length - 1].id} 0 R /Count ${o.level >= 2 ? -count(k) : count(k)}`)
        objs[k.id] = `<< ${parts.join(' ')} >>`
        emit(k)
      })
    }
    emit(root)
    objs[10] = `<< /Type /Outlines /First ${root.kids[0].id} 0 R /Last ${root.kids[root.kids.length - 1].id} 0 R /Count ${count(root)} >>`
  } else objs[10] = '<< /Type /Outlines /Count 0 >>'

  // 拼文件
  const chunks: Uint8Array[] = []
  let off = 0
  const push = (b: Uint8Array) => {
    chunks.push(b)
    off += b.length
  }
  push(latin1('%PDF-1.7\n'))
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  const offsets: number[] = []
  for (let i = 1; i < objs.length; i++) {
    const o = objs[i]
    offsets[i] = off
    if (typeof o === 'string') push(latin1(`${i} 0 obj\n${o}\nendobj\n`))
    else {
      push(latin1(`${i} 0 obj\n<< /Length ${o.data.length} /Filter /FlateDecode >>\nstream\n`))
      push(o.data)
      push(latin1('\nendstream\nendobj\n'))
    }
  }
  const xref = off
  const idHex = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
  let tail = `xref\n0 ${objs.length}\n0000000000 65535 f \n`
  for (let i = 1; i < objs.length; i++) tail += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  tail += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 9 0 R /ID [<${idHex}> <${idHex}>] >>\nstartxref\n${xref}\n%%EOF\n`
  push(latin1(tail))
  const out = new Uint8Array(off)
  let p = 0
  for (const c of chunks) {
    out.set(c, p)
    p += c.length
  }
  return out
}
