import { Fragment, useState } from 'react'
import { FileText } from 'lucide-react'
import { CABS, DEVICES, FUNCS, GAPS, PODS, POINTS, POINT_COLS, SITES, SYS, type Sel, type SysKey } from '../model/data'
import { doneGate, numsOf } from '../model/store'
import { wan } from '../model/calc'
import { hm, md } from '../model/time'
import { Band, SectionHead } from './kit'
import { Banner, Tabs } from './bits'
import { IsoSite } from './Iso'
import { Label, Pill, cn } from './ui'
import type { ViewProps } from './Board'

const src = (s: string) => (s.startsWith('§') ? `招标 ${s}` : s)
const TH = 'px-3.5 py-2.5 text-left text-xs font-normal text-ink-3'
const TD = 'px-3.5 py-2.5 align-top'

/** 01 商机信息 */
export function LeadView({ p, now, onGoGate }: ViewProps) {
  const site = SITES[p.site]
  const open = p.gate?.key === 'lead'
  const h = doneGate(p, 'lead')
  const info: [string, string][] = [
    ['客户', p.client],
    ['招标编号', p.tender],
    ['地点', `${site.prov}${site.city} · ${site.area}`],
    ['坐标', site.coords],
    ['规模', '2 MW · 32 柜 · 单柜 64 kW'],
    ['冷却', '冷板液冷 + 干冷器自然冷却'],
    ['供电', '10 kV 双回路进线'],
    ['能效', '年均 PUE ≤ 1.15'],
    ['极端低温', site.low],
    ['交付期', `${p.deliver} 前验收`],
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
          { k: '商机完整度', v: h ? '20/20' : '17/20', note: h ? '必填项已补齐' : '缺 3 项', tone: h ? 'ok' : 'warn' },
          { k: '规模', v: '2', u: 'MW', note: '32 柜 · 冷板液冷' },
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
            const v = g.opts.find(o => o.v === p.lead[g.key])!
            return (
              <li key={g.key} className="grid gap-1.5 px-3.5 py-3 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-6">
                <div className="min-w-0">
                  <div className="text-sm text-ink">{g.q}</div>
                  <div className="mt-0.5 text-xs text-ink-3">{g.src(p.ref)}</div>
                </div>
                {h ? (
                  <span className="text-sm text-ink sm:text-right">
                    {v.label}
                    {v.note && <span className="ml-2 text-xs text-ink-3">{v.note}</span>}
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

/** 02 需求拆解清单 */
export function ReqView({ p }: ViewProps) {
  const [tab, setTab] = useState<'dev' | 'pt' | 'fn'>('dev')
  const total = POINTS.reduce((a, r) => a + r.v.reduce((x, y) => x + y, 0), 0)
  const cols = POINT_COLS.map((_, i) => POINTS.reduce((a, r) => a + r.v[i], 0))
  const max = Math.max(...POINTS.map(r => r.v.reduce((x, y) => x + y, 0)))
  return (
    <div className="space-y-6">
      <Band
        items={[
          { k: '设备需求', v: '38', u: '项' },
          { k: '监控点表', v: total.toLocaleString('en-US'), u: '点' },
          { k: '功能需求', v: '12', u: '项' },
          { k: '标注出处', v: '100', u: '%', note: '图纸 6 张 · 条款 63 条' },
        ]}
      />
      <Tabs
        label="需求拆解清单"
        value={tab}
        onChange={setTab}
        items={[
          { k: 'dev', label: '设备', n: '38' },
          { k: 'pt', label: '点表', n: total.toLocaleString('en-US') },
          { k: 'fn', label: '功能需求', n: '12' },
        ]}
      />
      {tab === 'dev' && (
        <div className="thin-scroll overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[580px] text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={TH}>设备</th>
                <th className={TH}>关键要求</th>
                <th className={cn(TH, 'text-right')}>数量</th>
                <th className={TH}>出处</th>
              </tr>
            </thead>
            <tbody>
              {DEVICES.map(g => (
                <Fragment key={g.sys}>
                  <tr className="border-b border-line bg-white/[0.02]">
                    <td colSpan={4} className="px-3.5 py-2 font-mono text-xs tracking-[0.06em] text-ink-3">
                      {g.sys} · {g.items.length}
                    </td>
                  </tr>
                  {g.items.map(([n, r, q, s]) => (
                    <tr key={n} className="border-b border-line last:border-b-0">
                      <td className={cn(TD, 'text-ink')}>{n}</td>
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
                  <th className={TH}>系统</th>
                  {POINT_COLS.map(c => (
                    <th key={c} className={cn(TH, 'text-right')}>
                      {c}
                    </th>
                  ))}
                  <th className={cn(TH, 'w-[140px]')}>合计</th>
                  <th className={TH}>出处</th>
                </tr>
              </thead>
              <tbody>
                {POINTS.map(r => {
                  const t = r.v.reduce((x, y) => x + y, 0)
                  return (
                    <tr key={r.sys} className="border-b border-line">
                      <td className={cn(TD, 'whitespace-nowrap text-ink')}>{r.sys}</td>
                      {r.v.map((v, i) => (
                        <td key={i} className={cn(TD, 'num text-right', v ? 'text-ink-2' : 'text-ink-3/50')}>
                          {v || '—'}
                        </td>
                      ))}
                      <td className={TD}>
                        <div className="flex items-center gap-2.5">
                          <span className="num w-9 text-right text-ink">{t}</span>
                          <span className="h-1.5 flex-1 rounded-full bg-white/[0.04]">
                            <span className="block h-full rounded-full bg-accent/70" style={{ width: `${(t / max) * 100}%` }} />
                          </span>
                        </div>
                      </td>
                      <td className={cn(TD, 'font-mono text-xs whitespace-nowrap text-ink-3')}>{r.src}</td>
                    </tr>
                  )
                })}
                <tr className="bg-white/[0.02]">
                  <td className={cn(TD, 'text-ink-3')}>合计</td>
                  {cols.map((v, i) => (
                    <td key={i} className={cn(TD, 'num text-right text-ink')}>
                      {v}
                    </td>
                  ))}
                  <td className={cn(TD, 'num pl-[46px] font-medium text-ink')}>{total.toLocaleString('en-US')}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-ink-3">AI 模拟量 · DI 开关量 · DO 控制输出 · 通讯为 Modbus / SNMP 设备。点表全部接入动环监控平台；其中 206 路电量仪用于分项计量和实时 PUE，后续开发阶段据此生成控制逻辑。</p>
        </div>
      )}
      {tab === 'fn' && (
        <ol className="divide-y divide-line rounded-lg border border-line">
          {FUNCS.map(([n, d, s], i) => (
            <li key={n} className="grid grid-cols-[28px_1fr_auto] items-baseline gap-3 px-3.5 py-3">
              <span className="num font-mono text-xs text-ink-3">{String(i + 1).padStart(2, '0')}</span>
              <div className="min-w-0">
                <div className="text-sm text-ink">{n}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-ink-2">{d.replace('{deliver}', p.deliver)}</div>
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
      <table className="w-full min-w-[640px] text-sm">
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
                <td colSpan={5} className="px-3.5 py-2 font-mono text-xs tracking-[0.06em] text-ink-3">
                  {SYS[g.k]} · {g.items.length}
                </td>
              </tr>
              {g.items.map(s => (
                <tr key={s.name} className="border-b border-line last:border-b-0">
                  <td className={cn(TD, 'text-ink')}>
                    <span className="flex items-center gap-2">
                      {s.name}
                      {s.cond && <Pill tone="accent">确认新增</Pill>}
                    </span>
                  </td>
                  <td className={cn(TD, 'font-mono text-xs whitespace-nowrap text-ink-2')}>{s.model}</td>
                  <td className={cn(TD, 'text-ink-2')}>{s.spec}</td>
                  <td className={cn(TD, 'num text-right whitespace-nowrap text-ink-2')}>
                    {s.qty} {s.unit}
                  </td>
                  <td className={cn(TD, 'text-xs text-ink-3')}>{s.basis ?? '按需求清单'}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** 03 选型清单 · 柜体型号清单 */
export function SpecView({ p }: ViewProps) {
  const [tab, setTab] = useState<'sel' | 'cab'>('sel')
  const N = numsOf(p)
  const added = N.list.filter(s => s.cond).length
  return (
    <div className="space-y-6">
      <Band
        items={[
          { k: '选型', v: String(N.list.length), u: '项', note: added ? `确认时新增 ${added} 项` : '舱体 3 项见柜体清单' },
          { k: '柜体', v: '78', u: '台', note: '9 种型号' },
          { k: '舱体', v: '7', u: '舱', note: 'IT 4 · 电力 2 · 运维 1' },
          { k: '冗余', v: '2N', note: 'CDU N+1' },
        ]}
      />
      <Tabs
        label="选型与柜体"
        value={tab}
        onChange={setTab}
        items={[
          { k: 'sel', label: '① 选型清单', n: String(N.list.length) },
          { k: 'cab', label: '② 柜体型号清单', n: '78 台' },
        ]}
      />
      {tab === 'sel' ? (
        <SelTable list={N.list} />
      ) : (
        <div className="space-y-6">
          <figure className="rounded-xl border border-line bg-panel/60 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <Label>舱体布置</Label>
              <span className="num font-mono text-xs text-ink-3">{SITES[p.site].coords}</span>
            </div>
            <IsoSite cool="north" className="mt-2" />
          </figure>
          <div className="thin-scroll overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className={TH}>名称</th>
                  <th className={TH}>型号</th>
                  <th className={TH}>规格</th>
                  <th className={cn(TH, 'text-right')}>数量</th>
                  <th className={TH}>位置</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-line bg-white/[0.02]">
                  <td colSpan={5} className="px-3.5 py-2 font-mono text-xs tracking-[0.06em] text-ink-3">
                    舱体 · 3 型 7 舱
                  </td>
                </tr>
                {PODS.map(x => (
                  <tr key={x.model} className="border-b border-line">
                    <td className={cn(TD, 'text-ink')}>{x.name}</td>
                    <td className={cn(TD, 'font-mono text-xs whitespace-nowrap text-ink-2')}>{x.model}</td>
                    <td className={cn(TD, 'text-ink-2')}>{x.spec}</td>
                    <td className={cn(TD, 'num text-right text-ink-2')}>{x.qty} 舱</td>
                    <td className={cn(TD, 'text-xs text-ink-3')}>场地</td>
                  </tr>
                ))}
                <tr className="border-b border-line bg-white/[0.02]">
                  <td colSpan={5} className="px-3.5 py-2 font-mono text-xs tracking-[0.06em] text-ink-3">
                    柜体 · 9 型 78 台
                  </td>
                </tr>
                {CABS.map(x => (
                  <tr key={x.model} className="border-b border-line last:border-b-0">
                    <td className={cn(TD, 'text-ink')}>{x.name}</td>
                    <td className={cn(TD, 'font-mono text-xs whitespace-nowrap text-ink-2')}>{x.model}</td>
                    <td className={cn(TD, 'text-ink-2')}>{x.spec}</td>
                    <td className={cn(TD, 'num text-right text-ink-2')}>{x.qty} 台</td>
                    <td className={cn(TD, 'text-xs text-ink-3')}>{x.where}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
