/** 结构报告输出成 Word（.docx）：手写 OOXML（标题样式可生成目录、表头跨页重复、页脚页码），用 fflate 打包。Word、WPS 都能打开。 */
import { makeZip } from './files'
import { runOf, type Block, type Inl, type ReportDoc, type Tone } from './report'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PAGE_W = 11906,
  MARGIN = 1077
const CONTENT_W = PAGE_W - 2 * MARGIN
const TONE: Record<Tone, string> = { muted: '6B7280', accent: '2563EB', ok: '15803D', warn: 'B45309', danger: 'B91C1C' }
const LINE = 'D0D5DD'
const SOFT = 'F1F3F6'

// eslint-disable-next-line no-control-regex
const x = (t: string) => t.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

type RunOpt = { size?: number; color?: string; bold?: boolean }
function runs(xs: Inl[], o: RunOpt = {}): string {
  return xs
    .map(i => {
      const r = runOf(i)
      const pr: string[] = []
      if (r.mono) pr.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>')
      if (r.bold || o.bold) pr.push('<w:b/><w:bCs/>')
      const color = r.tone ? TONE[r.tone] : r.mono ? '4B5563' : o.color
      if (color) pr.push(`<w:color w:val="${color}"/>`)
      const size = r.mono ? Math.max(14, (o.size ?? 20) - 2) : o.size
      if (size) pr.push(`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`)
      const rpr = pr.length ? `<w:rPr>${pr.join('')}</w:rPr>` : ''
      return r.text
        .split(/\r?\n/)
        .map((line, k) => `<w:r>${rpr}${k ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(line.replace(/\t/g, '    '))}</w:t></w:r>`)
        .join('')
    })
    .join('')
}
const para = (body: string, ppr = '') => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${body}</w:p>`
const style = (id: string) => `<w:pStyle w:val="${id}"/>`

function table(widths: number[], rows: { cells: string[]; head?: boolean; fills?: (string | null)[] }[], o: { borders?: boolean } = {}): string {
  const total = widths.reduce((a, b) => a + b, 0)
  const cols = widths.map(w => Math.max(400, Math.round((w / total) * CONTENT_W)))
  const b = o.borders === false ? 'nil' : 'single'
  const border = (side: string) => (b === 'nil' ? `<w:${side} w:val="nil"/>` : `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="${LINE}"/>`)
  const tblPr = `<w:tblPr><w:tblW w:w="${cols.reduce((a, c) => a + c, 0)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="45" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="45" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr>`
  const grid = `<w:tblGrid>${cols.map(c => `<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>`
  const trs = rows
    .map(r => {
      const tcs = r.cells
        .map((c, i) => {
          const fill = r.fills?.[i] ?? (r.head ? SOFT : null)
          return `<w:tc><w:tcPr><w:tcW w:w="${cols[i]}" w:type="dxa"/>${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}</w:tcPr>${c}</w:tc>`
        })
        .join('')
      return `<w:tr>${r.head ? '<w:trPr><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${tcs}</w:tr>`
    })
    .join('')
  return `<w:tbl>${tblPr}${grid}${trs}</w:tbl>${para('', `${style('Gap')}`)}`
}
const cell = (xs: Inl[], o: RunOpt & { mono?: boolean } = {}) => para(runs(o.mono ? xs.map(i => (typeof i === 'string' ? { text: i, mono: true } : { ...i, mono: true })) : xs, { size: 18, ...o }), style('TableText'))

function block(b: Block): string {
  switch (b.k) {
    case 'h': {
      const extra = (b.sub ? runs([{ text: `  ${b.sub}`, mono: true }], { size: b.level === 3 ? 18 : 20 }) : '') + (b.tag ? runs([{ text: `  ${b.tag.text}`, tone: b.tag.tone }], { size: 18 }) : '')
      return para(runs([b.text]) + extra, style(`Heading${b.level}`))
    }
    case 'p':
      return para(runs(b.runs, { size: b.small ? 18 : undefined, color: b.tone ? TONE[b.tone] : undefined }), b.small ? style('Small') : '')
    case 'note':
      return para(runs(b.runs), `${style('Note')}<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="${TONE[b.tone]}"/></w:pBdr>`)
    case 'list':
      return b.items.map(it => para(runs(it), `${style('ListBullet')}<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>`)).join('')
    case 'kv':
      return table(
        [1.3, 6],
        b.rows.map(([k, v]) => ({ cells: [cell([k], { color: '4B5563' }), cell(v)], fills: [SOFT, null] })),
      )
    case 'stats': {
      const per = 4
      const rows: { cells: string[] }[] = []
      for (let i = 0; i < b.items.length; i += per) {
        const chunk = b.items.slice(i, i + per)
        while (chunk.length < per) chunk.push(['', ''])
        rows.push({ cells: chunk.map(([k, v]) => para(runs([k], { size: 16, color: TONE.muted }), style('TableText')) + para(runs([v], { size: 28, bold: true }), style('TableText'))) })
      }
      return table([1, 1, 1, 1], rows)
    }
    case 'table':
      return table(
        b.cols.map(c => c.w),
        [{ cells: b.cols.map(c => cell([c.title], { bold: true })), head: true }, ...b.rows.map(r => ({ cells: r.map((c, i) => cell(c, { mono: b.cols[i]?.mono && c.every(z => typeof z !== 'string' || !/[^\x20-\x7e]/.test(z)) })) }))],
      )
  }
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="微软雅黑" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="1F2328"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-US" w:eastAsia="zh-CN" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="80"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="200"/></w:pPr><w:rPr><w:color w:val="4B5563"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="1F2328"/></w:pBdr><w:spacing w:before="480" w:after="160"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:unhideWhenUsed/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:unhideWhenUsed/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="0" w:line="264" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Small"><w:name w:val="Small"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Gap"><w:name w:val="Gap"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="160" w:lineRule="exact"/></w:pPr><w:rPr><w:sz w:val="8"/><w:szCs w:val="8"/></w:rPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Note"><w:name w:val="Note"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="${SOFT}"/><w:spacing w:before="80" w:after="120"/><w:ind w:left="200" w:right="120"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="40"/><w:ind w:left="360" w:hanging="240"/></w:pPr></w:style>
<w:style w:type="paragraph" w:customStyle="1" w:styleId="Meta"><w:name w:val="Meta"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="20"/></w:pPr><w:rPr><w:color w:val="4B5563"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>
</w:styles>`

const NUMBERING = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="240"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:hint="default"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`

const SETTINGS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="${W}"><w:defaultTabStop w:val="420"/><w:characterSpacingControl w:val="compressPunctuation"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`

const field = (code: string) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`

export function toDocx(d: ReportDoc, at = new Date()): Uint8Array {
  const head = [
    para(runs([d.title]), style('Title')),
    para(runs([d.subtitle]), style('Subtitle')),
    table(
      [1.3, 6],
      d.meta.map(([k, v]) => ({ cells: [cell([k], { color: '4B5563' }), cell([v])], fills: [SOFT, null] })),
    ),
  ]
  const body = d.blocks.map(block).join('')
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${head.join('')}${body}<w:sectPr><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="${PAGE_W}" w:h="16838"/><w:pgMar w:top="1247" w:right="${MARGIN}" w:bottom="1247" w:left="${MARGIN}" w:header="709" w:footer="567" w:gutter="0"/><w:cols w:space="425"/></w:sectPr></w:body></w:document>`
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="${W}" xmlns:r="${R}"><w:p><w:pPr>${style('Footer')}</w:pPr><w:r><w:t xml:space="preserve">${x(d.footer)}　第 </w:t></w:r>${field('PAGE')}<w:r><w:t xml:space="preserve"> 页，共 </w:t></w:r>${field('NUMPAGES')}<w:r><w:t xml:space="preserve"> 页</w:t></w:r></w:p></w:ftr>`
  const iso = at.toISOString().replace(/\.\d+Z$/, 'Z')
  const meta = d.meta.find(m => m[0] === '编写人')?.[1] ?? ''
  const files = [
    {
      path: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
    },
    {
      path: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`,
    },
    {
      path: 'word/_rels/document.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`,
    },
    { path: 'word/document.xml', data: document },
    { path: 'word/styles.xml', data: STYLES },
    { path: 'word/settings.xml', data: SETTINGS },
    { path: 'word/numbering.xml', data: NUMBERING },
    { path: 'word/footer1.xml', data: footer },
    {
      path: 'docProps/core.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(d.title)}</dc:title><dc:subject>${x(d.subtitle)}</dc:subject><dc:creator>${x(meta)}</dc:creator><cp:lastModifiedBy>${x(meta)}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified></cp:coreProperties>`,
    },
    {
      path: 'docProps/app.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>SmartControl 本体结构编辑器</Application></Properties>`,
    },
  ]
  return makeZip(files, at)
}
