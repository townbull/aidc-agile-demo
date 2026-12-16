import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { X } from 'lucide-react'
import { LIVE, NODE, NODES, SEED_DONE, SEED_WAIT, SITES, sampleFiles, type FileRef, type Meta, type NodeKey } from './data'
import { dueAt, md, mins, nextWorkAt, workDiff } from './time'
import { numbers, wan, type Opts } from './calc'

/*
 * 入口层的对话引擎。每个项目有一条操作队列（Op），由 Provider 里的计时器逐条推进。
 * 接入真实后台时，这条队列改由后台事件驱动，界面不用改：
 *   node / work  ← 节点开始、步骤进展
 *   out / done   ← 产出更新、节点完成
 *   gate         ← 需要人工确认；界面提交的 submit / reject 回传给后台
 *   jump / rfq   ← 等待外部（供应商）结果
 */

export type Status = 'todo' | 'running' | 'waiting' | 'done'
export type GateKey = 'lead' | 'confirm'
export type LeadA = { supply: string; civil: string; warranty: string }
export type ConfA = { spray: string; gw: string }
type Txt = string | ((p: Project, now: number) => string)

export type Entry =
  | { id: number; kind: 'user'; text: string; at: number; files?: FileRef[] }
  | { id: number; kind: 'ai'; text: string; at: number; link?: NodeKey }
  | { id: number; kind: 'work'; node: NodeKey; title: string; steps: string[]; done: number; at: number; end?: number }
  | { id: number; kind: 'node'; node: NodeKey; at: number }
  | { id: number; kind: 'date'; at: number }
  | { id: number; kind: 'gate'; gate: GateKey; round: number; at: number }
  | { id: number; kind: 'handoff'; at: number }
export type WorkEntry = Extract<Entry, { kind: 'work' }>

export type Op =
  | { t: 'node'; node: NodeKey }
  | { t: 'work'; node: NodeKey; title: string; steps: string[] }
  | { t: 'out'; node: NodeKey }
  | { t: 'done'; node: NodeKey }
  | { t: 'say'; text: Txt; link?: NodeKey }
  | { t: 'gate'; gate: GateKey }
  | { t: 'jump'; h: number; m: number }
  | { t: 'rfq'; phase: 'sent' | 'back' }
  | { t: 'handoff' }

export type Hist = { key: GateKey; round: number; at: number; ok: boolean; note?: string }
export type Project = Meta & {
  createdAt: number
  T0: number
  files: FileRef[]
  entries: Entry[]
  queue: Op[]
  seq: number
  work?: number
  st: Record<NodeKey, { s: Status; at?: number }>
  outs: Partial<Record<NodeKey, number>>
  lead: LeadA
  conf: ConfA
  note: string
  gate: { key: GateKey; round: number; at: number; due: number } | null
  hist: Hist[]
  rfq: 'none' | 'sent' | 'back'
  handoff?: number
  view: NodeKey
}
export type State = { now: number; projects: Record<string, Project>; order: string[]; nudged: Record<string, number>; wecom: boolean }

export const GATE_TITLE: Record<GateKey, string> = { lead: '补充商机信息', confirm: '确认软硬件需求' }
export const GATE_ASK: Record<GateKey, string> = { lead: '3 项缺漏信息', confirm: '2 处需要拍板' }
export const GATE_VERB: Record<GateKey, string> = { lead: '待你补充', confirm: '待你确认' }

export const optsOf = (p: Project): Opts => ({
  confirmed: p.hist.some(h => h.key === 'confirm' && h.ok),
  spray: p.conf.spray === 'yes',
  gw: p.conf.gw === 'custom',
  civil: p.lead.civil === 'vendor',
  warranty: p.lead.warranty,
})
export const numsOf = (p: Project) => numbers(optsOf(p))
export const doneGate = (p: Project, key: GateKey) => p.hist.find(h => h.key === key && h.ok)
export const isBusy = (p: Project) => p.queue.length > 0
export const curNode = (p: Project): NodeKey => (NODES.find(n => p.st[n.key].s !== 'done') ?? NODES[NODES.length - 1]).key

export function statusOf(p: Project): { label: string; tone: 'ok' | 'warn' | 'accent' | 'neutral' } {
  if (p.handoff) return { label: '已移交 · 市场报价', tone: 'ok' }
  if (p.gate) return { label: p.gate.key === 'lead' ? '待你补充 · 商机信息' : '待你确认 · 软硬件需求', tone: 'warn' }
  if (p.queue[0]?.t === 'jump') return { label: '询价中 · 等供应商回复', tone: 'accent' }
  if (isBusy(p)) return { label: `AI 处理中 · ${NODE[curNode(p)].name}`, tone: 'accent' }
  return { label: NODE[curNode(p)].name, tone: 'neutral' }
}

export function pendingMine(s: State) {
  return s.order
    .map(id => s.projects[id])
    .filter(p => p.gate)
    .map(p => ({ p, key: p.gate!.key, due: p.gate!.due }))
    .sort((a, b) => a.due - b.due)
}

const KEYS = NODES.map(n => n.key)

function blank(meta: Meta, at: number, files: FileRef[]): Project {
  return {
    ...meta,
    createdAt: at,
    T0: Math.floor(at / 1440) * 1440,
    files,
    entries: [],
    queue: [],
    seq: 0,
    st: Object.fromEntries(KEYS.map(k => [k, { s: 'todo' }])) as Project['st'],
    outs: {},
    lead: { supply: 'client', civil: 'client', warranty: '3' },
    conf: { spray: 'yes', gw: 'custom' },
    note: '',
    gate: null,
    hist: [],
    rfq: 'none',
    view: 'lead',
  }
}

export const leadShort = (a: LeadA) => `${a.supply === 'client' ? '服务器甲供' : '服务器乙方采购'} · 基础${a.civil === 'client' ? '甲方' : '我方'}施工 · 质保 ${a.warranty} 年`
export const confShort = (c: ConfA) => `${c.spray === 'yes' ? '加装喷淋' : '不加喷淋'} · ${c.gw === 'custom' ? '定制 BACnet 网关' : 'BACnet 待澄清'}`
const leadText = (a: LeadA) =>
  `${a.supply === 'client' ? '服务器甲供，只报方舱' : '服务器乙方采购，另行报价'}；基础与电缆沟${a.civil === 'client' ? '甲方' : '我方'}施工；质保 ${a.warranty} 年。`
const confText = (c: ConfA) =>
  `确认。${c.spray === 'yes' ? '加装干冷器喷淋' : '不加喷淋，报价注明 PUE 偏离'}；${c.gw === 'custom' ? '定制 BACnet 网关' : 'BACnet 接口先与客户澄清'}。`

function early(at: number, T0: number, n: number) {
  const due = dueAt(T0, n)
  if (at > due) return `比计划 T+${n} 晚了`
  const k = workDiff(at, due)
  return k > 0 ? `比计划 T+${n} 提前 ${k} 天` : `按计划 T+${n} 完成`
}

/* ── 流程脚本：商机获取 → 需求梳理 → 技术参数确认 → 软硬件需求确认 → OEM 询价 → 成本定价 ── */

function phaseA(p: Project): Op[] {
  const site = SITES[p.site]
  const sample = p.files.some(f => f.name.startsWith('招标文件'))
  return [
    { t: 'node', node: 'lead' },
    {
      t: 'work',
      node: 'lead',
      title: '读取资料，建立商机',
      steps: [sample ? `读取 ${p.files.length} 份资料：招标文件 46 页、图纸 6 张` : `读取 ${p.files.length} 份资料`, '提取客户、地点、规模与交付期', '对照商机必填项逐项核对', '发现 3 项缺漏，都会影响报价范围'],
    },
    { t: 'out', node: 'lead' },
    {
      t: 'say',
      text: `商机已建好，编号 ${p.code}：${site.city} · 2 MW · 32 柜 · 冷板液冷，${p.deliverShort}前交付。\n\n招标资料有 3 项没写清楚，会影响报价范围。我已按推荐值预选${p.ref ? `（基础施工界面参照${p.ref}）` : ''}，核对无误直接提交。`,
      link: 'lead',
    },
    { t: 'gate', gate: 'lead' },
  ]
}

function phaseB(p: Project): Op[] {
  const site = SITES[p.site]
  return [
    { t: 'node', node: 'req' },
    { t: 'work', node: 'req', title: '解析图纸与招标要求', steps: ['解析总平面图、电气与暖通系统图', '解析招标文件，提取 63 条技术条款', '拆解设备需求 38 项', '生成监控点表 1,286 点', '整理功能需求 12 项，逐条标注出处'] },
    { t: 'out', node: 'req' },
    { t: 'done', node: 'req' },
    { t: 'say', text: '需求拆解清单已生成：设备 38 项、点表 1,286 点、功能需求 12 项，每一条都标了出处。', link: 'req' },
    { t: 'node', node: 'spec' },
    {
      t: 'work',
      node: 'spec',
      title: '生成选型清单与柜体型号清单',
      steps: ['按设备清单匹配选型库', '校核 2N 配电与 CDU N+1 冗余', `按${site.city}典型年气象校核 PUE 与 ${site.low} 冬季工况`, '生成选型清单 35 项', '生成柜体型号清单：舱体 3 型 7 舱，柜体 9 型 78 台'],
    },
    { t: 'out', node: 'spec' },
    { t: 'done', node: 'spec' },
    {
      t: 'say',
      text: (q, now) => `选型清单 35 项、柜体 9 型 78 台已生成。需求阶段完成，${early(now, q.T0, 2)}。\n\n下一步是软硬件需求确认：其余各项已按招标要求校核通过，只有 2 处需要你拍板。`,
      link: 'spec',
    },
    { t: 'node', node: 'confirm' },
    { t: 'out', node: 'confirm' },
    { t: 'gate', gate: 'confirm' },
  ]
}

function phaseC(p: Project): Op[] {
  const N = numbers(optsOf(p))
  const silent = N.silent[0]
  return [
    { t: 'node', node: 'rfq' },
    {
      t: 'work',
      node: 'rfq',
      title: '比对价格库，发起询价',
      steps: [`比对价格库：${N.lib.length} 项有 90 天内有效价格，直接引用`, `${N.rfq.length} 项需要询价：新规格或价格波动大`, `按资质与历史交期筛选供应商 ${N.suppliers} 家`, `发出询价 ${N.inquiries} 份`],
    },
    { t: 'rfq', phase: 'sent' },
    { t: 'out', node: 'rfq' },
    {
      t: 'say',
      text: (_q, now) => `已向 ${N.suppliers} 家供应商发出 ${N.inquiries} 份询价，要求 ${md(nextWorkAt(now, 18, 0))} 18:00 前回复。\n\n这段时间不用盯着：报价回齐后自动比价、定价，有异常再提醒你。`,
      link: 'rfq',
    },
    { t: 'jump', h: 14, m: 30 },
    {
      t: 'work',
      node: 'rfq',
      title: '收集报价并比价',
      steps: [`收到报价 ${N.replies}/${N.inquiries} 份`, silent ? `${silent}超时未回复，已自动催办 2 次，本轮不计` : '全部按时回复', '按价格、交期、付款条件比价', 'CDU 最低价交期超出要求，改选次低价'],
    },
    { t: 'rfq', phase: 'back' },
    { t: 'done', node: 'rfq' },
    {
      t: 'say',
      text: `报价已回齐，询价部分合计 ${wan(N.rfqSum)} 万。\n\nCDU 没选最低价：澄川冷控 46.5 万/台，但交期 10 周，赶不上 ${p.deliverShort}交付；改选科维热管 49.3 万/台，交期 5 周，4 台多 11.2 万。`,
      link: 'rfq',
    },
    { t: 'node', node: 'price' },
    { t: 'work', node: 'price', title: '定价模型测算保利价', steps: [`汇总 ${N.lines.length} 类成本，小计 ${wan(N.S)} 万`, `计提管理费与风险预备 5%：${wan(N.fee)} 万`, '按方舱类保利毛利率 18% 测算', '生成报价清单（保利价）'] },
    { t: 'out', node: 'price' },
    { t: 'done', node: 'price' },
    {
      t: 'say',
      text: (q, now) =>
        `保利价 ${wan(N.P)} 万：总成本 ${wan(N.C)} 万，毛利率 18%，比招标控制价 ${wan(q.control)} 万低 ${((1 - N.P / q.control) * 100).toFixed(1)}%。\n\n技术阶段完成，${early(now, q.T0, 5)}。报价清单已移交合同阶段的市场报价。`,
      link: 'price',
    },
    { t: 'handoff' },
  ]
}

/* ── 状态推进 ── */

function step(p0: Project, now0: number, instant: boolean): [Project, number] {
  let now = now0
  const op = p0.queue[0]
  const p: Project = { ...p0, entries: [...p0.entries], queue: p0.queue.slice(1), st: { ...p0.st }, outs: { ...p0.outs } }
  const nid = () => ++p.seq
  switch (op.t) {
    case 'node':
      p.entries.push({ id: nid(), kind: 'node', node: op.node, at: now })
      p.st[op.node] = { s: 'running', at: now }
      break
    case 'work': {
      if (instant) {
        const end = now + op.steps.length * 0.5
        p.entries.push({ id: nid(), kind: 'work', node: op.node, title: op.title, steps: op.steps, done: op.steps.length, at: now, end })
        now = end
        break
      }
      p.queue = p0.queue
      const i = p.work == null ? -1 : p.entries.findIndex(e => e.id === p.work)
      if (i < 0) {
        const id = nid()
        p.entries.push({ id, kind: 'work', node: op.node, title: op.title, steps: op.steps, done: 0, at: now })
        p.work = id
      } else {
        const e = p.entries[i] as WorkEntry
        now += 0.5
        const done = e.done + 1
        const fin = done >= e.steps.length
        p.entries[i] = { ...e, done, end: fin ? now : undefined }
        if (fin) {
          p.work = undefined
          p.queue = p0.queue.slice(1)
        }
      }
      break
    }
    case 'out':
      p.outs[op.node] = now
      p.view = op.node
      break
    case 'done':
      p.st[op.node] = { s: 'done', at: now }
      break
    case 'say':
      p.entries.push({ id: nid(), kind: 'ai', text: typeof op.text === 'function' ? op.text(p, now) : op.text, at: now, link: op.link })
      now += 0.2
      break
    case 'gate': {
      const round = p.hist.filter(h => h.key === op.gate).length + 1
      p.gate = { key: op.gate, round, at: now, due: dueAt(p.T0, NODE[op.gate].t) }
      p.st[op.gate] = { s: 'waiting', at: now }
      p.entries.push({ id: nid(), kind: 'gate', gate: op.gate, round, at: now })
      break
    }
    case 'jump': {
      const to = Math.max(now, nextWorkAt(now, op.h, op.m))
      p.entries.push({ id: nid(), kind: 'date', at: to })
      now = to
      break
    }
    case 'rfq':
      p.rfq = op.phase
      break
    case 'handoff':
      p.handoff = now
      p.entries.push({ id: nid(), kind: 'handoff', at: now })
      break
  }
  return [p, now]
}

function submitGate(p0: Project, now: number, echo: boolean): Project {
  const g = p0.gate
  if (!g) return p0
  const p: Project = {
    ...p0,
    entries: [...p0.entries],
    st: { ...p0.st },
    hist: [...p0.hist, { key: g.key, round: g.round, at: now, ok: true, note: p0.note || undefined }],
    gate: null,
    note: '',
  }
  if (echo) p.entries.push({ id: ++p.seq, kind: 'user', text: g.key === 'lead' ? leadText(p.lead) : confText(p.conf), at: now })
  p.st[g.key] = { s: 'done', at: now }
  p.queue = [...p0.queue, ...(g.key === 'lead' ? phaseB(p) : phaseC(p))]
  return p
}

function reject(p0: Project, note: string, now: number, echo: boolean): Project {
  const g = p0.gate!
  const p: Project = { ...p0, entries: [...p0.entries], st: { ...p0.st }, hist: [...p0.hist, { key: 'confirm', round: g.round, at: now, ok: false, note }], gate: null }
  if (echo) p.entries.push({ id: ++p.seq, kind: 'user', text: `退回修改：${note}`, at: now })
  p.st.confirm = { s: 'running', at: now }
  p.queue = [
    { t: 'work', node: 'confirm', title: '按意见修改', steps: ['按意见修改选型与软件需求', '重新校核冗余、PUE 与接口', `生成第 ${g.round + 1} 版确认单`] },
    { t: 'say', text: `已按你的意见修改：${note}。第 ${g.round + 1} 版请再确认一次。`, link: 'confirm' },
    { t: 'gate', gate: 'confirm' },
  ]
  return p
}

const YES = /(确认|提交|没问题|同意|就这样|可以了?|好的)[。！!.\s]*$/

function free(p0: Project, text: string, now: number): Project {
  const p: Project = { ...p0, entries: [...p0.entries], queue: [...p0.queue] }
  p.entries.push({ id: ++p.seq, kind: 'user', text, at: now })
  if (p.gate?.key === 'lead') {
    const patch: Partial<LeadA> = {}
    if (/乙方|我方采购|我们采购|含服务器/.test(text)) patch.supply = 'vendor'
    else if (/甲供|甲方采购|不含服务器|只报方舱/.test(text)) patch.supply = 'client'
    if (/我方施工|我们施工|我方做|我们做|乙方施工/.test(text)) patch.civil = 'vendor'
    else if (/甲方施工|甲方做|业主施工/.test(text)) patch.civil = 'client'
    if (/5\s*年|五年/.test(text)) patch.warranty = '5'
    else if (/3\s*年|三年/.test(text)) patch.warranty = '3'
    p.lead = { ...p.lead, ...patch }
    const n = Object.keys(patch).length
    if (YES.test(text) || n === 3) return submitGate(p, now + 0.2, false)
    p.queue.push({ t: 'say', text: n ? `已按你说的改好 ${n} 项，核对无误点「提交」。` : '没对上要改哪一项。可以这样说：「服务器乙方采购」「我方施工」「质保 5 年」。' })
    return p
  }
  if (p.gate?.key === 'confirm') {
    if (/^退回/.test(text)) return reject(p, text.replace(/^退回[修改]*[:：，,\s]*/, '') || '需要修改', now, false)
    const patch: Partial<ConfA> = {}
    if (/不加|不要喷淋|不用喷淋|不装/.test(text)) patch.spray = 'no'
    else if (/喷淋/.test(text)) patch.spray = 'yes'
    if (/澄清|先问/.test(text)) patch.gw = 'clarify'
    else if (/定制|网关/.test(text)) patch.gw = 'custom'
    p.conf = { ...p.conf, ...patch }
    const n = Object.keys(patch).length
    if (YES.test(text)) return submitGate(p, now + 0.2, false)
    if (!n) p.note = p.note ? `${p.note}；${text}` : text
    p.queue.push({ t: 'say', text: n ? `已改好 ${n} 处，核对无误点「确认，开始询价」。` : '已记下，会附在确认记录里一并提交。' })
    return p
  }
  p.queue.push({ t: 'say', text: answer(p, text) })
  return p
}

function answer(p: Project, text: string) {
  const N = numsOf(p)
  if (/保利|怎么算|定价|毛利/.test(text))
    return `保利价 = 含管理费的成本 ÷ (1 − 18%)。成本包括设备材料、舱体柜体制造、软件集成、运输吊装、安装调试和质保，另计提 5% 管理费与风险预备。市场报价低于保利价要走特价审批。`
  if (/CDU|cdu|最低价/.test(text)) return 'CDU 最低价是澄川冷控 46.5 万/台，但交期 10 周，超出项目要求的 8 周；科维热管 49.3 万/台、交期 5 周，是满足交期的最低价。'
  if (/PUE|pue|喷淋/.test(text)) return `不加喷淋时，夏季干冷器散热不足，年均 PUE ${SITES[p.site].pue}；加装后降到 ${SITES[p.site].pueSpray}，满足招标 1.15 的要求。`
  if (/询价|供应商|报价/.test(text))
    return p.rfq === 'none' ? '软硬件需求确认后才会发起询价。' : `共发出 ${N.inquiries} 份询价，${p.rfq === 'back' ? `已回复 ${N.replies} 份` : '正在等待回复'}。`
  return '收到，已记到项目备注。要改清单里的某一项，直接说改哪一项、改成什么。'
}

/* ── reducer ── */

export type Action =
  | { type: 'create'; meta: Meta; prompt: string; files: FileRef[] }
  | { type: 'tick'; id: string }
  | { type: 'lead'; id: string; patch: Partial<LeadA> }
  | { type: 'conf'; id: string; patch: Partial<ConfA> }
  | { type: 'submit'; id: string }
  | { type: 'reject'; id: string; note: string }
  | { type: 'free'; id: string; text: string }
  | { type: 'view'; id: string; node: NodeKey }
  | { type: 'nudge'; pid: string }
  | { type: 'wecom'; on: boolean }

function reducer(s: State, a: Action): State {
  const put = (p: Project, now = s.now): State => ({ ...s, now, projects: { ...s.projects, [p.id]: p } })
  if (a.type === 'create') {
    if (s.projects[a.meta.id]) return s
    const p = blank(a.meta, s.now, a.files)
    p.seq = 1
    p.entries = [{ id: 1, kind: 'user', text: a.prompt, at: s.now, files: a.files }]
    p.queue = phaseA(p)
    return { ...s, projects: { ...s.projects, [p.id]: p }, order: [p.id, ...s.order] }
  }
  if (a.type === 'nudge') return { ...s, nudged: { ...s.nudged, [a.pid]: s.now } }
  if (a.type === 'wecom') return { ...s, wecom: a.on }
  const p = s.projects[a.id]
  if (!p) return s
  switch (a.type) {
    case 'tick': {
      if (!p.queue.length) return s
      const [q, now] = step(p, s.now, false)
      return put(q, now)
    }
    case 'lead':
      return put({ ...p, lead: { ...p.lead, ...a.patch } })
    case 'conf':
      return put({ ...p, conf: { ...p.conf, ...a.patch } })
    case 'submit': {
      if (!p.gate || isBusy(p)) return s
      const now = s.now + 1
      return put(submitGate(p, now, false), now)
    }
    case 'reject': {
      if (p.gate?.key !== 'confirm' || isBusy(p)) return s
      const now = s.now + 1
      return put(reject(p, a.note, now, false), now)
    }
    case 'free': {
      if (isBusy(p)) return s
      const now = s.now + 0.5
      return put(free(p, a.text, now), now)
    }
    case 'view':
      return put({ ...p, view: a.node })
  }
  return s
}

/** 种子项目：按脚本瞬时回放，得到与实时跑出来一致的记录。 */
function build(meta: Meta, start: number, leadAt: number, confAt: number | null): Project {
  const files = sampleFiles(meta.tender)
  let p = blank(meta, start, files)
  p.seq = 1
  p.entries = [{ id: 1, kind: 'user', text: meta.prompt, at: start, files }]
  p.queue = phaseA(p)
  let now = start + 0.5
  const drain = () => {
    while (p.queue.length) {
      const r = step(p, now, true)
      p = r[0]
      now = r[1]
    }
  }
  drain()
  p = submitGate(p, leadAt, false)
  now = leadAt + 0.3
  drain()
  if (confAt != null) {
    p = submitGate(p, confAt, false)
    now = confAt + 0.3
    drain()
  }
  return p
}

function init(): State {
  const one = build(SEED_DONE, mins(11, 23, 9, 40), mins(11, 23, 9, 52), mins(11, 23, 16, 20))
  const zw = build(SEED_WAIT, mins(12, 11, 15, 20), mins(12, 11, 15, 36), null)
  return { now: mins(12, 14, 10, 0), projects: { [one.id]: one, [zw.id]: zw }, order: [zw.id, one.id], nudged: {}, wecom: true }
}

/** 首页新建商机时用的项目信息。 */
export function newMeta(s: State, prompt: string): Meta {
  const made = s.order.filter(id => id !== SEED_DONE.id && id !== SEED_WAIT.id).length
  const wl = prompt.includes('乌兰察布')
  if (wl && !s.projects[LIVE.id]) return { ...LIVE, prompt }
  const k = 7 + made
  return {
    ...LIVE,
    id: `p${k}`,
    code: `AF-2612-${String(k).padStart(2, '0')}`,
    name: wl ? `乌兰察布 · 新商机 ${made + 1}` : `新商机 ${made + 1} · 液冷训练方舱`,
    ref: wl ? '一期' : undefined,
    prompt,
  }
}

/* ── Provider：推进队列、发提醒、显示提示条 ── */

function delayOf(p: Project) {
  const op = p.queue[0]
  switch (op.t) {
    case 'node':
      return 300
    case 'work': {
      const e = p.work == null ? null : (p.entries.find(x => x.id === p.work) as WorkEntry | undefined)
      return e ? 430 + ((e.done * 173) % 280) : 240
    }
    case 'say':
      return 700
    case 'gate':
      return 380
    case 'jump':
      return 2600
    case 'handoff':
      return 520
    default:
      return 120
  }
}

type Toast = { id: number; text: string; action?: { label: string; to: string }; tone?: 'warn' | 'ok' }
type Ctx = { state: State; dispatch: (a: Action) => void; toast: (text: string, action?: Toast['action'], tone?: Toast['tone']) => void }
const StoreCtx = createContext<Ctx | null>(null)
export const useStore = () => useContext(StoreCtx)!

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, init)
  const [toasts, setToasts] = useState<Toast[]>([])
  const timers = useRef<Record<string, number>>({})
  const seen = useRef<Set<string> | null>(null)
  const loc = useLocation()
  const nav = useNavigate()
  const path = useRef(loc.pathname)
  path.current = loc.pathname

  const toast = useCallback((text: string, action?: Toast['action'], tone?: Toast['tone']) => {
    const id = Date.now() + Math.random()
    setToasts(t => [...t.slice(-2), { id, text, action, tone }])
    window.setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), action ? 7000 : 3600)
  }, [])

  useEffect(() => {
    for (const id of state.order) {
      const p = state.projects[id]
      if (p.queue.length && timers.current[id] == null) {
        timers.current[id] = window.setTimeout(() => {
          delete timers.current[id]
          dispatch({ type: 'tick', id })
        }, delayOf(p))
      }
    }
  }, [state])

  // 新的人工确认、移交：不在该项目页时弹提醒。
  useEffect(() => {
    const keys = (s: State) =>
      s.order.flatMap(id => {
        const p = s.projects[id]
        return [...(p.gate ? [`g:${id}:${p.gate.key}:${p.gate.round}`] : []), ...(p.handoff ? [`h:${id}`] : [])]
      })
    if (!seen.current) {
      seen.current = new Set(keys(state))
      return
    }
    for (const k of keys(state)) {
      if (seen.current.has(k)) continue
      seen.current.add(k)
      const id = k.split(':')[1]
      const p = state.projects[id]
      if (path.current.startsWith(`/p/${id}`)) continue
      if (k.startsWith('g:') && p.gate) toast(`${p.name}：${GATE_TITLE[p.gate.key]}，等你处理`, { label: '去处理', to: `/p/${id}?to=gate` }, 'warn')
      else toast(`${p.name} 已出保利价，移交市场报价`, { label: '查看', to: `/p/${id}?view=price` }, 'ok')
    }
  }, [state, toast])

  const pending = pendingMine(state).length
  useEffect(() => {
    document.title = `${pending ? `(${pending}) ` : ''}ARKFORGE · 方舱项目敏捷平台`
  }, [pending])

  return (
    <StoreCtx.Provider value={{ state, dispatch, toast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:items-end" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className="rise pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-lg border border-line-strong bg-raised px-4 py-3 text-sm text-ink shadow-pop sm:w-auto">
            {t.tone && <span className={`size-1.5 shrink-0 rounded-full ${t.tone === 'ok' ? 'bg-ok' : 'live-warn bg-warn'}`} />}
            <span className="min-w-0 flex-1 leading-snug">{t.text}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  nav(t.action!.to)
                  setToasts(x => x.filter(y => y.id !== t.id))
                }}
                className="shrink-0 text-xs font-medium text-accent transition-colors hover:text-accent-strong"
              >
                {t.action.label}
              </button>
            )}
            <button type="button" aria-label="关闭提示" onClick={() => setToasts(x => x.filter(y => y.id !== t.id))} className="grid size-6 shrink-0 place-items-center rounded text-ink-3 transition-colors hover:text-ink">
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </StoreCtx.Provider>
  )
}
