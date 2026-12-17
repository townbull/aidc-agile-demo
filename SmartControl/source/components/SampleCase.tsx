import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Check, ChevronRight } from 'lucide-react'
import type { Cab } from '../model/calc'
import { IsoCabs } from './Iso'
import { cn } from './ui'

export type SampleStat = { k: string; v: string; u: string; tip: string }

const STEPS = ['点「试试」填入样例', '创建项目', '确认两次，出保利价']

/**
 * 首页右侧的群控方案样例：一个已走完的演示项目（澜湾数据中心一期）在「03 技术参数确认」排出的群控柜。
 * 标题说明这是什么；柜子悬停、点选看选型依据；底部一行体验路线随左侧输入框的状态推进。只有「看全过程」一个出口，操作都在左侧。
 */
export function SampleCase({
  project,
  cabs,
  wall,
  stats,
  step,
}: {
  project: { id: string; name: string }
  cabs: Cab[]
  wall: number
  stats: SampleStat[]
  /** 0：还没填好；1：已填好，下一步创建项目 */
  step: 0 | 1
}) {
  const [active, setActive] = useState<string | null>(null)
  const cab = cabs.find(c => c.id === active) ?? null
  const cnt = (k: string) => cabs.filter(c => c.kind === k).length
  return (
    <figure className="relative rounded-xl border border-line bg-panel/70 p-5 shadow-edge sm:p-6">
      <figcaption className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="rounded-sm border border-accent/40 bg-accent/[0.06] px-1.5 text-[11px] leading-5 text-accent">样例成果</span>
            <span className="text-xs text-ink-3">已完成的演示项目 · 只读</span>
          </div>
          <h2 className="mt-2 text-base font-medium text-ink">{project.name}</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-3">「03 技术参数确认」按选型规则排出的群控柜</p>
        </div>
        <Link to={`/p/${project.id}`} title="打开这个项目，看 6 个节点的对话、产出和两次人工确认" className="inline-flex shrink-0 items-center gap-1 text-xs text-ink-3 transition-colors hover:text-accent">
          看全过程 <ArrowUpRight className="size-3.5" />
        </Link>
      </figcaption>

      <IsoCabs cabs={cabs} wall={wall} active={active} onActive={setActive} intro className="mt-4" />
      <div aria-live="polite" className="mt-1 min-h-[52px] rounded-lg bg-white/[0.025] px-3 py-2 text-xs leading-relaxed">
        {cab ? (
          <>
            <div className="flex flex-wrap items-center gap-x-2">
              <span className="font-mono text-accent">{cab.id}</span>
              <span className="text-ink">{cab.name}</span>
              <span className="num font-mono text-ink-3">
                {cab.w}×{cab.d}×{cab.h}
              </span>
              {cab.std ? <span className="text-ok">标柜</span> : <span className="text-warn">非标</span>}
            </div>
            <div className="num text-ink-3">
              {cab.load} · 点位（含冗余）DI {cab.pts.DI} · AI {cab.pts.AI} · DO {cab.pts.DO} · AO {cab.pts.AO}
              {cab.why && <span className="text-warn"> · 非标原因：{cab.why}</span>}
            </div>
          </>
        ) : (
          <>
            <div className="num font-mono text-ink-2">
              共 {cabs.length} 台：主控 ×{cnt('main')} · 水泵 ×{cnt('pump')} · 冷却塔 ×{cnt('tower')} · 阀门箱 ×{cnt('valve')}
            </div>
            <div className="text-ink-3">把鼠标移到柜子上（手机上点一下），看它带哪些设备、多少点位，为什么是标柜或非标。</div>
          </>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line pt-4">
        {stats.map(s => (
          <div key={s.k} title={s.tip} className="px-4 first:pl-0">
            <div className="text-xs text-ink-3">{s.k}</div>
            <div className="num mt-1 flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-xl font-medium text-ink">{s.v}</span>
              <span className="text-xs text-ink-3">{s.u}</span>
            </div>
          </div>
        ))}
      </div>

      <ol aria-label="体验路线" className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-line pt-3 text-xs">
        <li className="mr-1 text-ink-3">自己试一次</li>
        {STEPS.map((t, i) => {
          const state = i < step ? 'done' : i === step ? 'now' : 'next'
          return (
            <Fragment key={t}>
              {i > 0 && (
                <li aria-hidden className="text-ink-3/60">
                  <ChevronRight className="size-3" />
                </li>
              )}
              <li aria-current={state === 'now' ? 'step' : undefined} className={cn('inline-flex items-center gap-1 transition-colors duration-300', state === 'done' ? 'text-ok' : state === 'now' ? 'text-accent' : 'text-ink-3')}>
                {state === 'done' ? <Check className="size-3" strokeWidth={2.5} /> : <span className="font-mono">{i + 1}</span>}
                {t}
              </li>
            </Fragment>
          )
        })}
      </ol>
    </figure>
  )
}
