/**
 * Check requirement files against docs/requirements/README.md: file names, sections, and source citations.
 * The rules' rationale is in docs/decisions/implemented/2026-12-06-requirements-and-sources.md.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { RootContent } from 'mdast'
import { headingsOf, isDateTopic, isDateTopicName, parseMarkdown, report, textOf, type Violation } from './lib.ts'

const DIR = 'docs/requirements'
const REGISTRY = 'sources.md'
/** Files in the requirements folder that are not requirements. */
const NOT_REQUIREMENTS = new Set(['README.md', REGISTRY])
const SECTIONS = ['需求', '来源', '分析']

/**
 * Read the aliases registered in the sources table, the first column of the table under `## 登记表`.
 * @param root - repository root.
 * @returns registered aliases and any problems with the table itself.
 */
export function readRegistry(root: string): { aliases: Set<string>; violations: Violation[] } {
  const file = join(root, DIR, REGISTRY)
  const aliases = new Set<string>()
  const violations: Violation[] = []
  if (!existsSync(file)) {
    return { aliases, violations: [{ file, line: 0, message: `缺少需求来源表：新建 ${DIR}/${REGISTRY}，在"## 登记表"下放一张表。` }] }
  }
  const tree = parseMarkdown(readFileSync(file, 'utf8'))
  const children = tree.type === 'root' ? tree.children : []
  const start = children.findIndex(node => node.type === 'heading' && node.depth === 2 && textOf(node).trim() === '登记表')
  const table = start === -1 ? undefined : children.slice(start + 1).find(node => node.type === 'table')
  if (!table || table.type !== 'table') {
    return { aliases, violations: [{ file, line: 0, message: '找不到登记表：在"## 登记表"一节下放一张表，第一列是简称。' }] }
  }
  for (const row of table.children.slice(1)) {
    const line = row.position?.start.line ?? 0
    const first = row.children[0]
    const alias = first ? textOf(first).trim() : ''
    if (alias === '') violations.push({ file, line, message: '简称为空：每一行第一列填简称。' })
    else if (!isDateTopic(alias)) violations.push({ file, line, message: `简称 ${alias} 格式不对：写成 <日期>-<英文主题>，例如 2026-12-01-acme-interview。` })
    else if (aliases.has(alias)) violations.push({ file, line, message: `简称 ${alias} 重复：简称在本表内必须唯一，给其中一份来源文件换个简称。` })
    else aliases.add(alias)
  }
  return { aliases, violations }
}

/** Top-level nodes between the `## <title>` heading and the next heading of depth 1 or 2. */
function section(children: RootContent[], title: string): RootContent[] {
  const start = children.findIndex(node => node.type === 'heading' && node.depth === 2 && textOf(node).trim() === title)
  if (start === -1) return []
  const rest = children.slice(start + 1)
  const end = rest.findIndex(node => node.type === 'heading' && node.depth <= 2)
  return end === -1 ? rest : rest.slice(0, end)
}

/**
 * Check every requirement file under docs/requirements/.
 * @param root - repository root.
 * @returns violations in requirement files and in the sources table.
 */
export function verifyRequirements(root: string): Violation[] {
  const dir = join(root, DIR)
  if (!existsSync(dir)) return []
  const { aliases, violations: out } = readRegistry(root)
  for (const name of readdirSync(dir).sort()) {
    const file = join(dir, name)
    if (NOT_REQUIREMENTS.has(name)) continue
    if (statSync(file).isDirectory()) {
      out.push({ file, line: 0, message: `需求文件直接放在 ${DIR}/ 下，不建子目录。` })
      continue
    }
    if (!name.endsWith('.md')) continue
    if (!isDateTopicName(name)) {
      out.push({ file, line: 0, message: '文件名要写成 <首次提出日期>-<英文主题>.md，例如 2026-12-01-sort-by-due.md：日期是真实日期，主题用小写英文和连字符。' })
    }
    const tree = parseMarkdown(readFileSync(file, 'utf8'))
    const children = tree.type === 'root' ? tree.children : []
    const first = children[0]
    if (!first || first.type !== 'heading' || first.depth !== 1) {
      out.push({ file, line: 1, message: '第一行写需求的标题，格式是 "# 标题"。' })
    }
    const found = headingsOf(tree).filter(h => h.depth === 2).map(h => h.text)
    if (found.join('|') !== SECTIONS.join('|')) {
      out.push({ file, line: 0, message: `二级标题必须依次是 ${SECTIONS.join('、')}，现在是 ${found.join('、') || '（没有）'}。` })
    }
    const items = section(children, '来源').flatMap(node => (node.type === 'list' ? node.children : []))
    if (items.length === 0) {
      out.push({ file, line: 0, message: `"来源"一节至少列一条，格式是 "- 简称 @ 位置"，简称登记在 ${DIR}/${REGISTRY}。` })
    }
    for (const item of items) {
      const line = item.position?.start.line ?? 0
      const match = /^(.+?) @ (.+)$/.exec(textOf(item).trim())
      if (!match) {
        out.push({ file, line, message: '来源要写成 "简称 @ 位置"，例如 "2026-12-01-acme-interview @ 03:12"。' })
      } else if (!aliases.has(match[1]!)) {
        out.push({ file, line, message: `简称 ${match[1]} 不在 ${DIR}/${REGISTRY} 的登记表里：先在表里登记这份来源文件，或改成已登记的简称。` })
      }
    }
  }
  return out
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '..')
  report('verify-requirements', root, verifyRequirements(root))
}
