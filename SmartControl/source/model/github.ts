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
