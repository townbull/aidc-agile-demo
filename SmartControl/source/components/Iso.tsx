import { useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { Cab } from '../model/calc'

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

const INK = 'oklch(0.965 0.003 240)'
const INK3 = 'oklch(0.64 0.01 240)'
const EDGE = 'oklch(0.44 0.012 240)'
const ACCENT = 'oklch(0.86 0.12 195)'
const WARN = 'oklch(0.84 0.13 80)'
const OK = 'oklch(0.8 0.14 155)'
const FRONT = 'oklch(0.245 0.012 235)'
const TOP = 'oklch(0.31 0.016 220)'
const SIDE = 'oklch(0.205 0.01 232)'

/** 斜二测：正面不变形，进深向右上方退 35°、缩成一半。x 沿柜列，y 为进深，z 向上，单位米。 */
const DX = Math.cos((35 * Math.PI) / 180) * 0.5
const DY = Math.sin((35 * Math.PI) / 180) * 0.5
const D = 0.6
const H = 2.2

const groupName = (c: Cab) => (c.kind === 'main' ? '中央智控柜' : c.kind === 'tower' ? '冷却塔柜' : c.name.startsWith('冷冻') ? '冷冻水泵柜' : '冷却水泵柜')

/**
 * 配电间里一排落地柜的正视图：柜宽按选型结果，超出预留柜位的部分标琥珀色。
 * 传了 onActive 时柜子可以悬停、点选（触屏点一下）、用 Tab 键选中，选中的柜子描青色边、其余变淡；intro 时柜子依次升起。
 */
export function IsoCabs({
  cabs,
  wall,
  labels = true,
  className,
  active = null,
  onActive,
  intro = false,
}: {
  cabs: Cab[]
  wall: number
  labels?: boolean
  className?: string
  active?: string | null
  onActive?: (id: string | null) => void
  intro?: boolean
}) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const row = cabs.filter(c => c.kind !== 'valve')
  const xs: number[] = []
  let acc = 0
  for (const c of row) {
    xs.push(acc)
    acc += c.w / 1000
  }
  const total = acc
  const room = wall / 1000
  const span = Math.max(total, room)
  const padX = 10
  const k = Math.max(0, (w - padX * 2) / (span + D * DX + 0.1))
  const top = 8
  const base = top + (H + D * DY) * k
  // 柜列下方的分组名在窄图里会互相压住（中央智控柜只有 0.8 m 宽），460 像素以下不写
  const showLabels = labels && w >= 460
  const height = Math.round(base + (showLabels ? 78 : 46) + (total > room + 0.001 ? 14 : 0))
  const P = (x: number, y: number, z: number): [number, number] => [padX + (x + y * DX) * k, base - (z + y * DY) * k]
  const pts = (...ps: [number, number, number][]) => ps.map(p => P(...p).map(n => n.toFixed(1)).join(',')).join(' ')
  const over = total - room

  // 相邻同组的柜子合成一组，在柜列下方标注
  const groups: { name: string; x0: number; x1: number; n: number; ns: number }[] = []
  row.forEach((c, i) => {
    const g = groupName(c)
    const last = groups[groups.length - 1]
    if (last && last.name === g) {
      last.x1 = xs[i] + c.w / 1000
      last.n++
      last.ns += c.std ? 0 : 1
    } else groups.push({ name: g, x0: xs[i], x1: xs[i] + c.w / 1000, n: 1, ns: c.std ? 0 : 1 })
  })

  const cabinet = (c: Cab, i: number) => {
    const x0 = xs[i]
    const x1 = x0 + c.w / 1000
    const warn = !c.std
    const fx = (u: number) => P(x0 + u, 0, 0)[0]
    const fy = (v: number) => P(0, 0, v)[1]
    const doors = c.w >= 1000 ? 2 : 1
    const dw = (c.w / 1000 - 0.08) / doors
    const n = c.vfd?.n ?? 0
    const on = active === c.id
    return (
      <g
        key={c.id}
        className={[intro && 'cab-in', onActive && 'cursor-pointer outline-none'].filter(Boolean).join(' ') || undefined}
        style={{ animationDelay: intro ? `${120 + i * 70}ms` : undefined, opacity: active && !on ? 0.42 : 1, transition: 'opacity 160ms' }}
        {...(onActive && {
          tabIndex: 0,
          role: 'button',
          'aria-label': `${c.id} ${c.name}，${c.w} 宽，${c.std ? '标柜' : '非标'}`,
          'aria-pressed': on,
          onPointerEnter: (e: RPointerEvent) => e.pointerType === 'mouse' && onActive(c.id),
          onPointerLeave: (e: RPointerEvent) => e.pointerType === 'mouse' && onActive(null),
          onPointerDown: (e: RPointerEvent) => e.pointerType !== 'mouse' && onActive(on ? null : c.id),
          onFocus: () => onActive(c.id),
          onBlur: () => onActive(null),
        })}
      >
        <polygon points={pts([x0, 0, H], [x1, 0, H], [x1, D, H], [x0, D, H])} fill={on ? 'oklch(0.36 0.03 205)' : TOP} stroke={on || c.kind === 'main' ? ACCENT : EDGE} strokeOpacity={c.kind === 'main' && !on ? 0.8 : 1} strokeLinejoin="round" />
        {i === row.length - 1 && <polygon points={pts([x1, 0, 0], [x1, D, 0], [x1, D, H], [x1, 0, H])} fill={SIDE} stroke={EDGE} strokeLinejoin="round" />}
        <rect x={fx(0)} y={fy(H)} width={fx(c.w / 1000) - fx(0)} height={fy(0) - fy(H)} fill={on ? 'oklch(0.29 0.02 215)' : FRONT} stroke={on ? ACCENT : warn ? WARN : EDGE} strokeWidth={on ? 1.6 : 1} strokeOpacity={warn && !on ? 0.9 : 1} />
        <rect x={fx(0)} y={fy(0.1)} width={fx(c.w / 1000) - fx(0)} height={fy(0) - fy(0.1)} fill="oklch(0.17 0.006 240)" />
        {Array.from({ length: doors }, (_, d) => (
          <rect key={d} x={fx(0.04 + d * dw) + 1} y={fy(H - 0.05)} width={fx(dw) - fx(0) - 2} height={fy(0.14) - fy(H - 0.05)} rx={1.5} fill="none" stroke={EDGE} strokeOpacity={0.7} />
        ))}
        {doors === 2 && <circle cx={fx(c.w / 2000) - 4} cy={fy(1.05)} r={1.2} fill={INK3} />}
        {doors === 2 && <circle cx={fx(c.w / 2000) + 4} cy={fy(1.05)} r={1.2} fill={INK3} />}
        {doors === 1 && <rect x={fx(c.w / 1000 - 0.08) - 1} y={fy(1.15)} width={2} height={fy(0.95) - fy(1.15)} rx={1} fill={INK3} />}
        {c.kind === 'main' && (
          <>
            <rect x={fx(c.w / 2000 - 0.19)} y={fy(1.78)} width={fx(0.38) - fx(0)} height={fy(1.5) - fy(1.78)} rx={1.5} fill="oklch(0.86 0.12 195 / 0.16)" stroke={ACCENT} strokeOpacity={0.6} />
            {[0, 1, 2].map(j => (
              <circle key={j} cx={fx(c.w / 2000 - 0.1 + j * 0.1)} cy={fy(1.33)} r={Math.max(1.4, k * 0.022)} fill={j === 0 ? OK : j === 1 ? ACCENT : INK3} fillOpacity={0.85} />
            ))}
          </>
        )}
        {n > 0 &&
          Array.from({ length: n }, (_, j) => {
            const u = 0.06 + ((c.w / 1000 - 0.12) * (j + 0.5)) / n
            return (
              <g key={j}>
                <rect x={fx(u - 0.05)} y={fy(1.72)} width={fx(0.1) - fx(0)} height={fy(1.56) - fy(1.72)} rx={1} fill="oklch(0.19 0.008 240)" stroke={INK3} strokeOpacity={0.55} />
                <rect x={fx(u - 0.03)} y={fy(1.69)} width={fx(0.06) - fx(0)} height={fy(1.64) - fy(1.69)} fill={ACCENT} fillOpacity={0.55} />
                <circle cx={fx(u - 0.025)} cy={fy(1.42)} r={Math.max(1.2, k * 0.018)} fill={OK} fillOpacity={0.8} />
                <circle cx={fx(u + 0.025)} cy={fy(1.42)} r={Math.max(1.2, k * 0.018)} fill={WARN} fillOpacity={0.55} />
              </g>
            )
          })}
        {Array.from({ length: 4 }, (_, j) => (
          <line key={j} x1={fx(0.12)} x2={fx(c.w / 1000 - 0.12)} y1={fy(0.24 + j * 0.06)} y2={fy(0.24 + j * 0.06)} stroke={EDGE} strokeOpacity={0.8} />
        ))}
        {k * (c.w / 1000) >= 26 && (
          <text x={fx(c.w / 2000)} y={fy(2.0)} textAnchor="middle" fontSize={Math.min(11, k * 0.15)} fill={warn ? WARN : c.kind === 'main' ? ACCENT : INK3} style={{ fontFamily: 'var(--font-mono)' }}>
            {c.id}
          </text>
        )}
      </g>
    )
  }

  const fy0 = P(0, 0, 0)[1]
  const dimY = fy0 + (showLabels ? 58 : 22)
  const room0 = P(0, 0, 0)[0]
  const room1 = P(room, 0, 0)[0]
  const end = P(total, 0, 0)[0]

  return (
    <div ref={ref} className={className}>
      {w > 0 && (
        <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={`柜体排布：${row.length} 台落地柜，总宽 ${total.toFixed(1)} 米，预留柜位 ${room.toFixed(1)} 米`}>
          <polygon points={pts([-0.1, -0.08, 0], [span + 0.1, -0.08, 0], [span + 0.1, D + 0.25, 0], [-0.1, D + 0.25, 0])} fill="oklch(0.18 0.007 240)" />
          <polygon points={pts([0, -0.04, 0], [room, -0.04, 0], [room, D + 0.12, 0], [0, D + 0.12, 0])} fill="none" stroke="oklch(0.52 0.01 240)" strokeDasharray="5 4" />
          {row.map(cabinet)}
          {over > 0.001 && (
            <g>
              <line x1={room1} x2={room1} y1={P(room, 0, H + 0.12)[1]} y2={fy0 + 6} stroke={WARN} strokeDasharray="4 3" />
              <rect x={room1} y={P(0, 0, H)[1]} width={end - room1} height={fy0 - P(0, 0, H)[1]} fill={WARN} fillOpacity={0.1} />
            </g>
          )}
          {showLabels &&
            groups.map(g => {
              const a = P(g.x0, 0, 0)[0] + 2
              const b = P(g.x1, 0, 0)[0] - 2
              const y = fy0 + 12
              return (
                <g key={g.name + g.x0}>
                  <polyline points={`${a},${y - 4} ${a},${y} ${b},${y} ${b},${y - 4}`} fill="none" stroke={INK3} strokeOpacity={0.6} />
                  <text x={(a + b) / 2} y={y + 15} textAnchor="middle" fontSize={11.5} fill={INK} style={{ fontFamily: 'var(--font-sans)' }}>
                    {g.name}
                    {g.n > 1 ? ` ×${g.n}` : ''}
                  </text>
                  <text x={(a + b) / 2} y={y + 29} textAnchor="middle" fontSize={10.5} fill={g.ns ? WARN : INK3} style={{ fontFamily: 'var(--font-mono)' }}>
                    {g.ns ? `非标 ${g.ns}` : `${Math.round(((g.x1 - g.x0) * 1000) / g.n)}${g.n > 1 ? ' 宽' : ''}`}
                  </text>
                </g>
              )
            })}
          <g fontSize={11} style={{ fontFamily: 'var(--font-mono)' }}>
            <line x1={room0} x2={room1} y1={dimY} y2={dimY} stroke={INK3} strokeOpacity={0.7} />
            <line x1={room0} x2={room0} y1={dimY - 4} y2={dimY + 4} stroke={INK3} />
            <line x1={room1} x2={room1} y1={dimY - 4} y2={dimY + 4} stroke={INK3} />
            <rect x={(room0 + room1) / 2 - 58} y={dimY - 8} width={116} height={16} fill="oklch(0.172 0.007 240)" />
            <text x={(room0 + room1) / 2} y={dimY} textAnchor="middle" dominantBaseline="central" fill={INK3}>
              预留柜位 {room.toFixed(1)} m
            </text>
            {over > 0.001 && (
              <>
                <line x1={room1} x2={end} y1={dimY} y2={dimY} stroke={WARN} />
                <line x1={end} x2={end} y1={dimY - 4} y2={dimY + 4} stroke={WARN} />
                <text x={end} y={dimY + 17} textAnchor="end" fill={WARN}>
                  超出 {over.toFixed(1)} m
                </text>
              </>
            )}
          </g>
        </svg>
      )}
    </div>
  )
}
