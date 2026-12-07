/** Check decision records against docs/decisions/README.md: status folders, file names, and required sections. */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { headingsOf, isDateTopicName, parseMarkdown, report, type Violation } from './lib.ts'

const DIR = 'docs/decisions'
/** Status folder → the name of the section that states the decision. */
const STATUSES: Record<string, string> = { proposed: '提议', implemented: '决定', rejected: '提议' }
const PROBLEM = '问题'
const ALTERNATIVES = '考虑过的其他方案'

/**
 * Check one decision record's sections.
 * @param file - absolute path of the record.
 * @param status - its status folder.
 * @returns violations in this record.
 */
function verifyRecord(file: string, status: string): Violation[] {
  const out: Violation[] = []
  const decision = STATUSES[status]!
  const headings = headingsOf(parseMarkdown(readFileSync(file, 'utf8')))
  if (headings[0]?.depth !== 1) out.push({ file, line: 1, message: '第一行写记录的标题，格式是 "# 标题"。' })
  const h2 = headings.filter(h => h.depth === 2).map(h => h.text)
  const order = `二级标题依次是 ${PROBLEM}、${decision}、${ALTERNATIVES}，中间可以加其他节`
  if (h2[0] !== PROBLEM) out.push({ file, line: 0, message: `第一个二级标题必须是"${PROBLEM}"：${order}。` })
  const d = h2.indexOf(decision)
  const a = h2.indexOf(ALTERNATIVES)
  if (d === -1) out.push({ file, line: 0, message: `${status}/ 里的记录必须有"${decision}"一节：${order}。` })
  if (a === -1) out.push({ file, line: 0, message: `缺少"${ALTERNATIVES}"一节：写出每个被比较过的方案和它没被选的原因。` })
  if (d !== -1 && a !== -1 && d > a) out.push({ file, line: 0, message: `"${decision}"要放在"${ALTERNATIVES}"前面：${order}。` })
  return out
}

/**
 * Check every decision record under docs/decisions/.
 * @param root - repository root.
 * @returns violations in record placement, names, and sections.
 */
export function verifyDecisions(root: string): Violation[] {
  const dir = join(root, DIR)
  if (!existsSync(dir)) return []
  const out: Violation[] = []
  const folders = Object.keys(STATUSES).map(s => `${s}/`).join('、')
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name)
    if (name === 'README.md') continue
    if (!statSync(path).isDirectory()) {
      out.push({ file: path, line: 0, message: `记录要放在状态目录 ${folders} 之一，按它的状态移过去。` })
      continue
    }
    if (!(name in STATUSES)) {
      out.push({ file: path, line: 0, message: `${DIR}/ 下只能有状态目录 ${folders}，把里面的记录移到对应状态目录。` })
      continue
    }
    for (const entry of readdirSync(path).sort()) {
      const file = join(path, entry)
      if (statSync(file).isDirectory() || !entry.endsWith('.md')) {
        out.push({ file, line: 0, message: '状态目录里只放记录文件 <首次提出日期>-<英文主题>.md，不建子目录。' })
        continue
      }
      if (!isDateTopicName(entry)) {
        out.push({ file, line: 0, message: '文件名要写成 <首次提出日期>-<英文主题>.md：日期是真实日期，主题用小写英文和连字符。' })
      }
      out.push(...verifyRecord(file, name))
    }
  }
  return out
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '..')
  report('verify-decisions', root, verifyDecisions(root))
}
