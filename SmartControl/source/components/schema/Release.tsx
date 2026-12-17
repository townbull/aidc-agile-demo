/** 发布、连接仓库、版本记录。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Download, ExternalLink, GitCommitHorizontal, Loader2, XCircle } from 'lucide-react'
import { cn } from '../ui'
import { BUMPS, BUMP_ZH, RELEASE_FORMAT, applyOps, bumpOf, canonical, describe, nextVersion, scopeHash, type Op, type Schema, type Scope } from '../../model/schema'
import type { Analysis } from '../../model/schemaCheck'
import { actionsUrl, createFile, readText, tokenUrl, type GhConf } from '../../model/github'
import type { RepoConf, VersionInfo } from '../../model/schemaData'
import { Btn, Check2, Field, LevelIcon, Modal, Text } from './kit'

export type Conn = { conf: GhConf; repo: RepoConf; push: boolean; fullName: string }

export type ReleasePkg = {
  format: string
  id: string
  createdAt: string
  author: string
  note: string
  scope: Scope
  base: { version: string; hash: string }
  version: string
  bump: string
  ops: Op[]
  result: { hash: string }
  analysis: { errors: number; warnings: number; acknowledged: boolean }
  summary: string[]
}

const pad = (n: number) => String(n).padStart(2, '0')
function beijing(d = new Date()) {
  const b = new Date(d.getTime() + 8 * 3600_000)
  return {
    iso: `${b.getUTCFullYear()}-${pad(b.getUTCMonth() + 1)}-${pad(b.getUTCDate())}T${pad(b.getUTCHours())}:${pad(b.getUTCMinutes())}:${pad(b.getUTCSeconds())}+08:00`,
    id: `${b.getUTCFullYear()}${pad(b.getUTCMonth() + 1)}${pad(b.getUTCDate())}-${pad(b.getUTCHours())}${pad(b.getUTCMinutes())}${pad(b.getUTCSeconds())}`,
  }
}

export function makePackage(o: { base: Schema; draft: Schema; scope: Scope; ops: Op[]; version: string; bump: string; note: string; author: string; analysis: Analysis; newWarnings: number }): ReleasePkg {
  const t = beijing()
  const result = { ...applyOps(o.base, o.ops), version: o.version }
  return {
    format: RELEASE_FORMAT,
    id: `${t.id}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: t.iso,
    author: o.author.trim(),
    note: o.note.trim(),
    scope: o.scope,
    base: { version: o.base.version, hash: scopeHash(o.base, o.scope) },
    version: o.version,
    bump: o.bump,
    ops: o.ops,
    result: { hash: scopeHash(result, o.scope) },
    analysis: { errors: o.analysis.blocking, warnings: o.newWarnings, acknowledged: true },
    summary: o.ops.map(op => describe(op, o.base, result)),
  }
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

type Stage = { k: 'edit' } | { k: 'downloaded'; pkg: ReleasePkg } | { k: 'sent'; pkg: ReleasePkg; url: string; since: number } | { k: 'applied'; pkg: ReleasePkg } | { k: 'rejected'; pkg: ReleasePkg; reason: string } | { k: 'timeout'; pkg: ReleasePkg }

export function PublishDialog({
  base,
  draft,
  scope,
  ops,
  analysis,
  baseIds,
  conn,
  author,
  setAuthor,
  onClose,
  onApplied,
}: {
  base: Schema
  draft: Schema
  scope: Scope
  ops: Op[]
  analysis: Analysis
  baseIds: Set<string>
  conn: Conn | null
  author: string
  setAuthor: (v: string) => void
  onClose: () => void
  onApplied: () => void
}) {
  const need = bumpOf(ops, draft) ?? 'patch'
  const [bump, setBump] = useState<string>(need)
  const [note, setNote] = useState('')
  const [ack, setAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [stage, setStage] = useState<Stage>({ k: 'edit' })
  const version = nextVersion(base.version, bump)
  const allWarnings = analysis.issues.filter(i => i.level === 'warning')
  const warnings = allWarnings.filter(i => !baseIds.has(i.id))
  const oldWarnings = allWarnings.length - warnings.length
  const errors = analysis.issues.filter(i => i.level === 'error')
  const consistent = useMemo(() => {
    try {
      return canonical({ ...applyOps(base, ops), version: '' }) === canonical({ ...draft, version: '' })
    } catch {
      return false
    }
  }, [base, draft, ops])
  const ready = !errors.length && (ack || !warnings.length) && note.trim().length > 0 && consistent
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const build = () => makePackage({ base, draft, scope, ops, version, bump, note, author, analysis, newWarnings: warnings.length })
  const doDownload = () => {
    const pkg = build()
    download(`本体结构发布包-${pkg.version}-${pkg.id}.json`, JSON.stringify(pkg, null, 1) + '\n')
    setStage({ k: 'downloaded', pkg })
  }
  const poll = (pkg: ReleasePkg, since: number) => {
    if (!conn) return
    timer.current = window.setTimeout(async () => {
      try {
        const txt = await readText(conn.conf, `${conn.repo.results}/${pkg.id}.json`)
        if (txt) {
          const r = JSON.parse(txt) as { status: string; reason?: string }
          if (r.status === 'applied') {
            setStage({ k: 'applied', pkg })
            onApplied()
          } else setStage({ k: 'rejected', pkg, reason: r.reason ?? '（没有说明）' })
          return
        }
      } catch {
        /* 网络抖动：下一轮再查 */
      }
      if (Date.now() - since > 8 * 60_000) setStage({ k: 'timeout', pkg })
      else poll(pkg, since)
    }, 6000)
  }
  const doSend = async () => {
    if (!conn) return
    setBusy(true)
    setErr('')
    try {
      const pkg = build()
      const r = await createFile(conn.conf, `${conn.repo.inbox}/${pkg.id}.json`, JSON.stringify(pkg, null, 1) + '\n', `本体结构发布包 ${pkg.version}：${pkg.note.split('\n')[0].slice(0, 60)}`)
      const since = Date.now()
      setStage({ k: 'sent', pkg, url: r.url, since })
      poll(pkg, since)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (stage.k !== 'edit') {
    const pkg = stage.pkg
    return (
      <Modal title={`发布 ${pkg.version}`} onClose={onClose} footer={<Btn onClick={onClose}>{stage.k === 'sent' ? '关闭（仓库照常处理）' : '关闭'}</Btn>}>
        {stage.k === 'downloaded' && (
          <div className="space-y-3 text-xs leading-relaxed text-ink-2">
            <p className="flex items-center gap-2 text-ink">
              <Download className="size-4 text-accent" /> 已下载发布包 <span className="font-mono">本体结构发布包-{pkg.version}-{pkg.id}.json</span>
            </p>
            <p>把这个文件交给 AI 助手，或者在 aidc-agile 仓库根目录运行下面的命令，就会严格按发布包更新 data/ 里的本体结构，并重建数据集：</p>
            <pre className="overflow-x-auto rounded-md bg-sunken px-3 py-2 font-mono text-[11px] text-ink">python data/scripts/schema_release.py apply 本体结构发布包-{pkg.version}-{pkg.id}.json</pre>
            <p className="text-ink-3">应用时会核对基线版本、每一处改动和结果的哈希，任何一项对不上就整体拒绝，仓库保持原样。</p>
          </div>
        )}
        {stage.k === 'sent' && (
          <div className="space-y-3 text-xs leading-relaxed text-ink-2">
            <p className="flex items-center gap-2 text-ink">
              <Loader2 className="spin size-4 text-accent" /> 已提交发布包，等仓库的自动流程应用（一般 1 分钟左右）…
            </p>
            <p>
              <a href={stage.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                <GitCommitHorizontal className="size-3.5" /> 查看提交 <ExternalLink className="size-3" />
              </a>
              {conn && (
                <a href={actionsUrl(conn.conf, conn.repo.workflow)} target="_blank" rel="noreferrer" className="ml-4 inline-flex items-center gap-1 text-accent hover:underline">
                  查看自动流程 <ExternalLink className="size-3" />
                </a>
              )}
            </p>
            <p className="text-ink-3">关掉这个窗口也没关系，仓库会照常处理；稍后点「重新读取」就能看到新版本。</p>
          </div>
        )}
        {stage.k === 'applied' && (
          <div className="space-y-2 text-xs leading-relaxed text-ink-2">
            <p className="flex items-center gap-2 text-sm text-ok">
              <CheckCircle2 className="size-4" /> 已发布 {pkg.version}
            </p>
            <p>仓库已按发布包更新 data/schema/，并重建了 data/ontology/（含质量报告、Neo4j 文件、给 AI 用的数据集）。编辑器已读取新版本。</p>
          </div>
        )}
        {stage.k === 'rejected' && (
          <div className="space-y-2 text-xs leading-relaxed text-ink-2">
            <p className="flex items-center gap-2 text-sm text-danger">
              <XCircle className="size-4" /> 仓库拒绝了这个发布包，没有改动任何数据
            </p>
            <p className="rounded-md bg-danger/[0.06] px-3 py-2 text-ink">{stage.reason}</p>
            <p className="text-ink-3">草稿还在，按提示修改后可以重新发布。</p>
          </div>
        )}
        {stage.k === 'timeout' && <p className="text-xs leading-relaxed text-ink-2">等了 8 分钟还没有结果。可以到仓库的 Actions 页面看自动流程是否在运行，或稍后点「重新读取」。</p>}
      </Modal>
    )
  }

  return (
    <Modal
      wide
      title="发布本体结构"
      onClose={onClose}
      footer={
        <>
          {err && <span className="mr-auto text-xs text-danger">{err}</span>}
          <Btn onClick={onClose}>取消</Btn>
          <Btn disabled={!ready} onClick={doDownload}>
            <Download className="size-3.5" /> 下载发布包
          </Btn>
          {conn && (
            <Btn tone="primary" disabled={!ready || busy || !conn.push} onClick={doSend} title={conn.push ? undefined : '令牌没有写权限'}>
              {busy ? <Loader2 className="spin size-3.5" /> : <GitCommitHorizontal className="size-3.5" />} 提交到仓库并发布
            </Btn>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
          <div className="rounded-lg border border-line px-3 py-2.5">
            <div className="text-[11px] text-ink-3">版本</div>
            <div className="mt-1 font-mono text-sm text-ink">
              {base.version} → <span className="text-accent">{version}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {BUMPS.map(b => (
                <button
                  key={b}
                  type="button"
                  disabled={BUMPS.indexOf(b) < BUMPS.indexOf(need as (typeof BUMPS)[number])}
                  onClick={() => setBump(b)}
                  className={cn('h-6 rounded-md border px-2 text-[11px] transition-colors disabled:opacity-30', bump === b ? 'border-accent/60 bg-accent/10 text-accent' : 'border-line text-ink-2 hover:text-ink')}
                >
                  {BUMP_ZH[b]}
                </button>
              ))}
            </div>
            <div className="mt-1.5 text-[11px] leading-relaxed text-ink-3">这些改动至少要升{BUMP_ZH[need]}：删除、改名、改类型等不兼容的改动升主版本；新增结构升次版本；只改说明文字升修订版本。</div>
          </div>
          <div className="rounded-lg border border-line px-3 py-2.5">
            <div className="text-[11px] text-ink-3">发到哪里</div>
            <div className="mt-1 text-xs leading-relaxed text-ink-2">
              {conn ? (
                <>
                  直接提交到 <span className="font-mono text-ink">{conn.fullName}</span>（{conn.conf.branch}），仓库的自动流程核对后更新 data/。{!conn.push && <span className="text-warn">令牌只有读权限，只能下载发布包。</span>}
                </>
              ) : (
                <>下载发布包，交给 AI 助手或在仓库里运行脚本应用。连接仓库后可以一键提交。</>
              )}
            </div>
            <div className="mt-1.5 text-[11px] text-ink-3">{scope === 'public' ? '按公开投影核对：不公开的属性、类型保持不动。' : '按完整结构核对。'}</div>
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-[11px] text-ink-3">改动 {ops.length} 处</div>
          <ul className="thin-scroll max-h-40 space-y-0.5 overflow-y-auto rounded-lg border border-line px-3 py-2 text-xs leading-relaxed text-ink-2">
            {ops.map((o, i) => (
              <li key={i}>· {describe(o, base, draft)}</li>
            ))}
          </ul>
          {!consistent && <p className="mt-1 text-xs text-danger">草稿里有调整了顺序等无法写成改动的地方，请撤销后再发布。</p>}
        </div>

        {errors.length > 0 ? (
          <div className="rounded-lg border border-danger/40 bg-danger/[0.05] px-3 py-2.5 text-xs text-ink-2">
            <div className="flex items-center gap-1.5 text-danger">
              <LevelIcon level="error" /> 有 {errors.length} 个错误，修正后才能发布：
            </div>
            <ul className="mt-1 space-y-0.5">
              {errors.slice(0, 6).map(e => (
                <li key={e.id}>· {e.title}</li>
              ))}
            </ul>
          </div>
        ) : warnings.length > 0 ? (
          <div className="rounded-lg border border-warn/30 bg-warn/[0.05] px-3 py-2.5 text-xs text-ink-2">
            <div className="flex items-center gap-1.5 text-warn">
              <LevelIcon level="warning" /> 这次改动带来 {warnings.length} 条新警告（不阻止发布）{oldWarnings > 0 && <span className="text-ink-3">；另有 {oldWarnings} 条已发布版本里就有的警告</span>}
            </div>
            <ul className="thin-scroll mt-1 max-h-28 space-y-0.5 overflow-y-auto">
              {warnings.map(e => (
                <li key={e.id}>· {e.title}</li>
              ))}
            </ul>
            <div className="mt-1.5">
              <Check2 on={ack} onChange={setAck} label="我已看过这些警告，仍要发布" />
            </div>
          </div>
        ) : (
          <p className="text-xs text-ok">这次改动没有带来新的错误和警告{oldWarnings > 0 && <span className="text-ink-3">（已发布版本里原有的 {oldWarnings} 条警告不受影响）</span>}。</p>
        )}

        <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
          <Field label="发布说明（写进变更记录，必填）">
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              rows={3}
              placeholder="这次改了什么、为什么改"
              className="w-full resize-y rounded-md border border-line-strong bg-sunken px-2.5 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none"
            />
          </Field>
          <Field label="发布人">
            <Text value={author} onCommit={setAuthor} placeholder="名字" />
          </Field>
        </div>
      </div>
    </Modal>
  )
}

export function RepoDialog({ conn, initial, onConnect, onDisconnect, onClose, busy, error }: { conn: Conn | null; initial: { owner: string; repo: string; branch: string; remember: boolean }; onConnect: (v: { owner: string; repo: string; branch: string; token: string; remember: boolean }) => void; onDisconnect: () => void; onClose: () => void; busy: boolean; error: string }) {
  const [owner, setOwner] = useState(`${initial.owner}/${initial.repo}`)
  const [branch, setBranch] = useState(initial.branch)
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(initial.remember)
  const [o, r] = owner.split('/')
  return (
    <Modal
      title="连接 aidc-agile 仓库"
      onClose={onClose}
      footer={
        <>
          {error && <span className="mr-auto text-xs text-danger">{error}</span>}
          {conn && (
            <Btn tone="danger" onClick={onDisconnect}>
              断开并清除令牌
            </Btn>
          )}
          <Btn onClick={onClose}>{conn ? '关闭' : '取消'}</Btn>
          <Btn tone="primary" disabled={busy || !token.trim() || !o || !r} onClick={() => onConnect({ owner: o.trim(), repo: r.trim(), branch: branch.trim() || 'main', token: token.trim(), remember })}>
            {busy && <Loader2 className="spin size-3.5" />} {conn ? '换个令牌重新连接' : '连接'}
          </Btn>
        </>
      }
    >
      <div className="space-y-3 text-xs leading-relaxed text-ink-2">
        {conn && (
          <p className="rounded-md bg-ok/[0.06] px-3 py-2 text-ok">
            已连接 {conn.fullName}（{conn.conf.branch}）{conn.push ? '，可以发布' : '，令牌只有读权限'}
          </p>
        )}
        <p>连接后，编辑器读取仓库里完整的本体结构（含公开演示里看不到的部分）和最新数据，发布时把发布包直接提交到仓库，由仓库的自动流程按发布包更新 data/。</p>
        <details className="rounded-md border border-line px-3 py-2">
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
            <li>Repository access 选 Only select repositories，选 {owner}。</li>
            <li>Permissions › Repository permissions › Contents 选 Read and write。</li>
            <li>点 Generate token，把生成的令牌复制到下面。</li>
          </ol>
        </details>
        <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
          <Field label="仓库">
            <Text value={owner} onCommit={setOwner} mono />
          </Field>
          <Field label="分支">
            <Text value={branch} onCommit={setBranch} mono />
          </Field>
        </div>
        <Field label="令牌" hint="只存在这台电脑的浏览器里，只发给 api.github.com；不勾「记住」时关掉页面就清除。">
          <input type="password" value={token} onChange={e => setToken(e.target.value)} autoComplete="off" placeholder="github_pat_…" className="h-8 w-full rounded-md border border-line-strong bg-sunken px-2.5 font-mono text-xs text-ink placeholder:text-ink-3 focus:border-accent/60 focus:outline-none" />
        </Field>
        <Check2 on={remember} onChange={setRemember} label="在这台电脑上记住令牌" />
      </div>
    </Modal>
  )
}

export function VersionsDialog({ versions, current, onClose }: { versions: VersionInfo[]; current: string; onClose: () => void }) {
  const [open, setOpen] = useState<string | null>(versions[0]?.version ?? null)
  return (
    <Modal wide title="版本记录" onClose={onClose}>
      <ul className="space-y-2">
        {versions.map(v => (
          <li key={v.version} className="rounded-lg border border-line">
            <button type="button" onClick={() => setOpen(open === v.version ? null : v.version)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left transition-colors hover:bg-hover/60">
              <span className="font-mono text-sm text-ink">{v.version}</span>
              {v.version === current && <span className="rounded-sm bg-accent/15 px-1 text-[10px] leading-4 text-accent">当前</span>}
              <span className="text-xs text-ink-3">{v.at.slice(0, 16).replace('T', ' ')}</span>
              {v.bump && <span className="text-xs text-ink-3">{BUMP_ZH[v.bump] ?? v.bump}</span>}
              {v.author && <span className="text-xs text-ink-3">· {v.author}</span>}
              <span className="w-full text-xs leading-relaxed text-ink-2">{v.note}</span>
            </button>
            {open === v.version && (
              <ul className="space-y-0.5 border-t border-line px-3 py-2 text-xs leading-relaxed text-ink-2">
                {v.changes.map((c, i) => (
                  <li key={i}>· {c}</li>
                ))}
                {v.hiddenChanges > 0 && <li className="text-ink-3">· 另有 {v.hiddenChanges} 处改动涉及不公开的部分</li>}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  )
}
