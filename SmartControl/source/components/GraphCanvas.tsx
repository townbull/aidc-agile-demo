import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationNodeDatum } from 'd3-force'
import { EDGES, NODES, color, edgesAmong, radius, type KEdge } from '../model/kg'

type SimNode = SimulationNodeDatum & { i: number; r: number }
type SimLink = { source: SimNode; target: SimNode; e: KEdge; k: number; n: number }
export type Pick = { kind: 'node' | 'edge'; i: number } | null
export type CanvasApi = { fit: () => void; zoom: (f: number) => void; relayout: () => void; center: (i: number, dy?: number) => void }

const WARN = 'oklch(0.84 0.13 80)'
const EDGE_C = 'oklch(0.52 0.012 240)'
const EDGE_HI = 'oklch(0.86 0.12 195)'
const INK = 'oklch(0.2 0.02 240)'

/** 节点名称按圆的直径折成最多两行，放不下的加省略号。 */
function captionLines(name: string, r: number): string[] {
  const fs = r >= 22 ? 10.5 : 9.5
  const max = r * 1.62
  const w = (ch: string) => (/[⺀-￿]/.test(ch) ? fs : fs * 0.58)
  const lines: string[] = []
  let cur = ''
  let cw = 0
  for (const ch of name) {
    if (cw + w(ch) > max) {
      lines.push(cur)
      cur = ''
      cw = 0
      if (lines.length === 2) break
    }
    cur += ch
    cw += w(ch)
  }
  if (lines.length < 2 && cur) lines.push(cur)
  const used = lines.join('').length
  if (used < [...name].length) {
    const last = lines[lines.length - 1] ?? ''
    lines[lines.length - 1] = last.slice(0, Math.max(1, last.length - 1)) + '…'
  }
  return lines
}

export function GraphCanvas({
  ids,
  seed,
  layoutKey,
  pick,
  onPick,
  onExpand,
  apiRef,
}: {
  ids: number[]
  seed?: number
  /** 换一个视图时加一：重新布局并适应窗口；展开节点时不变，新节点从被展开的节点旁长出来 */
  layoutKey: number
  pick: Pick
  onPick: (p: Pick) => void
  onExpand: (i: number) => void
  apiRef: Ref<CanvasApi>
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const layer = useRef<SVGGElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [hover, setHover] = useState<number | null>(null)
  const view = useRef({ x: 0, y: 0, k: 1 })
  const sim = useRef<Simulation<SimNode, SimLink> | null>(null)
  const pos = useMemo(() => ({ current: new Map<number, SimNode>() }), [layoutKey])
  const laidOut = useRef<number | null>(null)
  const fitOnSettle = useRef(false)
  const nodeEls = useRef(new Map<number, SVGGElement>())
  const linkEls = useRef(new Map<number, { path: SVGPathElement; hit: SVGPathElement; label: SVGTextElement }>())

  // 当前画布上的节点与它们之间的关系
  const idSet = useMemo(() => new Set(ids), [ids])
  const edges = useMemo(() => edgesAmong(idSet), [idSet])
  const simNodes = useMemo(() => {
    const cx = size.w / 2
    const cy = size.h / 2
    const anchor = seed !== undefined ? pos.current.get(seed) : undefined
    return ids.map((i, k) => {
      let n = pos.current.get(i)
      if (!n) {
        const a = (k / Math.max(1, ids.length)) * Math.PI * 2
        const r0 = anchor ? 90 : 40 + Math.sqrt(ids.length) * 18
        n = { i, r: radius(NODES[i]), x: (anchor?.x ?? cx) + Math.cos(a) * r0 + (Math.random() - 0.5) * 20, y: (anchor?.y ?? cy) + Math.sin(a) * r0 + (Math.random() - 0.5) * 20 }
        pos.current.set(i, n)
      }
      return n
    })
    // size 只用于首批节点的初始位置
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, seed, pos])
  const simLinks = useMemo(() => {
    const groups = new Map<string, KEdge[]>()
    for (const e of edges) {
      const key = e.s < e.t ? `${e.s}-${e.t}` : `${e.t}-${e.s}`
      groups.set(key, [...(groups.get(key) ?? []), e])
    }
    const out: SimLink[] = []
    for (const g of groups.values())
      g.forEach((e, k) => out.push({ source: pos.current.get(e.s)!, target: pos.current.get(e.t)!, e, k, n: g.length }))
    return out
  }, [edges])

  const applyView = () => {
    const v = view.current
    layer.current?.setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.k})`)
  }

  const draw = () => {
    for (const n of simNodes) nodeEls.current.get(n.i)?.setAttribute('transform', `translate(${n.x!.toFixed(1)},${n.y!.toFixed(1)})`)
    for (const l of simLinks) {
      const el = linkEls.current.get(l.e.i)
      if (!el) continue
      const s = l.source
      const t = l.target
      const dx = t.x! - s.x!
      const dy = t.y! - s.y!
      const d = Math.hypot(dx, dy) || 1
      const ux = dx / d
      const uy = dy / d
      // 平行关系画成弧线，彼此错开
      const bend = l.n > 1 ? (l.k - (l.n - 1) / 2) * 28 : 0
      const mx = (s.x! + t.x!) / 2 - uy * bend
      const my = (s.y! + t.y!) / 2 + ux * bend
      const sa = Math.atan2(my - s.y!, mx - s.x!)
      const ta = Math.atan2(my - t.y!, mx - t.x!)
      const x1 = s.x! + Math.cos(sa) * s.r
      const y1 = s.y! + Math.sin(sa) * s.r
      const x2 = t.x! + Math.cos(ta) * (t.r + 3)
      const y2 = t.y! + Math.sin(ta) * (t.r + 3)
      const dd = bend ? `M${x1},${y1} Q${mx},${my} ${x2},${y2}` : `M${x1},${y1} L${x2},${y2}`
      el.path.setAttribute('d', dd)
      el.hit.setAttribute('d', dd)
      const lx = bend ? (x1 + 2 * mx + x2) / 4 : (x1 + x2) / 2
      const ly = bend ? (y1 + 2 * my + y2) / 4 : (y1 + y2) / 2
      let ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
      if (ang > 90) ang -= 180
      if (ang < -90) ang += 180
      el.label.setAttribute('transform', `translate(${lx.toFixed(1)},${ly.toFixed(1)}) rotate(${ang.toFixed(1)})`)
      el.label.style.display = d < s.r + t.r + 30 ? 'none' : ''
    }
  }

  const fit = (animate = false) => {
    if (!simNodes.length || !size.w) return
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const n of simNodes) {
      x0 = Math.min(x0, n.x! - n.r)
      y0 = Math.min(y0, n.y! - n.r)
      x1 = Math.max(x1, n.x! + n.r)
      y1 = Math.max(y1, n.y! + n.r)
    }
    const pad = 36
    const k = Math.min(1.6, Math.max(0.15, Math.min((size.w - pad * 2) / (x1 - x0 || 1), (size.h - pad * 2) / (y1 - y0 || 1))))
    const target = { k, x: size.w / 2 - ((x0 + x1) / 2) * k, y: size.h / 2 - ((y0 + y1) / 2) * k }
    if (!animate) {
      view.current = target
      applyView()
      return
    }
    const from = { ...view.current }
    const t0 = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 320)
      const e = 1 - Math.pow(1 - p, 3)
      view.current = { k: from.k + (target.k - from.k) * e, x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e }
      applyView()
      if (p < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  const zoomAt = (f: number, cx = size.w / 2, cy = size.h / 2) => {
    const v = view.current
    const k = Math.min(3, Math.max(0.12, v.k * f))
    view.current = { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k }
    applyView()
  }

  useImperativeHandle(apiRef, () => ({
    fit: () => fit(true),
    zoom: (f: number) => zoomAt(f),
    relayout: () => {
      for (const n of simNodes) {
        n.fx = null
        n.fy = null
      }
      fitOnSettle.current = true
      sim.current?.alpha(1).restart()
    },
    center: (i: number, dy = 0) => {
      const n = pos.current.get(i)
      if (!n) return
      const from = { ...view.current }
      const to = { ...from, x: size.w / 2 - n.x! * from.k, y: size.h / 2 + dy - n.y! * from.k }
      const t0 = performance.now()
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / 260)
        const e = 1 - Math.pow(1 - p, 3)
        view.current = { k: from.k, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }
        applyView()
        if (p < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    },
  }))

  // 容器尺寸
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(es => {
      const r = es[0].contentRect
      setSize({ w: r.width, h: r.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // 力导向布局：节点或关系变化时重新加热
  useEffect(() => {
    if (!size.w) return
    const s =
      sim.current ??
      forceSimulation<SimNode, SimLink>()
        .force('charge', forceManyBody<SimNode>().strength(n => -200 - n.r * 5).distanceMax(420))
        .force('collide', forceCollide<SimNode>(n => n.r + 8).strength(0.9))
        .force('x', forceX<SimNode>(size.w / 2).strength(0.035))
        .force('y', forceY<SimNode>(size.h / 2).strength(0.045))
    sim.current = s
    s.nodes(simNodes)
    s.force(
      'link',
      forceLink<SimNode, SimLink>(simLinks)
        .distance(l => l.source.r + l.target.r + (l.n > 1 ? 64 : 48))
        .strength(0.55),
    )
    s.force('x', forceX<SimNode>(size.w / 2).strength(0.07))
    s.force('y', forceY<SimNode>(size.h / 2).strength(0.09))
    s.on('tick', () => {
      draw()
      if (fitOnSettle.current && s.alpha() < 0.06) {
        fitOnSettle.current = false
        fit(true)
      }
    })
    if (laidOut.current !== layoutKey) {
      // 新视图：先在后台算好布局再显示，并适应窗口
      laidOut.current = layoutKey
      s.stop()
      s.alpha(1)
      for (let k = 0; k < 260; k++) s.tick()
      draw()
      fit(false)
      s.alpha(0.03).restart()
    } else {
      s.alpha(0.55).restart()
    }
    return () => {
      s.on('tick', null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simNodes, simLinks, size.w > 0, layoutKey])

  useEffect(() => () => void sim.current?.stop(), [])

  // 画布尺寸变了（转屏、拖窗口）就重新适应窗口
  const lastSize = useRef({ w: 0, h: 0 })
  useEffect(() => {
    const prev = lastSize.current
    lastSize.current = size
    if (!prev.w || !size.w || (Math.abs(prev.w - size.w) < 40 && Math.abs(prev.h - size.h) < 40)) return
    const t = setTimeout(() => fit(true), 120)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h])


  // 拖动节点、平移、缩放、双指缩放
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const toGraph = (cx: number, cy: number) => {
      const b = el.getBoundingClientRect()
      const v = view.current
      return { x: (cx - b.left - v.x) / v.k, y: (cy - b.top - v.y) / v.k }
    }
    const pointers = new Map<number, { x: number; y: number }>()
    let mode: 'none' | 'node' | 'pan' | 'pinch' = 'none'
    let dragNode: SimNode | null = null
    let start = { x: 0, y: 0 }
    let moved = 0
    let pinch0 = { d: 1, k: 1, cx: 0, cy: 0, vx: 0, vy: 0 }
    let wasPinned: [number | null | undefined, number | null | undefined] = [null, null]
    let lastTap = { i: -1, t: 0 }
    let downTarget: Element | null = null

    const down = (ev: PointerEvent) => {
      el.setPointerCapture(ev.pointerId)
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const bb = el.getBoundingClientRect()
        mode = 'pinch'
        if (dragNode) {
          dragNode.fx = wasPinned[0]
          dragNode.fy = wasPinned[1]
          dragNode = null
        }
        pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: view.current.k, cx: (a.x + b.x) / 2 - bb.left, cy: (a.y + b.y) / 2 - bb.top, vx: view.current.x, vy: view.current.y }
        return
      }
      start = { x: ev.clientX, y: ev.clientY }
      moved = 0
      downTarget = ev.target as Element
      const t = downTarget.closest('[data-node]')
      if (t) {
        const i = Number(t.getAttribute('data-node'))
        dragNode = pos.current.get(i) ?? null
        if (dragNode) {
          mode = 'node'
          wasPinned = [dragNode.fx, dragNode.fy]
          dragNode.fx = dragNode.x
          dragNode.fy = dragNode.y
        }
      } else {
        mode = 'pan'
      }
    }
    const move = (ev: PointerEvent) => {
      if (!pointers.has(ev.pointerId)) return
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
      if (mode === 'pinch' && pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        const k = Math.min(3, Math.max(0.12, (pinch0.k * d) / pinch0.d))
        view.current = { k, x: pinch0.cx - ((pinch0.cx - pinch0.vx) / pinch0.k) * k, y: pinch0.cy - ((pinch0.cy - pinch0.vy) / pinch0.k) * k }
        applyView()
        return
      }
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      moved = Math.max(moved, Math.hypot(dx, dy))
      if (mode === 'node' && dragNode && moved > 3) {
        const p = toGraph(ev.clientX, ev.clientY)
        dragNode.fx = p.x
        dragNode.fy = p.y
        sim.current?.alphaTarget(0.25).restart()
      } else if (mode === 'pan') {
        view.current = { ...view.current, x: view.current.x + ev.movementX, y: view.current.y + ev.movementY }
        applyView()
      }
    }
    const up = (ev: PointerEvent) => {
      pointers.delete(ev.pointerId)
      if (mode === 'pinch') {
        if (pointers.size === 0) mode = 'none'
        return
      }
      sim.current?.alphaTarget(0)
      if (mode === 'node' && dragNode) {
        if (moved <= 3) {
          // 点击：不固定位置；连续两次点同一节点是展开
          dragNode.fx = wasPinned[0]
          dragNode.fy = wasPinned[1]
          const now = performance.now()
          if (lastTap.i === dragNode.i && now - lastTap.t < 320) {
            onExpand(dragNode.i)
            lastTap = { i: -1, t: 0 }
          } else {
            lastTap = { i: dragNode.i, t: now }
          }
          onPick({ kind: 'node', i: dragNode.i })
        }
        // 拖过的节点像图数据库界面一样钉在放下的位置
      } else if (mode === 'pan' && moved <= 3) {
        // 指针被画布捕获后，抬起事件的 target 是画布本身，要用按下时的元素判断点中了哪条关系
        const t = downTarget?.closest('[data-edge]')
        onPick(t ? { kind: 'edge', i: Number(t.getAttribute('data-edge')) } : null)
      }
      dragNode = null
      mode = 'none'
    }
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault()
      const b = el.getBoundingClientRect()
      zoomAt(Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0018)), ev.clientX - b.left, ev.clientY - b.top)
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onPick, onExpand, size.w, size.h])

  // 悬停或选中时，突出它和相邻的节点
  const focus = hover ?? (pick?.kind === 'node' ? pick.i : null)
  const near = useMemo(() => {
    if (focus === null) return null
    const s = new Set<number>([focus])
    for (const e of edges) {
      if (e.s === focus) s.add(e.t)
      if (e.t === focus) s.add(e.s)
    }
    return s
  }, [focus, edges])
  const pickedEdge = pick?.kind === 'edge' ? EDGES[pick.i] : null

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden">
      <svg ref={svg} width={size.w} height={size.h} className="block touch-none select-none" role="img" aria-label={`知识图谱：${ids.length} 个节点，${edges.length} 条关系`}>
        <defs>
          <marker id="kg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,1 L10,5 L0,9 z" fill={EDGE_C} />
          </marker>
          <marker id="kg-arrow-hi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,1 L10,5 L0,9 z" fill={EDGE_HI} />
          </marker>
        </defs>
        <rect width={size.w} height={size.h} fill="transparent" />
        <g ref={layer}>
          <g>
            {simLinks.map(l => {
              const on = (near && near.has(l.e.s) && near.has(l.e.t) && (l.e.s === focus || l.e.t === focus)) || pickedEdge?.i === l.e.i
              const dim = near && !on
              return (
                <g key={l.e.i} data-edge={l.e.i} style={{ opacity: dim ? 0.18 : 1 }}>
                  <path
                    ref={el => {
                      const cur = linkEls.current.get(l.e.i) ?? ({} as { path: SVGPathElement; hit: SVGPathElement; label: SVGTextElement })
                      if (el) linkEls.current.set(l.e.i, { ...cur, hit: el })
                    }}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    className="cursor-pointer"
                  />
                  <path
                    ref={el => {
                      const cur = linkEls.current.get(l.e.i) ?? ({} as { path: SVGPathElement; hit: SVGPathElement; label: SVGTextElement })
                      if (el) linkEls.current.set(l.e.i, { ...cur, path: el })
                    }}
                    fill="none"
                    stroke={on ? EDGE_HI : EDGE_C}
                    strokeWidth={on ? 1.6 : 1.1}
                    markerEnd={on ? 'url(#kg-arrow-hi)' : 'url(#kg-arrow)'}
                    pointerEvents="none"
                  />
                  <text
                    ref={el => {
                      const cur = linkEls.current.get(l.e.i) ?? ({} as { path: SVGPathElement; hit: SVGPathElement; label: SVGTextElement })
                      if (el) linkEls.current.set(l.e.i, { ...cur, label: el })
                    }}
                    textAnchor="middle"
                    dy={-3}
                    fontSize={9}
                    fill={on ? EDGE_HI : 'oklch(0.7 0.01 240)'}
                    stroke="oklch(0.145 0.006 240)"
                    strokeWidth={3}
                    paintOrder="stroke"
                    pointerEvents="none"
                    style={{ fontFamily: 'var(--font-sans)' }}
                  >
                    {l.e.zh}
                  </text>
                </g>
              )
            })}
          </g>
          <g>
            {simNodes.map(n => {
              const node = NODES[n.i]
              const sel = pick?.kind === 'node' && pick.i === n.i
              const dim = near && !near.has(n.i)
              const review = node.props['待人工确认'] === '是'
              const lines = captionLines(node.caption, n.r)
              return (
                <g
                  key={n.i}
                  data-node={n.i}
                  ref={el => {
                    if (el) nodeEls.current.set(n.i, el)
                    else nodeEls.current.delete(n.i)
                  }}
                  className="cursor-grab active:cursor-grabbing"
                  style={{ opacity: dim ? 0.25 : 1, transition: 'opacity 120ms' }}
                  onPointerEnter={() => setHover(n.i)}
                  onPointerLeave={() => setHover(h => (h === n.i ? null : h))}
                >
                  <title>{`${node.zh}：${node.name}`}</title>
                  {sel && <circle r={n.r + 7} fill="none" stroke={color(node.label, 0.45)} strokeWidth={5} />}
                  {review && <circle r={n.r + 3.5} fill="none" stroke={WARN} strokeWidth={1.6} strokeDasharray="3 2.5" />}
                  <circle r={n.r} fill={color(node.label)} stroke={sel ? 'oklch(0.97 0 0)' : 'oklch(0.145 0.006 240)'} strokeWidth={sel ? 2 : 1.5} />
                  <text textAnchor="middle" fontSize={n.r >= 22 ? 10.5 : 9.5} fill={INK} pointerEvents="none" style={{ fontFamily: 'var(--font-sans)', fontWeight: 500 }}>
                    {lines.map((t, k) => (
                      <tspan key={k} x={0} y={(k - (lines.length - 1) / 2) * (n.r >= 22 ? 12 : 11) + 3.5}>
                        {t}
                      </tspan>
                    ))}
                  </text>
                </g>
              )
            })}
          </g>
        </g>
      </svg>
    </div>
  )
}
