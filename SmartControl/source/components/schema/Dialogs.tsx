/** 结构编辑器的对话框：约束、索引的新建和修改；新建对象类型、链接类型、动作类型。 */
import { useState } from 'react'
import { CARDINALITIES, CONSTRAINT_KINDS, INDEX_KINDS, KEY_RE, effectiveProps, typeMap, validRegex, type Constraint, type Index, type Schema } from '../../model/schema'
import { addAction, addConstraint, addIndex, addLink, addType, blankConstraint, blankIndex, indexNameFor, updateConstraint, updateIndex } from '../../model/schemaEdit'
import { useEditor } from './context'
import { Area, Btn, Check2, Field, Modal, Select, Tags, Text, TypePicker } from './kit'
import { cn } from '../ui'

function PropChecks({ s, type, values, onChange, single }: { s: Schema; type: string; values: string[]; onChange: (v: string[]) => void; single?: boolean }) {
  const eff = effectiveProps(s, type)
  return (
    <div className="thin-scroll max-h-48 overflow-y-auto rounded-md border border-line-strong bg-sunken p-1">
      {eff.map(([owner, p]) => {
        const on = values.includes(p.id)
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(single ? [p.id] : on ? values.filter(x => x !== p.id) : [...values, p.id])}
            className={cn('flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-hover', on ? 'text-ink' : 'text-ink-2')}
          >
            <span className={cn('grid size-3.5 shrink-0 place-items-center border', single ? 'rounded-full' : 'rounded-[3px]', on ? 'border-accent bg-accent' : 'border-line-strong')} />
            {p.name}
            <span className="ml-auto text-[11px] text-ink-3">
              {p.type}
              {owner !== type && ' · 继承'}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function ConstraintDialog({ type, init, onClose }: { type: string; init?: Constraint; onClose: () => void }) {
  const { draft, edit, facts } = useEditor()
  const [c, setC] = useState<Constraint>(init ?? blankConstraint(type, 'required', []))
  const single = c.kind !== 'unique'
  const owner = effectiveProps(draft, type).find(([, p]) => p.id === c.properties[0])?.[0]
  const pf = owner ? facts.prop.get(`${owner}/${c.properties[0]}`) : undefined
  const errs: string[] = []
  if (!c.properties.length) errs.push('选一个属性')
  if (c.kind === 'enum' && !c.values.length) errs.push('列出可选值')
  if (c.kind === 'range' && c.min === '' && c.max === '') errs.push('填下限或上限')
  if (c.kind === 'range' && [c.min, c.max].some(x => x !== '' && !/^-?\d+(\.\d+)?$/.test(x))) errs.push('上下限要是数字')
  if (c.kind === 'pattern' && (!c.pattern || validRegex(c.pattern))) errs.push(c.pattern ? `格式写法不对：${validRegex(c.pattern)}` : '填格式')
  const save = () => {
    const v = { ...c, properties: single ? c.properties.slice(0, 1) : c.properties }
    edit(s => (init ? updateConstraint(s, init.id, v) : addConstraint(s, v)))
    onClose()
  }
  return (
    <Modal
      title={init ? '修改约束' : `给「${typeMap(draft).get(type)?.zh}」添加约束`}
      onClose={onClose}
      footer={
        <>
          {errs.length > 0 && <span className="mr-auto text-xs text-warn">{errs.join('；')}</span>}
          <Btn onClick={onClose}>取消</Btn>
          <Btn tone="primary" disabled={errs.length > 0} onClick={save}>
            {init ? '保存' : '添加'}
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="种类">
          <Select value={c.kind} options={Object.entries(CONSTRAINT_KINDS)} onChange={v => setC({ ...c, kind: v, properties: v === 'unique' ? c.properties : c.properties.slice(0, 1) })} />
        </Field>
        <Field label="级别" hint={c.severity === 'error' ? '数据出现新的违反时拒绝发布' : '违反写进质量报告，不阻止发布'}>
          <Select
            value={c.severity}
            options={[
              ['warning', '警告'],
              ['error', '错误'],
            ]}
            onChange={v => setC({ ...c, severity: v as Constraint['severity'] })}
          />
        </Field>
        <Field label={single ? '属性' : '属性（可多选：这些属性的值组合起来唯一）'} wide>
          <PropChecks s={draft} type={type} values={c.properties} onChange={v => setC({ ...c, properties: v })} single={single} />
        </Field>
        {c.kind === 'enum' && (
          <Field label="可选值" wide hint={pf && pf.distinct <= 30 ? `现有取值：${pf.top.map(([v]) => v).join('、')}` : undefined}>
            <Tags values={c.values} onChange={v => setC({ ...c, values: v })} placeholder="输入后回车" suggest={pf?.top.map(([v]) => v)} />
          </Field>
        )}
        {c.kind === 'range' && (
          <>
            <Field label="下限">
              <Text value={c.min} onCommit={v => setC({ ...c, min: v.trim() })} mono />
            </Field>
            <Field label="上限">
              <Text value={c.max} onCommit={v => setC({ ...c, max: v.trim() })} mono />
            </Field>
          </>
        )}
        {c.kind === 'pattern' && (
          <Field label="格式（正则表达式，整个值都要匹配）" wide hint="如 \d+ 表示全是数字；\d{4}-\d{2}-\d{2} 表示年-月-日。">
            <Text value={c.pattern} onCommit={v => setC({ ...c, pattern: v })} mono />
          </Field>
        )}
        <Field label="说明" wide>
          <Area value={c.desc} onCommit={v => setC({ ...c, desc: v })} rows={2} />
        </Field>
        {c.origin && <p className="text-[11px] text-ink-3 sm:col-span-2">出处：{c.origin}</p>}
      </div>
    </Modal>
  )
}

export function IndexDialog({ type, init, onClose }: { type: string; init?: Index; onClose: () => void }) {
  const { draft, edit } = useEditor()
  const [x, setX] = useState<Index>(init ?? blankIndex(draft, type, 'lookup', []))
  const errs: string[] = []
  if (!x.properties.length) errs.push('选属性')
  if (!KEY_RE.indexName.test(x.name)) errs.push('名称只能用英文字母、数字、下划线，以字母开头')
  else if (draft.indexes.some(y => y.name === x.name && y.id !== x.id)) errs.push('名称重复')
  if (x.kind === 'text' && x.properties.length > 1) errs.push('文本包含索引只能选一个属性')
  const save = () => {
    edit(s => (init ? updateIndex(s, init.id, x) : addIndex(s, x)))
    onClose()
  }
  return (
    <Modal
      title={init ? `修改索引 ${init.name}` : `给「${typeMap(draft).get(type)?.zh}」添加索引`}
      onClose={onClose}
      footer={
        <>
          {errs.length > 0 && <span className="mr-auto text-xs text-warn">{errs.join('；')}</span>}
          <Btn onClick={onClose}>取消</Btn>
          <Btn tone="primary" disabled={errs.length > 0} onClick={save}>
            {init ? '保存' : '添加'}
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="种类">
          <Select value={x.kind} options={Object.entries(INDEX_KINDS)} onChange={v => setX({ ...x, kind: v, name: init ? x.name : indexNameFor(draft, type, v), agent: v !== 'fulltext' && x.agent })} />
        </Field>
        <Field label="名称（英文）">
          <Text value={x.name} onCommit={v => setX({ ...x, name: v.trim() })} mono />
        </Field>
        <Field label="属性（多个时按顺序组成组合索引）" wide>
          <PropChecks s={draft} type={type} values={x.properties} onChange={v => setX({ ...x, properties: v })} />
        </Field>
        <div className="sm:col-span-2">
          <Check2 on={x.agent} disabled={x.kind === 'fulltext'} onChange={v => setX({ ...x, agent: v })} label="生成 AI 查找表（值 → 对象 ID）" />
        </div>
        <Field label="说明（用来查什么）" wide>
          <Area value={x.desc} onCommit={v => setX({ ...x, desc: v })} rows={2} />
        </Field>
      </div>
    </Modal>
  )
}

export function NewTypeDialog({ onClose }: { onClose: () => void }) {
  const { draft, edit, go } = useEditor()
  const [zh, setZh] = useState('')
  const [key, setKey] = useState('')
  const [parent, setParent] = useState('')
  const domains = [...new Set(draft.objectTypes.map(t => t.domain).filter(Boolean))]
  const [domain, setDomain] = useState(domains[0] ?? '')
  const [desc, setDesc] = useState('')
  const fullKey = parent && !key.includes('.') ? `${parent}.${key}` : key
  const errs: string[] = []
  if (!zh.trim()) errs.push('填中文名')
  if (!KEY_RE.objectTypes.test(fullKey)) errs.push('类型键只能用英文字母、数字、下划线')
  else if (draft.objectTypes.some(t => t.key === fullKey)) errs.push('类型键已存在')
  const save = () => {
    const inheritTitle = parent && draft.objectTypes.find(t => t.key === parent)?.titleProperty
    edit(s =>
      addType(s, {
        key: fullKey,
        zh: zh.trim(),
        domain: parent ? (draft.objectTypes.find(t => t.key === parent)?.domain ?? domain) : domain,
        desc: desc.trim(),
        parent,
        abstract: false,
        titleProperty: inheritTitle ? '' : '名称',
        visibility: 'public',
        source: '',
        hics: null,
        properties: inheritTitle ? [] : [{ id: '名称', name: '名称', type: '字符串', unit: '', desc: `${zh.trim()}的名称`, visibility: 'public', source: '' }],
      }),
    )
    go({ kind: 'type', key: fullKey })
    onClose()
  }
  return (
    <Modal
      title="新建对象类型"
      onClose={onClose}
      footer={
        <>
          {errs.length > 0 && zh && <span className="mr-auto text-xs text-warn">{errs[0]}</span>}
          <Btn onClick={onClose}>取消</Btn>
          <Btn tone="primary" disabled={errs.length > 0} onClick={save}>
            新建
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="中文名">
          <Text value={zh} onCommit={setZh} placeholder="如：保修条款" />
        </Field>
        <Field label="类型键（英文，创建后不能改）" hint={parent ? `子类型的键是「${parent}.」加这里填的` : '如 Warranty'}>
          <Text value={key} onCommit={v => setKey(v.trim())} mono placeholder={parent ? 'xxx' : 'Warranty'} />
        </Field>
        <Field label="父类型（接口）">
          <Select value={parent} options={[['', '（无）'], ...draft.objectTypes.filter(t => !t.parent).map(t => [t.key, `${t.zh}（${t.key}）`] as [string, string])]} onChange={setParent} />
        </Field>
        <Field label="领域">
          <Select value={domain} options={domains} onChange={setDomain} disabled={!!parent} />
        </Field>
        <Field label="说明" wide>
          <Area value={desc} onCommit={setDesc} rows={2} placeholder="它是什么、数据从哪来" />
        </Field>
        <p className="text-[11px] leading-relaxed text-ink-3 sm:col-span-2">新类型发布后出现在结构和数据集里，但构建脚本还没有抽取它的对象（0 个）；接入资料后才会有数据。</p>
      </div>
    </Modal>
  )
}

export function NewLinkDialog({ onClose, from }: { onClose: () => void; from?: string }) {
  const { draft, edit, go } = useEditor()
  const [zh, setZh] = useState('')
  const [key, setKey] = useState('')
  const [a, setA] = useState<string[]>(from ? [from] : [])
  const [b, setB] = useState<string[]>([])
  const [card, setCard] = useState('多对多')
  const [contain, setContain] = useState(false)
  const [desc, setDesc] = useState('')
  const errs: string[] = []
  if (!zh.trim()) errs.push('填中文名')
  if (!KEY_RE.linkTypes.test(key)) errs.push('键只能用大写字母、数字、下划线')
  else if (draft.linkTypes.some(l => l.key === key)) errs.push('键已存在')
  if (!a.length || !b.length) errs.push('选起点和终点类型')
  const opts = draft.objectTypes.map(t => ({ key: t.key, zh: t.zh }))
  const save = () => {
    edit(s => addLink(s, { key, zh: zh.trim(), from: a, to: b, cardinality: card, containment: contain, desc: desc.trim(), visibility: 'public', source: '' }))
    go({ kind: 'link', key })
    onClose()
  }
  return (
    <Modal
      title="新建链接类型"
      onClose={onClose}
      footer={
        <>
          {errs.length > 0 && zh && <span className="mr-auto text-xs text-warn">{errs[0]}</span>}
          <Btn onClick={onClose}>取消</Btn>
          <Btn tone="primary" disabled={errs.length > 0} onClick={save}>
            新建
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="中文名">
          <Text value={zh} onCommit={setZh} placeholder="如：适用保修" />
        </Field>
        <Field label="键（大写英文，创建后不能改）">
          <Text value={key} onCommit={v => setKey(v.trim().toUpperCase())} mono placeholder="HAS_WARRANTY" />
        </Field>
        <Field label="起点类型" wide>
          <TypePicker values={a} options={opts} onChange={setA} />
        </Field>
        <Field label="终点类型" wide>
          <TypePicker values={b} options={opts} onChange={setB} />
        </Field>
        <Field label="基数">
          <Select value={card} options={[...CARDINALITIES]} onChange={setCard} />
        </Field>
        <div className="flex items-end pb-0.5">
          <Check2 on={contain} onChange={setContain} label="下层关系（双击展开）" />
        </div>
        <Field label="依据（按什么建立这条链接）" wide>
          <Area value={desc} onCommit={setDesc} rows={2} />
        </Field>
      </div>
    </Modal>
  )
}

export function NewActionDialog({ onClose }: { onClose: () => void }) {
  const { draft, edit, go } = useEditor()
  const [zh, setZh] = useState('')
  const [key, setKey] = useState('')
  const [desc, setDesc] = useState('')
  const errs: string[] = []
  if (!zh.trim()) errs.push('填中文名')
  if (!KEY_RE.actionTypes.test(key)) errs.push('键只能用英文字母、数字、下划线')
  else if (draft.actionTypes.some(x => x.key === key)) errs.push('键已存在')
  const save = () => {
    edit(s => addAction(s, { key, zh: zh.trim(), desc: desc.trim(), parameters: [], reads: [], writes: [], outputs: '', steps: [], sources: [], rulesets: [], runnable: '', visibility: 'public' }))
    go({ kind: 'action', key })
    onClose()
  }
  return (
    <Modal
      title="新建动作类型"
      onClose={onClose}
      footer={
        <>
          {errs.length > 0 && zh && <span className="mr-auto text-xs text-warn">{errs[0]}</span>}
          <Btn onClick={onClose}>取消</Btn>
          <Btn tone="primary" disabled={errs.length > 0} onClick={save}>
            新建
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="中文名">
          <Text value={zh} onCommit={setZh} placeholder="如：校核保修期" />
        </Field>
        <Field label="键（英文，创建后不能改）">
          <Text value={key} onCommit={v => setKey(v.trim())} mono placeholder="CheckWarranty" />
        </Field>
        <Field label="说明" wide>
          <Area value={desc} onCommit={setDesc} rows={2} />
        </Field>
      </div>
    </Modal>
  )
}
