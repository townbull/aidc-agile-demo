import { CABS, COST, PODS, RFQ, SELECTION, type SysKey } from './data'

export const r1 = (x: number) => Math.round(x * 10) / 10
const r2 = (x: number) => Math.round(x * 100) / 100
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
/** 万元，保留一位小数，千分位。 */
export const wan = (x: number) => x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export type Opts = { confirmed: boolean; spray: boolean; gw: boolean; civil: boolean; warranty: string }

export function selection(o: Opts) {
  return SELECTION.filter(s => !s.cond || (o.confirmed && (s.cond === 'spray' ? o.spray : o.gw)))
}

/** 由选型、询价结果和商机信息算出全部金额：已有清单、询价清单、成本构成、报价清单（保利价）。 */
export function numbers(o: Opts) {
  const list = selection(o)
  const lib = list.filter(s => s.lib != null).map(s => ({ s, total: r2(s.qty * (s.lib as number)) }))
  const rfq = list
    .filter(s => s.rfq)
    .map(s => {
      const q = RFQ[s.rfq!]
      const pick = q.quotes[q.pick]
      return { s, q, pick, total: r2(s.qty * (pick.price as number)) }
    })
  const libSum = r1(sum(lib.map(x => x.total)))
  const rfqSum = r1(sum(rfq.map(x => x.total)))
  const make = r1(sum(PODS.map(x => x.qty * x.cost)) + sum(CABS.map(x => x.qty * x.cost)))
  const soft = COST.soft + (o.confirmed && o.gw ? COST.softGw : 0)
  const civil = o.civil ? COST.civil : 0
  const war = COST.war[o.warranty]
  const lines = [
    { k: '设备材料 · 已有清单', v: libSum },
    { k: '设备材料 · 询价清单', v: rfqSum },
    { k: '舱体与柜体制造', v: make },
    { k: '软件与系统集成', v: soft },
    { k: '运输与吊装', v: COST.trans },
    { k: '安装调试', v: COST.inst },
    ...(civil ? [{ k: '土建基础', v: civil }] : []),
    { k: `质保与备件 · ${o.warranty} 年`, v: war },
  ]
  const S = r1(sum(lines.map(l => l.v)))
  const bySys = (k: SysKey) => sum(lib.filter(x => x.s.sys === k).map(x => x.total)) + sum(rfq.filter(x => x.s.sys === k).map(x => x.total))
  const groups = [
    { k: '制冷系统', cost: bySys('cool') },
    { k: '配电系统', cost: bySys('power') },
    { k: '监控与安防', cost: bySys('mon') },
    { k: '舱体与柜体', cost: make + bySys('aux') },
    { k: '软件与系统集成', cost: soft },
    { k: '工程服务', cost: COST.trans + COST.inst + civil },
    { k: '质保与备件', cost: war },
  ].map(g => {
    const cost = r1(g.cost)
    const full = r1(cost * (1 + COST.fee))
    return { k: g.k, cost, full, price: r1(full / (1 - COST.margin)) }
  })
  const C = r1(sum(groups.map(g => g.full)))
  const fee = r1(C - S)
  const P = r1(sum(groups.map(g => g.price)))
  const margin = r1(P - C)
  const inquiries = sum(rfq.map(x => x.q.quotes.length))
  const replies = sum(rfq.map(x => x.q.quotes.filter(q => q.price != null).length))
  const silent = rfq.flatMap(x => x.q.quotes.filter(q => q.price == null).map(q => q.sup))
  const suppliers = new Set(rfq.flatMap(x => x.q.quotes.map(q => q.sup))).size
  return { list, lib, rfq, libSum, rfqSum, make, soft, lines, S, fee, C, groups, P, margin, inquiries, replies, silent, suppliers }
}
export type Numbers = ReturnType<typeof numbers>
