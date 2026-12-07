/** Reject Markdown paragraphs that span more than one physical line, including paragraphs inside lists and block quotes. */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { listMarkdownFiles, parseMarkdown, report, visit, type Violation } from './lib.ts'

/**
 * Check every paragraph in every Markdown file under `root`.
 * @param root - repository root.
 * @returns one violation per hard-wrapped paragraph, at its first line.
 */
export function verifyMdWrap(root: string): Violation[] {
  const out: Violation[] = []
  for (const file of listMarkdownFiles(root)) {
    visit(parseMarkdown(readFileSync(file, 'utf8')), node => {
      if (node.type !== 'paragraph' || !node.position) return
      if (node.position.end.line > node.position.start.line) {
        out.push({ file, line: node.position.start.line, message: '这一段跨了多行：合并成一行，交给编辑器自动换行。' })
      }
      return false
    })
  }
  return out
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '..')
  report('verify-md-wrap', root, verifyMdWrap(root))
}
