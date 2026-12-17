/** 左侧目录：搜索、筛选，对象类型（按领域分组，产品的子类型按基础属性分组）、链接类型、动作类型、约束、索引；以及结构概况页。 */
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Search, X } from 'lucide-react'
import { cn } from '../ui'
import { CONSTRAINT_KINDS, INDEX_KINDS, typeMap, type ObjectType } from '../../model/schema'
import { useEditor, type Sel } from './context'
import { Btn, Marks, Tag } from './kit'
import { NewActionDialog, NewLinkDialog, NewTypeDialog } from './Dialogs'
import { timeText } from '../../model/files'
import type { SavePoint } from '../../model/workspace'

type Hit = { sel: Sel; label: string; sub: string; kind: string }

function useSearch(q: string): Hit[] {
  const { draft } = useEditor()
  return useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    const has = (...xs: string[]) => xs.some(x => x && x.toLowerCase().includes(s))
    const tm = typeMap(draft)
    const out: Hit[] = []
    for (const t of draft.objectTypes) if (has(t.key, t.zh, t.desc)) out.push({ sel: { kind: 'type', key: t.key }, label: t.zh, sub: t.key, kind: '类型' })
    for (const t of draft.objectTypes)
      for (const p of t.properties) if (has(p.name, p.id, p.desc, p.unit)) out.push({ sel: { kind: 'type', key: t.key, tab: 'props', prop: p.id }, label: `${t.zh} › ${p.name}`, sub: p.type + (p.desc ? ` · ${p.desc}` : ''), kind: '属性' })
    for (const l of draft.linkTypes) if (has(l.key, l.zh, l.desc)) out.push({ sel: { kind: 'link', key: l.key }, label: l.zh, sub: l.key, kind: '链接' })
    for (const a of draft.actionTypes)
      if (has(a.key, a.zh, a.desc, ...a.parameters.map(p => p.name))) out.push({ sel: { kind: 'action', key: a.key }, label: a.zh, sub: a.key, kind: '动作' })
    for (const x of draft.indexes) if (has(x.name, x.desc)) out.push({ sel: { kind: 'type', key: x.type, tab: 'indexes', item: x.id }, label: `${tm.get(x.type)?.zh} › ${x.name}`, sub: INDEX_KINDS[x.kind], kind: '索引' })
    for (const c of draft.constraints)
      if (has(c.desc, c.pattern, ...c.values)) out.push({ sel: { kind: 'type', key: c.type, tab: 'constraints', item: c.id }, label: `${tm.get(c.type)?.zh} › ${CONSTRAINT_KINDS[c.kind]}`, sub: c.desc || c.values.slice(0, 4).join('、'), kind: '约束' })
    return out.slice(0, 80)
  }, [q, draft])
}

const BASIC_ORDER = ['整机', '零件', '软硬一体', '软件', '系统', '服务', '柜体清单模版使用', '']

export function Navigator({ onPick }: { onPick?: () => void }) {
  const ed = useEditor()
  const { draft, sel, go, marksOf, changeOf, facts } = ed
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'issue' | 'changed'>('all')
  const [openSub, setOpenSub] = useState<Record<string, boolean>>({})
  const [dlg, setDlg] = useState<'type' | 'link' | 'action' | null>(null)
  const hits = useSearch(q)
  const pick = (s: Sel) => {
    go(s)
    onPick?.()
  }
  const keep = (key: string) => {
    if (filter === 'all') return true
    const m = marksOf(key)
    return filter === 'issue' ? m.err + m.warn > 0 : !!changeOf(key)
  }
  const tops = draft.objectTypes.filter(t => !t.parent)
  const subsOf = (k: string) => draft.objectTypes.filter(t => t.parent === k)
  const domains = [...new Set(tops.map(t => t.domain))]
  const active = (k: string, kind: string) => sel.kind === kind && 'key' in sel && sel.key === k

  const row = (t: ObjectType, depth = 0) => {
    const subs = subsOf(t.key)
    const visibleSubs = subs.filter(x => keep(`type:${x.key}`))
    if (!keep(`type:${t.key}`) && !visibleSubs.length) return null
    const m = marksOf(`type:${t.key}`)
    const open = openSub[t.key] ?? (filter !== 'all' || (sel.kind === 'type' && subs.some(x => x.key === sel.key)))
    return (
      <div key={t.key}>
        <div className={cn('group flex items-center rounded-md transition-colors', active(t.key, 'type') ? 'bg-accent/[0.09]' : 'hover:bg-hover')} style={{ paddingLeft: depth * 12 }}>
          {subs.length ? (
            <button type="button" aria-label={open ? '收起子类型' : '展开子类型'} onClick={() => setOpenSub(o => ({ ...o, [t.key]: !open }))} className="grid size-6 shrink-0 place-items-center text-ink-3 hover:text-ink">
              {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
            </button>
          ) : (
            <span className="w-6 shrink-0" />
          )}
          <button type="button" onClick={() => pick({ kind: 'type', key: t.key })} className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pr-2 text-left">
            <span className={cn('truncate text-xs', active(t.key, 'type') ? 'text-accent' : 'text-ink')}>{t.zh || t.key}</span>
            {t.abstract && <span className="text-[10px] text-ink-3">接口</span>}
            <span className="num shrink-0 font-mono text-[10px] text-ink-3">{facts.total.get(t.key) ?? 0}</span>
            <Marks err={m.err} warn={m.warn} change={changeOf(`type:${t.key}`)} />
          </button>
        </div>
        {open && subs.length > 0 && (
          <div className="mb-1 ml-3 border-l border-line pl-1">
            {BASIC_ORDER.map(g => {
              const members = visibleSubs.filter(x => (x.hics?.basic ?? '') === g)
              if (!members.length) return null
              return (
                <div key={g}>
                  {subs.some(x => x.hics) && <div className="px-2 pt-1.5 pb-0.5 text-[10px] text-ink-3">{g || 'Excel 条目'}</div>}
                  {members.map(x => row(x, 0))}
                </div>
              )
            })}
            {visibleSubs.filter(x => !BASIC_ORDER.includes(x.hics?.basic ?? '')).map(x => row(x, 0))}
          </div>
        )}
      </div>
    )
  }
  const section = (title: string, n: number, onAdd: (() => void) | null, children: React.ReactNode) => (
    <section>
      <div className="mb-1 flex items-center gap-2 px-1">
        <span className="font-mono text-[11px] tracking-[0.08em] text-ink-3 uppercase">{title}</span>
        <span className="num font-mono text-[11px] text-ink-3">{n}</span>
        {onAdd && (
          <button type="button" aria-label={`新建${title}`} title={`新建${title}`} onClick={onAdd} className="ml-auto grid size-6 place-items-center rounded text-ink-3 hover:bg-hover hover:text-ink">
            <Plus className="size-3.5" />
          </button>
        )}
      </div>
      {children}
    </section>
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-line px-3 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-3" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="搜索类型、属性、链接、动作、索引…"
            aria-label="搜索本体结构"
            className="h-8 w-full rounded-md border border-line-strong bg-sunken pr-7 pl-8 text-xs text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none"
          />
          {q && (
            <button type="button" aria-label="清空搜索" onClick={() => setQ('')} className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-ink-3 hover:text-ink">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        {!q && (
          <div className="flex gap-1">
            {(
              [
                ['all', '全部'],
                ['issue', '有问题'],
                ['changed', '已改动'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} className={cn('h-6 rounded-full border px-2.5 text-[11px] transition-colors', filter === k ? 'border-accent/50 text-accent' : 'border-line text-ink-3 hover:text-ink')}>
                {l}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {q ? (
          hits.length ? (
            <ul className="space-y-0.5">
              {hits.map((h, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => {
                      pick(h.sel)
                    }}
                    className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-hover"
                  >
                    <Tag className="mt-px">{h.kind}</Tag>
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-ink">{h.label}</span>
                      <span className="block truncate text-[11px] text-ink-3">{h.sub}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2 py-4 text-center text-xs text-ink-3">没有找到“{q}”</p>
          )
        ) : (
          <div className="space-y-5">
            <button type="button" onClick={() => pick({ kind: 'overview' })} className={cn('w-full rounded-md px-2 py-1.5 text-left text-xs transition-colors', sel.kind === 'overview' ? 'bg-accent/[0.09] text-accent' : 'text-ink-2 hover:bg-hover hover:text-ink')}>
              结构概况
            </button>
            {section(
              '对象类型',
              draft.objectTypes.length,
              () => setDlg('type'),
              <div className="space-y-2">
                {domains.map(d => {
                  const rows = tops.filter(t => t.domain === d).map(t => row(t))
                  if (!rows.some(Boolean)) return null
                  return (
                    <div key={d}>
                      <div className="px-2 pb-0.5 text-[10px] text-ink-3">{d || '（无领域）'}</div>
                      {rows}
                    </div>
                  )
                })}
              </div>,
            )}
            {section(
              '链接类型',
              draft.linkTypes.length,
              () => setDlg('link'),
              <div>
                {draft.linkTypes
                  .filter(l => keep(`link:${l.key}`))
                  .map(l => {
                    const m = marksOf(`link:${l.key}`)
                    return (
                      <button
                        key={l.key}
                        type="button"
                        onClick={() => pick({ kind: 'link', key: l.key })}
                        className={cn('flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors', active(l.key, 'link') ? 'bg-accent/[0.09]' : 'hover:bg-hover')}
                      >
                        <span className={cn('truncate text-xs', active(l.key, 'link') ? 'text-accent' : 'text-ink')}>{l.zh || l.key}</span>
                        {l.containment && <span className="text-[10px] text-ink-3">下层</span>}
                        <span className="num shrink-0 font-mono text-[10px] text-ink-3">{facts.links.get(l.key) ?? 0}</span>
                        <Marks err={m.err} warn={m.warn} change={changeOf(`link:${l.key}`)} />
                      </button>
                    )
                  })}
              </div>,
            )}
            {section(
              '动作类型',
              draft.actionTypes.length,
              () => setDlg('action'),
              <div>
                {draft.actionTypes
                  .filter(a => keep(`action:${a.key}`))
                  .map(a => {
                    const m = marksOf(`action:${a.key}`)
                    return (
                      <button
                        key={a.key}
                        type="button"
                        onClick={() => pick({ kind: 'action', key: a.key })}
                        className={cn('flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors', active(a.key, 'action') ? 'bg-accent/[0.09]' : 'hover:bg-hover')}
                      >
                        <span className={cn('truncate text-xs', active(a.key, 'action') ? 'text-accent' : 'text-ink')}>{a.zh || a.key}</span>
                        {a.runnable && <span className="text-[10px] text-ink-3">可试算</span>}
                        <Marks err={m.err} warn={m.warn} change={changeOf(`action:${a.key}`)} />
                      </button>
                    )
                  })}
              </div>,
            )}
            {section(
              '约束与索引',
              draft.constraints.length + draft.indexes.length,
              null,
              <div>
                {(
                  [
                    ['constraints', '约束', draft.constraints.length],
                    ['indexes', '索引', draft.indexes.length],
                  ] as const
                ).map(([k, l, n]) => (
                  <button key={k} type="button" onClick={() => pick({ kind: k })} className={cn('flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors', sel.kind === k ? 'bg-accent/[0.09] text-accent' : 'text-ink hover:bg-hover')}>
                    全部{l}
                    <span className="num font-mono text-[10px] text-ink-3">{n}</span>
                  </button>
                ))}
              </div>,
            )}
          </div>
        )}
      </div>
      {dlg === 'type' && <NewTypeDialog onClose={() => setDlg(null)} />}
      {dlg === 'link' && <NewLinkDialog onClose={() => setDlg(null)} />}
      {dlg === 'action' && <NewActionDialog onClose={() => setDlg(null)} />}
    </div>
  )
}

export function Overview({
  onVersions,
  onRepo,
  onPublish,
  connected,
  connName,
  savesCount,
  lastSave,
  savedNow,
  onSave,
  onSaves,
  onExport,
  onImport,
  onReport,
}: {
  onVersions: () => void
  onRepo: () => void
  onPublish: () => void
  connected: boolean
  connName: string
  savesCount: number
  lastSave: SavePoint | null
  savedNow: boolean
  onSave: () => void
  onSaves: () => void
  onExport: () => void
  onImport: () => void
  onReport: () => void
}) {
  const { draft, base, ops, analysis, facts, data, scope, go } = useEditor()
  const props = draft.objectTypes.reduce((a, t) => a + t.properties.length, 0)
  const counts = { error: 0, warning: 0, info: 0 }
  for (const i of analysis.issues) counts[i.level]++
  const stats: [string, number | string][] = [
    ['对象类型', draft.objectTypes.filter(t => !t.parent).length],
    ['子类型', draft.objectTypes.filter(t => t.parent).length],
    ['属性', props],
    ['链接类型', draft.linkTypes.length],
    ['动作类型', draft.actionTypes.length],
    ['约束', draft.constraints.length],
    ['索引', draft.indexes.length],
    ['对象 / 链接', `${data.objects.length} / ${data.links.length}`],
  ]
  return (
    <div className="space-y-6 px-5 py-5 lg:px-8">
      <div>
        <div className="font-mono text-xs tracking-[0.08em] text-ink-3 uppercase">Ontology Schema</div>
        <h2 className="mt-1 text-lg font-medium text-ink">{draft.title}</h2>
        <p className="mt-1 max-w-[720px] text-xs leading-relaxed text-ink-3">{draft.desc}</p>
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        {stats.map(([k, v]) => (
          <div key={k} className="bg-panel px-4 py-3">
            <div className="text-xs text-ink-3">{k}</div>
            <div className="num mt-1 text-lg font-medium text-ink">{v}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-line px-4 py-3">
          <div className="text-xs text-ink-3">版本</div>
          <div className="mt-1 font-mono text-sm text-ink">{base.version}</div>
          <div className="mt-1 text-xs text-ink-2">{ops.length ? `草稿有 ${ops.length} 处改动` : '草稿没有改动'}</div>
          <div className="mt-2 flex gap-1.5">
            <Btn onClick={onVersions}>版本记录</Btn>
            {ops.length > 0 && (
              <Btn tone="primary" onClick={onPublish}>
                发布…
              </Btn>
            )}
          </div>
        </div>
        <div className="rounded-lg border border-line px-4 py-3">
          <div className="text-xs text-ink-3">自动检查</div>
          <div className="num mt-1 text-sm text-ink">
            <span className={counts.error ? 'text-danger' : ''}>错误 {counts.error}</span> · <span className={counts.warning ? 'text-warn' : ''}>警告 {counts.warning}</span> · 提示 {counts.info}
          </div>
          <div className="mt-1 text-xs text-ink-2">错误会阻止发布；警告和提示帮助发现冲突、数据问题和优化点。</div>
        </div>
        <div className="rounded-lg border border-line px-4 py-3">
          <div className="text-xs text-ink-3">数据来源</div>
          <div className="mt-1 text-sm break-all text-ink">{scope === 'full' ? connName || '已连接仓库（完整结构）' : '公开演示（公开部分）'}</div>
          <div className="mt-1 text-xs text-ink-2">{scope === 'full' ? '读取的是仓库里的最新结构和数据（完整结构）。可以保存多个连接，随时切换。' : '不公开的类型、属性不显示；连接仓库（发布时也可以在发布窗口里连接）后可以编辑全部，并一键发布到 GitHub。'}</div>
          <div className="mt-2">
            <Btn onClick={onRepo}>{connected ? '仓库连接管理' : '连接仓库'}</Btn>
          </div>
        </div>
        <div className="rounded-lg border border-line px-4 py-3">
          <div className="text-xs text-ink-3">保存与回退</div>
          <div className="mt-1 text-sm text-ink">{savesCount ? `${savesCount} 个保存点` : '还没有保存点'}</div>
          <div className="mt-1 text-xs text-ink-2">
            {ops.length ? (savedNow ? '当前草稿已保存。' : '当前草稿还没存成保存点（已自动暂存在浏览器里）。') : '草稿没有改动。'}
            {lastSave && ` 最近一次：「${lastSave.name}」，${timeText(lastSave.at)}。`}
          </div>
          <div className="mt-2 flex gap-1.5">
            <Btn tone="primary" disabled={!ops.length} onClick={onSave}>
              保存…
            </Btn>
            <Btn onClick={onSaves}>回退…</Btn>
          </div>
        </div>
        <div className="rounded-lg border border-line px-4 py-3 md:col-span-2">
          <div className="text-xs text-ink-3">导出、导入与报告</div>
          <div className="mt-1 text-xs text-ink-2">「导出画布」把当前画布的全部要素（完整结构、未发布的改动、保存点、检查结果，附 Excel 可打开的要素表格和报告）打成一个 zip，换电脑或交给别人后用「导入画布」恢复。报告可以生成 PDF、Word、网页或 Markdown。</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Btn onClick={onExport}>导出画布（zip）</Btn>
            <Btn onClick={onImport}>导入画布…</Btn>
            <Btn onClick={onReport}>生成报告…</Btn>
          </div>
        </div>
      </div>
      <div>
        <div className="mb-2 font-mono text-xs tracking-[0.08em] text-ink-3 uppercase">怎么用</div>
        <ol className="grid gap-2 text-xs leading-relaxed text-ink-2 md:grid-cols-2">
          {[
            ['查看、检索', '左边按领域列出对象类型（产品的 100 个子类型按基础属性分组）、链接类型、动作类型；顶上的搜索能找到属性、索引和约束。'],
            ['编辑', '改名称、类型、单位、说明；在属性详情里勾必填、唯一、可选值、数值范围、格式，以及精确查找、文本包含索引；组合唯一和全文索引在类型的「约束」「索引」页加。'],
            ['检查', '每次改动后自动检查：结构冲突、现有数据是否满足新约束、改动会让哪些数据不再输出、业务规则（如匹配规则被前面的条件挡住）。很多问题可以一键修正。'],
            ['保存与回退', '草稿随时自动暂存在浏览器里。「保存」（Ctrl+S）把草稿另存为保存点，「保存与回退」里可以回退到任一保存点；回退、导入、放弃前的草稿都会自动保存一份。'],
            ['发布', '右侧「改动」列出相对已发布版本的每一处改动，可逐条撤销。发布时自动定版本号，直接提交到 GitHub 的 aidc-agile 仓库：仓库严格按发布包更新 data/、重建给 AI 用的数据集，发布说明写进那次 git 提交的说明。'],
            ['导出、导入、报告', '「文件」菜单：导出画布（zip）、导入画布，生成 PDF、Word、网页或 Markdown 报告。「仓库连接」里可以保存多个仓库或分支的连接，测试、切换、清除令牌。'],
          ].map(([t, d], i) => (
            <li key={t} className="rounded-lg border border-line px-3 py-2.5">
              <span className="mr-1.5 font-mono text-accent">{i + 1}</span>
              <span className="text-ink">{t}</span>
              <p className="mt-1 text-ink-3">{d}</p>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <div className="mb-2 font-mono text-xs tracking-[0.08em] text-ink-3 uppercase">对象最多的类型</div>
        <div className="flex flex-wrap gap-1.5">
          {draft.objectTypes
            .filter(t => !t.abstract)
            .sort((a, b) => (facts.own.get(b.key) ?? 0) - (facts.own.get(a.key) ?? 0))
            .slice(0, 14)
            .map(t => (
              <button key={t.key} type="button" onClick={() => go({ kind: 'type', key: t.key })} className="inline-flex h-6 items-center gap-1.5 rounded-full border border-line px-2.5 text-xs text-ink-2 transition-colors hover:border-ink-3 hover:text-ink">
                {t.zh}
                <span className="num font-mono text-[10px] text-ink-3">{facts.own.get(t.key) ?? 0}</span>
              </button>
            ))}
        </div>
      </div>
    </div>
  )
}
