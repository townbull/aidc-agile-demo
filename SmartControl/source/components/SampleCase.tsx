import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react'
import type { Cab } from '../model/calc'
import { IsoCabs } from './Iso'
import { Button, Label, cn } from './ui'

export type SampleStat = { k: string; v: string; u: string; to: string; tip: string }

const STEPS = [
  { t: '填入样例商机', d: '点「试试」，带上海岳医疗的 4 份图纸和招标文件' },
  { t: '创建商机', d: 'AI 拆图纸、算点表、选控制器和柜体，每一步都标出处' },
  { t: '确认两次', d: '补充商机信息、确认软硬件需求由你拍板，随后自动询价、定价，出保利价' },
]

/**
 * 首页右侧的群控方案样例：一个已走完的演示项目（澜湾数据中心一期）在「03 技术参数确认」排出的群控柜。
 * 标题说明这是什么；柜子悬停、点选看选型依据；三个数字点开看对应节点的产出；底部三步引导用户自己走一遍（随左侧输入框的状态推进）。
 */
export function SampleCase({
  project,
  cabs,
  wall,
  stats,
  step,
  onTry,
  onCreate,
}: {
  project: { id: string; name: string }
  cabs: Cab[]
  wall: number
  stats: SampleStat[]
  /** 0：还没填商机；1：已填好，下一步创建商机 */
  step: 0 | 1
  onTry: () => void
  onCreate: () => void
}) {
  const [active, setActive] = useState<string | null>(null)
  const cab = cabs.find(c => c.id === active) ?? null
  const cnt = (k: string) => cabs.filter(c => c.kind === k).length
  return (
    <figure className="relative rounded-xl border border-line bg-panel/70 shadow-edge">
      <figcaption className="flex items-start justify-between gap-3 border-b border-line px-5 pt-4 pb-3.5 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="rounded-sm border border-accent/40 bg-accent/[0.06] px-1.5 text-[11px] leading-5 text-accent">样例成果</span>
            <span className="text-xs text-ink-3">已完成的演示项目 · 只读</span>
          </div>
          <h2 className="mt-2 text-base font-medium text-ink">{project.name}</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-3">平台从暖通图纸一路做到保利价。下面是「03 技术参数确认」按选型规则排出的群控柜。</p>
        </div>
        <Link
          to={`/p/${project.id}`}
          title="打开这个项目，看 6 个节点的对话、产出和两次人工确认"
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-line px-2.5 text-xs text-ink-2 transition-colors hover:border-accent/50 hover:text-accent"
        >
          看全过程 <ArrowUpRight className="size-3.5" />
        </Link>
      </figcaption>

      <div className="px-5 pt-4 sm:px-6">
        <IsoCabs cabs={cabs} wall={wall} active={active} onActive={setActive} intro />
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
        <div className="mt-3 grid grid-cols-3 divide-x divide-line border-t border-line pt-3">
          {stats.map(s => (
            <Link key={s.k} to={s.to} title={s.tip} className="group -my-1 rounded-md px-3 py-1 transition-colors first:pl-0 hover:bg-white/[0.03] sm:px-4">
              <div className="flex items-center gap-1 text-xs text-ink-3 transition-colors group-hover:text-accent">
                {s.k}
                <ArrowUpRight className="size-3 opacity-50 transition-opacity group-hover:opacity-100" />
              </div>
              <div className="num mt-1 flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-xl font-medium text-ink">{s.v}</span>
                <span className="text-xs text-ink-3">{s.u}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-4 border-t border-line px-5 py-4 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <Label>自己走一遍 · 3 步</Label>
          {step === 0 ? (
            <Button size="sm" variant="primary" onClick={onTry}>
              填入样例商机 <ArrowRight className="size-3.5" strokeWidth={2} />
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={onCreate}>
              创建商机 <ArrowRight className="size-3.5" strokeWidth={2} />
            </Button>
          )}
        </div>
        <ol className="mt-3 grid gap-2 sm:grid-cols-3">
          {STEPS.map((s, i) => {
            const state = i < step ? 'done' : i === step ? 'now' : 'next'
            return (
              <li key={s.t} aria-current={state === 'now' ? 'step' : undefined} className={cn('rounded-lg border px-3 py-2.5 transition-colors duration-300', state === 'now' ? 'border-accent/45 bg-accent/[0.05]' : 'border-line')}>
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={cn(
                      'grid size-4 shrink-0 place-items-center rounded-full font-mono text-[10px] transition-colors duration-300',
                      state === 'done' ? 'bg-ok text-void' : state === 'now' ? 'bg-accent text-on-accent' : 'border border-line-strong text-ink-3',
                    )}
                  >
                    {state === 'done' ? <Check className="size-2.5" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={state === 'next' ? 'text-ink-2' : 'text-ink'}>{s.t}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-3">{s.d}</p>
              </li>
            )
          })}
        </ol>
      </div>
    </figure>
  )
}
