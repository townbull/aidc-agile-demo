/**
 * 本体结构编辑器（产品本体 › 结构编辑器）：查看、检索、编辑本体结构（对象类型、属性、链接类型、动作类型、约束、索引），
 * 自动检查冲突和业务逻辑问题，按版本发布到 aidc-agile 仓库的 data/schema/。
 * 草稿只存在这台电脑的浏览器里（按「相对已发布版本的改动」随时自动暂存），发布前不会影响任何数据；
 * 另有保存点（保存与回退）、仓库连接管理、画布导出导入（zip）和报告（PDF、Word、网页、Markdown）。
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArchiveRestore, ArrowLeft, FileArchive, FileText, FolderOpen, GitBranch, History, Loader2, Redo2, RefreshCw, Save, Undo2, Upload, X } from 'lucide-react'
import { TopNav } from '../components/Nav'
import { cn } from '../components/ui'
import { Ctx, opKeys, targetKeys, type EditorCtx, type Sel } from '../components/schema/context'
import { Navigator, Overview } from '../components/schema/Navigator'
import { TypeEditor } from '../components/schema/TypeEditor'
import { ActionEditor, ConstraintsOverview, IndexesOverview, LinkEditor } from '../components/schema/Editors'
import { ChangesPanel, IssuesPanel } from '../components/schema/Panels'
import { PublishDialog, VersionsDialog, type Conn, type ConnectInput, type RepoInit } from '../components/schema/Release'
import { ConnectionsDialog } from '../components/schema/Connections'
import { ImportDialog, ReportDialog, SaveDialog, SavesDialog, defaultSaveName, type ReportChoice } from '../components/schema/Workspace'
import { Btn, Menu } from '../components/schema/kit'
import { applyOps, canonical, compareVersion, describe, diff, normalize, scopeHash, type Op, type Schema, type Scope, type Target } from '../model/schema'
import { analyze, computeFacts, type DataView } from '../model/schemaCheck'
import { BUNDLE, BUNDLE_SCHEMA, REPO_DEFAULT, bundleData, repoData, versionFromRelease, type RepoConf, type VersionInfo } from '../model/schemaData'
import { checkRepo, listDir, readText, type GhConf } from '../model/github'
import { KEYS, clearToken, getToken, loadConns, loadSaves, makeSave, mergeSaves, newConn, opsDigest, readJson, repoConfOf, saveConns, setToken, storeSaves, withSave, type ConnCheck, type ConnRecord, type ConnStore, type SavePoint } from '../model/workspace'
import { beijing, downloadFile, pickFile, safeName } from '../model/files'
import { exportCanvas, type CanvasImport, type planImport } from '../model/canvasZip'
import { buildReport, toHtml, toMarkdown } from '../model/report'
import { toDocx } from '../model/docx'
import { toPdf } from '../model/pdf'

const DRAFT_KEY = KEYS.draft
const AUTHOR_KEY = KEYS.author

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

/**
 * 打开页面时恢复草稿：基线没变就直接套用；基线变了就试着重新套用。
 * 连着仓库时改的草稿（完整结构）先不套到公开演示上，等自动连接仓库后再恢复（pending）；套不上时也记为 pending，先存成保存点，不会丢。
 */
function restore(base: Schema, scope: Scope, willConnect: boolean): { draft: Schema; note: string; lost: Op[] | null; pending: Saved | null } {
  const saved = readJson<Saved>(localStorage, DRAFT_KEY)
  if (!saved || !saved.ops?.length) return { draft: base, note: '', lost: null, pending: null }
  if (saved.scope === 'full' && willConnect) return { draft: base, note: '', lost: null, pending: saved }
  try {
    const draft = applyOps(base, saved.ops)
    const same = saved.scope === scope && saved.baseHash === scopeHash(base, scope)
    return { draft, note: same ? '' : `草稿是在 ${saved.baseVersion} 版上改的，已套用到当前的 ${base.version} 版。`, lost: null, pending: null }
  } catch (e) {
    return {
      draft: base,
      note: `浏览器里暂存的草稿（基于 ${saved.baseVersion} 版，${saved.ops.length} 处改动）套不上当前的结构（${(e as Error).message}）${saved.scope === 'full' ? '：它是连着仓库时改的，连接仓库后会自动恢复' : ''}。已先存成保存点「上次的草稿」，可以在「保存与回退」里找回，也可以下载原来的改动。`,
      lost: saved.ops,
      pending: saved,
    }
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
  const conns0 = useMemo(() => loadConns(), [])
  const init = useMemo(() => {
    const rec = conns0.active ? conns0.list.find(r => r.id === conns0.active) : null
    return restore(BUNDLE_SCHEMA, 'public', !!rec && !!getToken(rec.id))
  }, [conns0])
  /** 等仓库连上后再恢复的草稿 */
  const pending = useRef<Saved | null>(init.pending)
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
  const [dlg, setDlg] = useState<'publish' | 'conns' | 'versions' | 'save' | 'saves' | 'import' | 'report' | null>(null)
  const [saveFrom, setSaveFrom] = useState<'saves' | null>(null)
  const [conn, setConn] = useState<Conn | null>(null)
  const [connId, setConnId] = useState<string | null>(null)
  const [conns, setConns] = useState<ConnStore>(conns0)
  const [busy, setBusy] = useState(false)
  const [connErr, setConnErr] = useState('')
  const [author, setAuthorState] = useState(() => localStorage.getItem(AUTHOR_KEY) ?? '')
  const [saves, setSaves] = useState<SavePoint[]>(() => {
    const list = loadSaves()
    const p = init.pending
    if (!p || list.some(x => x.digest === opsDigest(p.ops) && x.baseHash === p.baseHash)) return list
    // 套不上公开演示的草稿先存成保存点（同样的改动已经存过就不再存）
    const sp = makeSave({ name: '上次的草稿', note: `打开页面时浏览器里暂存的草稿（基于 ${p.baseVersion} 版，${p.ops.length} 处改动）`, auto: 'restore', source: p.scope === 'full' ? '仓库（完整结构）' : '公开演示', scope: p.scope, baseVersion: p.baseVersion, baseHash: p.baseHash, ops: p.ops, summary: [] })
    const next = withSave(list, sp)
    storeSaves(next)
    return next
  })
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
  /** 整体换掉草稿（回退、导入、放弃）：放进撤销记录，Ctrl+Z 能撤回。 */
  const replaceDraft = useCallback((next: Schema) => setHist(h => ({ past: [...h.past, h.now].slice(-100), now: next, future: [] })), [])

  // ------------------------------------------------------------ 差异、检查、自动暂存草稿
  const ops = useMemo(() => diff(base, draft), [base, draft])
  const baseHashPub = useMemo(() => scopeHash(base, 'public'), [base])
  const baseHashFull = useMemo(() => scopeHash(base, 'full'), [base])
  const baseHashOf = useCallback((sc: Scope) => (sc === 'public' ? baseHashPub : baseHashFull), [baseHashPub, baseHashFull])
  const curBaseHash = baseHashOf(scope)
  const baseFacts = useMemo(() => computeFacts(base, base, data), [base, data])
  const checked = useDeferredValue(draft)
  const analysis = useMemo(() => analyze(checked, base, data, baseFacts), [checked, base, data, baseFacts])
  const baseAnalysis = useMemo(() => analyze(base, base, data, baseFacts), [base, data, baseFacts])
  const baseIds = useMemo(() => new Set(baseAnalysis.issues.map(i => i.id)), [baseAnalysis])
  const stale = checked !== draft
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!ops.length) localStorage.removeItem(DRAFT_KEY)
      else localStorage.setItem(DRAFT_KEY, JSON.stringify({ scope, baseVersion: base.version, baseHash: curBaseHash, ops, savedAt: new Date().toISOString() } satisfies Saved))
    }, 400)
    return () => window.clearTimeout(t)
  }, [ops, base, scope, curBaseHash])
  /** 导出、报告用的检查结果：检查还没跟上最新的改动时当场算一遍。 */
  const freshAnalysis = () => (stale ? analyze(draft, base, data, baseFacts) : analysis)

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
  const sourceLabel = conn ? `GitHub 仓库 ${conn.fullName}（${conn.conf.branch}）` : '公开演示'

  // ------------------------------------------------------------ 保存与回退
  const opsKey = useMemo(() => opsDigest(ops), [ops])
  const savedId = useMemo(() => (ops.length ? (saves.find(sp => sp.digest === opsKey && sp.baseHash === baseHashOf(sp.scope))?.id ?? null) : null), [saves, opsKey, ops.length, baseHashOf])
  const persistSaves = (list: SavePoint[]) => {
    setSaves(list)
    const err = storeSaves(list)
    if (err) setBanner({ text: err, tone: 'warn' })
    return !err
  }
  const snapshot = (name: string, note: string, auto?: string): SavePoint =>
    makeSave({ name, note, auto, author: author.trim(), source: sourceLabel, scope, baseVersion: base.version, baseHash: curBaseHash, ops, summary: ops.slice(0, 300).map(o => describe(o, base, draft)) })
  /** 草稿有没保存过的改动时先自动保存一份，返回新的列表。 */
  const autoSaved = (list: SavePoint[], name: string, note: string, reason: string) => (ops.length && !savedId ? withSave(list, snapshot(name, note, reason)) : list)
  const openSave = (from: 'saves' | null = null) => {
    if (!ops.length) {
      setBanner({ text: '草稿和已发布版本相同，没有需要保存的改动。', tone: 'ok' })
      return
    }
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    setSaveFrom(from)
    setDlg('save')
  }
  const doSave = (name: string, note: string) => {
    const sp = snapshot(name, note)
    if (persistSaves(withSave(saves, sp))) setBanner({ text: `已保存「${sp.name}」（${ops.length} 处改动）。需要时在「保存与回退」里回退到这里。`, tone: 'ok' })
    setDlg(saveFrom)
  }
  const rollback = (sp: SavePoint): string | null => {
    let next: Schema
    try {
      next = applyOps(base, sp.ops)
    } catch (e) {
      return `套用不上当前的 ${base.version} 版：${(e as Error).message}。可以「下载」这个保存点留存。`
    }
    const list = autoSaved(saves, '回退前自动保存', `回退到「${sp.name}」之前的草稿`, 'rollback')
    if (list !== saves) persistSaves(list)
    replaceDraft(next)
    const same = sp.baseHash === baseHashOf(sp.scope)
    setBanner({
      text: `已回退到保存点「${sp.name}」${same ? '' : `（它是在 ${sp.baseVersion} 版上保存的，已套用到当前的 ${base.version} 版，请核对改动）`}。${list !== saves ? '回退前的草稿已自动保存，可以随时回来。' : ''}也可以按 Ctrl+Z 撤销这次回退。`,
      tone: same ? 'ok' : 'warn',
    })
    return null
  }
  const discard = () => {
    const list = autoSaved(saves, '放弃前自动保存', '放弃全部改动之前的草稿', 'discard')
    if (list !== saves) persistSaves(list)
    replaceDraft(base)
    setBanner({ text: `已回退到已发布的 ${base.version} 版。${list !== saves ? '放弃前的草稿已自动保存，可在「保存与回退」里找回。' : ''}`, tone: 'ok' })
  }
  const renameSave = (id: string, name: string, note: string) => persistSaves(saves.map(x => (x.id === id ? { ...x, name, note } : x)))
  const deleteSave = (id: string) => persistSaves(saves.filter(x => x.id !== id))
  const downloadSave = (sp: SavePoint) =>
    downloadFile(`保存点-${safeName(sp.name)}-${beijing(new Date(sp.at)).stamp}.json`, JSON.stringify({ format: 'smartcontrol.schema-ops/1', name: sp.name, note: sp.note, savedAt: sp.at, source: sp.source, scope: sp.scope, base: { version: sp.baseVersion, hash: sp.baseHash }, ops: sp.ops }, null, 1) + '\n', 'application/json')

  // ------------------------------------------------------------ 仓库连接
  const updConns = useCallback((f: (s: ConnStore) => ConnStore) => {
    setConns(prev => {
      const next = f(prev)
      saveConns(next)
      return next
    })
  }, [])
  const upsert = (list: ConnRecord[], rec: ConnRecord) => (list.some(r => r.id === rec.id) ? list.map(r => (r.id === rec.id ? rec : r)) : [...list, rec])
  // mode：dialog 从「本体仓库连接」窗口连接，成功后关窗口；inline 从发布窗口里连接，窗口保持打开；quiet 打开页面时自动连接、重新读取
  const connectRec = useCallback(
    async (rec: ConnRecord, token: string, mode: 'dialog' | 'inline' | 'quiet' = 'dialog'): Promise<boolean> => {
      const quiet = mode === 'quiet'
      setBusy(true)
      setConnErr('')
      const conf: GhConf = { owner: rec.owner, repo: rec.repo, branch: rec.branch, token }
      const repo = repoConfOf(rec)
      try {
        const info = await checkRepo(conf)
        const got = await loadRepo(conf, repo)
        const curOps = diff(base, hist.now)
        let next: Schema | null = null
        let restored = ''
        const pend = pending.current
        if (pend && !curOps.length) {
          // 打开页面前连着仓库改的草稿：连上后恢复
          try {
            next = applyOps(got.full, pend.ops)
            restored = `已恢复上次未发布的草稿（${pend.ops.length} 处改动）${pend.baseVersion !== got.full.version ? `，它是在 ${pend.baseVersion} 版上改的，请核对` : ''}。`
          } catch (e) {
            restored = `上次的草稿套不上仓库里的 ${got.full.version} 版（${(e as Error).message}），已存成保存点「上次的草稿」。`
          }
        }
        pending.current = null
        if (!next) {
          try {
            next = applyOps(got.full, curOps)
          } catch (e) {
            throw new Error(`草稿里有改动和仓库里的最新结构冲突（${(e as Error).message}），这些地方在仓库里已被别人改过。请先「保存」草稿，在「改动」里撤销冲突的那几处（或放弃全部改动）后再连接，在最新版本上重新修改。`)
          }
        }
        setBase(got.full)
        setScope('full')
        setData(got.data)
        setVersions(got.versions.length ? got.versions : BUNDLE.versions)
        setHist({ past: [], now: next, future: [] })
        setConn({ conf, repo, push: info.push, fullName: info.fullName })
        setConnId(rec.id)
        setToken(rec.id, token, rec.remember)
        const at = beijing().iso
        updConns(s => ({ active: rec.id, list: upsert(s.list, { ...rec, lastUsedAt: at, check: { at, ok: true, push: info.push, private: info.private, version: got.full.version } }) }))
        setBanner(
          got.stale
            ? { text: got.stale + restored, tone: 'warn' }
            : { text: `已连接 ${info.fullName}（${rec.branch}）：读取的是仓库里 ${got.full.version} 版的完整结构和数据${info.push ? '，可以一键发布' : '（令牌只有读权限）'}。${restored}`, tone: 'ok' },
        )
        if (mode === 'dialog') setDlg(null)
        return true
      } catch (e) {
        setConnErr((e as Error).message)
        if (quiet) setBanner({ text: `连接仓库 ${rec.owner}/${rec.repo} 没有成功：${(e as Error).message}`, tone: 'warn' })
        return false
      } finally {
        setBusy(false)
      }
    },
    [base, hist.now, updConns],
  )
  /** 发布窗口里填的连接：同一个仓库和分支的连接就更新它，否则新建一个。 */
  const connectInput = (v: ConnectInput, mode: 'dialog' | 'inline' | 'quiet') => {
    const found = conns.list.find(r => r.owner === v.owner && r.repo === v.repo && r.branch === v.branch)
    const rec = found ? { ...found, remember: v.remember } : newConn({ owner: v.owner, repo: v.repo, branch: v.branch, remember: v.remember })
    return connectRec(rec, v.token, mode)
  }
  const liveRec = () => conns.list.find(r => r.id === connId) ?? (conn ? newConn({ owner: conn.conf.owner, repo: conn.conf.repo, branch: conn.conf.branch, remember: true }) : null)
  const reload = () => {
    const rec = liveRec()
    if (conn && rec) void connectRec(rec, conn.conf.token, 'quiet')
  }
  const disconnect = (why = '') => {
    if (!conn) return
    let next = BUNDLE_SCHEMA,
      lost = false
    try {
      next = applyOps(BUNDLE_SCHEMA, diff(base, hist.now))
    } catch {
      lost = true
    }
    const list = lost ? autoSaved(saves, '断开前自动保存', `断开 ${conn.fullName}（${conn.conf.branch}）之前的草稿：涉及不公开的部分，公开演示里套不上`, 'disconnect') : saves
    if (list !== saves) persistSaves(list)
    updConns(s => ({ ...s, active: null }))
    setConn(null)
    setConnId(null)
    setBase(BUNDLE_SCHEMA)
    setScope('public')
    setData(bundleData())
    setVersions(BUNDLE.versions)
    setHist({ past: [], now: next, future: [] })
    setBanner({
      text: `${why}已断开 ${conn.fullName}，回到公开演示的数据。${lost ? '草稿里有涉及不公开部分的改动，公开演示里套不上：已自动保存，重新连接后可在「保存与回退」里恢复。' : ''}`,
      tone: lost ? 'warn' : 'ok',
    })
  }
  const saveRec = (rec: ConnRecord, token: string | null) => {
    const t = token ?? getToken(rec.id)
    if (t) setToken(rec.id, t, rec.remember)
    updConns(s => ({ ...s, list: upsert(s.list, rec) }))
  }
  const deleteRec = (id: string) => {
    if (connId === id) disconnect('连接已删除：')
    clearToken(id)
    updConns(s => ({ active: s.active === id ? null : s.active, list: s.list.filter(r => r.id !== id) }))
  }
  const clearRecToken = (id: string) => {
    clearToken(id)
    updConns(s => ({ ...s, active: s.active === id ? null : s.active }))
    if (connId === id) disconnect('令牌已清除：')
    else setBanner({ text: '已清除这个连接的令牌。', tone: 'ok' })
  }
  const tested = (id: string, check: ConnCheck) => updConns(s => ({ ...s, list: s.list.map(r => (r.id === id ? { ...r, check } : r)) }))
  const auto = useRef(false)
  useEffect(() => {
    if (auto.current) return
    auto.current = true
    const rec = conns.active ? conns.list.find(r => r.id === conns.active) : null
    const token = rec ? getToken(rec.id) : null
    if (rec && token) void connectRec(rec, token, 'quiet')
  }, [connectRec, conns])

  // ------------------------------------------------------------ 导出、导入、报告
  const dataCounts = { objects: data.objects.length, links: data.links.length }
  const doExport = () => {
    try {
      const r = exportCanvas({
        base,
        draft,
        scope,
        ops,
        analysis: freshAnalysis(),
        baseIssueIds: baseIds,
        dataCounts,
        source: { kind: conn ? 'repo' : 'public', label: sourceLabel, repo: conn?.fullName, branch: conn?.conf.branch },
        saves,
        versions,
        author: author.trim(),
        view: sel,
        hidden: scope === 'public' ? BUNDLE.hidden : null,
      })
      downloadFile(r.name, r.bytes, 'application/zip')
      setBanner({ text: `已导出画布 ${r.name}：完整结构、${ops.length} 处未发布的改动、${saves.length} 个保存点、检查结果，以及要素表格和报告（共 ${r.manifest.files.length + 1} 个文件）。`, tone: 'ok' })
    } catch (e) {
      setBanner({ text: `导出没有成功：${(e as Error).message}`, tone: 'warn' })
    }
  }
  const doImport = (imp: CanvasImport, plan: ReturnType<typeof planImport> | null, o: { draft: boolean; saves: boolean }) => {
    let list = saves
    const done: string[] = []
    let autoNote = ''
    if (o.draft && plan) {
      const before = list
      list = autoSaved(list, '导入前自动保存', `导入 ${imp.fileName} 之前的草稿`, 'import')
      if (list !== before) autoNote = '导入前的草稿已自动保存。'
      replaceDraft(plan.draft)
      done.push(`草稿换成了导入的内容（${plan.ops.length} 处改动）`)
      const v = imp.view as Sel | null
      const ok = v && ((v.kind === 'type' && plan.draft.objectTypes.some(t => t.key === v.key)) || (v.kind === 'link' && plan.draft.linkTypes.some(t => t.key === v.key)) || (v.kind === 'action' && plan.draft.actionTypes.some(t => t.key === v.key)) || v.kind === 'overview' || v.kind === 'constraints' || v.kind === 'indexes')
      if (ok) go(v)
    }
    if (o.saves) {
      const m = mergeSaves(list, imp.saves)
      list = m.list
      done.push(`导入保存点 ${m.added} 个${imp.saves.length > m.added ? `（${imp.saves.length - m.added} 个这台电脑上已有）` : ''}`)
    }
    if (list !== saves) persistSaves(list)
    setDlg(null)
    setBanner({ text: `已导入 ${imp.fileName}：${done.join('，')}。${plan?.notes.join('') ?? ''}${autoNote}${o.draft ? '按 Ctrl+Z 可以撤销导入。' : ''}`, tone: plan?.notes.length ? 'warn' : 'ok' })
  }
  const makeReport = async (c: ReportChoice): Promise<string> => {
    const doc = buildReport({
      title: c.title,
      author: c.author,
      subject: c.subject,
      sections: c.sections,
      detail: c.detail,
      source: sourceLabel,
      scope,
      base,
      draft,
      ops,
      analysis: c.subject === 'draft' ? freshAnalysis() : baseAnalysis,
      baseIssueIds: baseIds,
      dataCounts,
      versions,
      hidden: scope === 'public' ? BUNDLE.hidden : null,
      generatedAt: beijing().text,
    })
    if (c.author.trim() && c.author !== author) setAuthor(c.author.trim())
    const stem = `${safeName(doc.title)}-${c.subject === 'draft' ? `${base.version}-草稿` : base.version}-${beijing().stamp}`
    if (c.format === 'pdf') downloadFile(`${stem}.pdf`, toPdf(doc), 'application/pdf')
    else if (c.format === 'docx') downloadFile(`${stem}.docx`, toDocx(doc), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
    else if (c.format === 'html') downloadFile(`${stem}.html`, toHtml(doc), 'text/html;charset=utf-8')
    else downloadFile(`${stem}.md`, toMarkdown(doc), 'text/markdown;charset=utf-8')
    return `${stem}.${c.format}`
  }

  // ------------------------------------------------------------ 键盘：撤销、重做、保存
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!dlg) openSaveRef.current()
        return
      }
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable]')) return
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [undo, redo, dlg])
  const openSaveRef = useRef(() => openSave())
  openSaveRef.current = () => openSave()

  const openPublish = () => {
    setConnErr('')
    setDlg('publish')
  }
  const openConns = () => {
    setConnErr('')
    setDlg('conns')
  }
  const counts = { error: 0, warning: 0 }
  for (const i of analysis.issues) if (i.level !== 'info') counts[i.level]++
  const activeRec = conns.list.find(r => r.id === (connId ?? conns.active)) ?? conns.list[0]
  const repoInit: RepoInit = activeRec ? { owner: activeRec.owner, repo: activeRec.repo, branch: activeRec.branch, remember: activeRec.remember } : { owner: REPO_DEFAULT.owner, repo: REPO_DEFAULT.repo, branch: REPO_DEFAULT.branch, remember: true }
  const fileMenu = [
    { label: '导出画布（zip）', hint: '全部要素、未发布的改动、保存点、检查结果，附要素表格和报告', icon: <FileArchive className="size-3.5" />, onClick: doExport },
    { label: '导入画布…', hint: '恢复导出的草稿和保存点；也接受发布包、改动列表、结构文件', icon: <Upload className="size-3.5" />, onClick: () => setDlg('import') },
    'sep' as const,
    { label: '生成报告…', hint: 'PDF、Word、网页或 Markdown', icon: <FileText className="size-3.5" />, onClick: () => setDlg('report') },
    { label: '版本记录', hint: '已发布的版本和每次的改动', icon: <History className="size-3.5" />, onClick: () => setDlg('versions') },
  ]

  let main
  if (sel.kind === 'type') main = <TypeEditor key={sel.key} tkey={sel.key} tab={sel.tab} focus={sel.prop} item={sel.item} />
  else if (sel.kind === 'link') main = <LinkEditor key={sel.key} lkey={sel.key} />
  else if (sel.kind === 'action') main = <ActionEditor key={sel.key} akey={sel.key} />
  else if (sel.kind === 'constraints') main = <ConstraintsOverview type={sel.type} />
  else if (sel.kind === 'indexes') main = <IndexesOverview />
  else
    main = (
      <Overview
        onVersions={() => setDlg('versions')}
        onRepo={openConns}
        onPublish={openPublish}
        connected={!!conn}
        connName={conn ? `${conn.fullName}（${conn.conf.branch}）` : ''}
        savesCount={saves.length}
        lastSave={saves.find(x => !x.auto) ?? null}
        savedNow={!!savedId}
        onSave={() => openSave()}
        onSaves={() => setDlg('saves')}
        onExport={doExport}
        onImport={() => setDlg('import')}
        onReport={() => setDlg('report')}
      />
    )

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
      {side === 'check' ? <IssuesPanel /> : <ChangesPanel onPublish={openPublish} onDiscard={discard} onSave={() => openSave()} saved={!!savedId} />}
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
          <button type="button" onClick={openConns} title="本体仓库连接" className={cn('hidden h-6 items-center gap-1 rounded-md px-1.5 text-xs transition-colors hover:bg-hover sm:inline-flex', conn ? 'text-ok' : 'text-ink-3 hover:text-ink')}>
            <GitBranch className="size-3.5" />
            {conn ? `${conn.fullName} · ${conn.conf.branch}` : '公开演示'}
          </button>
          {ops.length > 0 && (
            <span className="text-xs text-accent" title="草稿随时自动暂存在这台电脑的浏览器里；「保存」另存一个可以回退的保存点">
              草稿 {ops.length} 处改动<span className={savedId ? 'text-ok' : 'text-ink-3'}> · {savedId ? '已保存' : '未保存'}</span>
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-1">
            <Btn tone="ghost" onClick={undo} disabled={!hist.past.length} title="撤销（Ctrl+Z）">
              <Undo2 className="size-3.5" />
            </Btn>
            <Btn tone="ghost" onClick={redo} disabled={!hist.future.length} title="重做（Ctrl+Shift+Z）">
              <Redo2 className="size-3.5" />
            </Btn>
            <Btn tone="ghost" onClick={() => openSave()} disabled={!ops.length} title="把当前草稿另存为保存点（Ctrl+S）">
              <Save className="size-3.5" /> <span className="hidden sm:inline">保存</span>
              {ops.length > 0 && !savedId && <span className="size-1.5 rounded-full bg-accent" aria-label="有未保存的改动" />}
            </Btn>
            <Btn tone="ghost" onClick={() => setDlg('saves')} title="保存点：回退到之前保存的草稿">
              <ArchiveRestore className="size-3.5" /> <span className="hidden sm:inline">保存与回退</span>
            </Btn>
            <Menu
              label={
                <>
                  <FolderOpen className="size-3.5" /> <span className="hidden sm:inline">文件</span>
                </>
              }
              title="导出、导入画布，生成报告"
              items={fileMenu}
            />
            {conn && (
              <Btn tone="ghost" onClick={reload} disabled={busy} title="重新读取仓库里的最新结构">
                {busy ? <Loader2 className="spin size-3.5" /> : <RefreshCw className="size-3.5" />} <span className="hidden md:inline">重新读取</span>
              </Btn>
            )}
            <Btn onClick={openConns}>{conn ? '仓库连接' : '连接仓库'}</Btn>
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
              <Btn onClick={() => downloadFile('本体结构草稿-原来的改动.json', JSON.stringify(banner.lost, null, 1), 'application/json')}>下载原来的改动</Btn>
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
            <aside className="flex min-h-0 w-full flex-col">{pane === 'changes' ? <ChangesPanel onPublish={openPublish} onDiscard={discard} onSave={() => openSave()} saved={!!savedId} /> : <IssuesPanel />}</aside>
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
            onConnect={v => connectInput(v, 'inline')}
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
        {dlg === 'conns' && (
          <ConnectionsDialog
            store={conns}
            live={conn ? { id: connId, fullName: conn.fullName, branch: conn.conf.branch, push: conn.push, version: base.version } : null}
            busy={busy}
            error={connErr}
            draftChanges={ops.length}
            onConnect={async (rec, token) => {
              const t = token ?? getToken(rec.id)
              if (!t) {
                setConnErr('这个连接没有令牌：请先编辑连接，填入令牌')
                return false
              }
              return connectRec(rec, t, 'dialog')
            }}
            onSaveRec={saveRec}
            onDelete={deleteRec}
            onClearToken={clearRecToken}
            onDisconnect={() => disconnect()}
            onReload={reload}
            onTested={tested}
            onClose={() => setDlg(null)}
          />
        )}
        {dlg === 'versions' && <VersionsDialog versions={versions} current={base.version} onClose={() => setDlg(null)} />}
        {dlg === 'save' && <SaveDialog defaultName={defaultSaveName(ops, base, draft)} count={ops.length} onSave={doSave} onClose={() => setDlg(saveFrom)} />}
        {dlg === 'saves' && (
          <SavesDialog
            saves={saves}
            current={savedId}
            opsCount={ops.length}
            baseVersion={base.version}
            baseHashOf={baseHashOf}
            onSave={() => openSave('saves')}
            onRollback={rollback}
            onRename={renameSave}
            onDelete={deleteSave}
            onDownload={downloadSave}
            onDiscard={discard}
            onClose={() => setDlg(null)}
          />
        )}
        {dlg === 'import' && <ImportDialog base={base} scope={scope} opsCount={ops.length} onPick={() => pickFile('.zip,.json,application/zip,application/json')} onImport={doImport} onClose={() => setDlg(null)} />}
        {dlg === 'report' && <ReportDialog defaultTitle={`${draft.title}结构报告`} author={author} baseVersion={base.version} opsCount={ops.length} analysisFor={sub => (sub === 'draft' ? analysis : baseAnalysis)} onMake={makeReport} onClose={() => setDlg(null)} />}
      </div>
    </Ctx.Provider>
  )
}
