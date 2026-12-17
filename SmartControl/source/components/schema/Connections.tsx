/** 本体仓库连接管理：保存多个连接（仓库、分支、数据路径、令牌），测试、连接或切换、断开、清除令牌、删除。 */
import { useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronRight, CircleDot, Eye, EyeOff, FlaskConical, GitBranch, KeyRound, Loader2, Pencil, Plug, Plus, RefreshCw, Trash2, Unplug, XCircle } from 'lucide-react'
import { cn } from '../ui'
import { listBranches, probe, tokenUrl, type ProbeItem } from '../../model/github'
import { REPO_DEFAULT } from '../../model/schemaData'
import { timeText, beijing } from '../../model/files'
import { PATH_FIELDS, cleanPaths, connLabel, defaultConnName, getToken, newConn, repoConfOf, tokenKept, type ConnCheck, type ConnRecord, type ConnStore, type RepoPaths } from '../../model/workspace'
import { Btn, Check2, Empty, Field, Modal, Tag, inputCls } from './kit'

export type LiveConn = { id: string | null; fullName: string; branch: string; push: boolean; version: string } | null

/** 怎么生成 GitHub 令牌。 */
export function TokenGuide({ repo, open }: { repo: string; open?: boolean }) {
  return (
    <details className="rounded-md border border-line px-3 py-2 text-xs leading-relaxed text-ink-2" open={open}>
      <summary className="cursor-pointer text-ink">怎么生成令牌（第一次需要，约 2 分钟）</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>
          打开{' '}
          <a href={tokenUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
            GitHub › 新建细粒度令牌
          </a>
          （国内访问 github.com 可能要开代理）。
        </li>
        <li>名称随意，如「本体结构编辑器」；有效期按需要选。</li>
        <li>Repository access 选 Only select repositories，选 {repo}。</li>
        <li>Permissions › Repository permissions › Contents 选 Read and write（只读结构选 Read-only）。</li>
        <li>点 Generate token，把生成的令牌复制到「令牌」里。</li>
      </ol>
    </details>
  )
}

const ProbeList = ({ items }: { items: ProbeItem[] }) => (
  <ul className="space-y-1">
    {items.map((it, i) => (
      <li key={i} className="flex items-start gap-2 text-[11px] leading-relaxed">
        {it.ok === true ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-ok" /> : it.ok === false ? <XCircle className="mt-0.5 size-3.5 shrink-0 text-danger" /> : <CircleDot className="mt-0.5 size-3.5 shrink-0 text-warn" />}
        <span className="w-16 shrink-0 text-ink-3">{it.label}</span>
        <span className="min-w-0 flex-1 break-all text-ink-2">{it.detail}</span>
      </li>
    ))}
  </ul>
)

async function runProbe(rec: Pick<ConnRecord, 'owner' | 'repo' | 'branch' | 'paths'>, token: string) {
  const rc = repoConfOf(rec)
  const r = await probe({ owner: rec.owner, repo: rec.repo, branch: rec.branch, token }, rc)
  const check: ConnCheck = { at: beijing().iso, ok: r.ok, push: r.push, private: r.private, version: r.version, note: r.items.find(i => i.ok === false)?.detail }
  return { items: r.items, check }
}

type FormValue = { name: string; ownerRepo: string; branch: string; token: string; remember: boolean; paths: Partial<RepoPaths> }

function ConnForm({ initial, stored, busy, onCancel, onSubmit }: { initial: ConnRecord | null; stored: boolean; busy: boolean; onCancel: () => void; onSubmit: (v: FormValue, connect: boolean) => void }) {
  const [v, setV] = useState<FormValue>({
    name: initial?.name ?? '',
    ownerRepo: initial ? `${initial.owner}/${initial.repo}` : `${REPO_DEFAULT.owner}/${REPO_DEFAULT.repo}`,
    branch: initial?.branch ?? REPO_DEFAULT.branch,
    token: '',
    remember: initial?.remember ?? true,
    paths: { ...initial?.paths },
  })
  const [show, setShow] = useState(false)
  const [adv, setAdv] = useState(!!cleanPaths(initial?.paths))
  const [branches, setBranches] = useState<string[]>([])
  const [testing, setTesting] = useState(false)
  const [test, setTest] = useState<{ items: ProbeItem[] } | null>(null)
  const [err, setErr] = useState('')
  const set = (p: Partial<FormValue>) => setV(x => ({ ...x, ...p }))
  const [owner, repo] = v.ownerRepo.trim().split('/')
  const valid = !!owner?.trim() && !!repo?.trim() && !!v.branch.trim()
  const token = v.token.trim()
  const canUseToken = !!token || stored
  const recOf = () => ({ owner: owner.trim(), repo: repo.trim(), branch: v.branch.trim(), paths: cleanPaths(v.paths) })
  const tok = () => token || (initial ? (getToken(initial.id) ?? '') : '')
  const loadBranches = async () => {
    setErr('')
    try {
      setBranches(await listBranches({ owner: owner.trim(), repo: repo.trim(), branch: v.branch.trim(), token: tok() }))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const doTest = async () => {
    setTesting(true)
    setErr('')
    try {
      setTest(await runProbe(recOf(), tok()))
    } finally {
      setTesting(false)
    }
  }
  const listId = `branches-${initial?.id ?? 'new'}`
  return (
    <div className="space-y-3 rounded-lg border border-accent/30 bg-accent/[0.03] px-3 py-3">
      <div className="text-sm text-ink">{initial ? `编辑连接「${initial.name}」` : '新建连接'}</div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_190px]">
        <Field label="名称">
          <input value={v.name} onChange={e => set({ name: e.target.value })} placeholder={valid ? defaultConnName(owner.trim(), repo.trim(), v.branch.trim()) : '如：aidc-agile 正式'} aria-label="连接名称" className={inputCls} />
        </Field>
        <Field label="仓库（所有者/仓库名）">
          <input value={v.ownerRepo} onChange={e => set({ ownerRepo: e.target.value })} aria-label="仓库" className={cn(inputCls, 'font-mono')} />
        </Field>
        <Field label="分支">
          <div className="flex gap-1">
            <input value={v.branch} list={listId} onChange={e => set({ branch: e.target.value })} aria-label="分支" className={cn(inputCls, 'font-mono')} />
            <datalist id={listId}>
              {branches.map(b => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>
        </Field>
      </div>
      <Field
        label="令牌"
        hint={
          <>
            只存在这台电脑的浏览器里，只发给 api.github.com；不勾「记住」时关掉页面就清除。
            {branches.length > 0 && <span className="text-ok"> 已读到 {branches.length} 个分支，可在「分支」里选。</span>}
          </>
        }
      >
        <div className="flex gap-1.5">
          <input
            type={show ? 'text' : 'password'}
            value={v.token}
            onChange={e => set({ token: e.target.value })}
            autoComplete="off"
            placeholder={stored ? '已记住令牌（留空表示不变）' : 'github_pat_…'}
            aria-label="令牌"
            className={cn(inputCls, 'flex-1 font-mono')}
          />
          <Btn tone="ghost" onClick={() => setShow(x => !x)} title={show ? '隐藏令牌' : '显示令牌'}>
            {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </Btn>
          <Btn disabled={!valid || !canUseToken} onClick={() => void loadBranches()} title="用令牌读出仓库的分支，方便选择">
            <GitBranch className="size-3.5" /> 读取分支
          </Btn>
        </div>
      </Field>
      <Check2 on={v.remember} onChange={r => set({ remember: r })} label="在这台电脑上记住令牌" />
      <div>
        <button type="button" onClick={() => setAdv(x => !x)} className="inline-flex items-center gap-1 text-[11px] text-ink-3 hover:text-ink">
          {adv ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />} 高级：数据路径（仓库的目录结构与 aidc-agile 不同时才需要改）
        </button>
        {adv && (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {PATH_FIELDS.map(([k, label, hint]) => (
              <Field key={k} label={label} hint={hint}>
                <input value={v.paths[k] ?? ''} placeholder={REPO_DEFAULT[k]} onChange={e => set({ paths: { ...v.paths, [k]: e.target.value } })} aria-label={label} className={cn(inputCls, 'font-mono')} />
              </Field>
            ))}
            <div className="sm:col-span-2">
              <Btn tone="ghost" onClick={() => set({ paths: {} })}>
                恢复默认路径
              </Btn>
            </div>
          </div>
        )}
      </div>
      {!stored && !initial && <TokenGuide repo={valid ? `${owner.trim()}/${repo.trim()}` : 'aidc-agile'} />}
      {test && (
        <div className="rounded-md border border-line bg-panel px-3 py-2">
          <div className="mb-1 text-[11px] text-ink-3">测试结果</div>
          <ProbeList items={test.items} />
        </div>
      )}
      {err && <p className="text-xs text-danger">{err}</p>}
      <div className="flex flex-wrap justify-end gap-1.5">
        <Btn onClick={onCancel}>取消</Btn>
        <Btn disabled={!valid || !canUseToken || testing} onClick={() => void doTest()}>
          {testing ? <Loader2 className="spin size-3.5" /> : <FlaskConical className="size-3.5" />} 测试
        </Btn>
        <Btn disabled={!valid} onClick={() => onSubmit(v, false)}>
          保存
        </Btn>
        <Btn tone="primary" disabled={!valid || !canUseToken || busy} onClick={() => onSubmit(v, true)}>
          {busy ? <Loader2 className="spin size-3.5" /> : <Plug className="size-3.5" />} 保存并连接
        </Btn>
      </div>
    </div>
  )
}

export function ConnectionsDialog({
  store,
  live,
  busy,
  error,
  draftChanges,
  onConnect,
  onSaveRec,
  onDelete,
  onClearToken,
  onDisconnect,
  onReload,
  onTested,
  onClose,
}: {
  store: ConnStore
  live: LiveConn
  busy: boolean
  error: string
  draftChanges: number
  onConnect: (rec: ConnRecord, token: string | null) => Promise<boolean>
  onSaveRec: (rec: ConnRecord, token: string | null) => void
  onDelete: (id: string) => void
  onClearToken: (id: string) => void
  onDisconnect: () => void
  onReload: () => void
  onTested: (id: string, check: ConnCheck) => void
  onClose: () => void
}) {
  const [editing, setEditing] = useState<string | 'new' | null>(store.list.length ? null : 'new')
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [tests, setTests] = useState<Record<string, { items: ProbeItem[]; running?: boolean }>>({})
  const [needToken, setNeedToken] = useState<string | null>(null)
  const submit = async (initial: ConnRecord | null, v: FormValue, connect: boolean) => {
    const [owner, repo] = v.ownerRepo.trim().split('/')
    const base = newConn({ name: v.name, owner: owner.trim(), repo: repo.trim(), branch: v.branch.trim(), remember: v.remember, paths: v.paths })
    const rec: ConnRecord = initial ? { ...initial, name: base.name, owner: base.owner, repo: base.repo, branch: base.branch, remember: base.remember, paths: base.paths, check: undefined } : base
    const token = v.token.trim() || null
    onSaveRec(rec, token)
    setEditing(null)
    setNeedToken(null)
    if (connect) await onConnect(rec, token)
  }
  const test = async (rec: ConnRecord) => {
    const token = getToken(rec.id)
    if (!token) {
      setNeedToken(rec.id)
      setEditing(rec.id)
      return
    }
    setTests(t => ({ ...t, [rec.id]: { items: [], running: true } }))
    const r = await runProbe(rec, token)
    setTests(t => ({ ...t, [rec.id]: { items: r.items } }))
    onTested(rec.id, r.check)
  }
  return (
    <Modal wide title="本体仓库连接" onClose={onClose} footer={<Btn onClick={onClose}>关闭</Btn>}>
      <div className="space-y-4 text-xs leading-relaxed text-ink-2">
        {live ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ok/30 bg-ok/[0.04] px-3 py-2.5">
            <span className="size-2 rounded-full bg-ok" />
            <span className="min-w-0 flex-1">
              已连接 <span className="font-mono text-ink">{live.fullName}</span> · 分支 <span className="font-mono text-ink">{live.branch}</span> · {live.push ? '读写，可以一键发布' : '只读'} · 结构 {live.version}
            </span>
            <Btn onClick={onReload} disabled={busy}>
              {busy ? <Loader2 className="spin size-3.5" /> : <RefreshCw className="size-3.5" />} 重新读取
            </Btn>
            <Btn onClick={onDisconnect}>
              <Unplug className="size-3.5" /> 断开
            </Btn>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line px-3 py-2.5">
            <span className="size-2 rounded-full border border-ink-3" />
            <span className="min-w-0 flex-1">未连接：正在用公开演示自带的数据（只含公开部分，不能一键发布）。连接后读取仓库里完整的本体结构和最新数据{draftChanges ? `，草稿的 ${draftChanges} 处改动会套用上去` : ''}。</span>
          </div>
        )}
        {error && <p className="rounded-md bg-danger/[0.06] px-3 py-2 text-danger">{error}</p>}

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-ink-3">已保存的连接 {store.list.length}</span>
          <Btn tone="ghost" className="ml-auto" onClick={() => setEditing('new')} disabled={editing === 'new'}>
            <Plus className="size-3.5" /> 新建连接
          </Btn>
        </div>
        {editing === 'new' && <ConnForm initial={null} stored={false} busy={busy} onCancel={() => setEditing(null)} onSubmit={(v, c) => void submit(null, v, c)} />}
        {!store.list.length && editing !== 'new' && <Empty>还没有保存的连接。点「新建连接」，填仓库、分支和令牌。</Empty>}
        <ul className="space-y-2">
          {store.list.map(rec => {
            const kept = tokenKept(rec.id)
            const isLive = !!live && live.id === rec.id
            const t = tests[rec.id]
            if (editing === rec.id)
              return (
                <li key={rec.id}>
                  {needToken === rec.id && <p className="mb-1.5 text-warn">这个连接没有记住令牌：请填入令牌。</p>}
                  <ConnForm initial={rec} stored={!!kept} busy={busy} onCancel={() => setEditing(null)} onSubmit={(v, c) => void submit(rec, v, c)} />
                </li>
              )
            return (
              <li key={rec.id} className={cn('rounded-lg border px-3 py-2.5', isLive ? 'border-ok/40' : 'border-line')}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm text-ink">{rec.name}</span>
                  {isLive && <Tag tone="ok">当前连接</Tag>}
                  {store.active === rec.id && !isLive && <Tag tone="muted">打开页面时自动连接</Tag>}
                  <Tag tone={kept ? 'neutral' : 'warn'}>
                    <KeyRound className="size-3" />
                    {kept === 'remembered' ? '令牌已记住' : kept === 'session' ? '令牌只在这个标签页' : '没有令牌'}
                  </Tag>
                  {rec.check && <Tag tone={rec.check.ok ? (rec.check.push ? 'ok' : 'warn') : 'danger'}>{rec.check.ok ? (rec.check.push ? '读写' : '只读') : '上次测试没通过'}</Tag>}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-ink-3">{connLabel(rec)}</div>
                <div className="text-[11px] text-ink-3">
                  {rec.lastUsedAt ? `上次连接 ${timeText(rec.lastUsedAt)}` : '还没连接过'}
                  {rec.check && ` · ${timeText(rec.check.at)} 测试${rec.check.ok ? `通过${rec.check.version ? `，结构 ${rec.check.version}` : ''}` : `：${rec.check.note ?? '没通过'}`}`}
                  {rec.paths && ' · 自定义了数据路径'}
                </div>
                {t && (
                  <div className="mt-2 rounded-md border border-line px-3 py-2">
                    {t.running ? (
                      <span className="inline-flex items-center gap-1.5 text-ink-3">
                        <Loader2 className="spin size-3.5" /> 正在测试…
                      </span>
                    ) : (
                      <ProbeList items={t.items} />
                    )}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {confirmDel === rec.id ? (
                    <>
                      <span className="text-ink">删除这个连接和它的令牌？{isLive ? '会断开当前连接。' : ''}</span>
                      <Btn
                        tone="danger"
                        onClick={() => {
                          onDelete(rec.id)
                          setConfirmDel(null)
                        }}
                      >
                        确定删除
                      </Btn>
                      <Btn onClick={() => setConfirmDel(null)}>取消</Btn>
                    </>
                  ) : (
                    <>
                      {isLive ? (
                        <Btn onClick={onDisconnect}>
                          <Unplug className="size-3.5" /> 断开
                        </Btn>
                      ) : (
                        <Btn
                          tone="primary"
                          disabled={busy}
                          onClick={() => {
                            if (!kept) {
                              setNeedToken(rec.id)
                              setEditing(rec.id)
                            } else void onConnect(rec, null)
                          }}
                        >
                          {busy ? <Loader2 className="spin size-3.5" /> : <Plug className="size-3.5" />} {live ? '切换到这个连接' : '连接'}
                        </Btn>
                      )}
                      <Btn onClick={() => void test(rec)} disabled={t?.running}>
                        <FlaskConical className="size-3.5" /> 测试
                      </Btn>
                      <Btn tone="ghost" onClick={() => setEditing(rec.id)}>
                        <Pencil className="size-3.5" /> 编辑
                      </Btn>
                      {kept && (
                        <Btn tone="ghost" onClick={() => onClearToken(rec.id)} title={isLive ? '清除后会断开当前连接' : undefined}>
                          <KeyRound className="size-3.5" /> 清除令牌
                        </Btn>
                      )}
                      <Btn tone="ghost" className="ml-auto hover:text-danger" onClick={() => setConfirmDel(rec.id)}>
                        <Trash2 className="size-3.5" /> 删除
                      </Btn>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <p className="text-[11px] text-ink-3">连接信息和令牌只存在这台电脑的浏览器里。可以存多个连接（如正式分支和 schema-test/ 开头的测试分支），随时切换；切换时草稿的改动会套用到新连接的最新结构上。</p>
      </div>
    </Modal>
  )
}
