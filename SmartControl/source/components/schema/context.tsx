import { createContext, useContext } from 'react'
import type { Op, Schema, Scope, Target } from '../../model/schema'
import type { Analysis, DataView, Facts, Issue } from '../../model/schemaCheck'

export type TypeTab = 'props' | 'constraints' | 'indexes' | 'links'
export type Sel =
  | { kind: 'overview' }
  | { kind: 'type'; key: string; tab?: TypeTab; prop?: string; item?: string }
  | { kind: 'link'; key: string }
  | { kind: 'action'; key: string }
  | { kind: 'constraints'; type?: string }
  | { kind: 'indexes'; type?: string }

export type EditorCtx = {
  base: Schema
  draft: Schema
  scope: Scope
  ops: Op[]
  analysis: Analysis
  facts: Facts
  baseFacts: Facts
  data: DataView
  hiddenProps: Record<string, number>
  edit: (f: (s: Schema) => Schema) => void
  sel: Sel
  go: (s: Sel) => void
  marksOf: (key: string) => { err: number; warn: number }
  changeOf: (key: string) => 'add' | 'edit' | null
  issuesFor: (t: Target) => Issue[]
  /** 这条检查结果是不是这次改动新带来的（已发布版本里没有） */
  isNew: (id: string) => boolean
}

export const Ctx = createContext<EditorCtx | null>(null)
export const useEditor = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useEditor 必须在结构编辑器里使用')
  return c
}

/** 检查结果、改动挂到哪个导航项上：类型（含其属性、约束、索引）、链接类型、动作类型。 */
export function targetKeys(t: Target): string[] {
  switch (t.kind) {
    case 'type':
      return [`type:${t.key}`]
    case 'prop':
      return [`type:${t.key}`, `prop:${t.key}/${t.id}`]
    case 'link':
      return [`link:${t.key}`]
    case 'action':
      return [`action:${t.key}`]
    case 'constraint':
      return [`type:${t.type}`, `con:${t.id}`]
    case 'index':
      return [`type:${t.type}`, `idx:${t.id}`]
    default:
      return ['schema']
  }
}

export function opKeys(op: Op, base: Schema, draft: Schema): [string, 'add' | 'edit'][] {
  const find = <T extends { id: string; type: string }>(lst: T[], id?: string) => lst.find(x => x.id === id)
  switch (op.coll) {
    case 'objectTypes':
      return [[`type:${op.key ?? op.value?.key}`, op.op === 'add' ? 'add' : 'edit']]
    case 'properties':
      return [
        [`type:${op.owner}`, 'edit'],
        [`prop:${op.owner}/${op.key ?? op.value?.id}`, op.op === 'add' ? 'add' : 'edit'],
      ]
    case 'linkTypes':
      return [[`link:${op.key ?? op.value?.key}`, op.op === 'add' ? 'add' : 'edit']]
    case 'actionTypes':
      return [[`action:${op.key ?? op.value?.key}`, op.op === 'add' ? 'add' : 'edit']]
    case 'constraints': {
      const c = op.value ?? find(draft.constraints, op.key) ?? find(base.constraints, op.key)
      return c ? [[`type:${c.type}`, 'edit'], [`con:${c.id}`, op.op === 'add' ? 'add' : 'edit']] : []
    }
    case 'indexes': {
      const x = op.value ?? find(draft.indexes, op.key) ?? find(base.indexes, op.key)
      return x ? [[`type:${x.type}`, 'edit'], [`idx:${x.id}`, op.op === 'add' ? 'add' : 'edit']] : []
    }
    default:
      return [['schema', 'edit']]
  }
}
