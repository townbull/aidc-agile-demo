import {
  AMPS,
  COST,
  FAB,
  FIT,
  FLOWMETER,
  HAIER,
  PLANTS,
  PRICE,
  SIEMENS,
  STD,
  SUPPLIERS,
  VALVE_MOD,
  VALVE_ONOFF,
  VFD,
  WEEKS_MAX,
  WIDTHS,
  breaker,
  type IO,
  type Part,
  type Plant,
  type PlantKey,
  type RfqKind,
  type VfdBrand,
} from './data'

/*
 * 群控柜选型计算（依据《群控柜选型逻辑》与「非标选型软件用相关资料」）：
 *   点表 → 分柜点位（含冗余）→ 控制器最低价组合 → 变频器、断路器 → 柜体尺寸与分柜 → 标柜 / 非标 → 询价 → 成本与保利价。
 * 全部金额以「元」计；价格为演示示例。
 */

export type Brand = 'haier' | 'siemens'
export type Opts = { plant: PlantKey; brand: Brand; redund: number; install: boolean; vfd: VfdBrand; cloud: boolean }

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const r100 = (x: number) => Math.round(x / 100) * 100
const r10 = (x: number) => Math.round(x / 10) * 10
/** 元 → 万元，两位小数。 */
export const wan = (x: number) => (x / 10000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** 元，千分位。 */
export const yuan = (x: number) => Math.round(x).toLocaleString('en-US')
/** kW 的写法：7.5、30。 */
export const kwStr = (k: number) => String(k)
/** mm → m，一位小数。 */
export const m1 = (mm: number) => (mm / 1000).toFixed(1)

/* ── 点位 ── */

export type Pts = { DI: number; AI: number; DO: number; AO: number }
export const PT_KEYS = ['DI', 'AI', 'DO', 'AO'] as const
const ZERO: Pts = { DI: 0, AI: 0, DO: 0, AO: 0 }
const add = (a: Pts, b: Pts): Pts => ({ DI: a.DI + b.DI, AI: a.AI + b.AI, DO: a.DO + b.DO, AO: a.AO + b.AO })
const mul = (a: Pts, k: number): Pts => ({ DI: a.DI * k, AI: a.AI * k, DO: a.DO * k, AO: a.AO * k })
export const ptsSum = (p: Pts) => p.DI + p.AI + p.DO + p.AO

/** 冗余：有冗余 r% → 四类点各按 x × (1 + r) 进一；无冗余 → AI、AO 不加，DI、DO 各加 4 个预留点。 */
export function redund(p: Pts, r: number): Pts {
  if (r > 0) {
    const up = (x: number) => Math.ceil((x * (100 + r)) / 100)
    return { DI: up(p.DI), AI: up(p.AI), DO: up(p.DO), AO: up(p.AO) }
  }
  return { ...p, DI: p.DI + 4, DO: p.DO + 4 }
}

const pumpPts = (pl: Plant): Pts => ({ DI: 3 + (pl.pumpFan ? 2 : 0), AI: 0, DO: 1, AO: 0 })
const fanPts = (pl: Plant): Pts => ({ DI: 3 + (pl.towerFan ? 2 : 0), AI: 0, DO: 1, AO: 0 })
const valvePts = (pl: Plant, n: number): Pts => ({ DI: (2 + (pl.valveBox ? 1 : 0)) * n, AI: 0, DO: 2 * n, AO: 0 })

export type PtGroup = '主控点位' | '水泵点位' | '冷却塔点位'
export type PtRow = { key: string; grp: PtGroup; name: string; qty: string; v: Pts; rule: string; src: string }

/** 点表（不含冗余）：按「点表生成逻辑」逐项计算。 */
export function pointRows(pl: Plant): PtRow[] {
  const box = pl.valveBox ? '；阀门箱手自动 +1 DI' : ''
  const fan = (on: boolean) => (on ? '；独立变频风扇运行、故障 +2 DI' : '')
  const sensors = pl.temp + pl.press + pl.flow.n
  const rows: PtRow[] = [
    { key: 'ch', grp: '主控点位', name: '冷水机组', qty: `${pl.chillers.n} 台`, v: { DI: 5 * pl.chillers.n, AI: 0, DO: pl.chillers.n, AO: 0 }, rule: '每台：运行、故障、手自动、水流 ×2 共 5 DI，启停 1 DO', src: '原理图 M-01' },
    { key: 'chv', grp: '主控点位', name: '主机电动阀', qty: `${pl.chVal.n} 个`, v: valvePts(pl, pl.chVal.n), rule: `每个：开关反馈 2 DI，开关控制 2 DO${box}`, src: '原理图 M-01' },
  ]
  if (pl.bypass.n) rows.push({ key: 'byp', grp: '主控点位', name: '压差旁通阀', qty: `${pl.bypass.n} 个`, v: { DI: 0, AI: pl.bypass.n, DO: 0, AO: pl.bypass.n }, rule: '开度反馈 1 AI，开度控制 1 AO', src: '原理图 M-01' })
  rows.push(
    {
      key: 'aux',
      grp: '主控点位',
      name: '补水、软化水、加药、水处理',
      qty: `${pl.makeup + pl.tank + pl.dosing + pl.wt} 台套`,
      v: { DI: 2 * pl.makeup + 2 * pl.tank + pl.dosing + 2 * pl.wt, AI: 0, DO: 0, AO: 0 },
      rule: '补水泵 2 DI，软化水箱高低液位 2 DI，加药 1 DI，水处理 2 DI',
      src: '设备表 M-02',
    },
    { key: 'sen', grp: '主控点位', name: '水系统传感器', qty: `${sensors} 只`, v: { DI: 0, AI: sensors, DO: 0, AO: 0 }, rule: `温度 ${pl.temp}、压力 ${pl.press}、流量计 ${pl.flow.n}，各 1 AI`, src: '原理图 M-01' },
    { key: 'chw', grp: '水泵点位', name: '冷冻水泵', qty: `${pl.chw.n} 台`, v: mul(pumpPts(pl), pl.chw.n), rule: `每台：运行、故障、手自动 3 DI，启停 1 DO${fan(pl.pumpFan)}`, src: '设备表 M-02' },
    { key: 'cw', grp: '水泵点位', name: '冷却水泵', qty: `${pl.cw.n} 台`, v: mul(pumpPts(pl), pl.cw.n), rule: `每台：运行、故障、手自动 3 DI，启停 1 DO${fan(pl.pumpFan)}`, src: '设备表 M-02' },
    { key: 'fan', grp: '冷却塔点位', name: '冷却塔风机', qty: `${pl.towers.n * pl.towers.fans} 台`, v: mul(fanPts(pl), pl.towers.n * pl.towers.fans), rule: `每台：运行、故障、手自动 3 DI，启停 1 DO${fan(pl.towerFan)}`, src: '设备表 M-02' },
    { key: 'twv', grp: '冷却塔点位', name: '冷却塔电动阀', qty: `${pl.twVal.n} 个`, v: valvePts(pl, pl.twVal.n), rule: `每个：开关反馈 2 DI，开关控制 2 DO${box}`, src: '原理图 M-01' },
  )
  if (pl.outdoor) rows.push({ key: 'out', grp: '冷却塔点位', name: '室外温湿度', qty: `${pl.outdoor} 只`, v: { DI: 0, AI: 2 * pl.outdoor, DO: 0, AO: 0 }, rule: '温度、湿度各 1 AI，放在任一冷却塔柜', src: '设计说明 S-01' })
  return rows
}

/** 需求拆解清单 · 设备：名称、关键参数、数量、出处。 */
export function devices(pl: Plant): { sys: string; items: [string, string, string, string][] }[] {
  const fan = (on: boolean) => (on ? ' · 电机独立散热风扇' : '')
  return [
    {
      sys: '冷源',
      items: [
        ['冷水机组', `${pl.chillers.spec} · 自带控制柜 · Modbus RTU`, `${pl.chillers.n} 台`, '设备表 M-02'],
        ['冷冻水泵', `${pl.chw.kw} kW · 变频 · ${pl.chw.duty}${fan(pl.pumpFan)}`, `${pl.chw.n} 台`, '设备表 M-02'],
        ['冷却水泵', `${pl.cw.kw} kW · 变频 · ${pl.cw.duty}${fan(pl.pumpFan)}`, `${pl.cw.n} 台`, '设备表 M-02'],
        ['方形横流式冷却塔', `每台 ${pl.towers.fans} 台风机 × ${pl.towers.kw} kW · 变频${fan(pl.towerFan)}`, `${pl.towers.n} 台`, '设备表 M-02'],
      ],
    },
    {
      sys: '补水与水处理',
      items: [
        ['定压补水泵', '一用一备', `${pl.makeup} 台`, '设备表 M-02'],
        ['软化水箱', '高低液位监测', `${pl.tank} 台`, '设备表 M-02'],
        ['自动加药装置', '运行状态', `${pl.dosing} 套`, '设备表 M-02'],
        ['全程综合水处理器', '运行、故障', `${pl.wt} 套`, '设备表 M-02'],
      ],
    },
    {
      sys: '阀门',
      items: [
        ['主机电动蝶阀', `DN${pl.chVal.dn} · 开关型 · 冷冻、冷却侧`, `${pl.chVal.n} 个`, '原理图 M-01'],
        ['冷却塔电动蝶阀', `DN${pl.twVal.dn} · 开关型 · 进出水`, `${pl.twVal.n} 个`, '原理图 M-01'],
        ...(pl.bypass.n ? [['压差旁通阀', `DN${pl.bypass.dn} · 调节型`, `${pl.bypass.n} 个`, '原理图 M-01'] as [string, string, string, string]] : []),
        ...(pl.valveBox ? [['阀门就地控制箱', '每个阀门带手自动转换', '需配置', '设计说明 S-01'] as [string, string, string, string]] : []),
      ],
    },
    {
      sys: '传感器',
      items: [
        ['水管温度传感器', '冷冻、冷却供回水', `${pl.temp} 只`, '原理图 M-01'],
        ['水管压力传感器', '冷冻、冷却供回水', `${pl.press} 只`, '原理图 M-01'],
        ['电磁流量计', `DN${pl.flow.dn} · 冷冻、冷却总管`, `${pl.flow.n} 台`, '原理图 M-01'],
        ['室外温湿度传感器', '冷却塔附近，防辐射罩', `${pl.outdoor} 只`, '设计说明 S-01'],
      ],
    },
  ]
}
export const deviceCount = (pl: Plant) => devices(pl).reduce((a, g) => a + g.items.length, 0)

/* ── 控制器：在产品目录里找满足点数、价格最低的组合 ── */

type Base = { fixed: Part[]; mods: Part[]; max: number }
const ioZero = (): IO => ({ DI: 0, DO: 0, AI: 0, AO: 0, UI: 0, DIO: 0, UIO: 0 })
function addIo(a: IO, b: Partial<IO>, k: number) {
  for (const key of Object.keys(b) as (keyof IO)[]) a[key] += (b[key] ?? 0) * k
}

/** 能否覆盖点数：UI = AI 或 DI，DIO = DI 或 DO，UIO = 任意，可拆分使用。先用专用点，再用灵活点（这样分配不会错过可行解）。 */
export function covers(c: IO, need: Pts): boolean {
  let UI = c.UI
  let DIO = c.DIO
  let UIO = c.UIO
  let ai = Math.max(0, need.AI - c.AI)
  const u1 = Math.min(UI, ai)
  ai -= u1
  UI -= u1
  if (ai > UIO) return false
  UIO -= ai
  const ao = Math.max(0, need.AO - c.AO)
  if (ao > UIO) return false
  UIO -= ao
  let di = Math.max(0, need.DI - c.DI)
  di -= Math.min(UI, di)
  const d1 = Math.min(DIO, di)
  di -= d1
  DIO -= d1
  if (di > UIO) return false
  UIO -= di
  let dout = Math.max(0, need.DO - c.DO)
  dout -= Math.min(DIO, dout)
  return dout <= UIO
}

export type CtrlPart = { model: string; name: string; qty: number; price: number }
export type Ctrl = { parts: CtrlPart[]; cost: number; cap: IO; ok: boolean }

function cheapest(bases: Base[], need: Pts): Ctrl {
  const best: { cost: number; base?: Base; counts?: number[] } = { cost: Infinity }
  for (const b of bases) {
    const fixedCost = sum(b.fixed.map(p => p.price))
    if (fixedCost >= best.cost) continue
    const io = ioZero()
    for (const p of b.fixed) addIo(io, p.io, 1)
    const counts = b.mods.map(() => 0)
    const dfs = (i: number, left: number, cost: number) => {
      if (cost >= best.cost) return
      if (covers(io, need)) {
        best.cost = cost
        best.base = b
        best.counts = [...counts]
        return
      }
      if (i === b.mods.length || left === 0) return
      const m = b.mods[i]
      let k = 0
      for (;;) {
        dfs(i + 1, left - k, cost + k * m.price)
        if (k === left || cost + (k + 1) * m.price >= best.cost) break
        k++
        addIo(io, m.io, 1)
        counts[i] = k
      }
      addIo(io, m.io, -k)
      counts[i] = 0
    }
    dfs(0, b.max, fixedCost)
  }
  if (!best.base || !best.counts) return { parts: [], cost: 0, cap: ioZero(), ok: false }
  const base = best.base
  const cap = ioZero()
  const parts: CtrlPart[] = base.fixed.map(p => {
    addIo(cap, p.io, 1)
    return { model: p.model, name: p.name, qty: 1, price: p.price }
  })
  best.counts.forEach((n, i) => {
    if (!n) return
    const m = base.mods[i]
    addIo(cap, m.io, n)
    parts.push({ model: m.model, name: m.name, qty: n, price: m.price })
  })
  return { parts, cost: best.cost, cap, ok: true }
}

const ctrlMemo = new Map<string, Ctrl>()
/** 主柜：海尔配 PAC633 + PCS-200 从站与扩展；西门子配 1214C + CM 1241 + 1200 扩展（不够再加 200SMART）。从柜：每柜 1 台从站 + 扩展。 */
export function controller(brand: Brand, main: boolean, need: Pts): Ctrl {
  const key = `${brand}|${main ? 'm' : 's'}|${need.DI},${need.AI},${need.DO},${need.AO}`
  const hit = ctrlMemo.get(key)
  if (hit) return hit
  let r: Ctrl
  if (brand === 'haier') {
    r = cheapest(HAIER.slaves.map(s => ({ fixed: main ? [HAIER.master, s] : [s], mods: HAIER.mods, max: s.max ?? 8 })), need)
  } else if (main) {
    r = cheapest([{ fixed: [SIEMENS.cpu, SIEMENS.cm], mods: SIEMENS.sm, max: 8 }], need)
    if (!r.ok) r = cheapest(SIEMENS.st.map(s => ({ fixed: [SIEMENS.cpu, SIEMENS.cm, s], mods: SIEMENS.em, max: s.max ?? 6 })), need)
  } else {
    r = cheapest(SIEMENS.st.map(s => ({ fixed: [s], mods: SIEMENS.em, max: s.max ?? 6 })), need)
  }
  ctrlMemo.set(key, r)
  return r
}

/** 控制器配置的简写：1812-08 + 12DIO + 04AI；西门子 1214C + CM1241 + SM 16DI。 */
export const partShort = (p: { model: string; name: string }) => {
  if (p.model === HAIER.master.model) return 'PAC633'
  if (/^HI(MC|OM)-/.test(p.model)) return p.model.replace(/^HI(MC|OM)-/, '').replace(/\((EX|SC)\)$/, '')
  if (p.name.startsWith('CPU ')) return p.name.split(' ')[1]
  if (p.name.startsWith('通信模块')) return 'CM1241'
  if (p.name.startsWith('200SMART')) return p.name.split(' ')[1]
  const m = p.name.match(/^(SM|EM) \S+ (.+)$/)
  return m ? `${m[1]} ${m[2]}` : p.model
}
export const ctrlShort = (c: Ctrl) => c.parts.map(p => (p.qty > 1 ? `${partShort(p)} ×${p.qty}` : partShort(p))).join(' + ')

/* ── 变频器、断路器、柜体 ── */

export function vfdOf(brand: VfdBrand, kw: number) {
  const t = VFD[brand]
  const r = t.find(([k]) => k >= kw) ?? t[t.length - 1]
  return { kw: r[0], model: r[1], price: r[2] }
}
export const ampsFor = (x: number) => AMPS.find(a => a >= x) ?? AMPS[AMPS.length - 1]

function fits(brand: VfdBrand, w: number, kws: number[]) {
  const ks = [...kws].sort((a, b) => b - a)
  return FIT[brand][w].some(slots => ks.length <= slots.length && ks.every((k, i) => k <= slots[i]))
}

/** 按「柜体最大容纳数量」枚举分柜：每柜装满，只有最后剩下的不够装满一柜时例外。 */
function packs(k: number, cap: Record<number, number>) {
  const ws = WIDTHS.filter(w => cap[w] > 0)
  const out: { w: number; m: number }[][] = []
  const rec = (left: number, from: number, cur: { w: number; m: number }[], under: boolean) => {
    if (left === 0) {
      out.push([...cur])
      return
    }
    for (let i = from; i < ws.length; i++) {
      const w = ws[i]
      if (cap[w] <= left) {
        cur.push({ w, m: cap[w] })
        rec(left - cap[w], i, cur, under)
        cur.pop()
      } else if (!under) {
        cur.push({ w, m: left })
        rec(0, i, cur, true)
        cur.pop()
      }
    }
  }
  rec(k, 0, [], false)
  return out
}

export type CabKind = 'main' | 'pump' | 'tower' | 'valve'
export type Cab = {
  id: string
  kind: CabKind
  name: string
  model: string
  w: number
  d: number
  h: number
  std: boolean
  why?: string
  load: string
  vfd?: { kw: number; model: string; price: number; n: number }
  brk?: { main?: number; branch: number; n: number }
  raw: Pts
  pts: Pts
  cap?: Pts
  ctrl?: Ctrl
  fab: number
  /** 询价前的估价：标柜为价格库价，非标按系数估。 */
  est: number
}

function stdCheck(pts: Pts, cap: Pts): string | undefined {
  const over = PT_KEYS.filter(k => pts[k] > cap[k])
  return over.length ? over.map(k => `${k} ${pts[k]} > 标柜 ${cap[k]}`).join('，') : undefined
}

const fabDrive = (w: number, n: number, doPts: number, contactor: boolean) =>
  FAB.shell[w] + FAB.drvKit + FAB.perVfd * n + FAB.relay * doPts + (contactor ? FAB.contactor * n : 0) + FAB.drvLabor + FAB.laborPerVfd * n

type DriveSpec = { kind: 'pump' | 'tower'; group: string; short: string; kw: number; units: { label: string; vfds: number; raw: Pts }[]; extra?: Pts; fan: boolean }

/** 一组动力柜（同一种水泵，或全部冷却塔）：枚举分柜方案，选估价最低的。 */
function driveCabs(o: Opts, pl: Plant, s: DriveSpec): Cab[] {
  const v = vfdOf(o.vfd, s.kw)
  const per = s.units[0].vfds
  const cap: Record<number, number> = {}
  for (const w of WIDTHS) {
    let m = 0
    while (m < s.units.length && fits(o.vfd, w, Array((m + 1) * per).fill(v.kw))) m++
    cap[w] = m
  }
  const plans = packs(s.units.length, cap)
  // 一个冷却塔装不进任何一种柜子时，退回按单台风机分柜
  const units = s.units
  if (!plans.length && per > 1) {
    const single = s.units.flatMap(u => Array.from({ length: u.vfds }, (_, i) => ({ label: `${u.label}-${i + 1}`, vfds: 1, raw: mul(u.raw, 1 / u.vfds) })))
    return driveCabs(o, pl, { ...s, units: single })
  }
  let best: { cost: number; cabs: Cab[] } | null = null
  for (const plan0 of plans) {
    // 大柜在前、剩余的小柜在后，柜名 A、B… 按此顺序
    const plan = [...plan0].sort((a, b) => b.m - a.m || b.w - a.w)
    let i = 0
    const cabs: Cab[] = plan.map((c, j) => {
      const us = units.slice(i, i + c.m)
      i += c.m
      const n = us.reduce((a, u) => a + u.vfds, 0)
      const raw = us.reduce((a, u) => add(a, u.raw), j === 0 && s.extra ? s.extra : ZERO)
      const pts = redund(raw, o.redund)
      const ctrl = controller(o.brand, false, pts)
      const branch = ampsFor(v.kw * 2 * 1.3)
      const main = n > 1 ? ampsFor(n * v.kw * 2 * 1.3) : undefined
      let capStd: Pts | undefined
      let why: string | undefined
      if (s.kind === 'pump') {
        capStd = { DI: STD.pump.DI, AI: STD.pump.AI, DO: STD.pump.DO, AO: STD.pump.AO }
        why = n > STD.pump.vfd ? `${n} 台变频器，标柜最多 ${STD.pump.vfd} 台` : v.kw > STD.pump.kw ? `${v.kw} kW 超出标柜 ${STD.pump.kw} kW` : stdCheck(pts, capStd)
      } else {
        const t = n <= 2 ? STD.tower2 : STD.tower4
        capStd = { DI: t.DI, AI: t.AI, DO: t.DO, AO: t.AO }
        why = s.fan ? '独立变频风扇：标柜没有中间继电器和交流接触器' : n > STD.tower4.vfd ? `${n} 台变频器，标柜最多 ${STD.tower4.vfd} 台` : v.kw > t.kw ? `${v.kw} kW 超出标柜 ${t.kw} kW` : stdCheck(pts, capStd)
      }
      const fab = fabDrive(c.w, n, pts.DO, s.fan)
      const std = !why
      const label = us.length === 1 ? us[0].label : `${us[0].label}–${us[us.length - 1].label.replace(/^\D+/, '')}`
      return {
        id: '',
        kind: s.kind,
        name: s.group,
        model: `SC-${s.kind === 'pump' ? 'DLP' : 'DLT'}-${n}×${kwStr(v.kw)}-${c.w}${std ? '' : '-FB'}`,
        w: c.w,
        d: 600,
        h: 2200,
        std,
        why,
        load: `${s.short} ${label} · ${n} × ${kwStr(v.kw)} kW`,
        vfd: { ...v, n },
        brk: { main, branch, n },
        raw,
        pts,
        cap: capStd,
        ctrl,
        fab,
        est: std ? fab : fab * FAB.ns,
      }
    })
    const cost = sum(cabs.map(c => c.est + (c.ctrl?.cost ?? 0) + (c.brk?.main ? breaker(c.brk.main).price : 0)))
    const better =
      !best || cost < best.cost - 0.5 || (Math.abs(cost - best.cost) <= 0.5 && (cabs.length < best.cabs.length || (cabs.length === best.cabs.length && sum(cabs.map(c => c.w)) < sum(best.cabs.map(c => c.w)))))
    if (better) best = { cost, cabs }
  }
  return best ? best.cabs : []
}

function valveBoxes(n: number, where: string, short: string): Cab[] {
  if (!n) return []
  const k = Math.ceil(n / 10)
  return Array.from({ length: k }, (_, i) => {
    const v = Math.floor(n / k) + (i < n % k ? 1 : 0)
    const fab = FAB.valveBox + FAB.valveBoxKit + FAB.relay * (4 * v + 2) + FAB.perValve * v + FAB.valveLabor
    return {
      id: '',
      kind: 'valve' as const,
      name: `${where}阀门箱`,
      model: `SC-FMX-${v}`,
      w: 600,
      d: 200,
      h: 800,
      std: true,
      load: `${short} ${v} 个阀门 · 就地手自动`,
      raw: ZERO,
      pts: ZERO,
      fab,
      est: fab,
    }
  })
}

/** 全部柜体：中央智控柜 + 水泵动力智控柜 + 冷却塔动力智控柜 + 阀门箱。 */
export function cabinets(o: Opts): Cab[] {
  const pl = PLANTS[o.plant]
  const rows = pointRows(pl)
  const mainRaw = rows.filter(r => r.grp === '主控点位').reduce((a, r) => add(a, r.v), ZERO)
  const mainPts = redund(mainRaw, o.redund)
  const mainCap = STD.main
  const mainWhy = stdCheck(mainPts, mainCap)
  const mainFab = FAB.shell[800] + FAB.mainKit + FAB.mainLabor + FAB.relay * mainPts.DO
  const main: Cab = {
    id: 'ZK',
    kind: 'main',
    name: '中央智控柜',
    model: `SC-ZK-800${mainWhy ? '-FB' : ''}`,
    w: 800,
    d: 600,
    h: 2200,
    std: !mainWhy,
    why: mainWhy,
    load: `冷机 ${pl.chillers.n} 台 · 主机阀 ${pl.chVal.n} 个 · 传感器 ${pl.temp + pl.press + pl.flow.n} 只`,
    raw: mainRaw,
    pts: mainPts,
    cap: { ...mainCap },
    ctrl: controller(o.brand, true, mainPts),
    fab: mainFab,
    est: mainWhy ? mainFab * FAB.ns : mainFab,
  }
  const pump = (n: number): DriveSpec['units'] => Array.from({ length: n }, (_, i) => ({ label: `${i + 1}`, vfds: 1, raw: pumpPts(pl) }))
  const chw = driveCabs(o, pl, { kind: 'pump', group: '冷冻水泵动力智控柜', short: '冷冻泵', kw: pl.chw.kw, units: pump(pl.chw.n), fan: pl.pumpFan })
  const cw = driveCabs(o, pl, { kind: 'pump', group: '冷却水泵动力智控柜', short: '冷却泵', kw: pl.cw.kw, units: pump(pl.cw.n), fan: pl.pumpFan })
  const T = pl.towers.n
  const towerUnits = Array.from({ length: T }, (_, i) => {
    const valves = Math.floor(pl.twVal.n / T) + (i < pl.twVal.n % T ? 1 : 0)
    return { label: `${i + 1}`, vfds: pl.towers.fans, raw: add(mul(fanPts(pl), pl.towers.fans), valvePts(pl, valves)) }
  })
  const tw = driveCabs(o, pl, {
    kind: 'tower',
    group: '冷却塔动力智控柜',
    short: '冷却塔',
    kw: pl.towers.kw,
    units: towerUnits,
    extra: { DI: 0, AI: 2 * pl.outdoor, DO: 0, AO: 0 },
    fan: pl.towerFan,
  })
  const all = [main, ...chw, ...cw, ...tw, ...valveBoxes(pl.chVal.n + 0, '主机房', '主机房'), ...valveBoxes(pl.twVal.n, '冷却塔', '冷却塔')]
  const counter: Record<string, number> = {}
  const groupN: Record<string, number> = {}
  for (const c of all) groupN[c.name] = (groupN[c.name] ?? 0) + 1
  const prefix: Record<CabKind, string> = { main: 'ZK', pump: 'P', tower: 'T', valve: 'V' }
  return all.map(c => {
    const k = c.kind === 'pump' ? (c.name.startsWith('冷冻') ? 'PD' : 'PQ') : prefix[c.kind]
    counter[k] = (counter[k] ?? 0) + 1
    const letter = String.fromCharCode(64 + counter[k])
    return { ...c, id: c.kind === 'main' ? 'ZK' : `${k}${counter[k]}`, name: groupN[c.name] > 1 ? `${c.name} ${letter}` : c.name }
  })
}

/* ── 选型清单 ── */

export type SysKey = 'ctrl' | 'drive' | 'field'
export const SYS: Record<SysKey, string> = { ctrl: '控制系统', drive: '变频与配电', field: '末端设备' }
export type Sel = { key: string; sys: SysKey; name: string; model: string; spec: string; qty: number; unit: string; lib?: number; src?: string; rfq?: RfqKind; basis: string; cond?: 'cloud' }

export function selection(o: Opts, cabs: Cab[]): Sel[] {
  const pl = PLANTS[o.plant]
  const out: Sel[] = []
  // 控制器：按型号汇总各柜
  const agg = new Map<string, Sel>()
  for (const c of cabs) {
    if (!c.ctrl) continue
    for (const p of c.ctrl.parts) {
      const cur = agg.get(p.model)
      if (cur) cur.qty += p.qty
      else {
        const isMaster = p.model === HAIER.master.model || p.model === SIEMENS.cpu.model
        const isCm = p.model === SIEMENS.cm.model
        const basis =
          p.model === HAIER.master.model
            ? '海尔：主柜配 PAC633'
            : p.model === SIEMENS.cpu.model
              ? '西门子：主柜配 1214C'
              : p.model === SIEMENS.cm.model
                ? '1214C 须配 CM 1241'
                : /从站|200SMART/.test(p.name)
                  ? '每柜 1 台从站，枚举最低价组合'
                  : '按含冗余点位补足'
        agg.set(p.model, { key: `ctrl-${p.model}`, sys: 'ctrl', name: p.name, model: p.model, spec: isMaster ? '主控' : isCm ? '通信' : '', qty: p.qty, unit: '台', lib: p.price, src: '价格库 2026-11', basis })
      }
    }
  }
  for (const s of agg.values()) {
    s.spec = s.spec || (/从站|200SMART|CPU/.test(s.name) ? '从站' : '扩展模块')
    s.unit = /模块|SM |EM /.test(s.name) ? '块' : '台'
    out.push(s)
  }
  out.push(
    { key: 'gw', sys: 'ctrl', name: '协议转换网关', model: 'MOD2004-LITE', spec: '讯饶 · 冷机 Modbus 通讯', qty: 1, unit: '台', lib: PRICE.gateway, src: '价格库 2026-10', basis: '主柜标准配置' },
    { key: 'sw', sys: 'ctrl', name: '工业交换机', model: 'UT-6516', spec: '宇泰 · 16 口', qty: 1, unit: '台', lib: PRICE.switch, src: '价格库 2026-10', basis: '主柜标准配置' },
    { key: 'hmi', sys: 'ctrl', name: '工控一体屏', model: 'H156X', spec: '扬创 · 15.6 英寸', qty: 1, unit: '台', lib: PRICE.hmi, src: '价格库 2026-11', basis: '主柜标准配置' },
    { key: 'host', sys: 'ctrl', name: '群控上位机', model: 'SC-WS-01', spec: '工作站 + 显示器', qty: 1, unit: '套', lib: PRICE.host, src: '价格库 2026-11', basis: '需要上位机（群控软件平台）' },
  )
  if (o.cloud) out.push({ key: 'router', sys: 'ctrl', name: '上云路由器', model: 'SC-CR-4G', spec: '4G / 有线双链路', qty: 1, unit: '台', lib: PRICE.router, src: '价格库 2026-11', basis: '远程运维', cond: 'cloud' })

  // 变频器：按型号汇总
  const drives = cabs.filter(c => c.vfd)
  const vfds = new Map<string, Sel>()
  for (const c of drives) {
    const v = c.vfd!
    const cur = vfds.get(v.model)
    if (cur) cur.qty += v.n
    else vfds.set(v.model, { key: `vfd-${v.kw}`, sys: 'drive', name: `变频器 ${kwStr(v.kw)} kW`, model: v.model, spec: o.vfd === 'sch' ? '施耐德 ATV610' : '伟创 HLP-SP110', qty: v.n, unit: '台', rfq: 'vfd', basis: '功率 ≥ 电机功率且差最小' })
  }
  out.push(...[...vfds.values()].sort((a, b) => parseFloat(a.name.slice(4)) - parseFloat(b.name.slice(4))))
  // 断路器：主路、分路分别按电流规格汇总
  const brk = new Map<string, Sel>()
  const put = (role: '主路' | '分路', a: number, n: number) => {
    const b = breaker(a)
    const key = `brk-${role}-${a}`
    const cur = brk.get(key)
    if (cur) cur.qty += n
    else brk.set(key, { key, sys: 'drive', name: `3P 断路器（${role}）`, model: b.model, spec: `${a} A · 正泰`, qty: n, unit: '只', lib: b.price, src: '价格库 2026-11', basis: role === '主路' ? '≥ ΣP × 2 × 1.3' : '≥ P × 2 × 1.3' })
  }
  for (const c of drives) {
    if (c.brk?.main) put('主路', c.brk.main, 1)
    put('分路', c.brk!.branch, c.brk!.n)
  }
  out.push(...[...brk.values()].sort((a, b) => (a.name === b.name ? parseInt(a.spec) - parseInt(b.spec) : a.name.includes('主路') ? -1 : 1)))
  const nV = sum(drives.map(c => c.vfd!.n))
  out.push({ key: 'meter', sys: 'drive', name: '多功能电表', model: 'AMC96', spec: '安科瑞 · RS485', qty: nV, unit: '块', lib: PRICE.meter, src: '框架协议价', basis: '每台变频器 1 块' })

  // 末端设备
  out.push({ key: 'v-ch', sys: 'field', name: '主机电动蝶阀', model: `VAL-DFB${pl.chVal.dn}-DA`, spec: `DN${pl.chVal.dn} · 开关型 · 法兰`, qty: pl.chVal.n, unit: '个', lib: VALVE_ONOFF[pl.chVal.dn], src: '框架协议价', basis: '原理图 M-01' })
  out.push({ key: 'v-tw', sys: 'field', name: '冷却塔电动蝶阀', model: `VAL-DFB${pl.twVal.dn}-DA`, spec: `DN${pl.twVal.dn} · 开关型 · 法兰`, qty: pl.twVal.n, unit: '个', lib: VALVE_ONOFF[pl.twVal.dn], src: '框架协议价', basis: '原理图 M-01' })
  if (pl.bypass.n) out.push({ key: 'v-by', sys: 'field', name: '压差旁通调节阀', model: `VAL-DFB${pl.bypass.dn}-AA`, spec: `DN${pl.bypass.dn} · 调节型 · 4~20 mA`, qty: pl.bypass.n, unit: '个', lib: VALVE_MOD[pl.bypass.dn], src: '框架协议价', basis: '原理图 M-01' })
  out.push(
    { key: 's-t', sys: 'field', name: '水管温度传感器', model: 'SEN-TW-PT1000', spec: '插入式 · 4~20 mA', qty: pl.temp, unit: '只', lib: PRICE.temp, src: '价格库 2026-09', basis: '冷冻、冷却供回水' },
    { key: 's-p', sys: 'field', name: '水管压力变送器', model: 'SEN-PW-16', spec: '0~1.6 MPa · 4~20 mA', qty: pl.press, unit: '只', lib: PRICE.press, src: '价格库 2026-09', basis: '冷冻、冷却供回水' },
    { key: 's-f', sys: 'field', name: '电磁流量计', model: `MET-EMFFB${pl.flow.dn}B`, spec: `DN${pl.flow.dn} · 0.5 级 · 4~20 mA + RS485`, qty: pl.flow.n, unit: '台', rfq: 'flow', basis: '冷冻、冷却总管' },
  )
  if (pl.outdoor) out.push({ key: 's-o', sys: 'field', name: '室外温湿度传感器', model: 'SEN-THO-485', spec: '防辐射罩 · RS485', qty: pl.outdoor, unit: '只', lib: PRICE.outdoor, src: '价格库 2026-09', basis: '冷却塔逼近度控制' })
  return out
}

/* ── 询价 ── */

export type Quote = { sup: string; price?: number; weeks?: number }
export type RfqItem = { key: string; kind: RfqKind; name: string; model: string; qty: number; unit: string; quotes: Quote[]; pick: number; cheap: number; why?: string; total: number; ref?: string }

function quoteSet(kind: RfqKind, base: number, brand: VfdBrand): Quote[] {
  const list: [string, number?, number?][] = kind === 'vfd' ? SUPPLIERS.vfd[brand] : kind === 'flow' ? SUPPLIERS.flow : SUPPLIERS.nscab
  return list.map(([sup, f, weeks]) => (f == null ? { sup } : { sup, price: r10(base * f), weeks }))
}

function rfqItem(key: string, kind: RfqKind, name: string, model: string, qty: number, unit: string, base: number, brand: VfdBrand, ref?: string): RfqItem {
  const quotes = quoteSet(kind, base, brand)
  const priced = quotes.map((q, i) => ({ q, i })).filter(x => x.q.price != null)
  const ok = priced.filter(x => (x.q.weeks ?? 99) <= WEEKS_MAX)
  const byPrice = (a: { q: Quote }, b: { q: Quote }) => a.q.price! - b.q.price!
  const pick = [...(ok.length ? ok : priced)].sort(byPrice)[0].i
  const cheap = [...priced].sort(byPrice)[0].i
  const notes: string[] = []
  if (cheap !== pick) notes.push(`${quotes[cheap].sup}报价最低，但交期 ${quotes[cheap].weeks} 周，超出 ${WEEKS_MAX} 周要求，改选${quotes[pick].sup}`)
  const silent = quotes.filter(q => q.price == null).map(q => q.sup)
  if (silent.length) notes.push(`${silent.join('、')}超时未回复，已自动催办 2 次`)
  return { key, kind, name, model, qty, unit, quotes, pick, cheap, why: notes.join('；') || undefined, total: qty * quotes[pick].price!, ref }
}

/* ── 汇总：所有页面的点数、清单和金额都从这里来 ── */

const memo = new Map<string, ReturnType<typeof compute>>()
export function numbers(o: Opts) {
  const key = JSON.stringify(o)
  let r = memo.get(key)
  if (!r) {
    r = compute(o)
    memo.set(key, r)
  }
  return r
}
export type Numbers = ReturnType<typeof compute>

function compute(o: Opts) {
  const pl = PLANTS[o.plant]
  const rows = pointRows(pl)
  const raw = rows.reduce((a, r) => add(a, r.v), ZERO)
  const cabs = cabinets(o)
  const ctrlCabs = cabs.filter(c => c.kind !== 'valve')
  const pts = ctrlCabs.reduce((a, c) => add(a, c.pts), ZERO)
  const list = selection(o, cabs)
  const lib = list.filter(s => s.lib != null).map(s => ({ s, total: s.qty * s.lib! }))
  const rfq: RfqItem[] = []
  for (const s of list.filter(x => x.rfq)) {
    const base = s.rfq === 'vfd' ? vfdOf(o.vfd, parseFloat(s.name.slice(4))).price : FLOWMETER[pl.flow.dn]
    rfq.push(rfqItem(s.key, s.rfq!, s.name, s.model, s.qty, s.unit, base, o.vfd))
  }
  for (const c of cabs.filter(x => !x.std)) rfq.push(rfqItem(`ns-${c.id}`, 'nscab', `非标加工 · ${c.name}`, c.model, 1, '台', c.fab * FAB.ns, o.vfd, c.why))
  const libSum = sum(lib.map(x => x.total))
  const rfqSum = sum(rfq.map(x => x.total))
  const fabStd = sum(cabs.filter(c => c.std).map(c => c.fab))
  const nPts = ptsSum(pts)
  const soft = COST.soft + COST.perPoint * nPts + (o.cloud ? COST.cloud : 0)
  const comm = COST.comm + COST.commPerPoint * nPts
  const trans = COST.trans + COST.transPerCab * cabs.length
  const inst = o.install ? COST.instPerPoint * ptsSum(raw) + COST.instPerCab * cabs.length : 0
  const war = r100((libSum + rfqSum + fabStd) * COST.war)
  const lines = [
    { k: '设备材料 · 已有清单', v: r100(libSum) },
    { k: '设备材料 · 询价清单', v: r100(rfqSum) },
    { k: '智控柜体 · 标柜', v: r100(fabStd) },
    { k: '软件与组态', v: r100(soft) },
    { k: '调试与培训', v: r100(comm) },
    { k: '运输与包装', v: r100(trans) },
    ...(inst ? [{ k: '安装接线', v: r100(inst) }] : []),
    { k: '质保与备件 · 2 年', v: war },
  ]
  const S = sum(lines.map(l => l.v))
  const libBy = (k: SysKey) => sum(lib.filter(x => x.s.sys === k).map(x => x.total))
  const rfqBy = (k: RfqKind) => sum(rfq.filter(x => x.kind === k).map(x => x.total))
  const groups = [
    { k: '控制系统', cost: libBy('ctrl') },
    { k: '变频与配电', cost: libBy('drive') + rfqBy('vfd') },
    { k: '末端设备', cost: libBy('field') + rfqBy('flow') },
    { k: '智控柜体', cost: fabStd + rfqBy('nscab') },
    { k: '软件与组态', cost: soft },
    { k: '工程服务', cost: comm + trans + inst },
    { k: '质保与备件', cost: war },
  ].map(g => {
    const cost = r100(g.cost)
    const full = r100(cost * (1 + COST.fee))
    return { k: g.k, cost, full, price: r100(full / (1 - COST.margin)) }
  })
  const C = sum(groups.map(g => g.full))
  const fee = C - S
  const P = sum(groups.map(g => g.price))
  const margin = P - C
  const inquiries = sum(rfq.map(x => x.quotes.length))
  const replies = sum(rfq.map(x => x.quotes.filter(q => q.price != null).length))
  const silent = [...new Set(rfq.flatMap(x => x.quotes.filter(q => q.price == null).map(q => q.sup)))]
  const suppliers = new Set(rfq.flatMap(x => x.quotes.map(q => q.sup))).size
  const floor = cabs.filter(c => c.kind !== 'valve')
  const width = sum(floor.map(c => c.w))
  const nVfd = sum(cabs.map(c => c.vfd?.n ?? 0))
  return {
    o,
    pl,
    rows,
    raw,
    pts,
    cabs,
    list,
    lib,
    rfq,
    libSum,
    rfqSum,
    fabStd,
    soft,
    lines,
    S,
    fee,
    C,
    groups,
    P,
    margin,
    inquiries,
    replies,
    silent,
    suppliers,
    width,
    wall: pl.wall,
    over: Math.max(0, width - pl.wall),
    nVfd,
    nStd: cabs.filter(c => c.std).length,
    nNs: cabs.filter(c => !c.std).length,
  }
}

/** 两版清单的差异：改型、新增、去掉。 */
export function diffSel(a: Numbers, b: Numbers) {
  const out: { t: 'chg' | 'add' | 'del'; name: string; from?: string; to?: string; qty?: number; unit?: string; basis?: string }[] = []
  const A = new Map(a.list.map(s => [s.key, s]))
  const B = new Map(b.list.map(s => [s.key, s]))
  for (const s of b.list) {
    const x = A.get(s.key)
    if (!x) out.push({ t: 'add', name: s.name, qty: s.qty, unit: s.unit, basis: s.basis })
    else if (x.model !== s.model) out.push({ t: 'chg', name: s.name, from: x.model, to: s.model })
  }
  for (const s of a.list) if (!B.has(s.key)) out.push({ t: 'del', name: s.name, qty: s.qty, unit: s.unit, basis: s.basis })
  return out
}
