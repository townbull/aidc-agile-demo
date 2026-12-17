/** 对象类型编辑：基本信息、属性（含每个属性的约束、索引、数据概况）、约束、索引、链接。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, ChevronDown, ChevronRight, CornerDownRight, Lock, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { cn } from '../ui'
import { CONSTRAINT_KINDS, CONSTRAINT_SHORT, INDEX_KINDS, PROP_TYPES, ancestors, effectiveProps, typeMap, type Constraint, type Index, type ObjectType, type Property, type Schema } from '../../model/schema'
import { itemsOf } from '../../model/schemaCheck'
import {
  addConstraint,
  addIndex,
  addProp,
  blankConstraint,
  blankIndex,
  descendantKeys,
  propIdFor,
  propRemovalImpact,
  removeConstraint,
  removeIndex,
  removeProp,
  removeType,
  renameNewProp,
  typeRemovalImpact,
  updateConstraint,
  updateIndex,
  updateProp,
  updateType,
} from '../../model/schemaEdit'
import { useEditor, type TypeTab } from './context'
import { Area, Bar, Btn, Check2, Empty, Field, LevelIcon, Marks, Modal, Select, Tag, Tags, Text } from './kit'
import { ConstraintDialog, IndexDialog } from './Dialogs'

const SEV: [string, string][] = [
  ['warning', '警告'],
  ['error', '错误'],
]

export function TypeEditor({ tkey, tab = 'props', focus, item }: { tkey: string; tab?: TypeTab; focus?: string; item?: string }) {
  const ed = useEditor()
  const { draft, base, edit, go, facts } = ed
  const t = draft.objectTypes.find(x => x.key === tkey)
  const [confirmDel, setConfirmDel] = useState(false)
  if (!t) {
    const bt = base.objectTypes.find(x => x.key === tkey)
    return (
      <div className="px-5 py-8 lg:px-8">
        <Empty>{bt ? `「${bt.zh}」已在草稿里删除，可以在右侧「改动」里撤销。` : `没有找到对象类型「${tkey}」。`}</Empty>
      </div>
    )
  }
  const tm = typeMap(draft)
  const anc = ancestors(draft, t.key, tm)
  const isNew = !base.objectTypes.some(x => x.key === t.key)
  const total = facts.total.get(t.key) ?? 0
  const domains = [...new Set(draft.objectTypes.map(x => x.domain).filter(Boolean))]
  const eff = effectiveProps(draft, t.key, tm)
  const cons = draft.constraints.filter(c => c.type === t.key)
  const idx = draft.indexes.filter(x => x.type === t.key)
  const links = draft.linkTypes.filter(l => [t.key, ...anc].some(k => l.from.includes(k) || l.to.includes(k)))
  const hidden = ed.scope === 'public' ? (ed.hiddenProps[t.key] ?? 0) : 0
  const set = (patch: Partial<ObjectType>) => edit(s => updateType(s, t.key, patch))
  const sub = descendantKeys(draft, t.key)
  const src = t.hics ? `HICS 产品类型 #${t.hics.typeId}（${t.hics.signId}）的标签定义` : t.source ? `构建脚本抽取的「${t.source}」` : '新建，暂无数据来源'
  const tabs: [TypeTab, string, number][] = [
    ['props', '属性', t.properties.length],
    ['constraints', '约束', cons.length],
    ['indexes', '索引', idx.length],
    ['links', '链接', links.length],
  ]
  return (
    <div className="px-5 py-5 lg:px-8">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-medium text-ink">{t.zh || t.key}</h2>
            <span className="font-mono text-xs text-ink-3">{t.key}</span>
            {t.abstract && <Tag tone="accent">接口</Tag>}
            {anc.length > 0 && <Tag>子类型 · {anc.map(k => tm.get(k)?.zh ?? k).join(' › ')}</Tag>}
            {t.visibility === 'private' && <Tag tone="warn">不公开</Tag>}
            {isNew && <Tag tone="ok">新建</Tag>}
          </div>
          <p className="num mt-1 text-xs text-ink-3">
            现有对象 {total}
            {sub.length > 0 && `（含 ${sub.length} 个子类型）`} · {src}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {!isNew && (
            <Link to={`/ontology?type=${encodeURIComponent(t.key)}`} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-ink-3 transition-colors hover:bg-hover hover:text-ink">
              在图谱中查看 <ArrowUpRight className="size-3.5" />
            </Link>
          )}
          <Btn tone="danger" onClick={() => setConfirmDel(true)}>
            <Trash2 className="size-3.5" /> 删除类型
          </Btn>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="中文名">
          <Text value={t.zh} onCommit={v => set({ zh: v })} ariaLabel="中文名" />
        </Field>
        <Field label="领域">
          <Select value={t.domain} options={[...new Set([...domains, t.domain])].map(d => [d, d || '（无）'])} onChange={v => set({ domain: v })} ariaLabel="领域" />
        </Field>
        <Field label="父类型（接口）" hint="子类型继承父类型的全部属性。">
          <Select
            value={t.parent}
            options={[['', '（无）'], ...draft.objectTypes.filter(x => x.key !== t.key && !sub.includes(x.key) && !x.parent).map(x => [x.key, `${x.zh}（${x.key}）`] as [string, string])]}
            onChange={v => set({ parent: v })}
            ariaLabel="父类型"
          />
        </Field>
        <Field label="标题属性" hint={!t.titleProperty && anc.length ? '留空时用父类型的标题属性。' : '对象的显示名称取这个属性。'}>
          <Select value={t.titleProperty} options={[['', '（未设）'], ...eff.map(([, p]) => [p.id, p.name] as [string, string])]} onChange={v => set({ titleProperty: v })} ariaLabel="标题属性" />
        </Field>
        <Field label="说明（给人和 AI 看）" wide>
          <Area value={t.desc} onCommit={v => set({ desc: v })} rows={2} ariaLabel="说明" />
        </Field>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:col-span-2">
          <Check2 on={t.abstract} onChange={v => set({ abstract: v })} label="接口：没有直接实例，只通过子类型使用" />
          <Check2 on={t.visibility === 'public'} onChange={v => set({ visibility: v ? 'public' : 'private' })} label="导出到公开演示" disabled={ed.scope === 'public'} title={ed.scope === 'public' ? '连接仓库后才能改公开设置' : undefined} />
        </div>
      </div>

      <div role="tablist" className="no-scrollbar mt-5 flex gap-5 overflow-x-auto border-b border-line">
        {tabs.map(([k, label, n]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => go({ kind: 'type', key: t.key, tab: k })}
            className={cn('relative flex h-9 shrink-0 items-center gap-1.5 text-sm transition-colors', tab === k ? 'text-ink' : 'text-ink-3 hover:text-ink-2')}
          >
            {label}
            <span className="num font-mono text-xs text-ink-3">{n}</span>
            {tab === k && <span className="absolute inset-x-0 -bottom-px h-px bg-accent" />}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {tab === 'props' && <PropsTab t={t} focus={focus} hidden={hidden} />}
        {tab === 'constraints' && <ConstraintsTab t={t} focus={item} />}
        {tab === 'indexes' && <IndexesTab t={t} focus={item} />}
        {tab === 'links' && (
          <div className="space-y-1.5">
            {links.length ? (
              links.map(l => (
                <button key={l.key} type="button" onClick={() => go({ kind: 'link', key: l.key })} className="flex w-full flex-wrap items-center gap-2 rounded-md border border-line px-3 py-2 text-left transition-colors hover:bg-hover">
                  <Tag tone={l.from.some(k => [t.key, ...anc].includes(k)) ? 'accent' : 'neutral'}>{l.from.some(k => [t.key, ...anc].includes(k)) ? '起点' : '终点'}</Tag>
                  <span className="text-sm text-ink">{l.zh}</span>
                  <span className="font-mono text-[11px] text-ink-3">{l.key}</span>
                  <span className="ml-auto text-xs text-ink-3">
                    {l.from.map(k => tm.get(k)?.zh ?? k).join('/')} → {l.to.map(k => tm.get(k)?.zh ?? k).join('/')} · {l.cardinality}
                    {l.containment && ' · 下层'}
                  </span>
                </button>
              ))
            ) : (
              <Empty>没有链接类型连到这个类型。</Empty>
            )}
          </div>
        )}
      </div>
      {confirmDel && <DeleteTypeDialog t={t} onClose={() => setConfirmDel(false)} />}
    </div>
  )
}

function DeleteTypeDialog({ t, onClose }: { t: ObjectType; onClose: () => void }) {
  const { draft, edit, go, facts, hiddenProps, scope } = useEditor()
  const imp = typeRemovalImpact(draft, t.key)
  const objs = imp.types.reduce((a, k) => a + (facts.own.get(k) ?? 0), 0)
  const blocked = scope === 'public' && imp.types.some(k => hiddenProps[k])
  return (
    <Modal
      title={`删除「${t.zh}」`}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>取消</Btn>
          <Btn
            tone="danger"
            disabled={blocked}
            onClick={() => {
              edit(s => removeType(s, t.key))
              go({ kind: 'overview' })
              onClose()
            }}
          >
            删除
          </Btn>
        </>
      }
    >
      <div className="space-y-2 text-xs leading-relaxed text-ink-2">
        <p>删除后，发布时这些内容一起去掉（草稿里随时可以在「改动」里撤销）：</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            对象类型 {imp.types.length} 个{imp.types.length > 1 && `（含子类型 ${imp.types.length - 1} 个）`}，现有对象 {objs} 个不再输出
          </li>
          {imp.constraints + imp.indexes > 0 && (
            <li>
              它们的约束 {imp.constraints} 条、索引 {imp.indexes} 个
            </li>
          )}
          {imp.links.length > 0 && <li>只连这些类型的链接类型：{imp.links.join('、')}</li>}
          {imp.linkEdits.length > 0 && <li>从这些链接类型的起点、终点里去掉：{imp.linkEdits.join('、')}</li>}
          {imp.actions.length > 0 && <li>从这些动作的读取、写入里去掉：{imp.actions.join('、')}</li>}
        </ul>
        {blocked && <p className="text-warn">这个类型（或子类型）有公开演示里看不到的属性，只能连接仓库后删除。</p>}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------- 属性
function PropsTab({ t, focus, hidden }: { t: ObjectType; focus?: string; hidden: number }) {
  const { draft, edit, data } = useEditor()
  const tm = typeMap(draft)
  const inherited = effectiveProps(draft, t.key, tm).filter(([o]) => o !== t.key)
  const [showInh, setShowInh] = useState(false)
  const [open, setOpen] = useState<string | null>(focus ?? null)
  useEffect(() => setOpen(focus ?? null), [focus])
  const undeclared = data.undeclared.filter(u => u.type === t.key && !t.properties.some(p => p.source === u.field || p.name === u.field))
  const addNew = () => {
    const name = '新属性'
    const id = propIdFor(draft, t.key, name)
    edit(s => addProp(s, t.key, { id, name: id === name ? name : id.replace('#', ''), type: '字符串', unit: '', desc: '', visibility: 'public', source: '' }))
    setOpen(id)
  }
  return (
    <div className="space-y-3">
      {inherited.length > 0 && (
        <div className="rounded-lg border border-line">
          <button type="button" onClick={() => setShowInh(v => !v)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-ink-2 transition-colors hover:bg-hover">
            {showInh ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
            继承的属性 {inherited.length} 个
            <span className="text-ink-3">（来自 {[...new Set(inherited.map(([o]) => tm.get(o)?.zh ?? o))].join('、')}，在父类型里修改）</span>
          </button>
          {showInh && (
            <div className="border-t border-line">
              {inherited.map(([o, p]) => (
                <PropRow key={`${o}/${p.id}`} t={t} owner={o} p={p} open={open === `${o}/${p.id}`} onToggle={() => setOpen(open === `${o}/${p.id}` ? null : `${o}/${p.id}`)} inherited />
              ))}
            </div>
          )}
        </div>
      )}
      <div className="overflow-hidden rounded-lg border border-line">
        <div className="hidden grid-cols-[20px_minmax(0,1.3fr)_92px_64px_minmax(0,1.6fr)_76px_28px] items-center gap-2 border-b border-line bg-white/[0.02] px-3 py-1.5 text-[11px] text-ink-3 md:grid">
          <span />
          <span>名称</span>
          <span>类型</span>
          <span>单位</span>
          <span>约束 · 索引</span>
          <span>有值</span>
          <span />
        </div>
        {t.properties.length ? (
          t.properties.map(p => <PropRow key={p.id} t={t} owner={t.key} p={p} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)} />)
        ) : (
          <p className="px-3 py-4 text-center text-xs text-ink-3">还没有属性</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={addNew}>
          <Plus className="size-3.5" /> 添加属性
        </Btn>
        {hidden > 0 && (
          <span className="inline-flex items-center gap-1 text-xs text-ink-3">
            <Lock className="size-3" /> 另有 {hidden} 个不公开的属性，连接仓库后可见
          </span>
        )}
      </div>
      {undeclared.length > 0 && (
        <div className="rounded-lg border border-warn/30 bg-warn/[0.05] px-3 py-2.5">
          <div className="text-xs text-ink-2">数据里有、结构没声明的字段（构建时没有输出）：</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {undeclared.map(u => (
              <Btn
                key={u.field}
                onClick={() => edit(s => addProp(s, t.key, { id: propIdFor(s, t.key, u.field), name: u.field, type: '字符串', unit: '', desc: '', visibility: 'public', source: u.field }))}
              >
                <Plus className="size-3" /> {u.field}（{u.count}）
              </Btn>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function consOf(s: Schema, type: string, pid: string, kind: string) {
  return s.constraints.filter(c => c.type === type && c.kind === kind && c.properties.length === 1 && c.properties[0] === pid)
}
function idxOf(s: Schema, type: string, pid: string, kind: string) {
  return s.indexes.filter(x => x.type === type && x.kind === kind && x.properties.length === 1 && x.properties[0] === pid)
}

function PropRow({ t, owner, p, open, onToggle, inherited }: { t: ObjectType; owner: string; p: Property; open: boolean; onToggle: () => void; inherited?: boolean }) {
  const ed = useEditor()
  const { draft, edit, facts } = ed
  const tm = typeMap(draft)
  const chain = [t.key, ...ancestors(draft, t.key, tm)]
  const pf = facts.prop.get(`${owner}/${p.id}`)
  const cons = draft.constraints.filter(c => chain.includes(c.type) && c.properties.includes(p.id))
  const idx = draft.indexes.filter(x => chain.includes(x.type) && x.properties.includes(p.id))
  const marks = ed.marksOf(`prop:${owner}/${p.id}`)
  const change = ed.changeOf(`prop:${owner}/${p.id}`)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [open])
  const isNew = !ed.base.objectTypes.find(x => x.key === owner)?.properties.some(x => x.id === p.id)
  const set = (patch: Partial<Property>) => edit(s => (isNew && patch.name !== undefined ? renameNewProp(s, owner, p.id, patch.name) : updateProp(s, owner, p.id, patch)))
  return (
    <div ref={ref} className={cn('border-b border-line last:border-0', open && 'bg-white/[0.015]')}>
      <div className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-2 px-3 py-1.5 md:grid-cols-[20px_minmax(0,1.3fr)_92px_64px_minmax(0,1.6fr)_76px_28px]">
        <button type="button" aria-label={open ? '收起' : '展开'} onClick={onToggle} className="grid size-5 place-items-center rounded text-ink-3 hover:bg-hover hover:text-ink">
          {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        </button>
        <div className="flex min-w-0 items-center gap-1.5">
          {inherited ? (
            <span className="truncate text-xs text-ink-2" title={p.name}>
              {p.name}
            </span>
          ) : (
            <Text value={p.name} onCommit={v => set({ name: v })} ariaLabel="属性名称" className="h-7" />
          )}
          {p.visibility === 'private' && <Lock className="size-3 shrink-0 text-warn" aria-label="不公开" />}
        </div>
        <div className="flex items-center gap-1 md:hidden">
          <Tag>{p.type}</Tag>
          <Marks err={marks.err} warn={marks.warn} change={change} />
        </div>
        {inherited ? (
          <span className="hidden text-xs text-ink-3 md:block">{p.type}</span>
        ) : (
          <Select value={p.type} options={[...PROP_TYPES]} onChange={v => set({ type: v })} ariaLabel="类型" className="hidden md:block [&_select]:h-7" />
        )}
        {inherited ? <span className="hidden text-xs text-ink-3 md:block">{p.unit}</span> : <Text value={p.unit} onCommit={v => set({ unit: v })} ariaLabel="单位" className="hidden h-7 md:block" />}
        <div className="col-span-3 col-start-2 flex min-w-0 flex-wrap items-center gap-1 md:col-span-1 md:col-start-auto">
          {cons.map(c => (
            <Tag key={c.id} tone={c.severity === 'error' ? 'danger' : 'neutral'} title={`${CONSTRAINT_KINDS[c.kind]}（${c.severity === 'error' ? '错误级' : '警告级'}）${c.type !== t.key ? `，定义在${tm.get(c.type)?.zh}` : ''}`}>
              {CONSTRAINT_SHORT[c.kind]}
              {c.properties.length > 1 && '+'}
            </Tag>
          ))}
          {idx.map(x => (
            <Tag key={x.id} tone="accent" title={`${INDEX_KINDS[x.kind]}索引 ${x.name}`}>
              {x.kind === 'fulltext' ? '全文' : '索引'}
            </Tag>
          ))}
          {!cons.length && !idx.length && <span className="text-[11px] text-ink-3">—</span>}
        </div>
        <div className="hidden md:block">{pf && <Bar value={pf.filled} total={pf.total} />}</div>
        <div className="hidden md:block">
          <Marks err={marks.err} warn={marks.warn} change={change} />
        </div>
      </div>
      {open && <PropDetail t={t} owner={owner} p={p} inherited={inherited} />}
    </div>
  )
}

function PropDetail({ t, owner, p, inherited }: { t: ObjectType; owner: string; p: Property; inherited?: boolean }) {
  const ed = useEditor()
  const { draft, base, edit, facts } = ed
  const pf = facts.prop.get(`${owner}/${p.id}`)
  const issues = ed.issuesFor({ kind: 'prop', key: owner, id: p.id })
  const set = (patch: Partial<Property>) => edit(s => updateProp(s, owner, p.id, patch))
  const [askDel, setAskDel] = useState(false)
  const bp = base.objectTypes.find(x => x.key === owner)?.properties.find(x => x.id === p.id)
  const src = p.source.startsWith('hics-label:') ? `HICS 标签 #${p.source.split(':')[1]}` : p.source ? `构建字段「${p.source}」` : '新建，暂无数据来源'
  const T = t.key
  const req = consOf(draft, T, p.id, 'required')[0]
  const uq = consOf(draft, T, p.id, 'unique')[0]
  const en = consOf(draft, T, p.id, 'enum')[0]
  const rg = consOf(draft, T, p.id, 'range')[0]
  const pt = consOf(draft, T, p.id, 'pattern')[0]
  const lk = idxOf(draft, T, p.id, 'lookup')[0]
  const tx = idxOf(draft, T, p.id, 'text')[0]
  const toggleCons = (kind: string, on: boolean, patch: Partial<Constraint> = {}) =>
    edit(s => (on ? addConstraint(s, blankConstraint(T, kind, [p.id], patch)) : consOf(s, T, p.id, kind).reduce((acc, c) => removeConstraint(acc, c.id), s)))
  const toggleIdx = (kind: string, on: boolean) => edit(s => (on ? addIndex(s, blankIndex(s, T, kind, [p.id])) : idxOf(s, T, p.id, kind).reduce((acc, x) => removeIndex(acc, x.id), s)))
  const observed = pf && pf.distinct <= 30 && pf.distinct === pf.top.length ? [...new Set(pf.top.flatMap(([v]) => itemsOf(v, p.type)))].sort() : []
  const sev = (c: Constraint) => <Select value={c.severity} options={SEV} onChange={v => edit(s => updateConstraint(s, c.id, { severity: v as Constraint['severity'] }))} ariaLabel="级别" className="w-[72px] [&_select]:h-7" />
  const viol = (c?: Constraint) => {
    const f = c && facts.cons.get(c.id)
    return f ? <span className={cn('num text-[11px]', f.violations ? 'text-warn' : 'text-ink-3')}>{f.violations ? `现有 ${f.violations} 个不满足` : '现有数据都满足'}</span> : null
  }
  return (
    <div className="space-y-4 border-t border-line/60 px-3 pt-3 pb-4 md:pl-10">
      {inherited ? (
        <p className="text-xs text-ink-3">
          这是继承自「{draft.objectTypes.find(x => x.key === owner)?.zh}」的属性：名称、类型、说明在父类型里改；这里可以给本类型单独加约束和索引。
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="类型" className="md:hidden">
            <Select value={p.type} options={[...PROP_TYPES]} onChange={v => set({ type: v })} />
          </Field>
          <Field label="单位" className="md:hidden">
            <Text value={p.unit} onCommit={v => set({ unit: v })} />
          </Field>
          <Field label="说明" wide>
            <Area value={p.desc} onCommit={v => set({ desc: v })} rows={2} />
          </Field>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3 sm:col-span-2">
            <span>
              标识 <span className="font-mono text-ink-2">{p.id}</span>
            </span>
            <span>数据来源：{src}</span>
            {bp && bp.name !== p.name && <span className="text-accent">原名「{bp.name}」</span>}
            <Check2 on={p.visibility === 'public'} onChange={v => set({ visibility: v ? 'public' : 'private' })} label="导出到公开演示" disabled={ed.scope === 'public'} />
            <Btn tone="ghost" onClick={() => setAskDel(true)} className="ml-auto text-danger hover:text-danger">
              <Trash2 className="size-3.5" /> 删除属性
            </Btn>
          </div>
        </div>
      )}

      <div>
        <div className="mb-1.5 text-[11px] text-ink-3">约束（本类型{inherited ? '' : '及子类型'}的数据都要满足）</div>
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Check2 on={!!req} onChange={v => toggleCons('required', v)} label="必填" />
            {req && sev(req)}
            {viol(req)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Check2 on={!!uq} onChange={v => toggleCons('unique', v)} label="唯一" />
            {uq && sev(uq)}
            {viol(uq)}
          </div>
          {p.type !== '数值' && p.type !== '布尔' && (
            <div className="flex flex-wrap items-center gap-2">
              <Check2 on={!!en} onChange={v => toggleCons('enum', v, { values: observed })} label="限定可选值" title={observed.length ? `按现有取值预填：${observed.join('、')}` : undefined} />
              {en && sev(en)}
              {viol(en)}
              {en && (
                <div className="basis-full">
                  <Tags values={en.values} onChange={v => edit(s => updateConstraint(s, en.id, { values: v }))} placeholder="输入可选值，回车添加" suggest={observed} />
                </div>
              )}
            </div>
          )}
          {p.type === '数值' && (
            <div className="flex flex-wrap items-center gap-2">
              <Check2 on={!!rg} onChange={v => toggleCons('range', v, { min: pf?.num?.min != null ? String(pf.num.min) : '0', max: pf?.num?.max != null ? String(pf.num.max) : '' })} label="数值范围" />
              {rg && (
                <>
                  <Text value={rg.min} onCommit={v => edit(s => updateConstraint(s, rg.id, { min: v.trim() }))} placeholder="下限" className="h-7 w-20" mono ariaLabel="下限" />
                  <span className="text-xs text-ink-3">～</span>
                  <Text value={rg.max} onCommit={v => edit(s => updateConstraint(s, rg.id, { max: v.trim() }))} placeholder="上限" className="h-7 w-20" mono ariaLabel="上限" />
                  {sev(rg)}
                </>
              )}
              {viol(rg)}
            </div>
          )}
          {(p.type === '字符串' || p.type === '日期') && (
            <div className="flex flex-wrap items-center gap-2">
              <Check2 on={!!pt} onChange={v => toggleCons('pattern', v, { pattern: p.type === '日期' ? '\\d{4}-\\d{2}-\\d{2}' : '' })} label="格式（正则）" />
              {pt && (
                <>
                  <Text value={pt.pattern} onCommit={v => edit(s => updateConstraint(s, pt.id, { pattern: v }))} placeholder="如 \d+" className="h-7 w-48" mono ariaLabel="格式" />
                  {sev(pt)}
                </>
              )}
              {viol(pt)}
            </div>
          )}
        </div>
      </div>
      <div>
        <div className="mb-1.5 text-[11px] text-ink-3">索引（图数据库建索引；勾「AI 查找表」时在数据集里生成 值 → 对象 的查找表）</div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Check2 on={!!lk} onChange={v => toggleIdx('lookup', v)} label="精确查找" />
          {(p.type === '字符串' || p.type === '枚举') && <Check2 on={!!tx} onChange={v => toggleIdx('text', v)} label="文本包含" />}
          {[lk, tx].filter(Boolean).map(x => (
            <Check2 key={x!.id} on={x!.agent} onChange={v => edit(s => updateIndex(s, x!.id, { agent: v }))} label={`AI 查找表（${x!.name}）`} />
          ))}
        </div>
      </div>
      {pf && (
        <div>
          <div className="mb-1.5 text-[11px] text-ink-3">现有数据{ed.scope === 'public' ? '（公开演示里的部分）' : ''}</div>
          {pf.dataKey ? (
            <div className="space-y-1.5 text-xs text-ink-2">
              <div className="num">
                {pf.total} 个对象里 {pf.filled} 个有值 · {pf.distinct} 种不同的值
                {pf.num && pf.num.min !== null && ` · 数值 ${pf.num.min} ～ ${pf.num.max}`}
                {pf.num && pf.num.units.length > 0 && ` · 单位 ${pf.num.units.map(([u, n]) => `${u}（${n}）`).join('、')}`}
              </div>
              {pf.top.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {pf.top.map(([v, n]) => (
                    <span key={v} className="inline-flex max-w-[240px] items-center gap-1 rounded bg-white/[0.04] px-1.5 py-0.5 text-[11px]">
                      <span className="truncate text-ink-2">{v}</span>
                      <span className="num font-mono text-ink-3">{n}</span>
                    </span>
                  ))}
                  {pf.distinct > pf.top.length && <span className="text-[11px] text-ink-3">…等 {pf.distinct} 种</span>}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-ink-3">新属性：现有数据里还没有它的值。</p>
          )}
        </div>
      )}
      {issues.length > 0 && (
        <ul className="space-y-1">
          {issues.map(i => (
            <li key={i.id} className="flex items-start gap-1.5 text-xs text-ink-2">
              <LevelIcon level={i.level} className="mt-px" />
              <span>{i.title}</span>
              {i.fixes?.map(f => (
                <Btn key={f.label} tone="ghost" onClick={() => edit(f.run)} className="h-5 px-1.5 text-accent">
                  {f.label}
                </Btn>
              ))}
            </li>
          ))}
        </ul>
      )}
      {askDel && <DeletePropDialog t={t} p={p} onClose={() => setAskDel(false)} />}
    </div>
  )
}

function DeletePropDialog({ t, p, onClose }: { t: ObjectType; p: Property; onClose: () => void }) {
  const { draft, edit, facts } = useEditor()
  const imp = propRemovalImpact(draft, t.key, p.id)
  const pf = facts.prop.get(`${t.key}/${p.id}`)
  return (
    <Modal
      title={`删除属性「${p.name}」`}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>取消</Btn>
          <Btn
            tone="danger"
            onClick={() => {
              edit(s => removeProp(s, t.key, p.id))
              onClose()
            }}
          >
            删除
          </Btn>
        </>
      }
    >
      <p className="text-xs leading-relaxed text-ink-2">
        发布后数据集里不再输出这个属性{pf?.filled ? `（现有 ${pf.filled} 个对象有值，原始资料里的值还在）` : ''}。
        {imp.constraints + imp.indexes > 0 && `用到它的约束 ${imp.constraints} 条、索引 ${imp.indexes} 个也一起删除。`}
        这是不兼容的改动，发布时主版本号加 1。
      </p>
    </Modal>
  )
}

// ---------------------------------------------------------------------------- 约束、索引
function ConstraintsTab({ t, focus }: { t: ObjectType; focus?: string }) {
  const { draft, edit, facts, marksOf, changeOf } = useEditor()
  const tm = typeMap(draft)
  const chain = [t.key, ...ancestors(draft, t.key, tm)]
  const own = draft.constraints.filter(c => c.type === t.key)
  const inh = draft.constraints.filter(c => c.type !== t.key && chain.includes(c.type))
  const [dlg, setDlg] = useState<Constraint | 'new' | null>(null)
  const pname = (pid: string) => effectiveProps(draft, t.key, tm).find(([, p]) => p.id === pid)?.[1].name ?? pid
  const row = (c: Constraint, inherited: boolean) => {
    const f = facts.cons.get(c.id)
    const m = marksOf(`con:${c.id}`)
    return (
      <div key={c.id} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-line px-3 py-2 last:border-0 md:grid-cols-[90px_minmax(0,1fr)_minmax(0,1.2fr)_56px_92px_auto]', focus === c.id && 'bg-accent/[0.06]')}>
        <span className="text-xs text-ink">{CONSTRAINT_KINDS[c.kind] ?? c.kind}</span>
        <span className="min-w-0 truncate text-xs text-ink-2 md:order-none">{c.properties.map(pname).join(' + ')}</span>
        <span className="col-span-2 min-w-0 truncate text-[11px] text-ink-3 md:col-span-1" title={c.desc || c.origin}>
          {c.kind === 'enum' ? c.values.join('、') : c.kind === 'range' ? `${c.min || '−∞'} ～ ${c.max || '+∞'}` : c.kind === 'pattern' ? c.pattern : c.desc || c.origin}
        </span>
        <Tag tone={c.severity === 'error' ? 'danger' : 'neutral'}>{c.severity === 'error' ? '错误' : '警告'}</Tag>
        <span className={cn('num text-[11px]', f?.violations ? 'text-warn' : 'text-ink-3')}>{f ? (f.violations ? `${f.violations} / ${f.checked} 不满足` : `${f.checked} 个都满足`) : ''}</span>
        <span className="flex items-center justify-end gap-1">
          <Marks err={m.err} warn={m.warn} change={changeOf(`con:${c.id}`)} />
          {inherited ? (
            <span className="text-[11px] text-ink-3">继承自{tm.get(c.type)?.zh}</span>
          ) : (
            <>
              <Btn tone="ghost" onClick={() => setDlg(c)} className="h-6 px-1.5">
                改
              </Btn>
              <Btn tone="ghost" onClick={() => edit(s => removeConstraint(s, c.id))} className="h-6 px-1.5" title="删除约束">
                <Trash2 className="size-3.5" />
              </Btn>
            </>
          )}
        </span>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-ink-3">错误级约束：发布时数据出现新的违反会被拒绝；警告级：违反写进数据质量报告，不阻止发布。唯一约束可以选多个属性（组合唯一）。</p>
      <div className="overflow-hidden rounded-lg border border-line">{own.length ? own.map(c => row(c, false)) : <p className="px-3 py-4 text-center text-xs text-ink-3">本类型还没有约束</p>}</div>
      {inh.length > 0 && (
        <details className="rounded-lg border border-line">
          <summary className="cursor-pointer px-3 py-2 text-xs text-ink-2">父类型的约束 {inh.length} 条（对本类型同样生效）</summary>
          <div className="border-t border-line">{inh.map(c => row(c, true))}</div>
        </details>
      )}
      <Btn onClick={() => setDlg('new')}>
        <Plus className="size-3.5" /> 添加约束
      </Btn>
      {dlg && <ConstraintDialog type={t.key} init={dlg === 'new' ? undefined : dlg} onClose={() => setDlg(null)} />}
    </div>
  )
}

function IndexesTab({ t, focus }: { t: ObjectType; focus?: string }) {
  const { draft, edit, marksOf, changeOf } = useEditor()
  const tm = typeMap(draft)
  const chain = [t.key, ...ancestors(draft, t.key, tm)]
  const own = draft.indexes.filter(x => x.type === t.key)
  const inh = draft.indexes.filter(x => x.type !== t.key && chain.includes(x.type))
  const [dlg, setDlg] = useState<Index | 'new' | null>(null)
  const pname = (pid: string) => effectiveProps(draft, t.key, tm).find(([, p]) => p.id === pid)?.[1].name ?? pid
  const row = (x: Index, inherited: boolean) => {
    const m = marksOf(`idx:${x.id}`)
    return (
      <div key={x.id} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-line px-3 py-2 last:border-0 md:grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)_92px_auto]', focus === x.id && 'bg-accent/[0.06]')}>
        <span className="min-w-0 truncate font-mono text-xs text-ink">{x.name}</span>
        <span className="text-xs text-ink-2">{INDEX_KINDS[x.kind] ?? x.kind}</span>
        <span className="min-w-0 truncate text-xs text-ink-2" title={x.desc}>
          {x.properties.map(pname).join(' + ')}
        </span>
        <span className="text-[11px] text-ink-3">{x.agent && x.kind !== 'fulltext' ? 'AI 查找表' : '—'}</span>
        <span className="flex items-center justify-end gap-1">
          <Marks err={m.err} warn={m.warn} change={changeOf(`idx:${x.id}`)} />
          {inherited ? (
            <span className="text-[11px] text-ink-3">继承自{tm.get(x.type)?.zh}</span>
          ) : (
            <>
              <Btn tone="ghost" onClick={() => setDlg(x)} className="h-6 px-1.5">
                改
              </Btn>
              <Btn tone="ghost" onClick={() => edit(s => removeIndex(s, x.id))} className="h-6 px-1.5" title="删除索引">
                <Trash2 className="size-3.5" />
              </Btn>
            </>
          )}
        </span>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-ink-3">
        精确查找、范围查询、文本包含、全文检索四种。发布后生成 Neo4j 建索引语句（ontology/neo4j/schema.cypher）；勾了「AI 查找表」的精确查找、文本包含、范围索引，还会生成 ontology/agent/index/&lt;名称&gt;.json，AI 可以按值直接定位对象。
      </p>
      <div className="overflow-hidden rounded-lg border border-line">{own.length ? own.map(x => row(x, false)) : <p className="px-3 py-4 text-center text-xs text-ink-3">本类型还没有索引</p>}</div>
      {inh.length > 0 && (
        <details className="rounded-lg border border-line">
          <summary className="cursor-pointer px-3 py-2 text-xs text-ink-2">父类型的索引 {inh.length} 个</summary>
          <div className="border-t border-line">{inh.map(x => row(x, true))}</div>
        </details>
      )}
      <Btn onClick={() => setDlg('new')}>
        <Plus className="size-3.5" /> 添加索引
      </Btn>
      {dlg && <IndexDialog type={t.key} init={dlg === 'new' ? undefined : dlg} onClose={() => setDlg(null)} />}
    </div>
  )
}

/** 一个删除了的类型：在改动里撤销即可，这里只给提示。 */
export function RestoreHint() {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-3">
      <RotateCcw className="size-3" /> 在「改动」里撤销
    </span>
  )
}

export function PropPath({ type, pid }: { type: string; pid: string }) {
  const { draft } = useEditor()
  const tm = useMemo(() => typeMap(draft), [draft])
  const p = effectiveProps(draft, type, tm).find(([, x]) => x.id === pid)?.[1]
  return (
    <span className="inline-flex items-center gap-1">
      {tm.get(type)?.zh ?? type}
      <CornerDownRight className="size-3 text-ink-3" />
      {p?.name ?? pid}
    </span>
  )
}
