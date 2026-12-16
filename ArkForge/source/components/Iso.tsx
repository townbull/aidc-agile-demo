import { useLayoutEffect, useRef, useState } from 'react'
export type Mod = { id: string; kind: 'it' | 'pwr' | 'ops' | 'cool'; x: number; y: number; w: number; d: number; h: number }
// 标准 2 MW 方舱的场地几何（米）：x 向东、y 向北。
const SITE = { w: 40, d: 34 }
const MODS: Mod[] = [
  { id: 'IT-01', kind: 'it', x: 4, y: 11, w: 3, d: 12.2, h: 2.9 },
  { id: 'IT-02', kind: 'it', x: 8.5, y: 11, w: 3, d: 12.2, h: 2.9 },
  { id: 'IT-03', kind: 'it', x: 13, y: 11, w: 3, d: 12.2, h: 2.9 },
  { id: 'IT-04', kind: 'it', x: 17.5, y: 11, w: 3, d: 12.2, h: 2.9 },
  { id: 'PWR-01', kind: 'pwr', x: 23, y: 11, w: 3, d: 12.2, h: 2.9 },
  { id: 'PWR-02', kind: 'pwr', x: 27.5, y: 11, w: 3, d: 12.2, h: 2.9 },
  { id: 'OPS', kind: 'ops', x: 33, y: 11, w: 3, d: 6.1, h: 2.9 },
]
const COOL: Record<'south' | 'north', Mod> = {
  south: { id: 'COOL', kind: 'cool', x: 4, y: 4, w: 16.5, d: 4.5, h: 2.4 },
  north: { id: 'COOL', kind: 'cool', x: 4, y: 25.7, w: 16.5, d: 4.5, h: 2.4 },
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.getBoundingClientRect().width)
    const ro = new ResizeObserver(es => setW(es[0].contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

const CO = Math.cos(Math.PI / 6)
const SI = 0.5
const VB = { x0: -31, x1: 41, y0: -41.5, y1: 3.5 }
const INK = 'oklch(0.965 0.003 240)'
const INK3 = 'oklch(0.64 0.01 240)'
const EDGE = 'oklch(0.44 0.012 240)'
const ACCENT = 'oklch(0.86 0.12 195)'
const WARN = 'oklch(0.84 0.13 80)'
const FACE: Record<Mod['kind'], [string, string, string]> = {
  it: ['oklch(0.31 0.035 200)', 'oklch(0.245 0.014 225)', 'oklch(0.205 0.01 232)'],
  pwr: ['oklch(0.3 0.008 245)', 'oklch(0.245 0.008 245)', 'oklch(0.205 0.008 245)'],
  ops: ['oklch(0.33 0.008 245)', 'oklch(0.255 0.008 245)', 'oklch(0.215 0.008 245)'],
  cool: ['oklch(0.27 0.008 245)', 'oklch(0.23 0.008 245)', 'oklch(0.195 0.008 245)'],
}
type P3 = [number, number, number]

/** 等轴测场地图：视点在西南上方，x 向东、y 向北，单位米。 */
export function IsoSite({ cool, labels = true, warn = false, className }: { cool: 'south' | 'north'; labels?: boolean; warn?: boolean; className?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const k = w / (VB.x1 - VB.x0)
  const H = Math.round((VB.y1 - VB.y0) * k)
  const P = (x: number, y: number, z = 0): [number, number] => [((x - y) * CO - VB.x0) * k, (-(x + y) * SI - z - VB.y0) * k]
  const pts = (...ps: P3[]) => ps.map(p => P(...p).map(n => n.toFixed(1)).join(',')).join(' ')
  const seg = (a: P3, b: P3) => {
    const [x1, y1] = P(...a)
    const [x2, y2] = P(...b)
    return { x1, y1, x2, y2 }
  }
  const ring = (cx: number, cy: number, r: number, z: number) =>
    pts(...Array.from({ length: 22 }, (_, i): P3 => {
      const a = (i / 22) * Math.PI * 2
      return [cx + r * Math.cos(a), cy + r * Math.sin(a), z]
    }))
  const c = COOL[cool]
  const mods = [...MODS, c].sort((a, b) => b.x + b.y - (a.x + a.y))
  const gy = cool === 'south' ? 9.75 : 24.45

  const block = (m: Mod) => {
    const { x, y, w: W, d: D, h: Z } = m
    const [top, west, south] = FACE[m.kind]
    const hot = m.kind === 'cool' && warn
    return (
      <g key={m.id}>
        <polygon points={pts([x, y, 0], [x, y + D, 0], [x, y + D, Z], [x, y, Z])} fill={west} stroke={EDGE} strokeWidth={1} strokeLinejoin="round" />
        <polygon points={pts([x, y, 0], [x + W, y, 0], [x + W, y, Z], [x, y, Z])} fill={south} stroke={EDGE} strokeWidth={1} strokeLinejoin="round" />
        <polygon
          points={pts([x, y, Z], [x + W, y, Z], [x + W, y + D, Z], [x, y + D, Z])}
          fill={top}
          stroke={m.kind === 'it' ? ACCENT : hot ? WARN : EDGE}
          strokeOpacity={m.kind === 'it' ? 0.8 : 1}
          strokeWidth={1}
          strokeLinejoin="round"
        />
        {m.kind === 'it' && (
          <>
            {Array.from({ length: 9 }, (_, i) => (
              <line key={i} {...seg([x + 0.4, y + ((i + 1) * D) / 10, Z], [x + W - 0.4, y + ((i + 1) * D) / 10, Z])} stroke={ACCENT} strokeOpacity={0.22} />
            ))}
            <line {...seg([x + 0.45, y, Z - 0.55], [x + W - 0.45, y, Z - 0.55])} stroke={ACCENT} strokeWidth={1.5} strokeLinecap="round" />
          </>
        )}
        {m.kind === 'pwr' && (
          <>
            <line {...seg([x + 1, y + 0.8, Z], [x + 1, y + D - 0.8, Z])} stroke={INK3} strokeOpacity={0.5} />
            <line {...seg([x + 2, y + 0.8, Z], [x + 2, y + D - 0.8, Z])} stroke={INK3} strokeOpacity={0.5} />
            <polygon points={pts([x + 0.9, y, 0.4], [x + 2.1, y, 0.4], [x + 2.1, y, 2.2], [x + 0.9, y, 2.2])} fill="none" stroke={EDGE} />
          </>
        )}
        {m.kind === 'ops' && (
          <>
            <polygon points={pts([x + 0.9, y, 0], [x + 1.9, y, 0], [x + 1.9, y, 2.1], [x + 0.9, y, 2.1])} fill="oklch(0.17 0.006 240)" stroke={EDGE} />
            <polygon points={pts([x, y + 2, 1.3], [x, y + 4.2, 1.3], [x, y + 4.2, 2.1], [x, y + 2, 2.1])} fill="oklch(0.86 0.12 195 / 0.12)" stroke={EDGE} />
          </>
        )}
        {m.kind === 'cool' &&
          Array.from({ length: 12 }, (_, i) => {
            const cx = x + (W * ((i % 6) + 0.5)) / 6
            const cy = y + (D * (Math.floor(i / 6) + 0.5)) / 2
            return (
              <g key={i}>
                <polygon points={ring(cx, cy, 0.95, Z)} fill="oklch(0.2 0.008 245)" stroke={hot ? WARN : INK3} strokeOpacity={hot ? 0.7 : 0.55} />
                <polygon points={ring(cx, cy, 0.18, Z)} fill={INK3} fillOpacity={0.6} />
              </g>
            )
          })}
      </g>
    )
  }

  // 标注：从锚点引线到空白处。up = 文字在引线上方居中；left / right = 文字在引线末端左侧 / 右侧。
  const tag = (key: string, at: P3, dx: number, dy: number, place: 'up' | 'left' | 'right', title: string, sub?: string) => {
    const [x, y] = P(...at)
    const ex = x + dx
    const ey = y + dy
    const anchor = place === 'up' ? 'middle' : place === 'left' ? 'end' : 'start'
    const tx = place === 'up' ? ex : place === 'left' ? ex - 6 : ex + 6
    const ty1 = place === 'up' ? ey - (sub ? 19 : 6) : ey + 4
    const ty2 = place === 'up' ? ey - 5 : ey + 18
    return (
      <g key={key}>
        <circle cx={x} cy={y} r={2} fill={INK} />
        <polyline points={place === 'up' ? `${x},${y} ${ex},${ey}` : `${x},${y} ${x + dx * 0.25},${ey} ${ex},${ey}`} fill="none" stroke={INK} strokeOpacity={0.35} />
        <text x={tx} y={ty1} textAnchor={anchor} fontSize={12} fill={INK} style={{ fontFamily: 'var(--font-sans)' }}>{title}</text>
        {sub && <text x={tx} y={ty2} textAnchor={anchor} fontSize={11} fill={INK3} style={{ fontFamily: 'var(--font-mono)' }}>{sub}</text>}
      </g>
    )
  }

  const [nx, ny] = P(43.6, 7.6, 0)
  const s40 = P(31, -2.4, 0)
  const s34 = P(-2.4, 27, 0)

  return (
    <div ref={ref} className={className}>
      {w > 0 && (
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={`场地等轴测图：4 个 IT 舱、2 个电力舱、运维舱，干冷器在${cool === 'south' ? '南' : '北'}侧`}>
          <polygon points={pts([0, 0, 0], [SITE.w, 0, 0], [SITE.w, SITE.d, 0], [0, SITE.d, 0])} fill="oklch(0.18 0.007 240)" />
          {Array.from({ length: SITE.w / 2 - 1 }, (_, i) => (
            <line key={'gx' + i} {...seg([(i + 1) * 2, 0, 0], [(i + 1) * 2, SITE.d, 0])} stroke="white" strokeOpacity={0.035} />
          ))}
          {Array.from({ length: SITE.d / 2 - 1 }, (_, i) => (
            <line key={'gy' + i} {...seg([0, (i + 1) * 2, 0], [SITE.w, (i + 1) * 2, 0])} stroke="white" strokeOpacity={0.035} />
          ))}
          <polygon points={pts([0, 0, 0], [SITE.w, 0, 0], [SITE.w, SITE.d, 0], [0, SITE.d, 0])} fill="none" stroke="oklch(0.52 0.01 240)" strokeDasharray="5 4" />
          <line {...seg([4, gy - 0.22, 0.9], [20.5, gy - 0.22, 0.9])} stroke={ACCENT} strokeOpacity={0.5} />
          <line {...seg([4, gy + 0.22, 0.9], [20.5, gy + 0.22, 0.9])} stroke={ACCENT} strokeOpacity={0.5} />
          {mods.map(block)}
          {warn && cool === 'south' && (
            <g>
              <line {...seg([12.25, 4, 0], [12.25, 0, 0])} stroke={WARN} strokeDasharray="3 3" />
              {(() => {
                const [tx, ty] = P(13.6, 1.4, 0)
                return <text x={tx} y={ty + 4} fontSize={11} fill={WARN} style={{ fontFamily: 'var(--font-mono)' }}>4 m</text>
              })()}
            </g>
          )}
          <g>
            <line {...seg([43.6, 1.2, 0], [43.6, 5.4, 0])} stroke={INK3} />
            <polygon points={pts([43.6, 6.2, 0], [42.9, 4.4, 0], [44.3, 4.4, 0])} fill={INK3} />
            <text x={nx} y={ny - 4} textAnchor="middle" fontSize={11} fill={INK3} style={{ fontFamily: 'var(--font-mono)' }}>N</text>
          </g>
          <text x={s40[0]} y={s40[1]} textAnchor="middle" fontSize={11} fill={INK3} transform={`rotate(-30 ${s40[0]} ${s40[1]})`} style={{ fontFamily: 'var(--font-mono)' }}>40 m</text>
          <text x={s34[0]} y={s34[1]} textAnchor="middle" fontSize={11} fill={INK3} transform={`rotate(30 ${s34[0]} ${s34[1]})`} style={{ fontFamily: 'var(--font-mono)' }}>34 m</text>
          {labels && w >= 420 && (
            <>
              {tag('it', [4, 17.1, 1.6], -46, 16, 'left', 'IT 舱 × 4', '32 柜 · 2 MW')}
              {tag('pwr', [26.75, 17.1, 2.9], 0, -40, 'up', '电力舱 × 2', '2N 配电')}
              {tag('ops', [34.5, 14.05, 2.9], 0, -26, 'up', '运维舱')}
              {cool === 'south'
                ? tag('cool', [16.5, 4, 1.2], 40, 26, 'right', '干冷器 × 6', '6 × 450 kW')
                : tag('cool', [c.x + c.w / 2, c.y + c.d / 2, c.h], 0, -30, 'up', '干冷器 × 6', '6 × 450 kW')}
            </>
          )}
        </svg>
      )}
    </div>
  )
}

/** 平面图：上北下南。 */
export function PlanSite({ cool, warn = false }: { cool: 'south' | 'north'; warn?: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const pad = 32
  const k = Math.max(0, (w - pad * 2) / SITE.w)
  const H = Math.round(SITE.d * k + pad * 2)
  const X = (x: number) => pad + x * k
  const Y = (y: number) => pad + (SITE.d - y) * k
  const mods = [...MODS, COOL[cool]]
  const fill: Record<Mod['kind'], string> = { it: 'oklch(0.86 0.12 195 / 0.1)', pwr: 'oklch(1 0 0 / 0.06)', ops: 'oklch(1 0 0 / 0.09)', cool: 'oklch(1 0 0 / 0.035)' }
  const name = (m: Mod) => (m.kind === 'cool' ? '冷却模块' : m.id)
  return (
    <div ref={ref}>
      {w > 0 && (
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="场地平面图">
          <rect x={X(0)} y={Y(SITE.d)} width={SITE.w * k} height={SITE.d * k} fill="oklch(0.18 0.007 240)" />
          {Array.from({ length: SITE.w / 2 - 1 }, (_, i) => (
            <line key={'x' + i} x1={X((i + 1) * 2)} y1={Y(0)} x2={X((i + 1) * 2)} y2={Y(SITE.d)} stroke="white" strokeOpacity={0.035} />
          ))}
          {Array.from({ length: SITE.d / 2 - 1 }, (_, i) => (
            <line key={'y' + i} x1={X(0)} y1={Y((i + 1) * 2)} x2={X(SITE.w)} y2={Y((i + 1) * 2)} stroke="white" strokeOpacity={0.035} />
          ))}
          <rect x={X(0)} y={Y(SITE.d)} width={SITE.w * k} height={SITE.d * k} fill="none" stroke="oklch(0.52 0.01 240)" strokeDasharray="5 4" />
          {mods.map(m => {
            const x = X(m.x), y = Y(m.y + m.d), ww = m.w * k, hh = m.d * k
            const narrow = ww < 44
            const stroke = m.kind === 'it' ? ACCENT : m.kind === 'cool' && warn ? WARN : EDGE
            return (
              <g key={m.id}>
                <rect x={x} y={y} width={ww} height={hh} fill={fill[m.kind]} stroke={stroke} strokeOpacity={m.kind === 'it' ? 0.75 : 1} rx={1.5} />
                {m.kind === 'cool' &&
                  Array.from({ length: 12 }, (_, i) => (
                    <circle key={i} cx={x + (ww * ((i % 6) + 0.5)) / 6} cy={y + (hh * (Math.floor(i / 6) + 0.5)) / 2} r={Math.min(ww / 6, hh / 2) * 0.34} fill="none" stroke={INK3} strokeOpacity={0.4} />
                  ))}
                <text
                  x={x + ww / 2}
                  y={y + hh / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={11}
                  fill={m.kind === 'it' ? ACCENT : INK}
                  transform={narrow && m.kind !== 'cool' ? `rotate(-90 ${x + ww / 2} ${y + hh / 2})` : undefined}
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {name(m)}
                </text>
              </g>
            )
          })}
          {warn && cool === 'south' && (
            <g>
              <line x1={X(20.5) + 10} y1={Y(4)} x2={X(20.5) + 10} y2={Y(0)} stroke={WARN} />
              <text x={X(20.5) + 16} y={(Y(4) + Y(0)) / 2} dominantBaseline="central" fontSize={11} fill={WARN} style={{ fontFamily: 'var(--font-mono)' }}>距红线 4 m</text>
            </g>
          )}
          <g fontSize={11} fill={INK3} style={{ fontFamily: 'var(--font-mono)' }}>
            <line x1={X(0)} y1={pad - 14} x2={X(SITE.w)} y2={pad - 14} stroke={INK3} strokeOpacity={0.6} />
            <line x1={X(0)} y1={pad - 18} x2={X(0)} y2={pad - 10} stroke={INK3} />
            <line x1={X(SITE.w)} y1={pad - 18} x2={X(SITE.w)} y2={pad - 10} stroke={INK3} />
            <rect x={X(SITE.w / 2) - 20} y={pad - 22} width={40} height={16} fill="oklch(0.172 0.007 240)" />
            <text x={X(SITE.w / 2)} y={pad - 14} textAnchor="middle" dominantBaseline="central">40 m</text>
            <line x1={pad - 14} y1={Y(0)} x2={pad - 14} y2={Y(SITE.d)} stroke={INK3} strokeOpacity={0.6} />
            <line x1={pad - 18} y1={Y(0)} x2={pad - 10} y2={Y(0)} stroke={INK3} />
            <line x1={pad - 18} y1={Y(SITE.d)} x2={pad - 10} y2={Y(SITE.d)} stroke={INK3} />
            <rect x={pad - 22} y={Y(SITE.d / 2) - 20} width={16} height={40} fill="oklch(0.172 0.007 240)" />
            <text x={pad - 14} y={Y(SITE.d / 2)} textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 ${pad - 14} ${Y(SITE.d / 2)})`}>34 m</text>
            <text x={X(SITE.w) - 2} y={Y(SITE.d) + 16} textAnchor="end">N ↑</text>
          </g>
        </svg>
      )}
    </div>
  )
}
