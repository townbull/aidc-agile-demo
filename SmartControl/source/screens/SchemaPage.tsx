/**
 * 本体结构编辑器（产品认知本体 › 结构编辑器）：查看、检索、编辑本体结构（对象类型、属性、链接类型、动作类型、约束、索引），
 * 自动检查冲突和业务逻辑问题，按版本发布到 aidc-agile 仓库的 data/schema/。
 * 草稿只存在这台电脑的浏览器里（按「相对已发布版本的改动」保存），发布前不会影响任何数据。
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, GitBranch, History, Loader2, Redo2, RefreshCw, Undo2, X } from 'lucide-react'
import { TopNav } from '../components/Nav'
import { cn } from '../components/ui'
import { Ctx, opKeys, targetKeys, type EditorCtx, type Sel } from '../components/schema/context'
import { Navigator, Overview } from '../components/schema/Navigator'
import { TypeEditor } from '../components/schema/TypeEditor'
import { ActionEditor, ConstraintsOverview, IndexesOverview, LinkEditor } from '../components/schema/Editors'
import { ChangesPanel, IssuesPanel } from '../components/schema/Panels'
import { PublishDialog, RepoDialog, VersionsDialog, type Conn, type ConnectInput, type RepoInit } from '../components/schema/Release'
import { Btn } from '../components/schema/kit'
import { applyOps, canonical, compareVersion, diff, normalize, scopeHash, type Op, type Schema, type Scope, type Target } from '../model/schema'
import { analyze, computeFacts, type DataView } from '../model/schemaCheck'
import { BUNDLE, BUNDLE_SCHEMA, REPO_DEFAULT, bundleData, repoData, versionFromRelease, type RepoConf, type VersionInfo } from '../model/schemaData'
import { checkRepo, listDir, readText, type GhConf } from '../model/github'

const DRAFT_KEY = 'smartcontrol.schemaEditor.draft.v1'
const REPO_KEY = 'smartcontrol.schemaEditor.repo.v1'
const TOKEN_KEY = 'smartcontrol.schemaEditor.token'
const AUTHOR_KEY = 'smartcontrol.schemaEditor.author'

type Saved = { scope: Scope; baseVersion: string; baseHash: string; ops: Op[]; savedAt: string }
type Hist = { past: Schema[]; now: Schema; future: Schema[] }
type Pane = 'nav' | 'edit' | 'check' | 'changes'

function useMedia(q: string) {
  const [on, setOn] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const f = () => setOn(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [q])
  return on
}

const readJson = <T,>(store: Storage, key: string): T | null => {
  try {
    const t = store.getItem(key)
    return t ? (JSON.parse(t) as T) : null
  } catch {
    return null
  }
}

/** 打开页面时恢复草稿：基线没变就直接套用；基线变了就试着重新套用，套不上时保留原改动供下载。 */
function restore(base: Schema, scope: Scope): { draft: Schema; note: string; lost: Op[] | null } {
  const saved = readJson<Saved>(localStorage, DRAFT_KEY)
  if (!saved || !saved.ops?.length) return { draft: base, note: '', lost: null }
  try {
    const draft = applyOps(base, saved.ops)
    const same = saved.scope === scope && saved.baseHash === scopeHash(base, scope)
    return { draft, note: same ? '' : `草稿是在 ${saved.baseVersion} 版上改的，已套用到当前的 ${base.version} 版。`, lost: null }
  } catch (e) {
    return { draft: base, note: `浏览器里保存的草稿（基于 ${saved.baseVersion} 版，${saved.ops.length} 处改动）和当前结构对不上：${(e as Error).message}。已从当前版本重新开始，可以下载原来的改动。`, lost: saved.ops }
  }
}

async function loadRepo(conf: GhConf, repo: RepoConf) {
  const [schemaTxt, ontoTxt, repTxt, names] = await Promise.all([readText(conf, repo.schema), readText(conf, repo.ontology), readText(conf, repo.report), listDir(conf, repo.releases)])
  if (!schemaTxt) throw new Error(`仓库里没有 ${repo.schema}`)
  const full = normalize(JSON.parse(schemaTxt))
  const onto = ontoTxt ? JSON.parse(ontoTxt) : null
  const rels = await Promise.all(names.filter(n => n.endsWith('.json')).map(n => readText(conf, `${repo.releases}/${n}`)))
  const versions = rels
    .filter((t): t is string => !!t)
    .map(t => versionFromRelease(JSON.parse(t)))
    .sort((a, b) => compareVersion(b.version, a.version))
  const stale = onto && onto.meta?.['结构版本'] !== full.version ? `仓库里的数据还是按 ${onto.meta?.['结构版本']} 版结构构建的（结构已是 ${full.version}），数据检查可能不准。` : ''
  return { full, data: onto ? repoData(onto, repTxt ? JSON.parse(repTxt) : null) : bundleData(), versions, stale }
}

export default function SchemaPage() {
  const [params] = useSearchParams()
  const [base, setBase] = useState<Schema>(BUNDLE_SCHEMA)
  const [scope, setScope] = useState<Scope>('public')
  const [data, setData] = useState<DataView>(() => bundleData())
  const [versions, setVersions] = useState<VersionInfo[]>(BUNDLE.versions)
  const init = useMemo(() => restore(BUNDLE_SCHEMA, 'public'), [])
  const [hist, setHist] = useState<Hist>({ past: [], now: init.draft, future: [] })
  const [banner, setBanner] = useState<{ text: string; lost?: Op[] | null; tone: 'warn' | 'ok' } | null>(init.note ? { text: init.note, lost: init.lost, tone: 'warn' } : null)
  const [sel, setSel] = useState<Sel>(() => {
    const t = params.get('type'),
      l = params.get('link'),
      a = params.get('action')
    return t ? { kind: 'type', key: t } : l ? { kind: 'link', key: l } : a ? { kind: 'action', key: a } : { kind: 'overview' }
  })
  const [pane, setPane] = useState<Pane>(sel.kind === 'overview' ? 'nav' : 'edit')
  const [side, setSide] = useState<'check' | 'changes'>('check')
  const [drawer, setDrawer] = useState(false)
  const [dlg, setDlg] = useState<'publish' | 'repo' | 'versions' | null>(null)
  const [conn, setConn] = useState<Conn | null>(null)
  const [busy, setBusy] = useState(false)
  const [connErr, setConnErr] = useState('')
  const [author, setAuthorState] = useState(() => localStorage.getItem(AUTHOR_KEY) ?? '')
  const mainRef = useRef<HTMLElement>(null)
  const lg = useMedia('(min-width: 1024px)')
  const xl = useMedia('(min-width: 1280px)')
  const draft = hist.now

  const setAuthor = (v: string) => {
    setAuthorState(v)
    localStorage.setItem(AUTHOR_KEY, v)
  }

  // ------------------------------------------------------------ 编辑、撤销、重做
  const edit = useCallback((f: (s: Schema) => Schema) => {
    setHist(h => {
      const next = f(h.now)
      if (next === h.now) return h
      return { past: [...h.past.slice(-99), h.now], now: next, future: [] }
    })
  }, [])
  const undo = useCallback(() => setHist(h => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future] } : h)), [])
  const redo = useCallback(() => setHist(h => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h)), [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [undo, redo])

  // ------------------------------------------------------------ 差异、检查、保存草稿
  const ops = useMemo(() => diff(base, draft), [base, draft])
  const baseFacts = useMemo(() => computeFacts(base, base, data), [base, data])
  const checked = useDeferredValue(draft)
  const analysis = useMemo(() => analyze(checked, base, data, baseFacts), [checked, base, data, baseFacts])
  const baseIds = useMemo(() => new Set(analyze(base, base, data, baseFacts).issues.map(i => i.id)), [base, data, baseFacts])
  const stale = checked !== draft
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!ops.length) localStorage.removeItem(DRAFT_KEY)
      else localStorage.setItem(DRAFT_KEY, JSON.stringify({ scope, baseVersion: base.version, baseHash: scopeHash(base, scope), ops, savedAt: new Date().toISOString() } satisfies Saved))
    }, 400)
    return () => window.clearTimeout(t)
  }, [ops, base, scope])

  const marks = useMemo(() => {
    const m = new Map<string, { err: number; warn: number }>()
    for (const i of analysis.issues) {
      if (i.level === 'info') continue
      for (const k of targetKeys(i.target)) {
        const v = m.get(k) ?? { err: 0, warn: 0 }
        if (i.level === 'error') v.err++
        else v.warn++
        m.set(k, v)
      }
    }
    return m
  }, [analysis])
  const changes = useMemo(() => {
    const m = new Map<string, 'add' | 'edit'>()
    for (const op of ops) for (const [k, kind] of opKeys(op, base, draft)) if (kind === 'add' || !m.has(k)) m.set(k, kind)
    return m
  }, [ops, base, draft])
  const byTarget = useMemo(() => {
    const m = new Map<string, typeof analysis.issues>()
    for (const i of analysis.issues) {
      const k = canonical(i.target)
      m.set(k, [...(m.get(k) ?? []), i])
    }
    return m
  }, [analysis])

  const openPublish = () => {
    setConnErr('')
    setDlg('publish')
  }
  const discard = () => setHist(h => ({ past: [...h.past, h.now].slice(-100), now: base, future: [] }))
  const go = useCallback((s: Sel) => {
    setSel(s)
    setPane('edit')
    setDrawer(false)
    mainRef.current?.scrollTo({ top: 0 })
  }, [])

  // 从图谱页「在结构编辑器中编辑」跳过来：#/ontology/schema?type=… / ?link=… / ?action=…
  useEffect(() => {
    const t = params.get('type'),
      l = params.get('link'),
      a = params.get('action')
    if (t) go({ kind: 'type', key: t })
    else if (l) go({ kind: 'link', key: l })
    else if (a) go({ kind: 'action', key: a })
  }, [params, go])

  const ctx: EditorCtx = {
    base,
    draft,
    scope,
    ops,
    analysis,
    facts: analysis.facts,
    baseFacts,
    data,
    hiddenProps: scope === 'public' ? BUNDLE.hidden.properties : {},
    edit,
    sel,
    go,
    marksOf: k => marks.get(k) ?? { err: 0, warn: 0 },
    changeOf: k => changes.get(k) ?? null,
    issuesFor: (t: Target) => byTarget.get(canonical(t)) ?? [],
    isNew: id => !baseIds.has(id),
  }

  // ------------------------------------------------------------ 连接仓库
  // mode：dialog 从「连接仓库」窗口连接，成功后关窗口；inline 从发布窗口里连接，窗口保持打开；quiet 打开页面时自动连接、重新读取
  const connect = useCallback(
    async (v: ConnectInput, mode: 'dialog' | 'inline' | 'quiet' = 'dialog'): Promise<boolean> => {
      const quiet = mode === 'quiet'
      setBusy(true)
      setConnErr('')
      const conf: GhConf = { owner: v.owner, repo: v.repo, branch: v.branch, token: v.token }
      const repo: RepoConf = { ...REPO_DEFAULT, owner: v.owner, repo: v.repo, branch: v.branch }
      try {
        const info = await checkRepo(conf)
        const got = await loadRepo(conf, repo)
        const curOps = diff(base, hist.now)
        let next: Schema
        try {
          next = applyOps(got.full, curOps)
        } catch (e) {
          throw new Error(`草稿里有改动和仓库里的最新结构冲突（${(e as Error).message}），这些地方在仓库里已被别人改过。请在「改动」里撤销冲突的那几处（或放弃全部改动）后再连接，在最新版本上重新修改。`)
        }
        setBase(got.full)
        setScope('full')
        setData(got.data)
        setVersions(got.versions.length ? got.versions : BUNDLE.versions)
        setHist({ past: [], now: next, future: [] })
        setConn({ conf, repo, push: info.push, fullName: info.fullName })
        localStorage.setItem(REPO_KEY, JSON.stringify({ owner: v.owner, repo: v.repo, branch: v.branch, remember: v.remember }))
        ;(v.remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, v.token)
        ;(v.remember ? sessionStorage : localStorage).removeItem(TOKEN_KEY)
        setBanner(
          got.stale
            ? { text: got.stale, tone: 'warn' }
            : { text: `已连接 ${info.fullName}：读取的是仓库里 ${got.full.version} 版的完整结构和数据${info.push ? '，可以一键发布' : '（令牌只有读权限）'}。`, tone: 'ok' },
        )
        if (mode === 'dialog') setDlg(null)
        return true
      } catch (e) {
        setConnErr((e as Error).message)
        if (quiet) setBanner({ text: `自动连接仓库没有成功：${(e as Error).message}`, tone: 'warn' })
        return false
      } finally {
        setBusy(false)
      }
    },
    [base, hist.now],
  )
  const reload = () => conn && connect({ owner: conn.conf.owner, repo: conn.conf.repo, branch: conn.conf.branch, token: conn.conf.token, remember: !!localStorage.getItem(TOKEN_KEY) }, 'quiet')
  const disconnect = () => {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
    let next = BUNDLE_SCHEMA
    try {
      next = applyOps(BUNDLE_SCHEMA, diff(base, hist.now))
    } catch {
      /* 改动涉及不公开的部分：回到公开版本 */
    }
    setConn(null)
    setBase(BUNDLE_SCHEMA)
    setScope('public')
    setData(bundleData())
    setVersions(BUNDLE.versions)
    setHist({ past: [], now: next, future: [] })
    setDlg(null)
    setBanner({ text: '已断开仓库并清除令牌，回到公开演示的数据。', tone: 'ok' })
  }
  const auto = useRef(false)
  useEffect(() => {
    if (auto.current) return
    auto.current = true
    const r = readJson<{ owner: string; repo: string; branch: string; remember: boolean }>(localStorage, REPO_KEY)
    const token = localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY)
    if (r && token) void connect({ ...r, token }, 'quiet')
  }, [connect])

  const counts = { error: 0, warning: 0 }
  for (const i of analysis.issues) if (i.level !== 'info') counts[i.level]++
  const repoInit: RepoInit = readJson<RepoInit>(localStorage, REPO_KEY) ?? { owner: REPO_DEFAULT.owner, repo: REPO_DEFAULT.repo, branch: REPO_DEFAULT.branch, remember: true }

  let main
  if (sel.kind === 'type') main = <TypeEditor key={sel.key} tkey={sel.key} tab={sel.tab} focus={sel.prop} item={sel.item} />
  else if (sel.kind === 'link') main = <LinkEditor key={sel.key} lkey={sel.key} />
  else if (sel.kind === 'action') main = <ActionEditor key={sel.key} akey={sel.key} />
  else if (sel.kind === 'constraints') main = <ConstraintsOverview type={sel.type} />
  else if (sel.kind === 'indexes') main = <IndexesOverview />
  else main = <Overview onVersions={() => setDlg('versions')} onRepo={() => setDlg('repo')} onPublish={openPublish} connected={!!conn} />

  const sidePanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" className="flex shrink-0 gap-5 border-b border-line px-4">
        {(
          [
            ['check', '检查', `${counts.error ? `${counts.error} 错 · ` : ''}${counts.warning} 警告`],
            ['changes', '改动', String(ops.length)],
          ] as const
        ).map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)} className={cn('relative flex h-10 items-center gap-1.5 text-sm transition-colors', side === k ? 'text-ink' : 'text-ink-3 hover:text-ink-2')}>
            {l}
            <span className={cn('num font-mono text-[11px]', k === 'check' && counts.error ? 'text-danger' : 'text-ink-3')}>{n}</span>
            {side === k && <span className="absolute inset-x-0 -bottom-px h-px bg-accent" />}
          </button>
        ))}
        {stale && <Loader2 className="spin my-auto ml-auto size-3.5 text-ink-3" aria-label="检查中" />}
      </div>
      {side === 'check' ? <IssuesPanel /> : <ChangesPanel onPublish={openPublish} onDiscard={discard} />}
    </div>
  )

  return (
    <Ctx.Provider value={ctx}>
      <div className="flex h-dvh flex-col bg-void">
        <TopNav />
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5 lg:px-5">
          <Link to="/ontology" className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-ink-3 transition-colors hover:bg-hover hover:text-ink">
            <ArrowLeft className="size-3.5" /> 图谱
          </Link>
          <h1 className="text-sm font-medium text-ink">本体结构编辑器</h1>
          <span className="rounded-sm bg-white/[0.06] px-1.5 font-mono text-[11px] leading-5 text-ink-2">{base.version}</span>
          <span className={cn('hidden items-center gap-1 text-xs sm:inline-flex', conn ? 'text-ok' : 'text-ink-3')}>
            <GitBranch className="size-3.5" />
            {conn ? conn.fullName : '公开演示'}
          </span>
          {ops.length > 0 && <span className="text-xs text-accent">草稿 {ops.length} 处改动</span>}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            <Btn tone="ghost" onClick={undo} disabled={!hist.past.length} title="撤销（Ctrl+Z）">
              <Undo2 className="size-3.5" />
            </Btn>
            <Btn tone="ghost" onClick={redo} disabled={!hist.future.length} title="重做（Ctrl+Shift+Z）">
              <Redo2 className="size-3.5" />
            </Btn>
            <Btn tone="ghost" onClick={() => setDlg('versions')}>
              <History className="size-3.5" /> <span className="hidden sm:inline">版本记录</span>
            </Btn>
            {conn && (
              <Btn tone="ghost" onClick={reload} disabled={busy} title="重新读取仓库里的最新结构">
                {busy ? <Loader2 className="spin size-3.5" /> : <RefreshCw className="size-3.5" />} <span className="hidden sm:inline">重新读取</span>
              </Btn>
            )}
            <Btn onClick={() => { setConnErr(''); setDlg('repo') }}>{conn ? '仓库连接' : '连接仓库'}</Btn>
            <Btn
              tone="line"
              className="hidden lg:inline-flex xl:hidden"
              onClick={() => {
                setSide('check')
                setDrawer(true)
              }}
            >
              检查 <span className={cn('num font-mono', counts.error ? 'text-danger' : 'text-ink-3')}>{counts.error + counts.warning}</span>
            </Btn>
            <Btn tone="primary" disabled={!ops.length} onClick={openPublish}>
              发布…
            </Btn>
          </div>
        </div>
        {banner && (
          <div className={cn('flex shrink-0 items-start gap-3 border-b px-4 py-2 text-xs leading-relaxed lg:px-5', banner.tone === 'warn' ? 'border-warn/30 bg-warn/[0.06] text-ink-2' : 'border-ok/25 bg-ok/[0.05] text-ink-2')}>
            <span className="min-w-0 flex-1">{banner.text}</span>
            {banner.lost && (
              <Btn
                onClick={() => {
                  const url = URL.createObjectURL(new Blob([JSON.stringify(banner.lost, null, 1)], { type: 'application/json' }))
                  const a = document.createElement('a')
                  a.href = url
                  a.download = '本体结构草稿-原来的改动.json'
                  a.click()
                  setTimeout(() => URL.revokeObjectURL(url), 2000)
                }}
              >
                下载原来的改动
              </Btn>
            )}
            <button type="button" aria-label="关闭提示" onClick={() => setBanner(null)} className="grid size-6 shrink-0 place-items-center rounded text-ink-3 hover:text-ink">
              <X className="size-3.5" />
            </button>
          </div>
        )}
        {/* 手机、平板：四个分页 */}
        <div role="tablist" className="no-scrollbar flex shrink-0 gap-1 overflow-x-auto border-b border-line px-3 py-1.5 lg:hidden">
          {(
            [
              ['nav', '目录'],
              ['edit', '编辑'],
              ['check', `检查 ${counts.error + counts.warning}`],
              ['changes', `改动 ${ops.length}`],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={pane === k} onClick={() => setPane(k)} className={cn('h-7 shrink-0 rounded-full border px-3 text-xs transition-colors', pane === k ? 'border-accent/50 text-accent' : 'border-line text-ink-2')}>
              {l}
            </button>
          ))}
        </div>
        <div className="flex min-h-0 flex-1">
          <aside className={cn('min-h-0 w-full shrink-0 flex-col border-line lg:flex lg:w-[280px] lg:border-r', pane === 'nav' ? 'flex' : 'hidden')}>
            <Navigator onPick={() => setPane('edit')} />
          </aside>
          <main ref={mainRef} className={cn('thin-scroll min-h-0 min-w-0 flex-1 overflow-y-auto lg:block', pane === 'edit' ? 'block' : 'hidden')}>
            {main}
          </main>
          {!lg && (pane === 'check' || pane === 'changes') && (
            <aside className="flex min-h-0 w-full flex-col">{pane === 'changes' ? <ChangesPanel onPublish={openPublish} onDiscard={discard} /> : <IssuesPanel />}</aside>
          )}
          {xl && <aside className="flex min-h-0 w-[360px] shrink-0 flex-col border-l border-line">{sidePanel}</aside>}
        </div>
        {drawer && lg && !xl && (
          <div className="fixed inset-0 z-40 bg-void/60" onMouseDown={e => e.target === e.currentTarget && setDrawer(false)}>
            <div className="slide-in absolute inset-y-0 right-0 flex w-[380px] flex-col border-l border-line-strong bg-panel shadow-pop">
              <div className="flex justify-end px-2 pt-2">
                <button type="button" aria-label="关闭" onClick={() => setDrawer(false)} className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink">
                  <X className="size-4" />
                </button>
              </div>
              {sidePanel}
            </div>
          </div>
        )}
        {dlg === 'publish' && (
          <PublishDialog
            base={base}
            draft={draft}
            scope={scope}
            ops={ops}
            analysis={analysis}
            baseIds={baseIds}
            conn={conn}
            author={author}
            setAuthor={setAuthor}
            repoInit={repoInit}
            onConnect={v => connect(v, 'inline')}
            connBusy={busy}
            connErr={connErr}
            onClose={() => setDlg(null)}
            onApplied={() => {
              localStorage.removeItem(DRAFT_KEY)
              if (conn)
                void loadRepo(conn.conf, conn.repo).then(got => {
                  setBase(got.full)
                  setData(got.data)
                  setVersions(got.versions)
                  setHist({ past: [], now: got.full, future: [] })
                })
            }}
          />
        )}
        {dlg === 'repo' && <RepoDialog conn={conn} initial={repoInit} busy={busy} error={connErr} onConnect={v => void connect(v)} onDisconnect={disconnect} onClose={() => setDlg(null)} />}
        {dlg === 'versions' && <VersionsDialog versions={versions} current={base.version} onClose={() => setDlg(null)} />}
      </div>
    </Ctx.Provider>
  )
}
