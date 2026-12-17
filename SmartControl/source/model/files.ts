/** 下载、读文件、压缩包、CSV、北京时间：结构编辑器的保存、导出、导入、报告共用。 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'

const pad = (n: number) => String(n).padStart(2, '0')

/** 北京时间：iso 带 +08:00；stamp 用在文件名里（20261217-1605）；text 给人看（2026-12-17 16:05）。 */
export function beijing(d = new Date()) {
  const b = new Date(d.getTime() + 8 * 3600_000)
  const [y, mo, da, h, mi, s] = [b.getUTCFullYear(), pad(b.getUTCMonth() + 1), pad(b.getUTCDate()), pad(b.getUTCHours()), pad(b.getUTCMinutes()), pad(b.getUTCSeconds())]
  return { iso: `${y}-${mo}-${da}T${h}:${mi}:${s}+08:00`, stamp: `${y}${mo}${da}-${h}${mi}`, text: `${y}-${mo}-${da} ${h}:${mi}`, id: `${y}${mo}${da}-${h}${mi}${s}` }
}
/** ISO 时间（任何时区）显示成北京时间「2026-12-17 16:05」。 */
export const timeText = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso.slice(0, 16).replace('T', ' ') : beijing(d).text
}

export const utf8 = (text: string) => strToU8(text)
export const fromUtf8 = (bytes: Uint8Array) => strFromU8(bytes).replace(/^﻿/, '')

/** 让浏览器下载一个文件。 */
export function downloadFile(name: string, data: Uint8Array | string, mime: string) {
  const blob = new Blob([typeof data === 'string' ? data : (data as Uint8Array<ArrayBuffer>)], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** 选一个本地文件并读出字节（用户取消时返回 null）。 */
export function pickFile(accept: string): Promise<{ name: string; bytes: Uint8Array } | null> {
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.style.display = 'none'
    let done = false
    input.addEventListener('change', async () => {
      done = true
      const f = input.files?.[0]
      input.remove()
      resolve(f ? { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null)
    })
    input.addEventListener('cancel', () => {
      if (!done) resolve(null)
      input.remove()
    })
    document.body.appendChild(input)
    input.click()
  })
}

/** 打 zip：文本用 UTF-8；中文文件名带 UTF-8 标志（fflate 自动加）。 */
export function makeZip(files: { path: string; data: Uint8Array | string }[], mtime = new Date()): Uint8Array {
  const z: Zippable = {}
  for (const f of files) z[f.path] = [typeof f.data === 'string' ? strToU8(f.data) : f.data, { mtime }]
  return zipSync(z, { level: 6 })
}

/** 解 zip，只解出不超过 limit 字节的文件（防止误选超大的压缩包把页面卡死）。 */
export function readZip(bytes: Uint8Array, limit = 64 * 1024 * 1024): Map<string, Uint8Array> {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, { filter: f => f.originalSize <= limit && !f.name.endsWith('/') })
  } catch {
    throw new Error('这个文件不是有效的 zip 压缩包，或者已经损坏')
  }
  return new Map(Object.entries(files).map(([k, v]) => [k.replace(/\\/g, '/'), v]))
}

/** CSV（Excel 直接打开不乱码：UTF-8 BOM + CRLF）。 */
export function csv(head: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const cell = (v: string | number | boolean | null | undefined) => {
    const s = v == null ? '' : typeof v === 'boolean' ? (v ? '是' : '否') : String(v)
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

/** 文件名里不能有的字符换成下划线。 */
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
