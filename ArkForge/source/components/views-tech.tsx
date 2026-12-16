import { Fragment, useState } from 'react'
import { ArrowUpRight, ChevronDown, Minus, Plus } from 'lucide-react'
import { FLAGS, RFQ, SITES, SOFTWARE, SYS, type SysKey } from '../model/data'
import { confShort, doneGate, numsOf, optsOf } from '../model/store'
import { numbers, wan } from '../model/calc'
import { hm, md } from '../model/time'
import { Band, SectionHead } from './kit'
import { Banner, Due, Tabs } from './bits'
import { Pill, cn } from './ui'
import type { ViewProps } from './Board'

const TH = 'px-3.5 py-2.5 text-left text-xs font-normal text-ink-3'
const TD = 'px-3.5 py-2.5 align-top'

/** 04 软硬件需求确认单 */
export function ConfirmView({ p, now, onGoGate, onOpen }: ViewProps) {
  const site = SITES[p.site]
  const open = p.gate?.key === 'confirm'
  const ok = doneGate(p, 'confirm')
  const backs = p.hist.filter(h => h.key === 'confirm' && !h.ok)
  // 按当前选择预览确认后的清单
  const N = numbers({ ...optsOf(p), confirmed: true })
  const count = (k: SysKey) => N.list.filter(s => s.sys === k && !s.cond).length
  const add = (k: SysKey) => N.list.filter(s => s.sys === k && s.cond).length
  const hw: [string, string, string][] = [
    [SYS.cool, `${count('cool')} 项`, 'CDU 600 kW × 4（N+1）· 干冷器 450 kW × 6'],
    [SYS.power, `${count('power')} 项`, '2N 配电 · 2500 kVA × 2 · 后备 15 分钟'],
    [SYS.mon, `${count('mon')} 项`, '点表 1,286 点 · 七氟丙烷 7 区'],
    [SYS.aux, `${count('aux')} 项`, `保温伴热，${site.low} 工况`],
    ['柜体', '9 型 78 台', '液冷 IT 机柜 64 kW × 32'],
    ['舱体', '3 型 7 舱', 'IT 4 · 电力 2 · 运维 1'],
  ]
  const diff = N.list.filter(s => s.cond)
  return (
    <div className="space-y-8">
      {open ? (
        <Banner tone="warn" title={`待你确认${p.gate!.round > 1 ? ` · 第 ${p.gate!.round} 版` : ''}`} action="去确认" onAction={onGoGate}>
          <Due due={p.gate!.due} now={now} className="text-xs" />
        </Banner>
      ) : ok ? (
        <Banner tone="ok" title={`已确认 · 林知远 · ${md(ok.at)} ${hm(ok.at)}`}>
          <span className="text-xs text-ink-3">{confShort(p.conf)}</span>
        </Banner>
      ) : null}

      <section>
        <SectionHead
          title="硬件需求"
          aside={
            <button type="button" onClick={() => onOpen('spec')} className="inline-flex items-center gap-1 transition-colors hover:text-accent">
              选型与柜体清单 <ArrowUpRight className="size-3.5" />
            </button>
          }
        />
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {hw.map(([k, v, d]) => {
            const sys = (Object.keys(SYS) as SysKey[]).find(s => SYS[s] === k)
            const a = sys ? add(sys) : 0
            return (
              <li key={k} className="grid grid-cols-[88px_1fr] gap-3 px-3.5 py-2.5 text-sm sm:grid-cols-[110px_96px_1fr]">
                <span className="text-ink">{k}</span>
                <span className="num text-ink-2">
                  {v}
                  {a > 0 && <span className="ml-1 text-xs text-accent">+{a}</span>}
                </span>
                <span className="col-span-2 text-xs leading-relaxed text-ink-3 sm:col-span-1 sm:text-sm">{d}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section>
        <SectionHead title="软件需求" aside="5 个模块 · 对应功能需求 12 项" />
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {SOFTWARE.map(s => (
            <li key={s.name} className="grid gap-1 px-3.5 py-3 sm:grid-cols-[120px_1fr_auto] sm:items-baseline sm:gap-4">
              <span className="text-sm text-ink">{s.name}</span>
              <span className="text-xs leading-relaxed text-ink-2 sm:text-sm">{s.does}</span>
              <span className="font-mono text-xs whitespace-nowrap text-ink-3">{s.refs}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionHead title="需要拍板" aside={ok ? '已定' : open ? '2 处 · 在对话中选择' : '2 处'} />
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {FLAGS.map((f, i) => {
            const o = f.opts.find(x => x.v === p.conf[f.key])!
            return (
              <div key={f.key} className={cn('rounded-lg border px-4 py-3.5', ok ? 'border-line' : 'border-warn/30 bg-warn/[0.03]')}>
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-mono text-xs text-warn">{i === 0 ? '①' : '②'}</span>
                  <span className="text-xs text-ink-3">{f.tag}</span>
                  <span className="text-ink">{f.title}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-3">{f.desc(site)}</p>
                <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-line pt-2.5 text-xs">
                  <span className="text-ink-3">{ok ? '已定' : '当前选择'}</span>
                  <span className="text-ink">{o.label}</span>
                  <span className="text-ink-3">{o.note(site)}</span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {ok && (
        <section>
          <SectionHead title="确认版相对 AI 初稿" aside={diff.length ? `变更 ${diff.length} 项` : '无变更'} />
          <ul className="mt-3 space-y-1.5">
            {diff.map(s => (
              <li key={s.name} className="flex items-center gap-2.5 rounded-md bg-ok/[0.05] px-3 py-2 text-sm">
                <Plus className="size-3.5 text-ok" strokeWidth={2.25} />
                <span className="text-ink">{s.name}</span>
                <span className="num text-ink-3">
                  × {s.qty} {s.unit}
                </span>
                <span className="ml-auto text-xs text-ink-3">{s.basis}</span>
              </li>
            ))}
            {p.conf.spray === 'no' && (
              <li className="flex items-center gap-2.5 rounded-md bg-warn/[0.05] px-3 py-2 text-sm">
                <Minus className="size-3.5 text-warn" strokeWidth={2.25} />
                <span className="text-ink">报价注明 PUE 偏离</span>
                <span className="ml-auto text-xs text-ink-3">年均 {site.pue}</span>
              </li>
            )}
            {ok.note && <li className="rounded-md bg-white/[0.03] px-3 py-2 text-xs text-ink-2">备注：{ok.note}</li>}
          </ul>
        </section>
      )}

      {backs.length > 0 && (
        <section>
          <SectionHead title="按意见修改" aside={`退回 ${backs.length} 次`} />
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
            {backs.map(b => (
              <li key={b.round} className="grid gap-1 px-3.5 py-2.5 text-sm sm:grid-cols-[1fr_auto] sm:items-baseline sm:gap-4">
                <span className="min-w-0 text-ink-2">
                  <span className="mr-2 font-mono text-xs text-ink-3">第 {b.round} 版退回</span>
                  {b.note}
                </span>
                <span className="num text-xs whitespace-nowrap text-ok">
                  已在第 {b.round + 1} 版调整 · {hm(b.at)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** 05 询价清单 · 已有清单 */
export function RfqView({ p }: ViewProps) {
  const N = numsOf(p)
  const back = p.rfq === 'back'
  const [tab, setTab] = useState<'rfq' | 'lib'>('rfq')
  const [row, setRow] = useState<string | null>('cdu')
  return (
    <div className="space-y-6">
      <Band
        items={[
          { k: '选型', v: String(N.list.length), u: '项', note: '确认版' },
          { k: '已有价格', v: String(N.lib.length), u: '项', note: '90 天内有效' },
          { k: '询价', v: String(N.rfq.length), u: '项', note: `${N.suppliers} 家供应商` },
          back
            ? { k: '报价回复', v: `${N.replies}/${N.inquiries}`, note: N.silent.length ? `${N.silent.length} 家超时未回复` : '全部回复' }
            : { k: '报价回复', v: `0/${N.inquiries}`, note: '等待供应商回复', tone: 'warn' },
        ]}
      />
      <Tabs
        label="询价与已有清单"
        value={tab}
        onChange={setTab}
        items={[
          { k: 'rfq', label: '询价清单', n: String(N.rfq.length) },
          { k: 'lib', label: '已有清单', n: String(N.lib.length) },
        ]}
      />
      {tab === 'rfq' ? (
        <div className="thin-scroll overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={TH}>设备</th>
                <th className={cn(TH, 'text-right')}>数量</th>
                <th className={TH}>选用</th>
                <th className={cn(TH, 'text-right')}>单价 · 交期</th>
                <th className={cn(TH, 'text-right')}>小计（万）</th>
              </tr>
            </thead>
            <tbody>
              {N.rfq.map(x => {
                const key = x.s.rfq!
                const q = RFQ[key]
                const replied = q.quotes.filter(z => z.price != null).length
                const opened = back && row === key
                return (
                  <Fragment key={key}>
                    <tr
                      className={cn('border-b border-line', back && 'cursor-pointer transition-colors hover:bg-hover/40')}
                      onClick={() => back && setRow(opened ? null : key)}
                    >
                      <td className={TD}>
                        <div className="flex items-center gap-2">
                          {back && <ChevronDown className={cn('size-3.5 shrink-0 text-ink-3 transition-transform', opened && 'rotate-180')} />}
                          <div className="min-w-0">
                            <div className="text-ink">{x.s.name}</div>
                            <div className="font-mono text-xs text-ink-3">{x.s.model}</div>
                          </div>
                        </div>
                      </td>
                      <td className={cn(TD, 'num text-right whitespace-nowrap text-ink-2')}>
                        {x.s.qty} {x.s.unit}
                      </td>
                      <td className={TD}>
                        <div className={cn('flex items-center gap-1.5 whitespace-nowrap', back ? 'text-ink' : 'text-ink-3')}>
                          {back ? x.pick.sup : '等待回复'}
                          {back && q.why && <span className="size-1.5 rounded-full bg-warn" />}
                        </div>
                        <div className="num text-xs text-ink-3">
                          回复 {back ? replied : 0}/{q.quotes.length}
                        </div>
                      </td>
                      <td className={cn(TD, 'num text-right whitespace-nowrap text-ink-2')}>{back ? `${x.pick.price} 万 · ${x.pick.weeks} 周` : '—'}</td>
                      <td className={cn(TD, 'num text-right text-ink')}>{back ? wan(x.total) : '—'}</td>
                    </tr>
                    {opened && (
                      <tr className="border-b border-line bg-white/[0.015]">
                        <td colSpan={5} className="px-3.5 pt-1 pb-3 pl-9">
                          <ul className="space-y-1.5">
                            {q.quotes.map((z, i) => (
                              <li key={z.sup} className="flex items-center gap-3 text-xs">
                                <span className={cn('w-24 truncate', i === q.pick ? 'text-ink' : 'text-ink-3')}>{z.sup}</span>
                                <span className="num w-20 text-ink-2">{z.price != null ? `${z.price} 万` : '未回复'}</span>
                                <span className="num w-14 text-ink-3">{z.weeks != null ? `${z.weeks} 周` : ''}</span>
                                {i === q.pick && <Pill tone="ok">选用</Pill>}
                                {z.weeks != null && z.weeks > 8 && <Pill tone="warn">交期超 8 周</Pill>}
                              </li>
                            ))}
                          </ul>
                          {q.why && <p className="mt-2 text-xs text-ink-3">{q.why}</p>}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
              <tr className="bg-white/[0.02]">
                <td className={cn(TD, 'text-ink-3')} colSpan={4}>
                  {back ? '询价合计 · 点击一行查看各家报价' : '报价回齐后自动比价：先看交期是否满足 8 周，再选最低价'}
                </td>
                <td className={cn(TD, 'num text-right font-medium text-ink')}>{back ? wan(N.rfqSum) : '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <div className="thin-scroll overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={TH}>设备</th>
                <th className={cn(TH, 'text-right')}>数量</th>
                <th className={cn(TH, 'text-right')}>单价（万）</th>
                <th className={cn(TH, 'text-right')}>小计（万）</th>
                <th className={TH}>价格来源</th>
              </tr>
            </thead>
            <tbody>
              {N.lib.map(x => (
                <tr key={x.s.name} className="border-b border-line">
                  <td className={TD}>
                    <div className="text-ink">{x.s.name}</div>
                    <div className="font-mono text-xs text-ink-3">{x.s.model}</div>
                  </td>
                  <td className={cn(TD, 'num text-right whitespace-nowrap text-ink-2')}>
                    {x.s.qty} {x.s.unit}
                  </td>
                  <td className={cn(TD, 'num text-right text-ink-2')}>{x.s.lib}</td>
                  <td className={cn(TD, 'num text-right text-ink')}>{wan(x.total)}</td>
                  <td className={cn(TD, 'text-xs whitespace-nowrap text-ink-3')}>{x.s.src}</td>
                </tr>
              ))}
              <tr className="bg-white/[0.02]">
                <td className={cn(TD, 'text-ink-3')} colSpan={3}>
                  已有清单合计
                </td>
                <td className={cn(TD, 'num text-right font-medium text-ink')}>{wan(N.libSum)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const SHADE = [1, 0.78, 0.6, 0.46, 0.36, 0.28, 0.21, 0.15, 0.1]

/** 06 报价清单（保利价） */
export function PriceView({ p }: ViewProps) {
  const N = numsOf(p)
  const room = (1 - N.P / p.control) * 100
  const lines = [...N.lines, { k: '管理费与风险预备 · 5%', v: N.fee }]
  return (
    <div className="space-y-8">
      {p.handoff && (
        <Banner tone="ok" title={`已移交合同阶段 · 市场报价 · ${md(p.handoff)} ${hm(p.handoff)}`}>
          <span className="text-xs text-ink-3">市场报价不得低于保利价，低于时走特价审批</span>
        </Banner>
      )}
      <Band
        items={[
          { k: '总成本', v: wan(N.C), u: '万', note: '含管理费与风险预备' },
          { k: '保利毛利率', v: '18', u: '%', note: `毛利 ${wan(N.margin)} 万` },
          { k: '保利价', v: wan(N.P), u: '万', note: '市场报价下限', tone: 'ok' },
          { k: '招标控制价', v: wan(p.control), u: '万', note: `余量 ${room.toFixed(1)}%`, tone: room > 3 ? 'ok' : 'warn' },
        ]}
      />
      <section>
        <SectionHead title="成本构成" aside={`合计 ${wan(N.C)} 万`} />
        <div className="mt-4 flex h-2.5 gap-px overflow-hidden rounded-full" aria-hidden>
          {lines.map((l, i) => (
            <span key={l.k} style={{ width: `${(l.v / N.C) * 100}%`, background: `oklch(0.86 0.12 195 / ${SHADE[i]})` }} />
          ))}
        </div>
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
          {lines.map((l, i) => (
            <li key={l.k} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
              <span className="size-2 shrink-0 rounded-sm" style={{ background: `oklch(0.86 0.12 195 / ${SHADE[i]})` }} />
              <span className="min-w-0 flex-1 text-ink-2">{l.k}</span>
              <span className="num w-14 text-right text-xs text-ink-3">{((l.v / N.C) * 100).toFixed(1)}%</span>
              <span className="num w-20 text-right text-ink">{wan(l.v)}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <SectionHead title="报价清单（保利价）" aside="单位：万元" />
        <div className="thin-scroll mt-3 overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={TH}>分项</th>
                <th className={cn(TH, 'text-right')}>成本（含管理费）</th>
                <th className={cn(TH, 'text-right')}>保利价</th>
              </tr>
            </thead>
            <tbody>
              {N.groups.map(g => (
                <tr key={g.k} className="border-b border-line">
                  <td className={cn(TD, 'text-ink')}>{g.k}</td>
                  <td className={cn(TD, 'num text-right text-ink-2')}>{wan(g.full)}</td>
                  <td className={cn(TD, 'num text-right text-ink')}>{wan(g.price)}</td>
                </tr>
              ))}
              <tr className="bg-white/[0.02]">
                <td className={cn(TD, 'text-ink-3')}>合计</td>
                <td className={cn(TD, 'num text-right text-ink-2')}>{wan(N.C)}</td>
                <td className={cn(TD, 'num text-right font-medium text-accent')}>{wan(N.P)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-3">保利价 = 含管理费的成本 ÷ (1 − 18%)。方舱类保利毛利率由公司统一设定，项目上不单独调整。</p>
      </section>
    </div>
  )
}
