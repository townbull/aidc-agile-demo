import { mins } from './time'

export type NodeKey = 'lead' | 'req' | 'spec' | 'confirm' | 'rfq' | 'price'
export type StageKey = 'need' | 'tech'
export type PersonKey = 'lin' | 'chen' | 'gu' | 'zhou' | 'xu' | 'he' | 'song'

export const PEOPLE: Record<PersonKey, { name: string; role: string }> = {
  lin: { name: '林知远', role: '项目经理' },
  chen: { name: '陈屿', role: '市场' },
  gu: { name: '顾言', role: '方案' },
  zhou: { name: '周岚', role: '产品经理' },
  xu: { name: '许诺', role: '软件开发' },
  he: { name: '何嘉', role: '采购 · OEM' },
  song: { name: '宋祺', role: '成本' },
}
export const ME: PersonKey = 'lin'

export type NodeDef = { key: NodeKey; no: string; name: string; stage: StageKey; t: number; human: boolean; role: string; out: string; does: string }

/** 项目类敏捷流程：需求阶段与技术阶段的六个节点（T+n 为计划完成的工作日）。 */
export const NODES: NodeDef[] = [
  { key: 'lead', no: '01', name: '商机获取', stage: 'need', t: 1, human: true, role: '市场', out: '商机信息', does: '录入商机，上传暖通图纸与招标文件，补齐选型参数' },
  { key: 'req', no: '02', name: '需求梳理', stage: 'need', t: 2, human: false, role: '方案', out: '需求拆解清单', does: '拆解图纸与招标要求：设备参数、点表、功能需求' },
  { key: 'spec', no: '03', name: '技术参数确认', stage: 'need', t: 2, human: false, role: '方案', out: '选型清单 · 柜体型号清单', does: '按群控柜选型规则算点位，选控制器、变频器、断路器和柜体' },
  { key: 'confirm', no: '04', name: '软硬件需求确认', stage: 'tech', t: 2, human: true, role: '产品经理 / 开发', out: '软硬件需求确认单', does: '核对软硬件需求，拍板待定事项' },
  { key: 'rfq', no: '05', name: 'OEM 询价', stage: 'tech', t: 5, human: false, role: '开发 / OEM', out: '询价清单 · 已有清单', does: '比对价格库，变频器、非标柜体等询价比价' },
  { key: 'price', no: '06', name: '成本定价', stage: 'tech', t: 5, human: false, role: '成本', out: '报价清单（保利价）', does: '测算保利价，移交市场报价' },
]
export const NODE = Object.fromEntries(NODES.map(n => [n.key, n])) as Record<NodeKey, NodeDef>
export const STAGE_NAME: Record<StageKey, string> = { need: '需求阶段', tech: '技术阶段' }
/** 全周期八个阶段，本系统目前覆盖前两个。 */
export const LIFECYCLE = [
  { name: '需求', t: 'T+2' },
  { name: '技术', t: 'T+5' },
  { name: '合同', t: 'T+14' },
  { name: '交付', t: 'T+42' },
  { name: '开发', t: 'T+41' },
  { name: '调试', t: 'T+54' },
  { name: '验收', t: 'T+55' },
  { name: '推广', t: '—' },
]

export type SiteKey = 'jn' | 'qd'
export type Site = { city: string; prov: string; area: string; coords: string; wet: string }
export const SITES: Record<SiteKey, Site> = {
  jn: { city: '济南', prov: '山东', area: '历城区', coords: '36.68°N 117.06°E', wet: '26.8 °C' },
  qd: { city: '青岛', prov: '山东', area: '黄岛区', coords: '35.96°N 120.20°E', wet: '26.0 °C' },
}

/* ── 制冷机房：从暖通图纸拆出来的设备参数，点位、选型和柜体都由它算出 ── */

export type Plant = {
  chillers: { n: number; spec: string }
  chw: { n: number; kw: number; duty: string }
  cw: { n: number; kw: number; duty: string }
  towers: { n: number; fans: number; kw: number }
  chVal: { n: number; dn: number }
  twVal: { n: number; dn: number }
  bypass: { n: number; dn: number }
  makeup: number
  tank: number
  dosing: number
  wt: number
  temp: number
  press: number
  flow: { n: number; dn: number }
  outdoor: number
  pumpFan: boolean
  towerFan: boolean
  valveBox: boolean
  /** 配电间给群控柜预留的柜位总宽（mm），设计说明给出。 */
  wall: number
}
export type PlantKey = 'hy' | 'lw' | 'lx'
export const PLANTS: Record<PlantKey, Plant> = {
  hy: {
    chillers: { n: 3, spec: '离心式 · 3,516 kW（1,000 RT）' },
    chw: { n: 4, kw: 30, duty: '3 用 1 备' },
    cw: { n: 4, kw: 37, duty: '3 用 1 备' },
    towers: { n: 3, fans: 2, kw: 7.5 },
    chVal: { n: 6, dn: 300 },
    twVal: { n: 6, dn: 250 },
    bypass: { n: 1, dn: 150 },
    makeup: 2,
    tank: 1,
    dosing: 1,
    wt: 1,
    temp: 4,
    press: 4,
    flow: { n: 2, dn: 300 },
    outdoor: 1,
    pumpFan: true,
    towerFan: false,
    valveBox: true,
    wall: 6000,
  },
  lw: {
    chillers: { n: 4, spec: '磁悬浮离心式 · 2,813 kW（800 RT）' },
    chw: { n: 4, kw: 37, duty: '3 用 1 备' },
    cw: { n: 4, kw: 45, duty: '3 用 1 备' },
    towers: { n: 4, fans: 2, kw: 11 },
    chVal: { n: 8, dn: 300 },
    twVal: { n: 8, dn: 250 },
    bypass: { n: 1, dn: 200 },
    makeup: 2,
    tank: 1,
    dosing: 1,
    wt: 1,
    temp: 4,
    press: 4,
    flow: { n: 2, dn: 350 },
    outdoor: 1,
    pumpFan: true,
    towerFan: false,
    valveBox: true,
    wall: 8400,
  },
  lx: {
    chillers: { n: 2, spec: '螺杆式 · 1,758 kW（500 RT）' },
    chw: { n: 3, kw: 22, duty: '2 用 1 备' },
    cw: { n: 3, kw: 30, duty: '2 用 1 备' },
    towers: { n: 2, fans: 1, kw: 15 },
    chVal: { n: 4, dn: 250 },
    twVal: { n: 4, dn: 200 },
    bypass: { n: 1, dn: 150 },
    makeup: 2,
    tank: 1,
    dosing: 1,
    wt: 1,
    temp: 4,
    press: 4,
    flow: { n: 2, dn: 250 },
    outdoor: 1,
    pumpFan: false,
    towerFan: false,
    valveBox: true,
    wall: 4800,
  },
}

export type FileRef = { name: string; meta: string }
export type Meta = {
  id: string
  name: string
  client: string
  code: string
  tender: string
  site: SiteKey
  plant: PlantKey
  kind: '新建' | '改造'
  deliver: string
  deliverShort: string
  /** 招标控制价（元）。 */
  control: number
  prompt: string
  next?: string
}

/** 演示用的新商机：首页「试试」。 */
export const LIVE: Meta = {
  id: 'hy',
  name: '海岳医疗 · 东院区制冷机房群控',
  client: '海岳医疗集团',
  code: 'SC-2612-07',
  tender: 'HYYL-ZB-2026-086',
  site: 'jn',
  plant: 'hy',
  kind: '新建',
  deliver: '2027-03-31',
  deliverShort: '3 月底',
  control: 880_000,
  prompt: '海岳医疗集团东院区新建制冷机房，要做高效机房群控，含变频器和群控柜。图纸和招标文件见附件，2027 年 3 月底前调试完成，赶在供冷季前。',
}
export const SEED_DONE: Meta = {
  id: 'lw',
  name: '澜湾数据中心 · 一期冷站群控',
  client: '澜湾数据',
  code: 'SC-2611-21',
  tender: 'LWSJ-2026-117',
  site: 'qd',
  plant: 'lw',
  kind: '新建',
  deliver: '2027-02-28',
  deliverShort: '2 月底',
  control: 920_000,
  prompt: '澜湾数据中心一期冷站，高效机房群控，含变频器和群控柜，资料见附件，2027 年 2 月底前调试完成。',
  next: '合同阶段 · 合同签订',
}
export const SEED_WAIT: Meta = {
  id: 'lx',
  name: '泉信大厦 · 冷站群控改造',
  client: '泉信置业',
  code: 'SC-2612-03',
  tender: 'LXZY-2026-052',
  site: 'jn',
  plant: 'lx',
  kind: '改造',
  deliver: '2027-04-30',
  deliverShort: '4 月底',
  control: 590_000,
  prompt: '泉信大厦冷站改造，原有冷机保留，新增群控和水泵变频，资料见附件，2027 年 4 月底前完成。',
}
export const sampleFiles = (tender: string): FileRef[] => [
  { name: 'M-01 制冷系统原理图.dwg', meta: '1 张' },
  { name: 'M-02 主要设备材料表.dwg', meta: '1 张' },
  { name: 'S-01 设计及施工说明 + 图例.dwg', meta: '2 张' },
  { name: `招标文件_智能化群控_${tender}.pdf`, meta: '38 页' },
]

/** 需求拆解清单 · 功能需求（12 项），对照《群控系统功能清单》。 */
export const FUNCS: [string, string, string][] = [
  ['实时监测', '冷机、水泵、冷却塔、阀门、水处理的运行状态与温度、压力、流量实时显示', '§5.1'],
  ['系统控制', '全自动、半自动、手动三种模式，一键启停机房', '§5.2'],
  ['冷机群控', '按负荷加减机、顺序启停，故障自动切换备用机', '§5.2'],
  ['水泵变频', '冷冻泵按压差或温差、冷却泵按温差变频调节', '§5.3'],
  ['冷却塔控制', '按逼近度加减风机，风机变频调速', '§5.3'],
  ['旁通阀控制', '按供回水压差 PID 调节开度', '§5.3'],
  ['智能定时', '按周设置开关机时间表，节假日单独设置', '§5.5'],
  ['报警与维保', '实时与历史报警，按运行时长提示维保', '§5.6'],
  ['能效分析', '实时 COP，按日、月、年统计电量与电费', '§5.7'],
  ['节能优化', '负荷预测 + 全局优化控制，机房全年能效比 ≥ 5.0', '§2.3'],
  ['远程运维', '手机和网页查看运行数据，告警推送', '§5.4'],
  ['开放接口', 'Modbus RTU 接冷机，BACnet/IP 对接医院楼宇自控平台', '§5.8'],
]

export const SOFTWARE: { name: string; does: string; refs: string }[] = [
  { name: '高效机房智控平台', does: '{points} 点接入，流程画面、三种控制模式、报警与维保', refs: '功能 1 · 2 · 8' },
  { name: '群控策略', does: '冷机加减机、水泵与冷却塔变频、旁通阀 PID', refs: '功能 3–6' },
  { name: '节能算法', does: '负荷预测、全局优化控制、故障诊断与容错', refs: '功能 10' },
  { name: '能效管理', does: '实时 COP，能效与电量统计报表，定时开关机', refs: '功能 7 · 9' },
  { name: '远程运维', does: '上云路由器 + 智慧运维平台，手机查看与告警推送，见待拍板 ②', refs: '功能 11' },
  { name: '接口与协议', does: 'Modbus RTU 接冷机，BACnet/IP 对接楼宇自控', refs: '功能 12' },
]

/* ── 产品目录（价格均为演示示例，单位：元）── */

export type IO = { DI: number; DO: number; AI: number; AO: number; UI: number; DIO: number; UIO: number }
export type Part = { model: string; name: string; price: number; io: Partial<IO>; max?: number }

/** 海尔 PCS 系列：主柜配 PAC633（新型号 HIMC-0000-32(SC)）；I/O 只用 PCS-200 从站和扩展模块。 */
export const HAIER = {
  master: { model: 'HIMC-0000-32(SC)', name: 'PCS-600 主控制器（原 PAC633）', price: 4800, io: {} } as Part,
  slaves: [
    { model: 'HIMC-1408-02(EX)', name: 'PCS-200 从站 8UI/6DI/4AO/4DO', price: 1980, io: { UI: 8, DI: 6, AO: 4, DO: 4 }, max: 2 },
    { model: 'HIMC-1408-08(EX)', name: 'PCS-200 从站 8UI/6DI/4AO/4DO', price: 2480, io: { UI: 8, DI: 6, AO: 4, DO: 4 }, max: 8 },
    { model: 'HIMC-2416-08(EX)', name: 'PCS-200 从站 24DI/16DO', price: 2680, io: { DI: 24, DO: 16 }, max: 8 },
    { model: 'HIMC-1208-06(EX)', name: 'PCS-200 从站 12DI/8DO', price: 1580, io: { DI: 12, DO: 8 }, max: 6 },
    { model: 'HIMC-1812-08(EX)', name: 'PCS-200 从站 18DI/12DO', price: 2180, io: { DI: 18, DO: 12 }, max: 8 },
  ] as Part[],
  mods: [
    { model: 'HIOM-12DIO(EX)', name: '扩展模块 12DIO', price: 860, io: { DIO: 12 } },
    { model: 'HIOM-06UIO(EX)', name: '扩展模块 6UIO', price: 920, io: { UIO: 6 } },
    { model: 'HIOM-16DI(EX)', name: '扩展模块 16DI', price: 680, io: { DI: 16 } },
    { model: 'HIOM-08AI(EX)', name: '扩展模块 8AI', price: 980, io: { AI: 8 } },
    { model: 'HIOM-08AO(EX)', name: '扩展模块 8AO', price: 1180, io: { AO: 8 } },
    { model: 'HIOM-04AI(EX)', name: '扩展模块 4AI', price: 620, io: { AI: 4 } },
  ] as Part[],
}

/** 西门子：主柜 CPU 1214C + CM 1241 + S7-1200 扩展（≤ 8）；从柜 200SMART + 扩展（≤ 6）。 */
export const SIEMENS = {
  cpu: { model: '6ES7214-1AG40-0XB0', name: 'CPU 1214C 14DI/10DO', price: 3280, io: { DI: 14, DO: 10 } } as Part,
  cm: { model: '6ES7241-1CH32-0XB0', name: '通信模块 CM 1241', price: 1150, io: {} } as Part,
  sm: [
    { model: '6ES7221-1BF32-0XB0', name: 'SM 1221 8DI', price: 1050, io: { DI: 8 } },
    { model: '6ES7221-1BH32-0XB0', name: 'SM 1221 16DI', price: 1680, io: { DI: 16 } },
    { model: '6ES7222-1BF32-0XB0', name: 'SM 1222 8DO', price: 1150, io: { DO: 8 } },
    { model: '6ES7222-1BH32-0XB0', name: 'SM 1222 16DO', price: 1850, io: { DO: 16 } },
    { model: '6ES7223-1BH32-0XB0', name: 'SM 1223 8DI/8DO', price: 1650, io: { DI: 8, DO: 8 } },
    { model: '6ES7223-1BL32-0XB0', name: 'SM 1223 16DI/16DO', price: 2650, io: { DI: 16, DO: 16 } },
    { model: '6ES7231-4HD32-0XB0', name: 'SM 1231 4AI', price: 1950, io: { AI: 4 } },
    { model: '6ES7231-4HF32-0XB0', name: 'SM 1231 8AI', price: 3350, io: { AI: 8 } },
    { model: '6ES7232-4HB32-0XB0', name: 'SM 1232 2AO', price: 1580, io: { AO: 2 } },
    { model: '6ES7232-4HD32-0XB0', name: 'SM 1232 4AO', price: 2750, io: { AO: 4 } },
    { model: '6ES7234-4HE32-0XB0', name: 'SM 1234 4AI/2AO', price: 2850, io: { AI: 4, AO: 2 } },
  ] as Part[],
  st: [
    { model: '6ES7288-1ST20-0AA1', name: '200SMART ST20 12DI/8DO', price: 1180, io: { DI: 12, DO: 8 }, max: 6 },
    { model: '6ES7288-1ST30-0AA1', name: '200SMART ST30 18DI/12DO', price: 1580, io: { DI: 18, DO: 12 }, max: 6 },
    { model: '6ES7288-1ST40-0AA1', name: '200SMART ST40 24DI/16DO', price: 1980, io: { DI: 24, DO: 16 }, max: 6 },
    { model: '6ES7288-1ST60-0AA1', name: '200SMART ST60 36DI/24DO', price: 2580, io: { DI: 36, DO: 24 }, max: 6 },
  ] as Part[],
  em: [
    { model: '6ES7288-2DE08-0AA0', name: 'EM DE08 8DI', price: 620, io: { DI: 8 } },
    { model: '6ES7288-2DE16-0AA0', name: 'EM DE16 16DI', price: 980, io: { DI: 16 } },
    { model: '6ES7288-2DT08-0AA0', name: 'EM DT08 8DO', price: 680, io: { DO: 8 } },
    { model: '6ES7288-2QT16-0AA0', name: 'EM QT16 16DO', price: 1080, io: { DO: 16 } },
    { model: '6ES7288-2DT16-0AA0', name: 'EM DT16 8DI/8DO', price: 980, io: { DI: 8, DO: 8 } },
    { model: '6ES7288-2DT32-0AA0', name: 'EM DT32 16DI/16DO', price: 1650, io: { DI: 16, DO: 16 } },
    { model: '6ES7288-3AE04-0AA0', name: 'EM AE04 4AI', price: 1050, io: { AI: 4 } },
    { model: '6ES7288-3AE08-0AA0', name: 'EM AE08 8AI', price: 1750, io: { AI: 8 } },
    { model: '6ES7288-3AQ02-0AA0', name: 'EM AQ02 2AO', price: 880, io: { AO: 2 } },
    { model: '6ES7288-3AQ04-0AA0', name: 'EM AQ04 4AO', price: 1480, io: { AO: 4 } },
    { model: '6ES7288-3AM03-0AA0', name: 'EM AM03 2AI/1AO', price: 980, io: { AI: 2, AO: 1 } },
    { model: '6ES7288-3AM06-0AA0', name: 'EM AM06 4AI/2AO', price: 1580, io: { AI: 4, AO: 2 } },
  ] as Part[],
}

/** 变频器：按「功率 ≥ 电机功率且差最小」选型。型号来自原表，价格为示例。 */
export type VfdBrand = 'sch' | 'vt'
export const VFD_NAME: Record<VfdBrand, string> = { sch: '施耐德 ATV610', vt: '伟创 HLP-SP110' }
export const VFD: Record<VfdBrand, [number, string, number][]> = {
  vt: [
    [5.5, 'HLP-SP11005D543', 1650],
    [7.5, 'HLP-SP11007D543', 1980],
    [11, 'HLP-SP110001143', 2750],
    [15, 'HLP-SP110001543', 3350],
    [18.5, 'HLP-SP11018D543', 3980],
    [22, 'HLP-SP110002243', 4600],
    [30, 'HLP-SP110003043', 6200],
    [37, 'HLP-SP110003743', 7450],
    [45, 'HLP-SP110004543', 9100],
    [55, 'HLP-SP110005543', 11200],
  ],
  sch: [
    [5.5, 'ATV610U55N4', 3600],
    [7.5, 'ATV610U75N4', 4300],
    [11, 'ATV610D11N4', 5800],
    [15, 'ATV610D15N4', 7100],
    [18.5, 'ATV610D18N4', 8300],
    [22, 'ATV610D22N4', 9600],
    [30, 'ATV610D30N4', 12800],
    [37, 'ATV610D37N4', 15200],
    [45, 'ATV610D45N4', 18600],
    [55, 'ATV610D55N4', 22400],
  ],
}

/**
 * 柜体尺寸与变频器容纳（原表「柜体尺寸和功率对应」）：每种装法是一组槽位，数字为该槽位可放的最大功率（kW），向下兼容。
 * 例：伟创 800 宽 = 1 台 ≤45 + 1 台 ≤15，或 3～4 台 ≤7.5。
 */
export const FIT: Record<VfdBrand, Record<number, number[][]>> = {
  vt: {
    600: [[160], [15, 15]],
    800: [[45, 15], [7.5, 7.5, 7.5, 7.5]],
    1000: [[160, 90], [15, 15, 15, 15]],
    1200: [[160, 160], [22, 22, 22, 22]],
  },
  sch: {
    600: [[160], [22, 15]],
    800: [[90, 45], [7.5, 7.5, 7.5, 7.5]],
    1000: [[160, 160], [15, 15, 15, 15]],
    1200: [[160, 160], [45, 45, 45], [15, 15, 15, 15]],
  },
}
export const WIDTHS = [600, 800, 1000, 1200]

/** 3P 断路器：分路 ≥ P × 2 × 1.3 A，主路 ≥ ΣP × 2 × 1.3 A；柜内只有 1 台变频器时不设主路。价格为正泰示例价。 */
export const AMPS = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400]
export const breaker = (a: number): { model: string; price: number } =>
  a <= 63
    ? { model: `NXB-63-C${a}/3P`, price: a <= 25 ? 85 : a <= 40 ? 120 : 160 }
    : a <= 125
      ? { model: `NXM-125S/3300 ${a}A`, price: a <= 80 ? 380 : a <= 100 ? 420 : 520 }
      : a <= 250
        ? { model: `NXM-250S/3300 ${a}A`, price: a <= 160 ? 860 : a <= 200 ? 980 : 1150 }
        : { model: `NXM-400S/3300 ${a}A`, price: 1680 }

/** 标柜点位上限（示例）：柜内含冗余点位均不超过上限才用标柜，否则非标加工。 */
export const STD = {
  main: { DI: 48, DO: 24, AI: 16, AO: 4 },
  pump: { DI: 16, DO: 8, AI: 0, AO: 0, vfd: 2, kw: 45 },
  tower2: { DI: 16, DO: 12, AI: 4, AO: 0, vfd: 2, kw: 15 },
  tower4: { DI: 24, DO: 16, AI: 4, AO: 0, vfd: 4, kw: 15 },
}

/** 柜体成套（柜体、辅料、电源、继电器、指示灯按钮、人工）示例价，元。 */
export const FAB = {
  shell: { 600: 3600, 800: 4500, 1000: 5400, 1200: 6300 } as Record<number, number>,
  mainKit: 2400,
  mainLabor: 2800,
  drvKit: 900,
  perVfd: 520,
  drvLabor: 1600,
  laborPerVfd: 400,
  relay: 45,
  contactor: 160,
  valveBox: 1800,
  valveBoxKit: 560,
  perValve: 95,
  valveLabor: 900,
  /** 非标加工估价系数（询价前用来比较分柜方案）。 */
  ns: 1.35,
}

/** 末端设备与系统件示例价（元）。 */
export const VALVE_ONOFF: Record<number, number> = { 150: 4200, 200: 5600, 250: 7600, 300: 9800, 350: 12400, 400: 15600 }
export const VALVE_MOD: Record<number, number> = { 150: 6200, 200: 7900, 250: 9800 }
export const FLOWMETER: Record<number, number> = { 200: 9800, 250: 11600, 300: 14200, 350: 16800 }
export const PRICE = {
  temp: 420,
  press: 680,
  outdoor: 980,
  meter: 680,
  gateway: 1680,
  switch: 1250,
  hmi: 4600,
  host: 6800,
  router: 1350,
}

/** 询价：各类询价件的供应商（价格系数、交期周；没有系数的为未回复）。规则：交期 ≤ 4 周里选最低价。 */
export type RfqKind = 'vfd' | 'flow' | 'nscab'
export const WEEKS_MAX = 4
export const SUPPLIERS: { vfd: Record<VfdBrand, [string, number, number][]>; flow: [string, number?, number?][]; nscab: [string, number, number][] } = {
  vfd: {
    sch: [
      ['泉鑫工控', 0.87, 3],
      ['泉城电气', 0.89, 2],
      ['华东自动化', 0.84, 7],
    ],
    vt: [
      ['伟创山东办事处', 0.84, 2],
      ['齐鲁变频', 0.87, 2],
      ['泉城电气', 0.86, 3],
    ],
  },
  flow: [['昆仑海岸', 1.0, 3], ['沪光仪表', 1.04, 2], ['汴州仪表']],
  nscab: [
    ['齐鲁成套', 1.0, 3],
    ['海纳电控', 0.95, 3],
    ['鲁中开关', 1.06, 2],
  ],
}

/** 成本定价参数（元）。 */
export const COST = {
  soft: 68000,
  perPoint: 120,
  cloud: 36000,
  comm: 26000,
  commPerPoint: 60,
  trans: 2000,
  transPerCab: 600,
  instPerPoint: 180,
  instPerCab: 1500,
  war: 0.03,
  fee: 0.05,
  margin: 0.25,
}

/** 其他同事负责的项目（只读摘要）。doneAt 为已完成节点的完成时间；price 为保利价（元）。 */
export type Other = {
  id: string
  name: string
  client: string
  code: string
  spec: string
  T0: number
  cur: NodeKey | 'handoff'
  doneAt: number[]
  ask?: string
  progress?: string
  price?: number
  control: number
  next?: string
  members: PersonKey[]
  log: [number, string][]
}
const TEAM: PersonKey[] = ['chen', 'gu', 'zhou', 'xu', 'he', 'song']
export const OTHERS: Other[] = [
  {
    id: 'hz',
    name: '青岛 · 珠山会展中心冷站群控',
    client: '珠山会展',
    code: 'SC-2612-02',
    spec: '4 主机 · 10 泵 · 4 塔 · 226 点',
    T0: mins(12, 9),
    cur: 'confirm',
    doneAt: [mins(12, 9, 14, 10), mins(12, 9, 14, 16), mins(12, 9, 14, 21)],
    ask: '1 处待拍板：冷却塔是否单独设控制箱',
    control: 1_180_000,
    members: TEAM,
    log: [
      [mins(12, 9, 14, 0), '陈屿 创建商机，上传 5 份资料'],
      [mins(12, 9, 14, 10), '陈屿 补充商机信息'],
      [mins(12, 9, 14, 21), 'AI 生成选型清单、柜体型号清单'],
      [mins(12, 11, 14, 0), '截止前 4 小时，已提醒周岚'],
      [mins(12, 12, 18, 0), '超时 24 小时，已抄送项目经理'],
    ],
  },
  {
    id: 'yt',
    name: '烟台 · 滨海广场冷站群控',
    client: '滨海商业',
    code: 'SC-2612-05',
    spec: '3 主机 · 8 泵 · 3 塔',
    T0: mins(12, 14),
    cur: 'lead',
    doneAt: [],
    ask: '2 项缺漏信息待补充',
    control: 900_000,
    members: TEAM,
    log: [
      [mins(12, 14, 9, 10), '陈屿 创建商机，上传 3 份资料'],
      [mins(12, 14, 9, 12), 'AI 发现 2 项缺漏，已通知陈屿'],
    ],
  },
  {
    id: 'wf',
    name: '潍坊 · 鸢都医院新院区',
    client: '鸢都医疗',
    code: 'SC-2612-01',
    spec: '3 主机 · 8 泵 · 3 塔 · 168 点',
    T0: mins(12, 9),
    cur: 'rfq',
    doneAt: [mins(12, 9, 10, 20), mins(12, 9, 10, 26), mins(12, 9, 10, 31), mins(12, 10, 16, 40)],
    progress: '报价回复 7/9',
    control: 860_000,
    members: TEAM,
    log: [
      [mins(12, 9, 10, 31), 'AI 生成选型清单、柜体型号清单'],
      [mins(12, 10, 16, 40), '周岚 确认软硬件需求'],
      [mins(12, 10, 16, 45), 'AI 发出询价 9 份'],
      [mins(12, 14, 9, 30), '已回复 7/9，未回复的已自动催办'],
    ],
  },
  {
    id: 'ly',
    name: '临沂 · 高铁站冷站群控',
    client: '沂河交通发展',
    code: 'SC-2611-18',
    spec: '2 主机 · 6 泵 · 2 塔 · 121 点',
    T0: mins(12, 2),
    cur: 'handoff',
    doneAt: [mins(12, 2, 11, 0), mins(12, 2, 11, 7), mins(12, 2, 11, 12), mins(12, 3, 10, 30), mins(12, 8, 11, 10), mins(12, 8, 11, 20)],
    price: 648_600,
    control: 700_000,
    next: '合同阶段 · 特价审批',
    members: TEAM,
    log: [
      [mins(12, 3, 10, 30), '周岚 确认软硬件需求'],
      [mins(12, 8, 11, 10), 'AI 完成比价，询价 9 份全部回复'],
      [mins(12, 8, 11, 20), '移交合同阶段 · 市场报价'],
      [mins(12, 10, 15, 0), '陈屿 发起特价审批'],
    ],
  },
]
