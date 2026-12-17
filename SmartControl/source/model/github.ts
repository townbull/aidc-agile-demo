/**
 * 读写 aidc-agile 私有仓库（GitHub REST API）。令牌由用户在「连接仓库」里自己填写，只存在这台电脑的浏览器里，
 * 请求只发给 api.github.com。需要的权限：该仓库的 Contents 读写（细粒度令牌），只读结构时 Contents 只读即可。
 */
export type GhConf = { owner: string; repo: string; branch: string; token: string }

export class GhError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// 测试用：localStorage 里设 smartcontrol.schemaEditor.api 可以把请求指向本地的模拟服务
const API = (() => {
  try {
    return localStorage.getItem('smartcontrol.schemaEditor.api') || 'https://api.github.com'
  } catch {
    return 'https://api.github.com'
  }
})()
const enc = (path: string) => path.split('/').map(encodeURIComponent).join('/')

async function call(conf: GhConf, path: string, init: RequestInit & { raw?: boolean } = {}): Promise<Response> {
  let r: Response
  try {
    r = await fetch(API + path, {
      ...init,
      headers: {
        Accept: init.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        Authorization: `Bearer ${conf.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      cache: 'no-store',
    })
  } catch {
    throw new GhError(0, '连不上 GitHub（api.github.com）：检查网络，国内可能需要开代理')
  }
  if (r.ok) return r
  if (r.status === 404 && init.method !== 'PUT') return r
  let detail = ''
  try {
    detail = ((await r.json()) as { message?: string }).message ?? ''
  } catch {
    /* 没有说明 */
  }
  if (r.status === 401) throw new GhError(401, '令牌无效或已过期，请重新生成后再填')
  if (r.status === 403 && /rate limit/i.test(detail)) throw new GhError(403, 'GitHub 接口调用次数暂时用完了，过几分钟再试')
  if (r.status === 403) throw new GhError(403, `令牌没有足够的权限（需要对 ${conf.owner}/${conf.repo} 的 Contents 读写权限）${detail ? `：${detail}` : ''}`)
  if (r.status === 404) throw new GhError(404, `找不到仓库 ${conf.owner}/${conf.repo} 或分支 ${conf.branch}（令牌可能没有授权这个仓库）`)
  if (r.status === 409 || r.status === 422) throw new GhError(r.status, `提交被拒绝：${detail || r.statusText}`)
  throw new GhError(r.status, `GitHub 返回 ${r.status}${detail ? `：${detail}` : ''}`)
}

export async function checkRepo(conf: GhConf): Promise<{ private: boolean; push: boolean; fullName: string }> {
  const r = await call(conf, `/repos/${enc(conf.owner)}/${enc(conf.repo)}`)
  if (r.status === 404) throw new GhError(404, `找不到仓库 ${conf.owner}/${conf.repo}（令牌可能没有授权这个仓库）`)
  const j = (await r.json()) as { private: boolean; full_name: string; permissions?: { push?: boolean } }
  return { private: j.private, push: !!j.permissions?.push, fullName: j.full_name }
}

/** 读一个文本文件；不存在时返回 null。 */
export async function readText(conf: GhConf, path: string): Promise<string | null> {
  const r = await call(conf, `/repos/${enc(conf.owner)}/${enc(conf.repo)}/contents/${enc(path)}?ref=${encodeURIComponent(conf.branch)}`, { raw: true })
  if (r.status === 404) return null
  return await r.text()
}

/** 列一个目录里的文件名；目录不存在时返回空。 */
export async function listDir(conf: GhConf, path: string): Promise<string[]> {
  const r = await call(conf, `/repos/${enc(conf.owner)}/${enc(conf.repo)}/contents/${enc(path)}?ref=${encodeURIComponent(conf.branch)}`)
  if (r.status === 404) return []
  const j = (await r.json()) as { name: string; type: string }[]
  return Array.isArray(j) ? j.filter(x => x.type === 'file').map(x => x.name) : []
}

/** 文件是否存在、多大（不下载内容）；不存在时返回 null。 */
export async function statFile(conf: GhConf, path: string): Promise<{ size: number } | null> {
  const r = await call(conf, `/repos/${enc(conf.owner)}/${enc(conf.repo)}/contents/${enc(path)}?ref=${encodeURIComponent(conf.branch)}`)
  if (r.status === 404) return null
  const j = (await r.json()) as { type?: string; size?: number } | unknown[]
  if (Array.isArray(j) || j.type !== 'file') return null
  return { size: j.size ?? 0 }
}

/** 仓库的分支名（最多 100 个）。 */
export async function listBranches(conf: GhConf): Promise<string[]> {
  const r = await call(conf, `/repos/${enc(conf.owner)}/${enc(conf.repo)}/branches?per_page=100`)
  if (r.status === 404) throw new GhError(404, `找不到仓库 ${conf.owner}/${conf.repo}（令牌可能没有授权这个仓库）`)
  const j = (await r.json()) as { name: string }[]
  return Array.isArray(j) ? j.map(b => b.name) : []
}

export async function branchExists(conf: GhConf): Promise<boolean> {
  const r = await call(conf, `/repos/${enc(conf.owner)}/${enc(conf.repo)}/branches/${conf.branch.split('/').map(encodeURIComponent).join('/')}`)
  return r.status !== 404
}

export type ProbeItem = { label: string; ok: boolean | null; detail: string }
type ProbePaths = { schema: string; ontology: string; releases: string; inbox: string; workflow: string }

/** 测试连接：令牌、仓库、权限、分支、结构文件、数据、发布记录、自动流程，逐项给出结果。 */
export async function probe(conf: GhConf, p: ProbePaths): Promise<{ items: ProbeItem[]; ok: boolean; push?: boolean; private?: boolean; version?: string }> {
  const items: ProbeItem[] = []
  let info: Awaited<ReturnType<typeof checkRepo>>
  try {
    info = await checkRepo(conf)
  } catch (e) {
    items.push({ label: '令牌和仓库', ok: false, detail: (e as Error).message })
    return { items, ok: false }
  }
  items.push({ label: '令牌和仓库', ok: true, detail: `能访问 ${info.fullName}（${info.private ? '私有' : '公开'}仓库）` })
  items.push({ label: '权限', ok: info.push ? true : null, detail: info.push ? '读写：可以一键发布' : '只读：能读结构、做检查，不能一键发布（可下载发布包）' })
  let version: string | undefined
  try {
    if (!(await branchExists(conf))) {
      items.push({ label: '分支', ok: false, detail: `仓库里没有分支 ${conf.branch}` })
      return { items, ok: false, push: info.push, private: info.private }
    }
    items.push({ label: '分支', ok: true, detail: conf.branch })
    const txt = await readText(conf, p.schema)
    if (!txt) items.push({ label: '本体结构', ok: false, detail: `找不到 ${p.schema}` })
    else {
      try {
        const j = JSON.parse(txt) as { version?: string; title?: string }
        version = j.version
        items.push({ label: '本体结构', ok: true, detail: `${p.schema}：${j.title ?? ''} ${j.version ?? '（没有版本号）'}` })
      } catch {
        items.push({ label: '本体结构', ok: false, detail: `${p.schema} 不是有效的 JSON` })
      }
    }
    const data = await statFile(conf, p.ontology)
    items.push(data ? { label: '数据', ok: true, detail: `${p.ontology}（${(data.size / 1048576).toFixed(1)} MB）` } : { label: '数据', ok: null, detail: `没有 ${p.ontology}：自动检查只能用演示自带的数据` })
    const rel = await listDir(conf, p.releases)
    items.push({ label: '发布记录', ok: rel.length ? true : null, detail: rel.length ? `${p.releases}：${rel.filter(n => n.endsWith('.json')).length} 个版本` : `${p.releases} 里还没有发布记录` })
    const wf = await statFile(conf, `.github/workflows/${p.workflow}`)
    items.push(
      wf
        ? { label: '自动流程', ok: true, detail: `.github/workflows/${p.workflow}：发布包提交到 ${p.inbox}/ 后由它应用` }
        : { label: '自动流程', ok: null, detail: `没有 .github/workflows/${p.workflow}：一键发布后不会有人处理发布包，请改用「下载发布包」` },
    )
  } catch (e) {
    items.push({ label: '读取', ok: false, detail: (e as Error).message })
    return { items, ok: false, push: info.push, private: info.private, version }
  }
  return { items, ok: items.every(i => i.ok !== false), push: info.push, private: info.private, version }
}

function base64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** 新建一个文件（一次提交）。 */
export async function createFile(conf: GhConf, path: string, text: string, message: string): Promise<{ commit: string; url: string }> {
  const r = await call(conf, `/repos/${enc(conf.owner)}/${enc(conf.repo)}/contents/${enc(path)}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: base64(text), branch: conf.branch }),
  })
  const j = (await r.json()) as { commit: { sha: string; html_url: string } }
  return { commit: j.commit.sha, url: j.commit.html_url }
}

export type CommitInfo = { sha: string; url: string; title: string; author: string }

/** 最近一次改动 path 的提交（用来找出仓库自动流程更新 data/ 的那次提交）；找不到时返回 null。 */
export async function lastCommit(conf: GhConf, path: string): Promise<CommitInfo | null> {
  const r = await call(conf, `/repos/${enc(conf.owner)}/${enc(conf.repo)}/commits?path=${encodeURIComponent(path)}&sha=${encodeURIComponent(conf.branch)}&per_page=1`)
  if (r.status === 404) return null
  const j = (await r.json()) as { sha: string; html_url: string; commit: { message: string; author?: { name?: string } } }[]
  const c = Array.isArray(j) ? j[0] : undefined
  return c ? { sha: c.sha, url: c.html_url, title: c.commit.message.split('\n')[0], author: c.commit.author?.name ?? '' } : null
}

export const actionsUrl = (conf: { owner: string; repo: string }, workflow: string) => `https://github.com/${conf.owner}/${conf.repo}/actions/workflows/${workflow}`
/** 仓库里某个文件夹或文件的网页地址。 */
export const treeUrl = (conf: { owner: string; repo: string; branch: string }, path: string, file = false) => `https://github.com/${conf.owner}/${conf.repo}/${file ? 'blob' : 'tree'}/${conf.branch.split('/').map(encodeURIComponent).join('/')}/${path.split('/').map(encodeURIComponent).join('/')}`
export const tokenUrl = 'https://github.com/settings/personal-access-tokens/new'
