// 演示时钟：分钟数，从 2026-11-01 00:00 起算。一律按 UTC 计算，避开浏览器所在时区。
const BASE = Date.UTC(2026, 10, 1)
export const DAY = 1440
export const mins = (mo: number, d: number, h = 0, mi = 0) => (Date.UTC(2026, mo - 1, d, h, mi) - BASE) / 60000
const dt = (m: number) => new Date(BASE + Math.floor(m) * 60000)
const p2 = (n: number) => String(n).padStart(2, '0')
const WK = '日一二三四五六'

export const hm = (m: number) => {
  const d = dt(m)
  return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`
}
export const md = (m: number) => {
  const d = dt(m)
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`
}
export const wk = (m: number) => `周${WK[dt(m).getUTCDay()]}`
export const mdw = (m: number) => `${md(m)} ${wk(m)}`
export const cnDay = (m: number) => {
  const d = dt(m)
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日 ${wk(m)}`
}
export const day0 = (m: number) => Math.floor(m / DAY) * DAY
export const isWork = (m: number) => {
  const w = dt(m).getUTCDay()
  return w !== 0 && w !== 6
}
/** 第 n 个工作日的零点。 */
export function addWork(m: number, n: number) {
  let d = day0(m)
  let k = 0
  while (k < n) {
    d += DAY
    if (isWork(d)) k++
  }
  return d
}
/** T+n 节点的截止时间：第 n 个工作日 18:00。 */
export const dueAt = (T0: number, n: number) => addWork(T0, n) + 18 * 60
export function nextWorkAt(m: number, h: number, mi: number) {
  let d = day0(m) + DAY
  while (!isWork(d)) d += DAY
  return d + h * 60 + mi
}
/** 从 a 所在日到 b 所在日相隔几个工作日。 */
export function workDiff(a: number, b: number) {
  let d = day0(a)
  let k = 0
  const e = day0(b)
  while (d < e) {
    d += DAY
    if (isWork(d)) k++
  }
  return k
}
export const stamp = (m: number, now: number) => (day0(m) === day0(now) ? hm(m) : `${md(m)} ${hm(m)}`)

export type Tone = 'neutral' | 'warn' | 'danger' | 'ok'
/** 截止时间的说法：剩多久、明天、某日，或已超时多久。 */
export function rel(due: number, now: number): { text: string; short: string; tone: Tone } {
  const diff = due - now
  if (diff < 0) {
    const h = Math.floor(-diff / 60)
    const t = h < 24 ? `${Math.max(1, h)} 小时` : `${Math.floor(h / 24)} 天`
    return { text: `已超时 ${t}`, short: `超时 ${t}`, tone: 'danger' }
  }
  const h = diff / 60
  if (day0(due) === day0(now)) {
    const left = h < 1 ? `${Math.max(1, Math.round(diff))} 分钟` : `${Math.floor(h)} 小时`
    return { text: `今天 ${hm(due)} 截止 · 剩 ${left}`, short: `剩 ${left}`, tone: h <= 4 ? 'warn' : 'neutral' }
  }
  if (day0(due) - day0(now) === DAY) return { text: `明天 ${hm(due)} 截止`, short: `明天 ${hm(due)}`, tone: 'neutral' }
  return { text: `${mdw(due)} ${hm(due)} 截止`, short: `${md(due)} ${hm(due)}`, tone: 'neutral' }
}
