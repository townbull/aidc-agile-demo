/** 右侧面板：自动检查的结果、相对已发布版本的改动。 */
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Crosshair, RotateCcw, Save, Undo2 } from 'lucide-react'
import { cn } from '../ui'
import { BUMP_ZH, bumpOf, describe, nextVersion, type Op, type Target } from '../../model/schema'
import type { Cat, Issue, Level } from '../../model/schemaCheck'
import { revertOp } from '../../model/schemaEdit'
import { useEditor, type Sel } from './context'
import { Btn, Empty, LevelIcon, Select } from './kit'

export function selOf(t: Target): Sel {
  switch (t.kind) {
    case 'type':
      return { kind: 'type', key: t.key }
    case 'prop':
      return { kind: 'type', key: t.key, tab: 'props', prop: t.id }
    case 'link':
      return { kind: 'link', key: t.key }
    case 'action':
      return { kind: 'action', key: t.key }
    case 'constraint':
      return { kind: 'type', key: t.type, tab: 'constraints', item: t.id }
    case 'index':
      return { kind: 'type', key: t.type, tab: 'indexes', item: t.id }
    default:
      return { kind: 'overview' }
  }
}

const LEVELS: [Level, string][] = [
  ['error', '错误'],
  ['warning', '警告'],
  ['info', '提示'],
]
const CATS: Cat[] = ['结构', '数据', '影响', '业务', '建议']

function IssueCard({ i }: { i: Issue }) {
  const { edit, go, isNew, ops } = useEditor()
  const [open, setOpen] = useState(false)
  return (
    <li className="rounded-lg border border-line bg-white/[0.015] px-3 py-2.5">
      <div className="flex items-start gap-2">
        <LevelIcon level={i.level} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="text-xs leading-relaxed text-ink">{i.title}</div>
          {i.detail && <div className="mt-0.5 text-[11px] leading-relaxed text-ink-3">{i.detail}</div>}
          {i.examples && i.examples.length > 0 && (
            <>
              <button type="button" onClick={() => setOpen(v => !v)} className="mt-1 inline-flex items-center gap-0.5 text-[11px] text-ink-3 hover:text-ink">
                {open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}例子 {i.examples.length}
              </button>
              {open && (
                <ul className="mt-1 space-y-0.5 text-[11px] leading-relaxed text-ink-2">
                  {i.examples.map((e, k) => (
                    <li key={k} className="break-all">
                      · {e}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <span className="rounded-sm bg-white/[0.05] px-1 text-[10px] leading-4 text-ink-3">{i.cat}</span>
            {ops.length > 0 && isNew(i.id) && <span className="rounded-sm bg-accent/15 px-1 text-[10px] leading-4 text-accent">本次改动带来</span>}
            {i.target.kind !== 'schema' && (
              <Btn tone="ghost" onClick={() => go(selOf(i.target))} className="h-6 px-1.5">
                <Crosshair className="size-3" /> 定位
              </Btn>
            )}
            {i.fixes?.map(f => (
              <Btn key={f.label} tone="line" onClick={() => edit(f.run)} className="h-6 border-accent/40 px-2 text-accent hover:text-accent">
                {f.label}
              </Btn>
            ))}
          </div>
        </div>
      </div>
    </li>
  )
}

export function IssuesPanel() {
  const { analysis } = useEditor()
  const [lv, setLv] = useState<Level | ''>('')
  const [cat, setCat] = useState('')
  const counts = { error: 0, warning: 0, info: 0 } as Record<Level, number>
  for (const i of analysis.issues) counts[i.level]++
  const list = analysis.issues.filter(i => (!lv || i.level === lv) && (!cat || i.cat === cat))
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-4 py-2.5">
        {LEVELS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setLv(lv === k ? '' : k)}
            className={cn('inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors', lv === k ? 'border-ink-3 bg-hover text-ink' : 'border-line text-ink-2 hover:text-ink')}
          >
            <LevelIcon level={k} />
            {label}
            <span className="num font-mono text-ink-3">{counts[k]}</span>
          </button>
        ))}
        <Select value={cat} options={[['', '全部类别'], ...CATS.map(c => [c, c] as [string, string])]} onChange={setCat} className="ml-auto w-24 [&_select]:h-7" ariaLabel="类别" />
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {list.length ? (
          <ul className="space-y-2">
            {list.map(i => (
              <IssueCard key={i.id} i={i} />
            ))}
          </ul>
        ) : (
          <Empty>{analysis.issues.length ? '这个筛选下没有' : '没有发现问题'}</Empty>
        )}
      </div>
    </div>
  )
}

const OP_KIND: Record<string, string> = { add: '新增', remove: '删除', set: '修改' }

export function ChangesPanel({ onPublish, onDiscard, onSave, saved }: { onPublish: () => void; onDiscard: () => void; onSave: () => void; saved: boolean }) {
  const { base, draft, ops, edit, go, analysis } = useEditor()
  const bump = useMemo(() => bumpOf(ops, draft), [ops, draft])
  const groups = useMemo(() => {
    const g: Record<string, Op[]> = { add: [], remove: [], set: [] }
    for (const o of ops) g[o.op].push(o)
    return g
  }, [ops])
  const where = (o: Op): Sel | null => {
    if (o.op === 'remove' && (o.coll === 'objectTypes' || o.coll === 'linkTypes' || o.coll === 'actionTypes')) return null
    if (o.coll === 'objectTypes') return { kind: 'type', key: o.key ?? o.value?.key }
    if (o.coll === 'properties') return { kind: 'type', key: o.owner!, tab: 'props', prop: o.op === 'remove' ? undefined : (o.key ?? o.value?.id) }
    if (o.coll === 'linkTypes') return { kind: 'link', key: o.key ?? o.value?.key }
    if (o.coll === 'actionTypes') return { kind: 'action', key: o.key ?? o.value?.key }
    if (o.coll === 'constraints') {
      const c = o.value ?? draft.constraints.find(x => x.id === o.key)
      return c ? { kind: 'type', key: c.type, tab: 'constraints', item: c.id } : null
    }
    if (o.coll === 'indexes') {
      const x = o.value ?? draft.indexes.find(y => y.id === o.key)
      return x ? { kind: 'type', key: x.type, tab: 'indexes', item: x.id } : null
    }
    return null
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-line px-4 py-3">
        <div className="text-xs leading-relaxed text-ink-2">
          {ops.length ? (
            <>
              相对已发布的 <span className="font-mono text-ink">{base.version}</span>：{ops.length} 处改动。发布后版本{' '}
              <span className="font-mono text-accent">{bump ? nextVersion(base.version, bump) : base.version}</span>
              {bump && `（${BUMP_ZH[bump]}）`}
            </>
          ) : (
            <>草稿与已发布的 {base.version} 版相同。</>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="primary" disabled={!ops.length} onClick={onPublish}>
            发布…
          </Btn>
          <Btn disabled={!ops.length} onClick={onSave} title="把当前草稿另存为保存点（Ctrl+S）">
            <Save className="size-3.5" /> {saved ? '已保存' : '保存…'}
          </Btn>
          <Btn disabled={!ops.length} onClick={onDiscard} title="回到已发布版本；放弃前的草稿会自动保存，可在「保存与回退」里找回">
            <RotateCcw className="size-3.5" /> 放弃全部改动
          </Btn>
          {analysis.blocking > 0 && <span className="self-center text-[11px] text-danger">有 {analysis.blocking} 个错误，修正后才能发布</span>}
        </div>
      </div>
      <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
        {!ops.length && <Empty>还没有改动。在左边选一个对象类型、链接类型或动作开始编辑。</Empty>}
        {(['add', 'remove', 'set'] as const).map(k =>
          groups[k].length ? (
            <div key={k}>
              <div className="mb-1.5 text-[11px] text-ink-3">
                {OP_KIND[k]} {groups[k].length}
              </div>
              <ul className="space-y-1">
                {groups[k].map((o, i) => {
                  const w = where(o)
                  return (
                    <li key={i} className="group flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-hover/60">
                      <span className={cn('mt-1 size-1.5 shrink-0 rounded-full', k === 'add' ? 'bg-ok' : k === 'remove' ? 'bg-danger' : 'bg-accent')} />
                      <button type="button" disabled={!w} onClick={() => w && go(w)} className="min-w-0 flex-1 text-left text-xs leading-relaxed break-words text-ink-2 enabled:hover:text-ink">
                        {describe(o, base, draft)}
                      </button>
                      <button type="button" title="撤销这处改动" aria-label="撤销这处改动" onClick={() => edit(s => revertOp(s, base, o))} className="grid size-6 shrink-0 place-items-center rounded text-ink-3 hover:bg-hover hover:text-ink">
                        <Undo2 className="size-3.5" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null,
        )}
      </div>
    </div>
  )
}
