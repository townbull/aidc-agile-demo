import { Fragment, useState } from 'react'
import { FileText } from 'lucide-react'
import { FUNCS, PLANTS, SITES } from '../model/data'
import { doneGate, numsOf, optsOf } from '../model/store'
import { GAPS } from '../model/gates'
import { PT_KEYS, SYS, ctrlShort, devices, deviceCount, kwStr, m1, ptsSum, wan, type Cab, type Pts, type Sel, type SysKey } from '../model/calc'
import { hm, md } from '../model/time'
import { Band, SectionHead } from './kit'
import { Banner, Tabs } from './bits'
import { IsoCabs } from './Iso'
import { Label, Pill, cn } from './ui'
import type { ViewProps } from './Board'

const src = (s: string) => (s.startsWith('§') ? `招标 ${s}` : s)
const TH = 'px-3.5 py-2.5 text-left text-xs font-normal text-ink-3'
const TD = 'px-3.5 py-2.5 align-top'
const GROUP = 'px-3.5 py-2 font-mono text-xs tracking-[0.06em] text-ink-3'

/** 01 商机信息 */
export function LeadView({ p, onGoGate }: ViewProps) {
  const site = SITES[p.site]
  const pl = PLANTS[p.plant]
  const open = p.gate?.key === 'lead'
  const h = doneGate(p, 'lead')
  const o = optsOf(p)
  const info: [string, string][] = [
    ['客户', p.client],
    ['招标编号', p.tender],
    ['地点', `${site.prov}${site.city} · ${site.area}`],
    ['坐标', site.coords],
    ['项目类型', `${p.kind}制冷机房 · 高效机房群控`],
    ['冷源', `${pl.chillers.n} 台 · ${pl.chillers.spec.split(' · ')[0]}`],
    ['水泵', `冷冻 ${pl.chw.n} × ${kwStr(pl.chw.kw)} kW · 冷却 ${pl.cw.n} × ${kwStr(pl.cw.kw)} kW`],
    ['冷却塔', `${pl.towers.n} 台 · 每台 ${pl.towers.fans} 风机 × ${kwStr(pl.towers.kw)} kW`],
    ['智控柜类型', '强弱电一体（含变频器）'],
    ['交付期', `${p.deliver} 前调试完成`],
  ]
  return (
    <div className="space-y-8">
      {open && (
        <Banner tone="warn" title="3 项信息待你补充" action="去补充" onAction={onGoGate}>
          <span className="text-xs text-ink-3">补齐后自动进入需求梳理</span>
        </Banner>
      )}
      <Band
        items={[
          { k: '商机完整度', v: h ? '24/24' : '21/24', note: h ? '选型参数已补齐' : '缺 3 项', tone: h ? 'ok' : 'warn' },
          { k: '冷源', v: String(pl.chillers.n), u: '台冷机', note: `水泵 ${pl.chw.n + pl.cw.n} · 冷却塔 ${pl.towers.n}` },
          { k: '交付期', v: p.deliver.slice(5).replace('-', '/'), note: `${p.deliver.slice(0, 4)} 年` },
          { k: '招标控制价', v: wan(p.control), u: '万' },
        ]}
      />
      <section>
        <SectionHead title="项目信息" aside={`商机编号 ${p.code}`} />
        <dl className="mt-3 grid gap-x-10 sm:grid-cols-2">
          {info.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 text-sm">
              <dt className="shrink-0 text-ink-3">{k}</dt>
              <dd className="truncate text-right text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <SectionHead title="资料" aside={`${p.files.length} 份 · 已解析`} />
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {p.files.map(f => (
            <li key={f.name} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
              <FileText className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
              <span className="min-w-0 flex-1 truncate text-ink">{f.name}</span>
              <span className="shrink-0 text-xs text-ink-3">{f.meta}</span>
              <Pill tone="ok">已解析</Pill>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <SectionHead title="补充信息" aside={h ? `林知远 · ${md(h.at)} ${hm(h.at)}` : '待补充'} />
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {GAPS.map(g => {
            const v = g.opts.find(x => x.v === p.lead[g.key])!
            return (
              <li key={g.key} className="grid gap-1.5 px-3.5 py-3 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-6">
                <div className="min-w-0">
                  <div className="text-sm text-ink">{g.q}</div>
                  <div className="mt-0.5 text-xs text-ink-3">{g.src}</div>
                </div>
                {h ? (
                  <span className="text-sm text-ink sm:text-right">
                    {v.label}
                    {v.note && <span className="ml-2 text-xs text-ink-3">{v.note(o)}</span>}
                  </span>
                ) : (
                  <Pill tone="warn" className="justify-self-start sm:justify-self-end">
                    待补充
                  </Pill>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

/** 点位四列：DI · AI · DO · AO。 */
function PtCells({ v, dim }: { v: Pts; dim?: boolean }) {
  return (
    <>
      {PT_KEYS.map(k => (
        <td key={k} className={cn(TD, 'num text-right', v[k] ? (dim ? 'text-ink-2' : 'text-ink') : 'text-ink-3/50')}>
          {v[k] || '—'}
        </td>
      ))}
    </>
  )
}

/** 02 需求拆解清单 */
export function ReqView({ p }: ViewProps) {
  const [tab, setTab] = useState<'dev' | 'pt' | 'fn'>('dev')
  const pl = PLANTS[p.plant]
  const N = numsOf(p)
  const total = ptsSum(N.raw)
  const max = Math.max(...N.rows.map(r => ptsSum(r.v)))
  const nDev = deviceCount(pl)
  const groups = ['主控点位', '水泵点位', '冷却塔点位'] as const
  return (
    <div className="space-y-6">
      <Band
        items={[
          { k: '设备需求', v: String(nDev), u: '项' },
          { k: '监控点表', v: String(total), u: '点', note: `DI ${N.raw.DI} · AI ${N.raw.AI} · DO ${N.raw.DO} · AO ${N.raw.AO}` },
          { k: '功能需求', v: '12', u: '项' },
          { k: '标注出处', v: '100', u: '%', note: '图纸 4 张 · 条款 41 条' },
        ]}
      />
      <Tabs
        label="需求拆解清单"
        value={tab}
        onChange={setTab}
        items={[
          { k: 'dev', label: '设备', n: String(nDev) },
          { k: 'pt', label: '点表', n: String(total) },
          { k: 'fn', label: '功能需求', n: '12' },
        ]}
      />
      {tab === 'dev' && (
        <div className="thin-scroll overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[580px] text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={TH}>设备</th>
                <th className={TH}>关键参数</th>
                <th className={cn(TH, 'text-right')}>数量</th>
                <th className={TH}>出处</th>
              </tr>
            </thead>
            <tbody>
              {devices(pl).map(g => (
                <Fragment key={g.sys}>
                  <tr className="border-b border-line bg-white/[0.02]">
                    <td colSpan={4} className={GROUP}>
                      {g.sys} · {g.items.length}
                    </td>
                  </tr>
                  {g.items.map(([n, r, q, s]) => (
                    <tr key={n} className="border-b border-line last:border-b-0">
                      <td className={cn(TD, 'whitespace-nowrap text-ink')}>{n}</td>
                      <td className={cn(TD, 'text-ink-2')}>{r}</td>
                      <td className={cn(TD, 'num text-right whitespace-nowrap text-ink-2')}>{q}</td>
                      <td className={cn(TD, 'font-mono text-xs whitespace-nowrap text-ink-3')}>{src(s)}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tab === 'pt' && (
        <div className="space-y-3">
          <div className="thin-scroll overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className={TH}>监控对象</th>
                  {PT_KEYS.map(c => (
                    <th key={c} className={cn(TH, 'w-12 text-right')}>
                      {c}
                    </th>
                  ))}
                  <th className={cn(TH, 'w-[104px]')}>合计</th>
                  <th className={TH}>出处</th>
                </tr>
              </thead>
              <tbody>
                {groups.map(g => {
                  const rs = N.rows.filter(r => r.grp === g)
                  const sub = rs.reduce((a, r) => a + ptsSum(r.v), 0)
                  return (
                    <Fragment key={g}>
                      <tr className="border-b border-line bg-white/[0.02]">
                        <td colSpan={7} className={GROUP}>
                          {g} · {sub} 点
                        </td>
                      </tr>
                      {rs.map(r => {
                        const t = ptsSum(r.v)
                        return (
                          <tr key={r.key} className="border-b border-line">
                            <td className={TD}>
                              <div className="flex items-baseline gap-2">
                                <span className="whitespace-nowrap text-ink">{r.name}</span>
                                <span className="num text-xs whitespace-nowrap text-ink-3">{r.qty}</span>
                              </div>
                              <div className="mt-0.5 text-xs leading-relaxed text-ink-3">{r.rule}</div>
                            </td>
                            <PtCells v={r.v} dim />
                            <td className={TD}>
                              <div className="flex items-center gap-2.5">
                                <span className="num w-8 text-right text-ink">{t}</span>
                                <span className="h-1.5 flex-1 rounded-full bg-white/[0.04]">
                                  <span className="block h-full rounded-full bg-accent/70" style={{ width: `${(t / max) * 100}%` }} />
                                </span>
                              </div>
                            </td>
                            <td className={cn(TD, 'font-mono text-xs whitespace-nowrap text-ink-3')}>{r.src}</td>
                          </tr>
                        )
                      })}
                    </Fragment>
                  )
                })}
                <tr className="bg-white/[0.02]">
                  <td className={cn(TD, 'text-ink-3')}>合计</td>
                  <PtCells v={N.raw} />
                  <td className={cn(TD, 'num pl-[46px] font-medium text-ink')}>{total}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-ink-3">
            DI 开关量输入 · AI 模拟量输入 · DO 开关量输出 · AO 模拟量输出。点表按《群控柜选型逻辑》的点表生成规则逐项计算，不含冗余；冗余在技术参数确认时按柜计算。变频器运行频率、电量等走 Modbus 通讯，不占硬点。
          </p>
        </div>
      )}
      {tab === 'fn' && (
        <ol className="divide-y divide-line rounded-lg border border-line">
          {FUNCS.map(([n, d, s], i) => (
            <li key={n} className="grid grid-cols-[28px_1fr_auto] items-baseline gap-3 px-3.5 py-3">
              <span className="num font-mono text-xs text-ink-3">{String(i + 1).padStart(2, '0')}</span>
              <div className="min-w-0">
                <div className="text-sm text-ink">{n}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-ink-2">{d}</div>
              </div>
              <span className="font-mono text-xs whitespace-nowrap text-ink-3">招标 {s}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export function SelTable({ list }: { list: Sel[] }) {
  const groups = (Object.keys(SYS) as SysKey[]).map(k => ({ k, items: list.filter(s => s.sys === k) }))
  return (
    <div className="thin-scroll overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[680px] text-sm">
        <thead>
          <tr className="border-b border-line">
            <th className={TH}>设备</th>
            <th className={TH}>型号</th>
            <th className={TH}>规格</th>
            <th className={cn(TH, 'text-right')}>数量</th>
            <th className={TH}>依据</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(g => (
            <Fragment key={g.k}>
              <tr className="border-b border-line bg-white/[0.02]">
                <td colSpan={5} className={GROUP}>
                  {SYS[g.k]} · {g.items.length}
                </td>
              </tr>
              {g.items.map(s => (
                <tr key={s.key} className="border-b border-line last:border-b-0">
                  <td className={cn(TD, 'text-ink')}>
                    <span className="flex items-center gap-2">
                      <span className="whitespace-nowrap">{s.name}</span>
                      {s.rfq && <Pill>询价</Pill>}
                    </span>
                  </td>
                  <td className={cn(TD, 'font-mono text-xs whitespace-nowrap text-ink-2')}>{s.model}</td>
                  <td className={cn(TD, 'text-ink-2')}>{s.spec}</td>
                  <td className={cn(TD, 'num text-right whitespace-nowrap text-ink-2')}>
                    {s.qty} {s.unit}
                  </td>
                  <td className={cn(TD, 'text-xs text-ink-3')}>{s.basis}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const ptStr = (v: Pts) => PT_KEYS.filter(k => v[k]).map(k => `${k} ${v[k]}`).join(' · ') || '—'

/** 柜体型号清单：每台柜子的尺寸、带载、变频器与断路器、控制器、点位与标柜判定。 */
export function CabTable({ cabs }: { cabs: Cab[] }) {
  const DT = 'text-ink-3'
  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {cabs.map(c => (
        <li key={c.id} className="px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className={cn('w-8 shrink-0 font-mono text-xs', c.std ? 'text-ink-3' : 'text-warn')}>{c.id}</span>
            <span className="text-sm text-ink">{c.name}</span>
            {c.std ? <Pill tone="ok">标柜</Pill> : <Pill tone="warn">非标</Pill>}
            <span className="ml-auto font-mono text-xs text-ink-2">{c.model}</span>
          </div>
          <dl className="mt-2 grid grid-cols-[44px_1fr] gap-x-3 gap-y-1.5 pl-[42px] text-xs leading-relaxed">
            <dt className={DT}>带载</dt>
            <dd className="text-ink-2">
              {c.load}
              <span className="num ml-2 text-ink-3">
                {c.w} × {c.d} × {c.h}
              </span>
            </dd>
            {c.vfd && (
              <>
                <dt className={DT}>变频</dt>
                <dd className="text-ink-2">
                  <span className="font-mono">
                    {c.vfd.n} × {c.vfd.model}
                  </span>
                  <span className="num ml-2 text-ink-3">
                    {c.brk?.main ? `主路 ${c.brk.main} A · ` : '单台不设主路 · '}分路 {c.brk?.branch} A × {c.brk?.n}
                  </span>
                </dd>
              </>
            )}
            <dt className={DT}>控制</dt>
            <dd className="font-mono text-ink-2">{c.ctrl ? ctrlShort(c.ctrl) : <span className="font-sans text-ink-3">无控制器，就地手自动</span>}</dd>
            {c.kind !== 'valve' && (
              <>
                <dt className={DT}>点位</dt>
                <dd className="num">
                  <span className="text-ink-2">{ptStr(c.pts)}</span>
                  {c.why ? <span className="ml-2 text-warn">{c.why}</span> : c.cap && <span className="ml-2 text-ink-3">标柜上限 {ptStr(c.cap)}</span>}
                </dd>
              </>
            )}
          </dl>
        </li>
      ))}
    </ul>
  )
}

/** 03 选型清单 · 柜体型号清单 */
export function SpecView({ p }: ViewProps) {
  const [tab, setTab] = useState<'sel' | 'cab'>('sel')
  const N = numsOf(p)
  const nRfq = N.list.filter(s => s.rfq).length
  return (
    <div className="space-y-6">
      <Band
        items={[
          { k: '选型', v: String(N.list.length), u: '项', note: `其中询价 ${nRfq} 项` },
          { k: '柜体', v: String(N.cabs.length), u: '台', note: `标柜 ${N.nStd} · 非标 ${N.nNs}`, tone: N.nNs ? 'warn' : undefined },
          { k: '点位', v: String(ptsSum(N.pts)), u: '点', note: `点表 ${ptsSum(N.raw)} 点 · ${p.lead.redund === '10' ? '冗余 10%' : '各留 4 点'}` },
          { k: '柜位', v: m1(N.width), u: 'm', note: N.over ? `超出预留 ${m1(N.over)} m` : `预留 ${m1(N.wall)} m`, tone: N.over ? 'danger' : 'ok' },
        ]}
      />
      <Tabs
        label="选型与柜体"
        value={tab}
        onChange={setTab}
        items={[
          { k: 'sel', label: '① 选型清单', n: String(N.list.length) },
          { k: 'cab', label: '② 柜体型号清单', n: `${N.cabs.length} 台` },
        ]}
      />
      {tab === 'sel' ? (
        <SelTable list={N.list} />
      ) : (
        <div className="space-y-6">
          <figure className="rounded-xl border border-line bg-panel/60 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <Label>配电间柜体排布</Label>
              <span className="num font-mono text-xs text-ink-3">
                {N.cabs.filter(c => c.kind !== 'valve').length} 台 · {m1(N.width)} m
              </span>
            </div>
            <IsoCabs cabs={N.cabs} wall={N.wall} className="mt-3" />
            <figcaption className="mt-3 text-xs text-ink-3">阀门箱 {N.cabs.filter(c => c.kind === 'valve').length} 台在阀门附近就地安装，图中未画。</figcaption>
          </figure>
          <CabTable cabs={N.cabs} />
          <p className="text-xs leading-relaxed text-ink-3">
            分柜：按「柜体尺寸和功率对应」枚举每种柜宽能装的变频器台数，柜内装满（最后剩下的除外），同一冷却塔的风机不拆柜，选总价最低的方案。标柜点位上限为示例值。
          </p>
        </div>
      )}
    </div>
  )
}
