/** 链接类型、动作类型的编辑，约束和索引总览，结构概况。 */
import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { cn } from '../ui'
import { CARDINALITIES, CONSTRAINT_KINDS, INDEX_KINDS, PROP_TYPES, effectiveProps, typeMap, type ActionType, type LinkType, type Param } from '../../model/schema'
import { removeAction, removeConstraint, removeIndex, removeLink, toolSpec, updateAction, updateLink } from '../../model/schemaEdit'
import { useEditor } from './context'
import { Area, Btn, Check2, Empty, Field, LevelIcon, Lines, Marks, Modal, Select, Tag, Tags, Text, TypePicker } from './kit'

function Head({ title, k, tags, onDelete, delLabel }: { title: string; k: string; tags?: React.ReactNode; onDelete?: () => void; delLabel?: string }) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-medium text-ink">{title}</h2>
          <span className="font-mono text-xs text-ink-3">{k}</span>
          {tags}
        </div>
      </div>
      {onDelete && (
        <Btn tone="danger" onClick={onDelete}>
          <Trash2 className="size-3.5" /> {delLabel}
        </Btn>
      )}
    </div>
  )
}

function IssueList({ k }: { k: { kind: 'link' | 'action'; key: string } }) {
  const { issuesFor, edit } = useEditor()
  const list = issuesFor(k)
  if (!list.length) return null
  return (
    <ul className="space-y-1.5 rounded-lg border border-line px-3 py-2.5">
      {list.map(i => (
        <li key={i.id} className="flex items-start gap-1.5 text-xs text-ink-2">
          <LevelIcon level={i.level} className="mt-px" />
          <span className="min-w-0">
            {i.title}
            {i.detail && <span className="block text-ink-3">{i.detail}</span>}
          </span>
          {i.fixes?.map(f => (
            <Btn key={f.label} tone="ghost" onClick={() => edit(f.run)} className="h-5 shrink-0 px-1.5 text-accent">
              {f.label}
            </Btn>
          ))}
        </li>
      ))}
    </ul>
  )
}

export function LinkEditor({ lkey }: { lkey: string }) {
  const { draft, base, edit, go, facts, scope } = useEditor()
  const l = draft.linkTypes.find(x => x.key === lkey)
  const [del, setDel] = useState(false)
  if (!l) return <Gone what="链接类型" k={lkey} existed={base.linkTypes.some(x => x.key === lkey)} />
  const set = (patch: Partial<LinkType>) => edit(s => updateLink(s, l.key, patch))
  const opts = draft.objectTypes.map(t => ({ key: t.key, zh: t.zh }))
  const n = facts.links.get(l.key) ?? 0
  const isNew = !base.linkTypes.some(x => x.key === l.key)
  return (
    <div className="space-y-4 px-5 py-5 lg:px-8">
      <Head
        title={l.zh || l.key}
        k={l.key}
        tags={
          <>
            {l.containment && <Tag tone="accent">下层关系</Tag>}
            {l.visibility === 'private' && <Tag tone="warn">不公开</Tag>}
            {isNew && <Tag tone="ok">新建</Tag>}
            <span className="num text-xs text-ink-3">现有链接 {n} 条</span>
          </>
        }
        onDelete={() => setDel(true)}
        delLabel="删除链接类型"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="中文名">
          <Text value={l.zh} onCommit={v => set({ zh: v })} />
        </Field>
        <Field label="基数" hint="一对多：一个起点连多个终点，每个终点只属于一个起点。">
          <Select value={l.cardinality} options={[...CARDINALITIES]} onChange={v => set({ cardinality: v })} />
        </Field>
        <Field label="起点类型（含它们的子类型）" wide>
          <TypePicker values={l.from} options={opts} onChange={v => set({ from: v })} />
        </Field>
        <Field label="终点类型（含它们的子类型）" wide>
          <TypePicker values={l.to} options={opts} onChange={v => set({ to: v })} />
        </Field>
        <Field label="依据（按什么建立这条链接）" wide>
          <Area value={l.desc} onCommit={v => set({ desc: v })} rows={2} />
        </Field>
        <div className="flex flex-wrap items-center gap-x-4 sm:col-span-2">
          <Check2 on={l.containment} onChange={v => set({ containment: v })} label="下层关系：终点是起点的下层（图谱里双击展开）" />
          <Check2 on={l.visibility === 'public'} onChange={v => set({ visibility: v ? 'public' : 'private' })} label="导出到公开演示" disabled={scope === 'public'} />
        </div>
        <p className="text-[11px] text-ink-3 sm:col-span-2">数据来源：{l.source ? `构建脚本的「${l.source}」链接` : '新建，暂无数据来源（发布后 0 条）'}</p>
      </div>
      <IssueList k={{ kind: 'link', key: l.key }} />
      {del && (
        <Modal
          title={`删除链接类型「${l.zh}」`}
          onClose={() => setDel(false)}
          footer={
            <>
              <Btn onClick={() => setDel(false)}>取消</Btn>
              <Btn
                tone="danger"
                onClick={() => {
                  edit(s => removeLink(s, l.key))
                  go({ kind: 'overview' })
                }}
              >
                删除
              </Btn>
            </>
          }
        >
          <p className="text-xs leading-relaxed text-ink-2">发布后不再输出这种链接（现有 {n} 条）。这是不兼容的改动，主版本号加 1。</p>
        </Modal>
      )}
    </div>
  )
}

function ParamTable({ a }: { a: ActionType }) {
  const { edit } = useEditor()
  const set = (params: Param[]) => edit(s => updateAction(s, a.key, { parameters: params }))
  const upd = (i: number, patch: Partial<Param>) => set(a.parameters.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-line">
        {a.parameters.map((p, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_90px_auto] items-center gap-2 border-b border-line px-3 py-1.5 last:border-0 md:grid-cols-[minmax(0,1fr)_90px_minmax(0,1.6fr)_56px_28px]">
            <Text value={p.name} onCommit={v => upd(i, { name: v })} className="h-7" ariaLabel="参数名称" />
            <Select value={p.type} options={[...PROP_TYPES]} onChange={v => upd(i, { type: v })} className="[&_select]:h-7" ariaLabel="参数类型" />
            <Btn tone="ghost" onClick={() => set(a.parameters.filter((_, j) => j !== i))} className="h-6 px-1.5 md:order-last" title="删除参数">
              <Trash2 className="size-3.5" />
            </Btn>
            <Text value={p.desc} onCommit={v => upd(i, { desc: v })} className="col-span-3 h-7 md:col-span-1" placeholder="来源、含义" ariaLabel="参数说明" />
            <Check2 on={p.required} onChange={v => upd(i, { required: v })} label="必填" />
          </div>
        ))}
        {!a.parameters.length && <p className="px-3 py-3 text-center text-xs text-ink-3">没有参数</p>}
      </div>
      <Btn onClick={() => set([...a.parameters, { name: `参数${a.parameters.length + 1}`, type: '字符串', required: false, desc: '' }])}>
        <Plus className="size-3.5" /> 添加参数
      </Btn>
    </div>
  )
}

export function ActionEditor({ akey }: { akey: string }) {
  const { draft, base, edit, go, scope } = useEditor()
  const a = draft.actionTypes.find(x => x.key === akey)
  const [del, setDel] = useState(false)
  const spec = useMemo(() => (a ? JSON.stringify(toolSpec(draft, a), null, 1) : ''), [a, draft])
  if (!a) return <Gone what="动作类型" k={akey} existed={base.actionTypes.some(x => x.key === akey)} />
  const set = (patch: Partial<ActionType>) => edit(s => updateAction(s, a.key, patch))
  const opts = draft.objectTypes.map(t => ({ key: t.key, zh: t.zh }))
  const isNew = !base.actionTypes.some(x => x.key === a.key)
  return (
    <div className="space-y-4 px-5 py-5 lg:px-8">
      <Head
        title={a.zh || a.key}
        k={a.key}
        tags={
          <>
            {a.runnable && <Tag tone="accent">页面可试算</Tag>}
            {isNew && <Tag tone="ok">新建</Tag>}
          </>
        }
        onDelete={() => setDel(true)}
        delLabel="删除动作"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="中文名">
          <Text value={a.zh} onCommit={v => set({ zh: v })} />
        </Field>
        <Field label="产出">
          <Text value={a.outputs} onCommit={v => set({ outputs: v })} />
        </Field>
        <Field label="说明" wide>
          <Area value={a.desc} onCommit={v => set({ desc: v })} rows={2} />
        </Field>
        <Field label="读取的类型" wide>
          <TypePicker values={a.reads} options={opts} onChange={v => set({ reads: v })} />
        </Field>
        <Field label="写入的类型" wide>
          <TypePicker values={a.writes} options={opts} onChange={v => set({ writes: v })} />
        </Field>
        <Field label="输入参数" wide hint="参数会成为 AI 函数调用定义里的输入（agent/tools.json）。">
          <ParamTable a={a} />
        </Field>
        <Field label="步骤（一行一步）" wide>
          <Lines values={a.steps} onChange={v => set({ steps: v })} />
        </Field>
        <Field label="依据资料（一行一条）" wide>
          <Lines values={a.sources} onChange={v => set({ sources: v })} />
        </Field>
        <Field label="对应的规则集（构建时按名称把规则连到动作上；HICS:* 表示全部 HICS 规则集）" wide>
          <Tags values={a.rulesets} onChange={v => set({ rulesets: v })} placeholder="规则集名称，回车添加" />
        </Field>
        <div className="sm:col-span-2">
          <Check2 on={a.visibility === 'public'} onChange={v => set({ visibility: v ? 'public' : 'private' })} label="导出到公开演示" disabled={scope === 'public'} />
        </div>
      </div>
      <IssueList k={{ kind: 'action', key: a.key }} />
      <details className="rounded-lg border border-line">
        <summary className="cursor-pointer px-3 py-2 text-xs text-ink-2">AI 函数调用定义预览（发布后写进 ontology/agent/tools.json）</summary>
        <pre className="thin-scroll max-h-72 overflow-auto border-t border-line px-3 py-2 font-mono text-[11px] leading-relaxed text-ink-2">{spec}</pre>
      </details>
      {del && (
        <Modal
          title={`删除动作「${a.zh}」`}
          onClose={() => setDel(false)}
          footer={
            <>
              <Btn onClick={() => setDel(false)}>取消</Btn>
              <Btn
                tone="danger"
                onClick={() => {
                  edit(s => removeAction(s, a.key))
                  go({ kind: 'overview' })
                }}
              >
                删除
              </Btn>
            </>
          }
        >
          <p className="text-xs leading-relaxed text-ink-2">发布后数据集和 AI 函数调用定义里不再有这个动作。这是不兼容的改动，主版本号加 1。</p>
        </Modal>
      )}
    </div>
  )
}

function Gone({ what, k, existed }: { what: string; k: string; existed: boolean }) {
  return (
    <div className="px-5 py-8 lg:px-8">
      <Empty>{existed ? `${what}「${k}」已在草稿里删除，可以在「改动」里撤销。` : `没有找到${what}「${k}」。`}</Empty>
    </div>
  )
}

// ---------------------------------------------------------------------------- 约束、索引总览
export function ConstraintsOverview({ type }: { type?: string }) {
  const { draft, facts, go, edit, marksOf } = useEditor()
  const tm = typeMap(draft)
  const [kind, setKind] = useState('')
  const [sev, setSev] = useState('')
  const [onlyBad, setOnlyBad] = useState(false)
  const list = draft.constraints.filter(c => (!type || c.type === type) && (!kind || c.kind === kind) && (!sev || c.severity === sev) && (!onlyBad || facts.cons.get(c.id)?.violations))
  const shown = list.slice(0, 300)
  const pname = (t: string, pid: string) => effectiveProps(draft, t, tm).find(([, p]) => p.id === pid)?.[1].name ?? pid
  return (
    <div className="space-y-3 px-5 py-5 lg:px-8">
      <div>
        <h2 className="text-lg font-medium text-ink">约束</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">
          共 {draft.constraints.length} 条：唯一、必填、可选值、数值范围、格式。构建时逐条检查，结果写进 ontology/quality/；唯一约束（现有数据满足的）还会生成 Neo4j 约束。要新建约束，到对象类型的「约束」页或属性详情里加。
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={kind} options={[['', '全部种类'], ...Object.entries(CONSTRAINT_KINDS)]} onChange={setKind} className="w-36" />
        <Select
          value={sev}
          options={[
            ['', '全部级别'],
            ['error', '错误级'],
            ['warning', '警告级'],
          ]}
          onChange={setSev}
          className="w-28"
        />
        <Check2 on={onlyBad} onChange={setOnlyBad} label="只看现有数据不满足的" />
        <span className="num ml-auto text-xs text-ink-3">{list.length} 条</span>
      </div>
      <div className="overflow-hidden rounded-lg border border-line">
        {shown.map(c => {
          const f = facts.cons.get(c.id)
          const m = marksOf(`con:${c.id}`)
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => go({ kind: 'type', key: c.type, tab: 'constraints', item: c.id })}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-line px-3 py-2 text-left transition-colors last:border-0 hover:bg-hover md:grid-cols-[minmax(0,1fr)_90px_minmax(0,1fr)_56px_110px_auto]"
            >
              <span className="min-w-0 truncate text-xs text-ink">
                {tm.get(c.type)?.zh ?? c.type} › {c.properties.map(p => pname(c.type, p)).join(' + ')}
              </span>
              <span className="text-xs text-ink-2">{CONSTRAINT_KINDS[c.kind]}</span>
              <span className="hidden min-w-0 truncate text-[11px] text-ink-3 md:block">{c.kind === 'enum' ? c.values.join('、') : c.kind === 'range' ? `${c.min || '−∞'} ～ ${c.max || '+∞'}` : c.kind === 'pattern' ? c.pattern : c.desc}</span>
              <Tag tone={c.severity === 'error' ? 'danger' : 'neutral'}>{c.severity === 'error' ? '错误' : '警告'}</Tag>
              <span className={cn('num text-[11px]', f?.violations ? 'text-warn' : 'text-ink-3')}>{f ? (f.violations ? `${f.violations} / ${f.checked} 不满足` : `${f.checked} 个都满足`) : ''}</span>
              <Marks err={m.err} warn={m.warn} />
            </button>
          )
        })}
        {!list.length && <p className="px-3 py-4 text-center text-xs text-ink-3">没有符合条件的约束</p>}
      </div>
      {list.length > shown.length && <p className="text-center text-xs text-ink-3">只显示前 {shown.length} 条，用上面的筛选缩小范围</p>}
      {type && list.length > 0 && (
        <Btn tone="ghost" onClick={() => edit(s => list.reduce((acc, c) => removeConstraint(acc, c.id), s))}>
          <Trash2 className="size-3.5" /> 删除筛出的 {list.length} 条
        </Btn>
      )}
    </div>
  )
}

export function IndexesOverview() {
  const { draft, go, edit, marksOf } = useEditor()
  const tm = typeMap(draft)
  const pname = (t: string, pid: string) => effectiveProps(draft, t, tm).find(([, p]) => p.id === pid)?.[1].name ?? pid
  return (
    <div className="space-y-3 px-5 py-5 lg:px-8">
      <div>
        <h2 className="text-lg font-medium text-ink">索引</h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">共 {draft.indexes.length} 个。发布后生成 Neo4j 建索引语句；勾了「AI 查找表」的生成 ontology/agent/index/&lt;名称&gt;.json（值 → 对象 ID），AI 按型号、唯一码等直接定位对象。</p>
      </div>
      <div className="overflow-hidden rounded-lg border border-line">
        {draft.indexes.map(x => {
          const m = marksOf(`idx:${x.id}`)
          return (
            <div key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-line px-3 py-2 last:border-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_76px_minmax(0,1fr)_80px_auto]">
              <button type="button" onClick={() => go({ kind: 'type', key: x.type, tab: 'indexes', item: x.id })} className="min-w-0 truncate text-left font-mono text-xs text-ink hover:text-accent">
                {x.name}
              </button>
              <span className="min-w-0 truncate text-xs text-ink-2">
                {tm.get(x.type)?.zh ?? x.type} › {x.properties.map(p => pname(x.type, p)).join(' + ')}
              </span>
              <span className="text-xs text-ink-2">{INDEX_KINDS[x.kind]}</span>
              <span className="hidden min-w-0 truncate text-[11px] text-ink-3 md:block">{x.desc}</span>
              <span className="text-[11px] text-ink-3">{x.agent && x.kind !== 'fulltext' ? 'AI 查找表' : ''}</span>
              <span className="flex items-center gap-1">
                <Marks err={m.err} warn={m.warn} />
                <Btn tone="ghost" onClick={() => edit(s => removeIndex(s, x.id))} className="h-6 px-1.5" title="删除索引">
                  <Trash2 className="size-3.5" />
                </Btn>
              </span>
            </div>
          )
        })}
        {!draft.indexes.length && <p className="px-3 py-4 text-center text-xs text-ink-3">还没有索引</p>}
      </div>
    </div>
  )
}
