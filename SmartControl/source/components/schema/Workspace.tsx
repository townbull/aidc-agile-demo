/** 保存与回退（未发布的编辑结果）、导入画布、生成报告。 */
import { useMemo, useState } from 'react'
import { ArchiveRestore, ChevronDown, ChevronRight, Download, FileArchive, FileCode2, FileText, FileType2, Globe, Loader2, Pencil, RotateCcw, Save, Trash2, Upload } from 'lucide-react'
import { cn } from '../ui'
import { describe, type Op, type Schema, type Scope } from '../../model/schema'
import type { Analysis } from '../../model/schemaCheck'
import { timeText } from '../../model/files'
import { planImport, readImport, type CanvasImport } from '../../model/canvasZip'
import { DETAIL_ZH, SECTION_ZH, type DetailScope, type ReportSection } from '../../model/report'
import type { SavePoint } from '../../model/workspace'
import { Btn, Check2, Empty, Field, Modal, Select, Tag, Text } from './kit'

const AUTO_ZH: Record<string, string> = { rollback: '回退前', import: '导入前', discard: '放弃前', disconnect: '断开前', switch: '切换前', restore: '打开页面时' }

/** 保存点的默认名字：第一处改动的说明。 */
export function defaultSaveName(ops: Op[], base: Schema, draft: Schema): string {
  if (!ops.length) return '保存'
  const first = describe(ops[0], base, draft)
  const t = Array.from(first).length > 36 ? Array.from(first).slice(0, 36).join('') + '…' : first
  return ops.length > 1 ? `${t} 等 ${ops.length} 处` : t
}

// ---------------------------------------------------------------------------- 保存
export function SaveDialog({ defaultName, count, onSave, onClose }: { defaultName: string; count: number; onSave: (name: string, note: string) => void; onClose: () => void }) {
  const [name, setName] = useState(defaultName)
  const [note, setNote] = useState('')
  const go = () => onSave(name.trim() || defaultName, note.trim())
  return (
    <Modal
      title="保存当前草稿"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>取消</Btn>
          <Btn tone="primary" onClick={go}>
            <Save className="size-3.5" /> 保存
          </Btn>
        </>
      }
    >
      <div className="space-y-3 text-xs leading-relaxed text-ink-2">
        <p>把当前草稿（{count} 处未发布的改动）另存为一个保存点。以后可以在「保存与回退」里回退到这里；回退前的草稿也会自动保存，随时能回来。</p>
        <Field label="名称">
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && go()}
            className="h-8 w-full rounded-md border border-line-strong bg-sunken px-2.5 text-xs text-ink focus:border-accent/60 focus:outline-none"
            aria-label="保存点名称"
          />
        </Field>
        <Field label="备注（可选）">
          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            rows={2}
            placeholder="为什么这样改、还差什么"
            className="w-full resize-y rounded-md border border-line-strong bg-sunken px-2.5 py-2 text-xs text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none"
            aria-label="保存点备注"
          />
        </Field>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------- 保存与回退
export function SavesDialog({
  saves,
  current,
  opsCount,
  baseVersion,
  baseHashOf,
  onSave,
  onRollback,
  onRename,
  onDelete,
  onDownload,
  onDiscard,
  onClose,
}: {
  saves: SavePoint[]
  /** 与当前草稿相同的保存点 ID */
  current: string | null
  opsCount: number
  baseVersion: string
  baseHashOf: (scope: Scope) => string
  onSave: () => void
  onRollback: (sp: SavePoint) => string | null
  onRename: (id: string, name: string, note: string) => void
  onDelete: (id: string) => void
  onDownload: (sp: SavePoint) => void
  onDiscard: () => void
  onClose: () => void
}) {
  const [filter, setFilter] = useState<'all' | 'manual' | 'auto'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const list = saves.filter(s => filter === 'all' || (filter === 'auto' ? !!s.auto : !s.auto))
  return (
    <Modal wide title="保存与回退" onClose={onClose} footer={<Btn onClick={onClose}>关闭</Btn>}>
      <div className="space-y-4 text-xs leading-relaxed text-ink-2">
        <p>
          草稿随时自动暂存在这台电脑的浏览器里，关掉页面也不会丢。「保存」把当前草稿另存为一个<span className="text-ink">保存点</span>；需要时可以回退到任一保存点，回退前的草稿会自动保存，随时能回来。保存点只存在这台电脑上，换电脑请用「文件 › 导出画布」。
        </p>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2.5">
          <span className="w-full min-w-0 sm:w-auto sm:flex-1">
            当前草稿：{opsCount ? `${opsCount} 处未发布的改动（基于 ${baseVersion}）` : `与已发布的 ${baseVersion} 版相同`}
            {current && <span className="ml-1.5 text-ok">· 已保存</span>}
          </span>
          <Btn tone="primary" disabled={!opsCount} onClick={onSave}>
            <Save className="size-3.5" /> 保存当前草稿…
          </Btn>
          <Btn disabled={!opsCount} onClick={onDiscard} title="回到已发布版本；放弃前的草稿会自动保存">
            <RotateCcw className="size-3.5" /> 回退到已发布版本
          </Btn>
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              ['all', `全部 ${saves.length}`],
              ['manual', `手动保存 ${saves.filter(s => !s.auto).length}`],
              ['auto', `自动保存 ${saves.filter(s => s.auto).length}`],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={cn('h-6 rounded-full border px-2.5 text-[11px] transition-colors', filter === k ? 'border-accent/50 text-accent' : 'border-line text-ink-3 hover:text-ink')}>
              {l}
            </button>
          ))}
        </div>
        {!list.length ? (
          <Empty>{saves.length ? '这个筛选下没有保存点' : '还没有保存点。改了结构以后点「保存」，就能在这里回退。'}</Empty>
        ) : (
          <ul className="space-y-2">
            {list.map(sp => {
              const same = sp.baseHash === baseHashOf(sp.scope)
              return (
                <li key={sp.id} className={cn('rounded-lg border px-3 py-2.5', current === sp.id ? 'border-ok/40' : 'border-line')}>
                  {renaming === sp.id ? (
                    <RenameForm
                      sp={sp}
                      onDone={(n, note) => {
                        onRename(sp.id, n, note)
                        setRenaming(null)
                      }}
                      onCancel={() => setRenaming(null)}
                    />
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm text-ink">{sp.name}</span>
                        {current === sp.id && <Tag tone="ok">与当前草稿相同</Tag>}
                        {sp.auto && <Tag tone="muted">自动 · {AUTO_ZH[sp.auto] ?? sp.auto}</Tag>}
                        {!same && <Tag tone="warn">基于 {sp.baseVersion}</Tag>}
                      </div>
                      <div className="mt-0.5 text-[11px] text-ink-3">
                        {timeText(sp.at)} · {sp.source} · {sp.ops.length} 处改动{sp.author ? ` · ${sp.author}` : ''}
                      </div>
                      {sp.note && <p className="mt-1 whitespace-pre-wrap text-ink-2">{sp.note}</p>}
                      {errs[sp.id] && <p className="mt-1 text-danger">{errs[sp.id]}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {confirm === sp.id ? (
                          <>
                            <span className="text-ink">{opsCount ? '回退会把草稿换成这个保存点，当前草稿先自动保存。确定？' : '把草稿换成这个保存点？'}</span>
                            <Btn
                              tone="primary"
                              onClick={() => {
                                const err = onRollback(sp)
                                setConfirm(null)
                                if (err) setErrs(e => ({ ...e, [sp.id]: err }))
                              }}
                            >
                              确定回退
                            </Btn>
                            <Btn onClick={() => setConfirm(null)}>取消</Btn>
                          </>
                        ) : (
                          <>
                            <Btn tone="line" disabled={current === sp.id} onClick={() => setConfirm(sp.id)} className="border-accent/40 text-accent hover:text-accent">
                              <ArchiveRestore className="size-3.5" /> 回退到这里
                            </Btn>
                            <Btn tone="ghost" onClick={() => setOpen(open === sp.id ? null : sp.id)}>
                              {open === sp.id ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />} 改动
                            </Btn>
                            <Btn tone="ghost" onClick={() => setRenaming(sp.id)}>
                              <Pencil className="size-3.5" /> 改名
                            </Btn>
                            <Btn tone="ghost" onClick={() => onDownload(sp)} title="下载这个保存点（JSON，可在「导入画布」里导入）">
                              <Download className="size-3.5" /> 下载
                            </Btn>
                            <Btn tone="ghost" onClick={() => onDelete(sp.id)} className="ml-auto hover:text-danger">
                              <Trash2 className="size-3.5" /> 删除
                            </Btn>
                          </>
                        )}
                      </div>
                      {open === sp.id && (
                        <ul className="thin-scroll mt-2 max-h-48 space-y-0.5 overflow-y-auto border-t border-line pt-2 text-[11px] text-ink-2">
                          {(sp.summary.length ? sp.summary : sp.ops.map(o => `${o.op} ${o.coll} ${o.key ?? o.value?.key ?? o.value?.id ?? ''}`)).map((c, i) => (
                            <li key={i}>· {c}</li>
                          ))}
                          {sp.ops.length > sp.summary.length && sp.summary.length > 0 && <li className="text-ink-3">· ……另有 {sp.ops.length - sp.summary.length} 处</li>}
                        </ul>
                      )}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Modal>
  )
}

function RenameForm({ sp, onDone, onCancel }: { sp: SavePoint; onDone: (name: string, note: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(sp.name)
  const [note, setNote] = useState(sp.note)
  return (
    <div className="space-y-2">
      <Field label="名称">
        <input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && onDone(name.trim() || sp.name, note)} aria-label="保存点名称" className="h-8 w-full rounded-md border border-line-strong bg-sunken px-2.5 text-xs text-ink focus:border-accent/60 focus:outline-none" />
      </Field>
      <Field label="备注">
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} aria-label="保存点备注" className="w-full resize-y rounded-md border border-line-strong bg-sunken px-2.5 py-2 text-xs text-ink focus:border-accent/60 focus:outline-none" />
      </Field>
      <div className="flex gap-1.5">
        <Btn tone="primary" onClick={() => onDone(name.trim() || sp.name, note.trim())}>
          保存
        </Btn>
        <Btn onClick={onCancel}>取消</Btn>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------- 导入
const KIND_ZH: Record<CanvasImport['kind'], string> = { canvas: '画布压缩包', release: '发布包', ops: '改动列表', schema: '结构文件' }

export function ImportDialog({
  base,
  scope,
  opsCount,
  onPick,
  onImport,
  onClose,
}: {
  base: Schema
  scope: Scope
  opsCount: number
  onPick: () => Promise<{ name: string; bytes: Uint8Array } | null>
  onImport: (imp: CanvasImport, plan: ReturnType<typeof planImport> | null, o: { draft: boolean; saves: boolean }) => void
  onClose: () => void
}) {
  const [imp, setImp] = useState<CanvasImport | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [useDraft, setUseDraft] = useState(true)
  const [useSaves, setUseSaves] = useState(true)
  const plan = useMemo(() => {
    if (!imp) return null
    try {
      return { ok: planImport(imp, base, scope), err: '' }
    } catch (e) {
      return { ok: null, err: (e as Error).message }
    }
  }, [imp, base, scope])
  const choose = async () => {
    setErr('')
    const f = await onPick()
    if (!f) return
    setBusy(true)
    try {
      const r = readImport(f.name, f.bytes)
      setImp(r)
      setUseDraft(true)
      setUseSaves(r.saves.length > 0)
    } catch (e) {
      setImp(null)
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const draftOk = !!plan?.ok
  const canImport = !!imp && ((useDraft && draftOk) || (useSaves && imp.saves.length > 0))
  const changes = plan?.ok ? plan.ok.ops.map(o => describe(o, base, plan.ok!.draft)) : []
  return (
    <Modal
      wide
      title="导入画布"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>取消</Btn>
          <Btn tone="primary" disabled={!canImport} onClick={() => imp && onImport(imp, useDraft && plan?.ok ? plan.ok : null, { draft: useDraft && draftOk, saves: useSaves && imp.saves.length > 0 })}>
            <Upload className="size-3.5" /> 导入
          </Btn>
        </>
      }
    >
      <div className="space-y-4 text-xs leading-relaxed text-ink-2">
        <p>选「文件 › 导出画布」得到的 zip，恢复其中的草稿（全部要素和未发布的改动）和保存点。也可以选发布包、「下载原来的改动」得到的改动列表，或完整的结构文件（JSON）。</p>
        <div className="flex flex-wrap items-center gap-2">
          <Btn onClick={() => void choose()} disabled={busy}>
            {busy ? <Loader2 className="spin size-3.5" /> : <FileArchive className="size-3.5" />} {imp ? '换一个文件…' : '选择文件…'}
          </Btn>
          {imp && <span className="font-mono text-[11px] text-ink">{imp.fileName}</span>}
          {err && <span className="text-danger">{err}</span>}
        </div>
        {imp && (
          <>
            <div className="rounded-lg border border-line px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone="accent">{KIND_ZH[imp.kind]}</Tag>
                <span className="text-ink">{imp.note}</span>
              </div>
              <div className="mt-1 text-[11px] text-ink-3">
                {imp.baseVersion ? `基于 ${imp.baseVersion} 版` : '没有记录基于哪个版本'}
                {imp.scope ? `（${imp.scope === 'full' ? '完整结构' : '公开部分'}）` : ''} · 当前编辑器是 {base.version} 版（{scope === 'full' ? '完整结构' : '公开部分'}）
                {imp.manifest && ` · 导出时 ${imp.manifest.draft.changes} 处改动、${imp.manifest.counts.saves ?? 0} 个保存点`}
              </div>
              {imp.warnings.map((w, i) => (
                <p key={i} className="mt-1 text-warn">
                  {w}
                </p>
              ))}
            </div>
            <div className="space-y-2">
              <div>
                <Check2 on={useDraft && draftOk} disabled={!draftOk} onChange={setUseDraft} label={<span>用导入的草稿替换当前草稿{opsCount ? `（当前 ${opsCount} 处改动会先自动保存）` : ''}</span>} />
                {plan?.err ? (
                  <p className="ml-6 text-danger">{plan.err}</p>
                ) : plan?.ok ? (
                  <div className="ml-6">
                    {plan.ok.notes.map((n, i) => (
                      <p key={i} className="text-warn">
                        {n}
                      </p>
                    ))}
                    <p className="text-ink-3">导入后草稿有 {plan.ok.ops.length} 处改动：</p>
                    <ul className="thin-scroll mt-1 max-h-36 space-y-0.5 overflow-y-auto rounded-md border border-line px-2.5 py-1.5 text-[11px]">
                      {changes.length ? changes.slice(0, 200).map((c, i) => <li key={i}>· {c}</li>) : <li className="text-ink-3">（与已发布版本相同）</li>}
                    </ul>
                  </div>
                ) : null}
              </div>
              <Check2 on={useSaves && imp.saves.length > 0} disabled={!imp.saves.length} onChange={setUseSaves} label={`导入保存点（${imp.saves.length} 个；这台电脑上已有的不会重复）`} />
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------- 报告
export type ReportFormat = 'pdf' | 'docx' | 'html' | 'md'
export const FORMATS: { k: ReportFormat; label: string; ext: string; hint: string; icon: typeof FileText }[] = [
  { k: 'pdf', label: 'PDF', ext: '.pdf', hint: '打印、发给别人看', icon: FileText },
  { k: 'docx', label: 'Word', ext: '.docx', hint: 'Word、WPS 里接着编辑', icon: FileType2 },
  { k: 'html', label: '网页', ext: '.html', hint: '浏览器打开，带目录', icon: Globe },
  { k: 'md', label: 'Markdown', ext: '.md', hint: '给 AI 或放进 Git', icon: FileCode2 },
]
export type ReportChoice = { format: ReportFormat; subject: 'draft' | 'base'; sections: ReportSection[]; detail: DetailScope; title: string; author: string }

export function ReportDialog({ defaultTitle, author, baseVersion, opsCount, analysisFor, onMake, onClose }: { defaultTitle: string; author: string; baseVersion: string; opsCount: number; analysisFor: (subject: 'draft' | 'base') => Analysis; onMake: (c: ReportChoice) => Promise<string>; onClose: () => void }) {
  const [format, setFormat] = useState<ReportFormat>('pdf')
  const [subject, setSubject] = useState<'draft' | 'base'>(opsCount ? 'draft' : 'base')
  const [sections, setSections] = useState<ReportSection[]>(['overview', 'changes', 'checks', 'detail', 'versions'])
  const [detail, setDetail] = useState<DetailScope>('all')
  const [title, setTitle] = useState(defaultTitle)
  const [who, setWho] = useState(author)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const a = analysisFor(subject)
  const toggle = (s: ReportSection) => setSections(v => (v.includes(s) ? v.filter(x => x !== s) : [...v, s]))
  const make = async () => {
    setBusy(true)
    setMsg(null)
    await new Promise(r => setTimeout(r, 30))
    try {
      const name = await onMake({ format, subject, sections, detail, title, author: who })
      setMsg({ ok: true, text: `已生成并下载：${name}` })
    } catch (e) {
      setMsg({ ok: false, text: `生成失败：${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }
  const usable = sections.filter(s => s !== 'changes' || subject === 'draft')
  return (
    <Modal
      wide
      title="生成报告"
      onClose={onClose}
      footer={
        <>
          {msg && <span className={cn('mr-auto text-xs', msg.ok ? 'text-ok' : 'text-danger')}>{msg.text}</span>}
          <Btn onClick={onClose}>{msg?.ok ? '关闭' : '取消'}</Btn>
          <Btn tone="primary" disabled={busy || !usable.length} onClick={() => void make()}>
            {busy ? <Loader2 className="spin size-3.5" /> : <Download className="size-3.5" />} 生成并下载
          </Btn>
        </>
      }
    >
      <div className="space-y-4 text-xs leading-relaxed text-ink-2">
        <div>
          <div className="mb-1.5 text-[11px] text-ink-3">格式</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FORMATS.map(f => (
              <button
                key={f.k}
                type="button"
                aria-pressed={format === f.k}
                onClick={() => setFormat(f.k)}
                className={cn('flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors', format === f.k ? 'border-accent/60 bg-accent/[0.06]' : 'border-line hover:border-ink-3')}
              >
                <span className="flex items-center gap-1.5 text-sm text-ink">
                  <f.icon className={cn('size-4', format === f.k ? 'text-accent' : 'text-ink-3')} /> {f.label}
                  <span className="font-mono text-[11px] text-ink-3">{f.ext}</span>
                </span>
                <span className="text-[11px] text-ink-3">{f.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="报告内容">
            <Select
              value={subject}
              onChange={v => setSubject(v as 'draft' | 'base')}
              options={[
                ['draft', `当前草稿（含 ${opsCount} 处未发布的改动）`],
                ['base', `已发布的 ${baseVersion} 版`],
              ]}
              ariaLabel="报告内容"
            />
          </Field>
          <Field label="结构明细范围">
            <Select value={detail} onChange={v => setDetail(v as DetailScope)} options={(Object.keys(DETAIL_ZH) as DetailScope[]).map(k => [k, DETAIL_ZH[k]] as [string, string])} ariaLabel="结构明细范围" disabled={!sections.includes('detail')} />
          </Field>
        </div>
        <div>
          <div className="mb-1 text-[11px] text-ink-3">包含</div>
          <div className="flex flex-wrap gap-x-2">
            {(Object.keys(SECTION_ZH) as ReportSection[]).map(s => (
              <Check2 key={s} on={sections.includes(s) && (s !== 'changes' || subject === 'draft')} disabled={s === 'changes' && subject !== 'draft'} onChange={() => toggle(s)} label={SECTION_ZH[s] + (s === 'checks' ? `（${a.issues.filter(i => i.level !== 'info').length} 条错误和警告）` : '')} />
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
          <Field label="标题">
            <Text value={title} onCommit={setTitle} ariaLabel="报告标题" />
          </Field>
          <Field label="编写人">
            <Text value={who} onCommit={setWho} placeholder="名字" ariaLabel="编写人" />
          </Field>
        </div>
        <p className="text-[11px] text-ink-3">
          {format === 'pdf'
            ? 'PDF 用阅读器自带的中文字体（宋体）显示，不嵌入字体，文件小，文字可以选中和搜索；书签按章节和类型生成。'
            : format === 'docx'
              ? 'Word 文件用标题样式排版，可以在 Word 或 WPS 里「引用 › 目录」一键生成目录；表头跨页重复。'
              : format === 'html'
                ? '网页是单个文件，浏览器打开就能看，带目录；也可以用浏览器打印成 PDF。'
                : 'Markdown 适合交给 AI 助手读，或放进 Git 仓库对比变化。'}
          {sections.includes('detail') && detail === 'all' ? ' 全部要素的明细较长（约几十页）。' : ''}
        </p>
      </div>
    </Modal>
  )
}
