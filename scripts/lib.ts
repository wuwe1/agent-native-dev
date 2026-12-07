/** Shared helpers for the repository checks: file discovery, Markdown parsing, and reporting. */

import { lstatSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { Heading, Nodes } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { gfm } from 'micromark-extension-gfm'

/** One rule violation, located in a file relative to the repository root. */
export interface Violation {
  file: string
  /** 1-based line; 0 when the violation concerns the whole file or its path. */
  line: number
  /** What is wrong and how to fix it. */
  message: string
}

/**
 * List Markdown files under `dir`, skipping `.git`, `node_modules`, and symlinks so that a file linked under two names is checked once.
 * @param dir - absolute directory to walk.
 * @returns absolute paths, sorted.
 */
export function listMarkdownFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir).sort()) {
    if (name === '.git' || name === 'node_modules') continue
    const path = join(dir, name)
    const stat = lstatSync(path)
    if (stat.isSymbolicLink()) continue
    if (stat.isDirectory()) out.push(...listMarkdownFiles(path))
    else if (name.endsWith('.md')) out.push(path)
  }
  return out
}

/** Parse GitHub-flavored Markdown. */
export function parseMarkdown(source: string): Nodes {
  return fromMarkdown(source, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] })
}

/**
 * Visit a Markdown tree depth-first; returning false skips a node's children.
 * @param node - current tree node.
 * @param visitor - callback invoked before each node's children.
 */
export function visit(node: Nodes, visitor: (node: Nodes) => boolean | void): void {
  if (visitor(node) === false) return
  if ('children' in node) for (const child of node.children) visit(child, visitor)
}

/**
 * Concatenate the text of a node, including inline code.
 * @param node - any Markdown node.
 * @returns the plain text a reader sees.
 */
export function textOf(node: Nodes): string {
  if (node.type === 'text' || node.type === 'inlineCode') return node.value
  if ('children' in node) return node.children.map(textOf).join('')
  return ''
}

/**
 * List the top-level headings of a document in order.
 * @param tree - parsed document root.
 * @returns each heading with its depth, text, and 1-based line.
 */
export function headingsOf(tree: Nodes): { depth: Heading['depth']; text: string; line: number }[] {
  if (tree.type !== 'root') return []
  return tree.children.flatMap(node =>
    node.type === 'heading' ? [{ depth: node.depth, text: textOf(node).trim(), line: node.position?.start.line ?? 0 }] : [],
  )
}

/** Identifiers of the form `<yyyy-mm-dd>-<lowercase-english-topic>` with a real calendar date. */
export function isDateTopic(id: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*$/.exec(id)
  if (!match) return false
  const [, y, m, d] = match.map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d!))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m! - 1 && date.getUTCDate() === d
}

/** File names of the form `<yyyy-mm-dd>-<lowercase-english-topic>.md`; see {@link isDateTopic}. */
export function isDateTopicName(name: string): boolean {
  return name.endsWith('.md') && isDateTopic(name.slice(0, -'.md'.length))
}

/**
 * Print the result of one check and set the exit code: 0 when clean, 1 otherwise.
 * @param name - the check's script name.
 * @param root - repository root, for relative paths in messages.
 * @param violations - what the check found.
 */
export function report(name: string, root: string, violations: Violation[]): void {
  if (violations.length === 0) {
    console.log(`${name}: ok`)
    return
  }
  console.error(`${name}: ${violations.length} 处问题`)
  for (const v of violations) {
    const where = v.line > 0 ? `${relative(root, v.file)}:${v.line}` : relative(root, v.file)
    console.error(`  ${where}  ${v.message}`)
  }
  process.exitCode = 1
}
