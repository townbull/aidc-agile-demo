/**
 * 结构编辑器存在这台电脑浏览器里的东西：
 *   仓库连接（本体仓库连接管理）：可以存多个连接（仓库、分支、数据路径），令牌按连接分开存，勾「记住」才放 localStorage，否则关掉页面就清除；
 *   保存点（未发布编辑结果的保存与回退）：每个保存点记下「相对哪个已发布版本、改了什么」（变更操作），回退时严格套用。
 * 草稿本身另外随时自动暂存（smartcontrol.schemaEditor.draft.v1），关掉页面不会丢。
 */
import { canonical, sha256, type Op, type Scope } from './schema'
import { REPO_DEFAULT, type RepoConf } from './schemaData'
import { beijing } from './files'

const P = 'smartcontrol.schemaEditor.'
export const KEYS = {
  draft: `${P}draft.v1`,
  conns: `${P}conns.v1`,
  saves: `${P}saves.v1`,
  author: `${P}author`,
  /** 旧版只存一个连接：打开新版时迁移到 conns.v1 后删除 */
  legacyRepo: `${P}repo.v1`,
  legacyToken: `${P}token`,
  token: (id: string) => `${P}token.${id}`,
}

export function readJson<T>(store: Storage, key: string): T | null {
  try {
    const t = store.getItem(key)
    return t ? (JSON.parse(t) as T) : null
  } catch {
    return null
  }
}

const rid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

// ---------------------------------------------------------------------------- 仓库连接
export type RepoPaths = Omit<RepoConf, 'owner' | 'repo' | 'branch'>
export const PATH_FIELDS: [keyof RepoPaths, string, string][] = [
  ['schema', '本体结构文件', '编辑器读取的结构；发布时以它为基线核对'],
  ['ontology', '构建好的数据', '自动检查用的对象和链接'],
  ['report', '质量报告', '数据里未声明的字段等'],
  ['releases', '发布记录目录', '「版本记录」从这里读'],
  ['inbox', '发布包收件箱', '「发布到 GitHub」把发布包提交到这里'],
  ['results', '发布结果目录', '仓库自动流程写处理结果的地方'],
  ['workflow', '自动流程文件', '.github/workflows/ 下的文件名'],
]
export type ConnCheck = { at: string; ok: boolean; push?: boolean; private?: boolean; version?: string; note?: string }
export type ConnRecord = {
  id: string
  name: string
  owner: string
  repo: string
  branch: string
  /** 令牌是否记在这台电脑上（localStorage）；否则只在当前标签页里（sessionStorage） */
  remember: boolean
  /** 与默认不同的数据路径 */
  paths?: Partial<RepoPaths>
  createdAt: string
  lastUsedAt?: string
  check?: ConnCheck
}
export type ConnStore = { active: string | null; list: ConnRecord[] }

export const defaultConnName = (owner: string, repo: string, branch: string) => (branch === 'main' ? repo : `${repo}（${branch}）`)
export const connLabel = (c: { owner: string; repo: string; branch: string }) => `${c.owner}/${c.repo} · ${c.branch}`
export function repoConfOf(c: Pick<ConnRecord, 'owner' | 'repo' | 'branch' | 'paths'>): RepoConf {
  const paths: Partial<RepoPaths> = {}
  for (const [k] of PATH_FIELDS) {
    const v = c.paths?.[k]?.trim()
    if (v) paths[k] = v.replace(/^\/+|\/+$/g, '')
  }
  return { ...REPO_DEFAULT, ...paths, owner: c.owner, repo: c.repo, branch: c.branch }
}
/** 只留下与默认不同的路径。 */
export function cleanPaths(p: Partial<RepoPaths> | undefined): Partial<RepoPaths> | undefined {
  const out: Partial<RepoPaths> = {}
  for (const [k] of PATH_FIELDS) {
    const v = p?.[k]?.trim().replace(/^\/+|\/+$/g, '')
    if (v && v !== REPO_DEFAULT[k]) out[k] = v
  }
  return Object.keys(out).length ? out : undefined
}

export function getToken(id: string): string | null {
  try {
    return localStorage.getItem(KEYS.token(id)) ?? sessionStorage.getItem(KEYS.token(id))
  } catch {
    return null
  }
}
export function tokenKept(id: string): 'remembered' | 'session' | null {
  if (localStorage.getItem(KEYS.token(id))) return 'remembered'
  if (sessionStorage.getItem(KEYS.token(id))) return 'session'
  return null
}
export function setToken(id: string, token: string, remember: boolean) {
  ;(remember ? localStorage : sessionStorage).setItem(KEYS.token(id), token)
  ;(remember ? sessionStorage : localStorage).removeItem(KEYS.token(id))
}
export function clearToken(id: string) {
  localStorage.removeItem(KEYS.token(id))
  sessionStorage.removeItem(KEYS.token(id))
}

/** 读连接列表；第一次打开新版时把旧版的单个连接和令牌迁移过来。 */
export function loadConns(): ConnStore {
  const s = readJson<ConnStore>(localStorage, KEYS.conns)
  if (s && Array.isArray(s.list)) return { active: s.active ?? null, list: s.list }
  const legacy = readJson<{ owner?: string; repo?: string; branch?: string; remember?: boolean }>(localStorage, KEYS.legacyRepo)
  const local = localStorage.getItem(KEYS.legacyToken)
  const token = local ?? sessionStorage.getItem(KEYS.legacyToken)
  if (!legacy && !token) return { active: null, list: [] }
  const owner = legacy?.owner || REPO_DEFAULT.owner,
    repo = legacy?.repo || REPO_DEFAULT.repo,
    branch = legacy?.branch || REPO_DEFAULT.branch
  const rec: ConnRecord = { id: rid('c'), name: defaultConnName(owner, repo, branch), owner, repo, branch, remember: legacy?.remember ?? local != null, createdAt: beijing().iso }
  if (token) setToken(rec.id, token, local != null)
  const store: ConnStore = { active: token ? rec.id : null, list: [rec] }
  saveConns(store)
  localStorage.removeItem(KEYS.legacyRepo)
  localStorage.removeItem(KEYS.legacyToken)
  sessionStorage.removeItem(KEYS.legacyToken)
  return store
}
export function saveConns(s: ConnStore) {
  localStorage.setItem(KEYS.conns, JSON.stringify(s))
}
export function newConn(v: { name?: string; owner: string; repo: string; branch: string; remember: boolean; paths?: Partial<RepoPaths> }): ConnRecord {
  return { id: rid('c'), name: v.name?.trim() || defaultConnName(v.owner, v.repo, v.branch), owner: v.owner, repo: v.repo, branch: v.branch, remember: v.remember, paths: cleanPaths(v.paths), createdAt: beijing().iso }
}

// ---------------------------------------------------------------------------- 保存点
export type SavePoint = {
  id: string
  name: string
  note: string
  at: string
  /** 自动保存的原因（回退前、导入前、放弃前、断开前）；手动保存为空 */
  auto?: string
  author?: string
  /** 保存时编辑的是哪里的结构：公开演示，或某个仓库和分支 */
  source: string
  scope: Scope
  baseVersion: string
  baseHash: string
  ops: Op[]
  /** 变更操作的摘要（判断草稿是否已保存） */
  digest: string
  /** 每处改动的说明，列表里展开看 */
  summary: string[]
}
export const AUTO_KEEP = 12
export const opsDigest = (ops: Op[]) => sha256(canonical(ops))

export function loadSaves(): SavePoint[] {
  const s = readJson<{ list: SavePoint[] }>(localStorage, KEYS.saves)
  return Array.isArray(s?.list) ? s.list.filter(x => x && Array.isArray(x.ops)) : []
}
/** 写回浏览器；存不下时返回原因（浏览器给每个网站约 5 MB）。 */
export function storeSaves(list: SavePoint[]): string | null {
  try {
    localStorage.setItem(KEYS.saves, JSON.stringify({ list }))
    return null
  } catch {
    return '浏览器的存储空间满了：删掉一些旧的保存点，或先「下载」要留的保存点，把它们存成文件。'
  }
}
export function makeSave(v: Omit<SavePoint, 'id' | 'at' | 'digest'>): SavePoint {
  return { ...v, id: rid('s'), at: beijing().iso, digest: opsDigest(v.ops) }
}
/** 新保存点放最前；自动保存只留最近 AUTO_KEEP 个。 */
export function withSave(list: SavePoint[], sp: SavePoint): SavePoint[] {
  const next = [sp, ...list]
  let autos = 0
  return next.filter(x => !x.auto || ++autos <= AUTO_KEEP)
}
/** 导入的保存点合并进来：同一个保存点（同 ID）不重复。 */
export function mergeSaves(list: SavePoint[], incoming: SavePoint[]): { list: SavePoint[]; added: number } {
  const have = new Set(list.map(x => x.id))
  const add = incoming.filter(x => x && x.id && Array.isArray(x.ops) && !have.has(x.id)).map(x => ({ ...x, digest: x.digest || opsDigest(x.ops), summary: x.summary ?? [] }))
  return { list: [...add, ...list].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)), added: add.length }
}
