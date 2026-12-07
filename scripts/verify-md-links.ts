/** Reject relative Markdown links whose target file does not exist. Anchors after `#` are not checked. */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { listMarkdownFiles, parseMarkdown, report, visit, type Violation } from './lib.ts'

/**
 * Check every link, image, and link definition in every Markdown file under `root`.
 * @param root - repository root.
 * @returns one violation per dangling relative target.
 */
export function verifyMdLinks(root: string): Violation[] {
  const out: Violation[] = []
  for (const file of listMarkdownFiles(root)) {
    visit(parseMarkdown(readFileSync(file, 'utf8')), node => {
      if (node.type !== 'link' && node.type !== 'image' && node.type !== 'definition') return
      const url = node.url
      if (url === '' || url.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//')) return
      const path = decodeURI(url.replace(/[#?].*$/, ''))
      const target = path.startsWith('/') ? join(root, path) : join(dirname(file), path)
      if (!existsSync(target)) {
        out.push({ file, line: node.position?.start.line ?? 0, message: `链接目标 ${url} 不存在：改成指向现有文件的相对路径，或删掉这个链接。` })
      }
    })
  }
  return out
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '..')
  report('verify-md-links', root, verifyMdLinks(root))
}
