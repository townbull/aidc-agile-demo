/**
 * 发布到 GitHub 时的提交说明。与 aidc-agile 仓库 data/scripts/schema_release.py 的 note_title、release_message 逐字相同：
 * 编辑器里「提交说明预览」显示的，就是仓库自动流程更新 data/ 那次提交的说明（仓库另在末尾附上数据重建的统计）。
 * 这个文件不 import 别的模块（只有类型），方便用 Node 直接运行做比对。
 */
import type { Scope } from './schema'

const BUMP_NAME: Record<string, string> = { major: '主版本', minor: '次版本', patch: '修订版本' }
/** 提交说明里最多列出的变更条数，其余见 data/schema/releases/<版本>.json。 */
export const MAX_CHANGES = 60
const SPACES = /[ \t\r　 ]+/g

/** 发布说明第一个非空行（连续空白压成一个空格，超过 width 个字截断），用作提交说明的标题。 */
export function noteTitle(note: string, width = 50): string {
  for (const line of note.split('\n')) {
    const t = line.replace(SPACES, ' ').replace(/^ +| +$/g, '')
    if (t) {
      const chars = Array.from(t)
      return chars.length <= width ? t : chars.slice(0, width).join('') + '…'
    }
  }
  return '发布'
}

const scopeZh = (scope: Scope) => (scope === 'public' ? '在公开演示里编辑，按公开投影核对' : '按完整结构核对')

export type MessageInput = { id: string; note: string; author: string; scope: Scope; analysis?: { errors: number; warnings: number } | null }

/** 仓库自动流程更新 data/ 那次提交的说明（不含末尾数据重建的统计，那一段要构建后才知道）。 */
export function releaseMessage(p: MessageInput, baseVersion: string, version: string, bump: string, changes: string[]): string {
  const note = p.note.trim()
  const lines = [`本体结构 ${version}：${noteTitle(note)}`, '', '发布说明：', note || '（无）', '', `发布人：${p.author.trim() || '未填写'}`, `版本：${baseVersion} → ${version}（${BUMP_NAME[bump] ?? bump}）`, `发布包：${p.id}（${scopeZh(p.scope)}）`]
  const a = p.analysis
  if (a) lines.push(`编辑器检查：错误 ${a.errors} 条，这次改动带来的新警告 ${a.warnings} 条${a.warnings ? '（发布人已确认）' : ''}`)
  lines.push('', `变更（${changes.length} 处）：`, ...changes.slice(0, MAX_CHANGES).map(c => `- ${c}`))
  if (changes.length > MAX_CHANGES) lines.push(`- ……另有 ${changes.length - MAX_CHANGES} 处，见 data/schema/releases/${version}.json`)
  return lines.join('\n') + '\n'
}

/** 编辑器把发布包提交进 data/schema/inbox/ 那次提交的说明。 */
export function inboxMessage(p: MessageInput & { version: string; baseVersion: string; opCount: number }): string {
  const note = p.note.trim()
  return (
    [
      `提交本体结构发布包 ${p.version}：${noteTitle(note)}`,
      '',
      '发布说明：',
      note || '（无）',
      '',
      `发布人：${p.author.trim() || '未填写'}`,
      `发布包：${p.id}，基于 ${p.baseVersion} 版，${p.opCount} 处改动`,
      `仓库的自动流程会核对这个发布包，严格按它更新 data/schema/ 并重建 data/ontology/，再单独提交一次「本体结构 ${p.version}：…」，提交说明里含上面的发布说明。`,
    ].join('\n') + '\n'
  )
}
