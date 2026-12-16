import { NODE, NODES, OTHERS, PLANTS, STAGE_NAME, type NodeKey, type Other, type PersonKey } from './data'
import { ptsSum } from './calc'
import { dueAt, workDiff } from './time'
import { GATE_ASK, GATE_TITLE, doneGate, numsOf, type Project, type State } from './store'

/** 项目管理页与项目详情用的摘要：不论是自己参与的项目，还是同事的项目，都整理成一样的形状。 */
export type NodeState = 'todo' | 'running' | 'waiting' | 'done' | 'overdue'
export type NodeRow = { key: NodeKey; s: NodeState; who: PersonKey | 'ai'; acct?: PersonKey; due: number; at?: number }
export type Row = {
  id: string
  name: string
  client: string
  code: string
  spec: string
  member: boolean
  T0: number
  nodes: NodeRow[]
  where: string
  kind: 'mine' | 'theirs' | 'running' | 'handoff'
  overdue: boolean
  ask?: { title: string; detail: string; who: PersonKey; due: number }
  progress?: string
  price?: number
  control: number
  handoffAt?: number
  members: PersonKey[]
  outs: { name: string; node: NodeKey; ready: boolean }[]
  log: { at: number; text: string }[]
}

const MINE: Record<NodeKey, PersonKey | 'ai'> = { lead: 'lin', req: 'ai', spec: 'ai', confirm: 'lin', rfq: 'ai', price: 'ai' }
const TEAM: Record<NodeKey, PersonKey | 'ai'> = { lead: 'chen', req: 'ai', spec: 'ai', confirm: 'zhou', rfq: 'ai', price: 'ai' }
const ACCT: Partial<Record<NodeKey, PersonKey>> = { req: 'gu', spec: 'gu', rfq: 'he', price: 'song' }

const OUTS: { name: string; node: NodeKey }[] = [
  { name: '商机信息', node: 'lead' },
  { name: '需求拆解清单', node: 'req' },
  { name: '选型清单', node: 'spec' },
  { name: '柜体型号清单', node: 'spec' },
  { name: '软硬件需求确认单', node: 'confirm' },
  { name: '询价清单', node: 'rfq' },
  { name: '已有清单', node: 'rfq' },
  { name: '报价清单（保利价）', node: 'price' },
]

const specOf = (p: Project) => {
  const pl = PLANTS[p.plant]
  return `${pl.chillers.n} 主机 · ${pl.chw.n + pl.cw.n} 泵 · ${pl.towers.n} 塔 · ${ptsSum(numsOf(p).raw)} 点`
}

const whereOf = (k: NodeKey) => `${STAGE_NAME[NODE[k].stage]} · ${NODE[k].no} ${NODE[k].name}`

export function rowOfProject(p: Project, now: number): Row {
  const nodes: NodeRow[] = NODES.map(n => {
    const st = p.st[n.key]
    const due = dueAt(p.T0, n.t)
    const s: NodeState = st.s === 'waiting' && now > due ? 'overdue' : st.s
    return { key: n.key, s, who: MINE[n.key], acct: ACCT[n.key], due, at: st.s === 'done' ? st.at : undefined }
  })
  const cur = nodes.find(n => n.s !== 'done')
  const log: Row['log'] = [{ at: p.createdAt, text: `林知远 创建商机，上传 ${p.files.length} 份资料` }]
  for (const e of p.entries) {
    if (e.kind === 'ai' && e.link && e.link !== 'confirm') log.push({ at: e.at, text: `AI 生成${NODE[e.link].out}` })
    if (e.kind === 'handoff') log.push({ at: e.at, text: '移交合同阶段 · 市场报价' })
  }
  for (const h of p.hist) log.push({ at: h.at, text: h.ok ? `林知远 ${GATE_TITLE[h.key]}` : `林知远 退回软硬件需求：${h.note}` })
  log.sort((a, b) => b.at - a.at)
  return {
    id: p.id,
    name: p.name,
    client: p.client,
    code: p.code,
    spec: specOf(p),
    member: true,
    T0: p.T0,
    nodes,
    where: p.handoff ? p.next ?? '合同阶段 · 市场报价' : whereOf(cur?.key ?? 'price'),
    kind: p.handoff ? 'handoff' : p.gate ? 'mine' : 'running',
    overdue: nodes.some(n => n.s === 'overdue'),
    ask: p.gate ? { title: GATE_TITLE[p.gate.key], detail: GATE_ASK[p.gate.key], who: 'lin', due: p.gate.due } : undefined,
    progress: p.queue[0]?.t === 'jump' ? '等待供应商回复' : undefined,
    price: p.handoff ? numsOf(p).P : undefined,
    control: p.control,
    handoffAt: p.handoff,
    members: ['lin', 'gu', 'he', 'song'],
    outs: OUTS.map(o => ({ ...o, ready: o.node === 'confirm' ? !!doneGate(p, 'confirm') : p.outs[o.node] != null })),
    log,
  }
}

export function rowOfOther(o: Other, now: number): Row {
  const idx = o.cur === 'handoff' ? NODES.length : NODES.findIndex(n => n.key === o.cur)
  const nodes: NodeRow[] = NODES.map((n, i) => {
    const due = dueAt(o.T0, n.t)
    let s: NodeState = i < idx ? 'done' : i === idx ? (n.human ? 'waiting' : 'running') : 'todo'
    if (s === 'waiting' && now > due) s = 'overdue'
    return { key: n.key, s, who: TEAM[n.key], acct: ACCT[n.key], due, at: i < idx ? o.doneAt[i] : undefined }
  })
  const cur = idx < NODES.length ? nodes[idx] : undefined
  const handoffAt = o.cur === 'handoff' ? o.doneAt[NODES.length - 1] : undefined
  return {
    id: o.id,
    name: o.name,
    client: o.client,
    code: o.code,
    spec: o.spec,
    member: false,
    T0: o.T0,
    nodes,
    where: o.cur === 'handoff' ? o.next ?? '合同阶段' : whereOf(o.cur),
    kind: o.cur === 'handoff' ? 'handoff' : cur && NODE[cur.key].human ? 'theirs' : 'running',
    overdue: nodes.some(n => n.s === 'overdue'),
    ask: cur && NODE[cur.key].human ? { title: GATE_TITLE[cur.key === 'lead' ? 'lead' : 'confirm'], detail: o.ask ?? '', who: cur.who as PersonKey, due: cur.due } : undefined,
    progress: o.progress,
    price: o.price,
    control: o.control,
    handoffAt,
    members: o.members,
    outs: OUTS.map(x => ({ ...x, ready: NODES.findIndex(n => n.key === x.node) < idx })),
    log: o.log.map(([at, text]) => ({ at, text })).sort((a, b) => b.at - a.at),
  }
}

const RANK: Record<Row['kind'], number> = { mine: 0, theirs: 1, running: 2, handoff: 3 }
export function allRows(s: State): Row[] {
  const rows = [...s.order.map(id => rowOfProject(s.projects[id], s.now)), ...OTHERS.map(o => rowOfOther(o, s.now))]
  const key = (r: Row) => (r.kind === 'handoff' ? -(r.handoffAt ?? 0) : r.ask?.due ?? r.nodes.find(n => n.s !== 'done')?.due ?? 0)
  return rows.sort((a, b) => RANK[a.kind] - RANK[b.kind] || (a.overdue === b.overdue ? key(a) - key(b) : a.overdue ? -1 : 1))
}

/** 从创建到移交合同阶段用了几个工作日。 */
export const tPlus = (r: Row) => (r.handoffAt != null ? workDiff(r.T0, r.handoffAt) : null)
