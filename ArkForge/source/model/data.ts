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
  { key: 'lead', no: '01', name: '商机获取', stage: 'need', t: 1, human: true, role: '市场', out: '商机信息', does: '录入商机，上传图纸与招标要求，补齐缺漏信息' },
  { key: 'req', no: '02', name: '需求梳理', stage: 'need', t: 2, human: false, role: '方案', out: '需求拆解清单', does: '解析图纸与招标要求，拆解设备、点表、功能需求' },
  { key: 'spec', no: '03', name: '技术参数确认', stage: 'need', t: 2, human: false, role: '方案', out: '选型清单 · 柜体型号清单', does: '按需求清单生成选型清单和柜体型号清单' },
  { key: 'confirm', no: '04', name: '软硬件需求确认', stage: 'tech', t: 2, human: true, role: '产品经理 / 开发', out: '软硬件需求确认单', does: '核对软硬件需求，拍板待定事项' },
  { key: 'rfq', no: '05', name: 'OEM 询价', stage: 'tech', t: 5, human: false, role: '开发 / OEM', out: '询价清单 · 已有清单', does: '比对价格库，筛选供应商，询价比价' },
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

export type SiteKey = 'wlcb' | 'zw'
export type Site = { city: string; prov: string; area: string; coords: string; low: string; pue: number; pueSpray: number }
export const SITES: Record<SiteKey, Site> = {
  wlcb: { city: '乌兰察布', prov: '内蒙古', area: '集宁区', coords: '41.03°N 113.11°E', low: '−32 °C', pue: 1.16, pueSpray: 1.13 },
  zw: { city: '中卫', prov: '宁夏', area: '沙坡头区', coords: '37.51°N 105.19°E', low: '−26 °C', pue: 1.17, pueSpray: 1.14 },
}

export type FileRef = { name: string; meta: string }
export type Meta = { id: string; name: string; client: string; code: string; tender: string; site: SiteKey; deliver: string; deliverShort: string; control: number; prompt: string; ref?: string; next?: string }

/** 演示用的新商机：首页「试试」。 */
export const LIVE: Meta = {
  id: 'wlcb2',
  name: '乌兰察布二期 · 液冷训练方舱',
  client: '澜峰资本',
  code: 'AF-2612-07',
  tender: 'LF-ZB-2026-118',
  site: 'wlcb',
  deliver: '2027-04-30',
  deliverShort: '4 月底',
  control: 2520,
  ref: '一期',
  prompt: '澜峰资本乌兰察布二期，2 MW 液冷训练方舱。招标文件和图纸见附件，要求 2027 年 4 月底前交付。',
}
export const SEED_DONE: Meta = {
  id: 'wlcb1',
  name: '乌兰察布一期 · 液冷训练方舱',
  client: '澜峰资本',
  code: 'AF-2611-21',
  tender: 'LF-ZB-2026-097',
  site: 'wlcb',
  deliver: '2027-03-31',
  deliverShort: '3 月底',
  control: 2480,
  prompt: '澜峰资本乌兰察布一期，2 MW 液冷训练方舱，资料见附件，2027 年 3 月底前交付。',
  next: '合同阶段 · 合同签订',
}
export const SEED_WAIT: Meta = {
  id: 'zw',
  name: '中卫 · 液冷训练方舱',
  client: '西部云谷',
  code: 'AF-2612-03',
  tender: 'XBYG-2026-041',
  site: 'zw',
  deliver: '2027-05-31',
  deliverShort: '5 月底',
  control: 2560,
  prompt: '西部云谷中卫项目，2 MW 液冷训练方舱，资料见附件，要求 2027 年 5 月底前交付。',
}
export const sampleFiles = (tender: string): FileRef[] => [
  { name: `招标文件_${tender}.pdf`, meta: '46 页' },
  { name: '总平面图_A-01.dwg', meta: '1 张' },
  { name: '电气系统图_E-01~03.pdf', meta: '3 张' },
  { name: '暖通系统图_M-01~02.pdf', meta: '2 张' },
]

/** 商机获取：AI 查出的缺漏信息，第一项为推荐值。 */
export type LeadKey = 'supply' | 'civil' | 'warranty'
export const GAPS: { key: LeadKey; q: string; src: (ref?: string) => string; opts: { v: string; label: string; note?: string }[] }[] = [
  {
    key: 'supply',
    q: '服务器与训练卡由谁采购',
    src: () => '招标文件 §1.3 只写到机柜，未提服务器',
    opts: [{ v: 'client', label: '甲供，只报方舱' }, { v: 'vendor', label: '乙方采购', note: '服务器另行报价' }],
  },
  {
    key: 'civil',
    q: '舱体基础与电缆沟由谁施工',
    src: ref => `总平面图 A-01 未标注施工界面${ref ? `；${ref}为甲方施工` : ''}`,
    opts: [{ v: 'client', label: '甲方施工' }, { v: 'vendor', label: '我方施工', note: '成本 +68 万' }],
  },
  {
    key: 'warranty',
    q: '质保期',
    src: () => '招标文件未约定，行业惯例 3 年',
    opts: [{ v: '3', label: '3 年' }, { v: '5', label: '5 年', note: '成本 +37 万' }],
  },
]

/** 软硬件需求确认：需要人拍板的两处，第一项为推荐值。 */
export type FlagKey = 'spray' | 'gw'
export const FLAGS: { key: FlagKey; tag: string; title: string; desc: (s: Site) => string; opts: { v: string; label: string; note: (s: Site) => string }[] }[] = [
  {
    key: 'spray',
    tag: '硬件',
    title: 'PUE 达标',
    desc: s => `按${s.city}典型年气象测算，年均 PUE ${s.pue}，高于招标要求 1.15（§2.1）。`,
    opts: [
      { v: 'yes', label: '加装干冷器喷淋', note: s => `年均 ${s.pueSpray} · 成本 +45.6 万` },
      { v: 'no', label: '不加装', note: () => '报价注明偏离，有废标风险' },
    ],
  },
  {
    key: 'gw',
    tag: '软件',
    title: '对接客户运维平台',
    desc: () => '招标 §5.8 要求 BACnet 协议，标准动环平台只支持 Modbus / SNMP。',
    opts: [
      { v: 'custom', label: '定制 BACnet 网关', note: () => '成本 +20.0 万 · 开发 2 周' },
      { v: 'clarify', label: '先与客户澄清', note: () => '列为可选项，不计入保利价' },
    ],
  },
]

/** 需求拆解清单 · 设备（38 项）：名称、关键要求、数量、出处。 */
export const DEVICES: { sys: string; items: [string, string, string, string][] }[] = [
  {
    sys: '制冷系统',
    items: [
      ['冷量分配单元（CDU）', '冷板式，单台 ≥ 600 kW，N+1', '4 台', '暖通 M-01'],
      ['干冷器', '单台 ≥ 450 kW，−35 °C 可启动', '6 台', '暖通 M-01'],
      ['一次侧循环泵', '变频，N+1', '4 台', '暖通 M-02'],
      ['二次侧管路与快接头', 'DN100，含 32 柜快接', '1 套', '暖通 M-02'],
      ['防冻液', '冰点低于 −35 °C', '22 t', '§2.3'],
      ['舱内精密空调', '带走 IT 余热', '8 台', '暖通 M-01'],
      ['定压补水装置', '—', '2 套', '暖通 M-02'],
      ['水处理装置', '旁流过滤', '2 套', '暖通 M-02'],
      ['流量与压力监测', '每回路', '48 只', '暖通 M-02'],
    ],
  },
  {
    sys: '配电系统',
    items: [
      ['10 kV 环网柜', '双回路进线', '4 面', '电气 E-01'],
      ['干式变压器', '2500 kVA，10/0.4 kV', '2 台', '电气 E-01'],
      ['低压配电柜', 'GCS，2N', '8 面', '电气 E-02'],
      ['UPS', '500 kVA，2N', '6 台', '电气 E-02'],
      ['蓄电池', '后备 ≥ 15 分钟', '12 组', '§4.2'],
      ['列头精密配电', '每列 1 台', '8 台', '电气 E-03'],
      ['机柜 PDU', '63 A，双路', '64 条', '电气 E-03'],
      ['母线槽', '4000 A', '120 m', '电气 E-02'],
      ['舱间电力电缆', '按路由', '1 批', '电气 E-01'],
      ['防雷与接地', '—', '1 套', '§4.6'],
    ],
  },
  {
    sys: '监控与安防',
    items: [
      ['动环监控主机', '冗余', '1 套', '§5.2'],
      ['温湿度传感器', '每柜前后', '96 只', '§5.2'],
      ['漏液检测', '每柜 1 路', '32 路', '§5.2'],
      ['智能电量仪', '分项计量', '206 只', '§5.4'],
      ['液冷群控 PLC', '冗余', '2 套', '§4.3'],
      ['能耗计量网关', '—', '4 台', '§5.4'],
      ['门禁', '刷卡 + 人脸', '7 樘', '§6.1'],
      ['视频监控', '存储 90 天', '24 路', '§6.1'],
      ['气体灭火', '七氟丙烷', '7 区', '§6.3'],
      ['烟感 / 温感', '—', '56 只', '§6.3'],
      ['管理网交换机', '—', '6 台', '§5.8'],
      ['运维 KVM', '—', '1 套', '§5.6'],
      ['声光报警', '—', '14 只', '§6.3'],
      ['应急照明', '90 分钟', '7 舱', '§6.4'],
    ],
  },
  {
    sys: '舱体与辅助',
    items: [
      ['IT 舱', '12.2 × 3 m，8 柜 / 舱', '4 舱', '总图 A-01'],
      ['电力舱', '12.2 × 3 m', '2 舱', '总图 A-01'],
      ['运维舱', '6.1 × 3 m', '1 舱', '总图 A-01'],
      ['舱体保温与伴热', '−35 °C 工况', '7 舱', '§2.3'],
      ['桥架与线槽', '舱间连廊', '1 批', '总图 A-01'],
    ],
  },
]

/** 需求拆解清单 · 点表（1,286 点）。 */
export const POINT_COLS = ['AI', 'DI', 'DO', '通讯']
export const POINTS: { sys: string; v: number[]; src: string }[] = [
  { sys: '配电', v: [248, 124, 16, 24], src: '电气 E-01~03' },
  { sys: '液冷', v: [196, 92, 48, 20], src: '暖通 M-01~02' },
  { sys: '环境', v: [120, 148, 8, 8], src: '招标 §5.2' },
  { sys: '安防消防', v: [0, 74, 24, 44], src: '招标 §6.1–6.3' },
  { sys: '能耗计量', v: [48, 0, 0, 44], src: '招标 §5.4' },
]

/** 需求拆解清单 · 功能需求（12 项）。 */
export const FUNCS: [string, string, string][] = [
  ['动环实时监测', '温湿度、漏液、烟感全覆盖，告警 ≤ 5 秒', '§5.2'],
  ['液冷群控', '按负载自动加减泵，CDU N+1 自动切换', '§4.3'],
  ['能耗管理', '分项计量、实时 PUE、月度能效报表', '§5.4'],
  ['能效指标', '年均 PUE ≤ 1.15', '§2.1'],
  ['供电可靠性', '2N 配电，UPS 后备 ≥ 15 分钟', '§4.2'],
  ['远程运维', '网页与手机查看，告警推送、工单派发', '§5.6'],
  ['安防', '门禁刷卡 + 人脸，视频存储 90 天', '§6.1'],
  ['消防联动', '气体灭火联动，切断非消防电源', '§6.3'],
  ['严寒工况', '−35 °C 冬季启动，管路防冻', '§2.3'],
  ['预制装配', '工厂预制率 ≥ 90%，现场安装 ≤ 15 天', '§3.1'],
  ['开放接口', 'Modbus / SNMP / BACnet 对接客户运维平台', '§5.8'],
  ['交付期', '{deliver} 前完成验收', '§1.4'],
]

export const SOFTWARE: { name: string; does: string; refs: string }[] = [
  { name: '动环监控平台', does: '1,286 点接入，告警 ≤ 5 秒，门禁、视频、消防联动', refs: '功能 1 · 7 · 8' },
  { name: '液冷群控逻辑', does: 'CDU 按负载加减泵、N+1 自动切换，冬季防冻保护', refs: '功能 2 · 9' },
  { name: '能耗管理', does: '206 路分项计量，实时 PUE，月度能效报表', refs: '功能 3 · 4' },
  { name: '远程运维', does: '网页与手机端，告警推送、工单派发', refs: '功能 6' },
  { name: '接口与协议', does: 'Modbus / SNMP 对接客户平台；BACnet 见待拍板 ②', refs: '功能 11' },
]

/** 选型清单：lib 为价格库单价（万元），rfq 为需询价项，cond 为确认时才加入的项。 */
export type SysKey = 'cool' | 'power' | 'mon' | 'aux'
export const SYS: Record<SysKey, string> = { cool: '制冷系统', power: '配电系统', mon: '监控与安防', aux: '舱体辅助' }
export type RfqKey = 'cdu' | 'dry' | 'spray' | 'pipe' | 'trafo' | 'bat' | 'fire' | 'gw'
export type Sel = { sys: SysKey; name: string; model: string; spec: string; qty: number; unit: string; lib?: number; src?: string; rfq?: RfqKey; cond?: FlagKey; basis?: string }
export const SELECTION: Sel[] = [
  { sys: 'cool', name: '冷量分配单元 CDU', model: 'LC-CDU600-2P', spec: '600 kW · 双泵 · 板换', qty: 4, unit: '台', rfq: 'cdu', basis: 'N+1 冗余' },
  { sys: 'cool', name: '干冷器', model: 'DC-450-EC-LT', spec: '450 kW · EC 风机 · −35 °C', qty: 6, unit: '台', rfq: 'dry', basis: '冬季自然冷却' },
  { sys: 'cool', name: '干冷器喷淋装置', model: 'SP-450-EV', spec: '夏季蒸发辅助冷却', qty: 6, unit: '套', rfq: 'spray', cond: 'spray', basis: 'PUE 达标' },
  { sys: 'cool', name: '一次侧循环泵', model: 'PV-160-FC', spec: '160 m³/h · 变频', qty: 4, unit: '台', lib: 3.2, src: '框架协议价', basis: 'N+1 冗余' },
  { sys: 'cool', name: '二次侧管路与快接头', model: 'QC-DN100-K32', spec: 'DN100 · 32 柜快接', qty: 1, unit: '套', rfq: 'pipe', basis: '非标件' },
  { sys: 'cool', name: '乙二醇溶液', model: 'EG-50', spec: '50% · 冰点 −37 °C', qty: 22, unit: 't', lib: 0.95, src: '价格库 2026-11', basis: '防冻' },
  { sys: 'cool', name: '舱内精密空调', model: 'CRAC-25-DX', spec: '25 kW · 变频', qty: 8, unit: '台', lib: 4.6, src: '框架协议价' },
  { sys: 'cool', name: '定压补水装置', model: 'PW-2', spec: '隔膜式', qty: 2, unit: '套', lib: 2.4, src: '价格库 2026-09' },
  { sys: 'cool', name: '水处理装置', model: 'WT-SF-40', spec: '旁流过滤', qty: 2, unit: '套', lib: 1.9, src: '价格库 2026-09' },
  { sys: 'cool', name: '流量计与压力变送器', model: 'FM-PT-485', spec: '每回路', qty: 48, unit: '只', lib: 0.36, src: '价格库 2026-10' },
  { sys: 'power', name: '10 kV 环网柜元件', model: 'RMU-12-SF6', spec: '12 kV · 630 A', qty: 4, unit: '面', lib: 9.6, src: '框架协议价', basis: '双回路进线' },
  { sys: 'power', name: '干式变压器', model: 'SCB13-2500', spec: '2500 kVA · 10/0.4 kV', qty: 2, unit: '台', rfq: 'trafo', basis: '铜价波动' },
  { sys: 'power', name: '低压配电元件', model: 'GCS 柜内成套', spec: 'ACB / MCCB', qty: 8, unit: '面', lib: 12.5, src: '框架协议价', basis: '2N 配电' },
  { sys: 'power', name: '模块化 UPS', model: 'UPS-MOD-500', spec: '500 kVA', qty: 6, unit: '台', lib: 16.8, src: '框架协议价', basis: '2N 配电' },
  { sys: 'power', name: '磷酸铁锂电池组', model: 'LFP-15M', spec: '后备 15 分钟', qty: 12, unit: '组', rfq: 'bat', basis: '碳酸锂价格波动' },
  { sys: 'power', name: '列头精密配电单元', model: 'PDC-400', spec: '400 A', qty: 8, unit: '台', lib: 6.4, src: '价格库 2026-11' },
  { sys: 'power', name: '智能 PDU', model: 'iPDU-63-3P', spec: '63 A · 三相', qty: 64, unit: '条', lib: 0.45, src: '价格库 2026-11' },
  { sys: 'power', name: '密集型母线槽', model: 'BUS-4000', spec: '4000 A', qty: 120, unit: 'm', lib: 0.18, src: '价格库 2026-10' },
  { sys: 'power', name: '舱间电力电缆', model: 'YJV 系列', spec: '按路由清册', qty: 1, unit: '批', lib: 46.5, src: '价格库 2026-11' },
  { sys: 'power', name: '防雷与接地', model: 'SPD-II · 接地网', spec: '—', qty: 1, unit: '套', lib: 8.6, src: '价格库 2026-09' },
  { sys: 'mon', name: '动环监控主机', model: 'DCIM-H2', spec: '双机热备', qty: 1, unit: '套', lib: 8.8, src: '价格库 2026-11' },
  { sys: 'mon', name: '温湿度传感器', model: 'TH-485', spec: '每柜前后', qty: 96, unit: '只', lib: 0.03, src: '价格库 2026-10' },
  { sys: 'mon', name: '定位式漏液检测', model: 'LD-ROPE-32', spec: '每柜 1 路', qty: 32, unit: '路', lib: 0.3, src: '价格库 2026-10' },
  { sys: 'mon', name: '智能电量仪', model: 'PM-3P-485', spec: '0.5S 级', qty: 206, unit: '只', lib: 0.08, src: '价格库 2026-11' },
  { sys: 'mon', name: '液冷群控 PLC', model: 'PLC-R-CL', spec: '冗余 CPU', qty: 2, unit: '套', lib: 6.5, src: '框架协议价' },
  { sys: 'mon', name: '能耗计量网关', model: 'EG-GW-4', spec: '4 路上行', qty: 4, unit: '台', lib: 0.9, src: '价格库 2026-09' },
  { sys: 'mon', name: '门禁', model: 'AC-FACE', spec: '刷卡 + 人脸', qty: 7, unit: '樘', lib: 0.68, src: '价格库 2026-10' },
  { sys: 'mon', name: '网络摄像机与存储', model: 'IPC-4MP · NVR', spec: '存储 90 天', qty: 24, unit: '路', lib: 0.42, src: '价格库 2026-10' },
  { sys: 'mon', name: '七氟丙烷气体灭火', model: 'FM200-ZONE', spec: '管网式', qty: 7, unit: '区', rfq: 'fire', basis: '新版规范' },
  { sys: 'mon', name: '烟感 / 温感', model: 'SD-TD-2', spec: '复合探测', qty: 56, unit: '只', lib: 0.03, src: '价格库 2026-09' },
  { sys: 'mon', name: '管理网交换机', model: 'SW-48G', spec: '48 口千兆', qty: 6, unit: '台', lib: 1.8, src: '价格库 2026-11' },
  { sys: 'mon', name: '运维 KVM 与显示', model: 'KVM-16', spec: '16 口', qty: 1, unit: '套', lib: 2.2, src: '价格库 2026-09' },
  { sys: 'mon', name: '声光报警器', model: 'SA-24V', spec: '—', qty: 14, unit: '只', lib: 0.06, src: '价格库 2026-09' },
  { sys: 'mon', name: '应急照明', model: 'EL-LED', spec: '90 分钟', qty: 7, unit: '舱', lib: 0.8, src: '价格库 2026-09' },
  { sys: 'mon', name: 'BACnet 协议网关', model: 'GW-BACNET-IP', spec: 'Modbus / SNMP 转 BACnet', qty: 2, unit: '台', rfq: 'gw', cond: 'gw', basis: '对接客户平台' },
  { sys: 'aux', name: '舱体保温与伴热', model: 'HT-35', spec: '−35 °C 工况', qty: 7, unit: '舱', lib: 3.6, src: '框架协议价' },
  { sys: 'aux', name: '桥架与线槽', model: 'CT-SET', spec: '舱间连廊', qty: 1, unit: '批', lib: 14.2, src: '价格库 2026-11' },
]

/** 柜体型号清单：舱体 3 型 7 舱，柜体 9 型 78 台；cost 为单件制造成本（万元）。 */
export const PODS = [
  { name: 'IT 舱', model: 'AF-POD-IT12', spec: '12.2 × 3.0 × 2.9 m · 8 柜', qty: 4, cost: 28.5 },
  { name: '电力舱', model: 'AF-POD-PW12', spec: '12.2 × 3.0 × 2.9 m', qty: 2, cost: 24.0 },
  { name: '运维舱', model: 'AF-POD-OP06', spec: '6.1 × 3.0 × 2.9 m', qty: 1, cost: 16.0 },
]
export const CABS = [
  { name: '液冷 IT 机柜', model: 'AF-R42L', spec: '42U · 64 kW · 盲插快接', qty: 32, where: 'IT 舱', cost: 1.8 },
  { name: '列头柜', model: 'AF-PDC400', spec: '400 A · 双路', qty: 8, where: 'IT 舱', cost: 2.6 },
  { name: 'CDU 柜', model: 'AF-CDU600', spec: '600 kW', qty: 4, where: 'IT 舱', cost: 2.2 },
  { name: '低压配电柜', model: 'AF-LV-GCS', spec: 'GCS · 抽出式', qty: 8, where: '电力舱', cost: 4.2 },
  { name: 'UPS 柜', model: 'AF-UPS500', spec: '500 kVA', qty: 6, where: '电力舱', cost: 1.6 },
  { name: '锂电池柜', model: 'AF-BAT15', spec: '后备 15 分钟', qty: 12, where: '电力舱', cost: 1.2 },
  { name: '10 kV 环网柜', model: 'AF-HV-RMU', spec: '12 kV · 630 A', qty: 4, where: '电力舱', cost: 5.8 },
  { name: 'PLC 控制柜', model: 'AF-PLC-CL', spec: '液冷群控 · 冗余', qty: 2, where: '运维舱', cost: 3.6 },
  { name: '动环 / 网络柜', model: 'AF-NET42', spec: '42U', qty: 2, where: '运维舱', cost: 1.4 },
]

/** 询价：每项的供应商报价（万元 / 单位，交期周），pick 为选用的一家；没有 price 的为未回复。 */
export type Quote = { sup: string; price?: number; weeks?: number }
export const RFQ: Record<RfqKey, { quotes: Quote[]; pick: number; why?: string }> = {
  cdu: { quotes: [{ sup: '澄川冷控', price: 46.5, weeks: 10 }, { sup: '科维热管', price: 49.3, weeks: 5 }, { sup: '海拓液冷', price: 51.8, weeks: 6 }], pick: 1, why: '最低价交期 10 周，超出项目要求 8 周，改选次低价' },
  dry: { quotes: [{ sup: '北溟换热', price: 19.4, weeks: 6 }, { sup: '科维热管', price: 18.6, weeks: 7 }, { sup: '朔风机电', price: 20.2, weeks: 5 }], pick: 1 },
  spray: { quotes: [{ sup: '北溟换热', price: 7.6, weeks: 4 }, { sup: '朔风机电', price: 8.2, weeks: 3 }], pick: 0 },
  pipe: { quotes: [{ sup: '海拓液冷', price: 18.4, weeks: 4 }, { sup: '精接流体', price: 21.0, weeks: 3 }], pick: 0 },
  trafo: { quotes: [{ sup: '恒川电气', price: 38.5, weeks: 6 }, { sup: '华曜变压器', price: 39.1, weeks: 5 }, { sup: '中坤电气' }], pick: 0, why: '中坤电气超时未回复，已自动催办 2 次' },
  bat: { quotes: [{ sup: '锐源储能', price: 6.85, weeks: 4 }, { sup: '宁曜电池', price: 7.1, weeks: 3 }], pick: 0 },
  fire: { quotes: [{ sup: '安澜消防', price: 4.2, weeks: 3 }, { sup: '卫拓消防', price: 4.5, weeks: 3 }, { sup: '青盾消防', price: 4.0, weeks: 5 }], pick: 2 },
  gw: { quotes: [{ sup: '联拓物联', price: 6.0, weeks: 2 }, { sup: '讯桥科技', price: 6.8, weeks: 2 }], pick: 0 },
}

/** 成本定价参数（万元）。 */
export const COST = { soft: 64.0, softGw: 8.0, trans: 58.0, inst: 96.0, civil: 68.0, war: { '3': 52.0, '5': 89.0 } as Record<string, number>, fee: 0.05, margin: 0.18 }

/** 其他同事负责的项目（只读摘要）。doneAt 为已完成节点的完成时间。 */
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
    id: 'tj',
    name: '天津港 · 边缘算力舱',
    client: '津港智联',
    code: 'AF-2612-02',
    spec: '0.6 MW · 6 舱 · 风冷',
    T0: mins(12, 9),
    cur: 'confirm',
    doneAt: [mins(12, 9, 14, 10), mins(12, 9, 14, 16), mins(12, 9, 14, 21)],
    ask: '1 处待拍板：舱体防腐等级（港口盐雾）',
    control: 980,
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
    id: 'wh',
    name: '芜湖 · 液冷训练方舱',
    client: '江东算力',
    code: 'AF-2612-05',
    spec: '4 MW · 64 柜 · 冷板液冷',
    T0: mins(12, 14),
    cur: 'lead',
    doneAt: [],
    ask: '2 项缺漏信息待补充',
    control: 4860,
    members: TEAM,
    log: [
      [mins(12, 14, 9, 10), '陈屿 创建商机，上传 3 份资料'],
      [mins(12, 14, 9, 12), 'AI 发现 2 项缺漏，已通知陈屿'],
    ],
  },
  {
    id: 'qy',
    name: '庆阳 · 推理方舱',
    client: '陇原数科',
    code: 'AF-2612-01',
    spec: '1 MW · 24 柜 · 风液混合',
    T0: mins(12, 9),
    cur: 'rfq',
    doneAt: [mins(12, 9, 10, 20), mins(12, 9, 10, 26), mins(12, 9, 10, 31), mins(12, 10, 16, 40)],
    progress: '报价回复 18/22',
    control: 1460,
    members: TEAM,
    log: [
      [mins(12, 9, 10, 31), 'AI 生成选型清单、柜体型号清单'],
      [mins(12, 10, 16, 40), '周岚 确认软硬件需求'],
      [mins(12, 10, 16, 45), 'AI 发出询价 22 份'],
      [mins(12, 14, 9, 30), '已回复 18/22，未回复的已自动催办'],
    ],
  },
  {
    id: 'zb',
    name: '张北 · 混合冷却方舱',
    client: '北辰云',
    code: 'AF-2611-18',
    spec: '3 MW · 48 柜 · 风液混合',
    T0: mins(12, 2),
    cur: 'handoff',
    doneAt: [mins(12, 2, 11, 0), mins(12, 2, 11, 7), mins(12, 2, 11, 12), mins(12, 3, 10, 30), mins(12, 8, 11, 10), mins(12, 8, 11, 20)],
    price: 3862.4,
    control: 4100,
    next: '合同阶段 · 特价审批',
    members: TEAM,
    log: [
      [mins(12, 3, 10, 30), '周岚 确认软硬件需求'],
      [mins(12, 8, 11, 10), 'AI 完成比价，询价 24 份全部回复'],
      [mins(12, 8, 11, 20), '移交合同阶段 · 市场报价'],
      [mins(12, 10, 15, 0), '陈屿 发起特价审批'],
    ],
  },
]
