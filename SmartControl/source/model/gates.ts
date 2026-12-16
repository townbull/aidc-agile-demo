import { VFD_NAME, type VfdBrand } from './data'
import { m1, numbers, ptsSum, wan, type Brand, type Opts } from './calc'

/** 两处人工确认的内容：商机缺漏信息（01）与软硬件需求待拍板（04）。每项的影响都按当前项目现算。 */

export type LeadA = { brand: Brand; redund: '10' | '0'; install: 'gc' | 'self' }
export type ConfA = { vfd: VfdBrand; cloud: 'cloud' | 'local' }
export type LeadKey = keyof LeadA
export type FlagKey = keyof ConfA

type Opt = { v: string; label: string; note?: (o: Opts) => string }

const leadPatch = (k: LeadKey, v: string): Partial<Opts> => (k === 'brand' ? { brand: v as Brand } : k === 'redund' ? { redund: Number(v) } : { install: v === 'self' })
const confPatch = (k: FlagKey, v: string): Partial<Opts> => (k === 'vfd' ? { vfd: v as VfdBrand } : { cloud: v === 'cloud' })

/** 成本差：选这一项比选推荐项多（少）多少，万元。 */
function delta(o: Opts, rec: Partial<Opts>, alt: Partial<Opts>) {
  const d = numbers({ ...o, ...alt }).C - numbers({ ...o, ...rec }).C
  return `成本 ${d >= 0 ? '+' : '−'}${wan(Math.abs(d))} 万`
}

/** 商机获取：招标资料没写清、又会影响选型和报价的 3 项。第一项为推荐值。 */
export const GAPS: { key: LeadKey; q: string; src: string; opts: Opt[] }[] = [
  {
    key: 'brand',
    q: '群控控制器品牌',
    src: '招标文件 §4.3 只写「采用主流品牌 PLC」',
    opts: [
      { v: 'haier', label: '海尔 PCS 系列', note: () => '自有产品 · 现货' },
      { v: 'siemens', label: '西门子 S7-1200', note: o => delta(o, leadPatch('brand', 'haier'), leadPatch('brand', 'siemens')) },
    ],
  },
  {
    key: 'redund',
    q: '点位冗余',
    src: '招标文件 §4.5 只写「点位留有余量」，未给比例',
    opts: [
      { v: '10', label: '冗余 10%', note: o => `含冗余 ${ptsSum(numbers({ ...o, redund: 10 }).pts)} 点` },
      { v: '0', label: '不冗余，DI/DO 各留 4 点', note: o => delta(o, leadPatch('redund', '10'), leadPatch('redund', '0')) },
    ],
  },
  {
    key: 'install',
    q: '现场安装与接线',
    src: '招标文件 §1.5 供货范围没写安装，与机电总包的界面未定',
    opts: [
      { v: 'gc', label: '机电总包安装，我方调试' },
      { v: 'self', label: '我方安装接线', note: o => delta(o, leadPatch('install', 'gc'), leadPatch('install', 'self')) },
    ],
  },
]

/** 变频器品牌的推荐：放得下的里面选便宜的；都放不下选窄的。 */
export function recVfd(o: Opts): VfdBrand {
  const sch = numbers({ ...o, vfd: 'sch' })
  const vt = numbers({ ...o, vfd: 'vt' })
  if (!vt.over && (sch.over || vt.C <= sch.C)) return 'vt'
  if (!sch.over) return 'sch'
  return sch.width <= vt.width ? 'sch' : 'vt'
}

/** 软硬件需求确认：需要人拍板的两处。rec 为推荐值，按项目现算。 */
export const FLAGS: { key: FlagKey; tag: string; title: string; desc: (o: Opts) => string; rec: (o: Opts) => string; opts: Opt[] }[] = [
  {
    key: 'vfd',
    tag: '硬件',
    title: '变频器品牌与柜位',
    desc: o => {
      const sch = numbers({ ...o, vfd: 'sch' })
      const vt = numbers({ ...o, vfd: 'vt' })
      const wall = `设计说明 S-01：配电间给群控柜预留柜位 ${m1(sch.wall)} m。`
      const fit = (n: typeof sch, name: string) => `${name}柜体总宽 ${m1(n.width)} m${n.over ? `，超出 ${m1(n.over)} m` : ''}`
      if (sch.over || vt.over) return `${wall}${fit(sch, '施耐德')}；${fit(vt, '伟创')}。`
      return `${wall}两种都放得下：${fit(sch, '施耐德')}，${fit(vt, '伟创')}。`
    },
    rec: recVfd,
    opts: [
      { v: 'sch', label: VFD_NAME.sch, note: o => vfdNote(o, 'sch') },
      { v: 'vt', label: VFD_NAME.vt, note: o => vfdNote(o, 'vt') },
    ],
  },
  {
    key: 'cloud',
    tag: '软件',
    title: '远程运维',
    desc: () => '招标文件 §5.4 要求「手机查看运行数据、接收告警」，只配本地上位机满足不了。',
    rec: () => 'cloud',
    opts: [
      { v: 'cloud', label: '上云 + 智慧运维平台', note: o => `${delta(o, confPatch('cloud', 'local'), confPatch('cloud', 'cloud'))} · 支持云端调试` },
      { v: 'local', label: '只配本地上位机', note: () => '报价注明偏离，有废标风险' },
    ],
  },
]

function vfdNote(o: Opts, v: VfdBrand) {
  const rec = recVfd(o)
  const n = numbers({ ...o, vfd: v })
  const room = n.over ? `超出柜位 ${m1(n.over)} m` : `总宽 ${m1(n.width)} m`
  const weeks = Math.max(...n.rfq.filter(r => r.kind === 'vfd').map(r => r.quotes[r.pick].weeks ?? 0))
  if (v === rec) return `${room} · 交期 ${weeks} 周`
  return `${delta(o, { vfd: rec }, { vfd: v })} · ${room}`
}

export const optLabel = (opts: Opt[], v: string) => opts.find(x => x.v === v)?.label ?? v
