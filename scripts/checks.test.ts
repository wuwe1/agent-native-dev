import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, describe, test } from 'node:test'
import { isDateTopicName, type Violation } from './lib.ts'
import { verifyDecisions } from './verify-decisions.ts'
import { verifyMdLinks } from './verify-md-links.ts'
import { verifyMdWrap } from './verify-md-wrap.ts'
import { verifyRequirements } from './verify-requirements.ts'

const roots: string[] = []
after(() => roots.forEach(root => rmSync(root, { recursive: true, force: true })))

/** Create a throwaway repository containing exactly `files`. */
function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'agent-native-dev-'))
  roots.push(root)
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  return root
}

/** Violation messages, for readable assertion failures. */
const messages = (violations: Violation[]) => violations.map(v => v.message)

const REGISTRY = '# 需求来源\n\n## 登记表\n\n| 简称 | Drive 文件 ID |\n|---|---|\n| 2026-12-01-acme-interview | abc |\n'
const REQUIREMENT = '# 排序\n\n## 需求\n\n按截止日期排序。\n\n## 来源\n\n- 2026-12-01-acme-interview @ 03:12\n\n## 分析\n\n客户要先看到快到期的。\n'
const DECISION = '# 决定\n\n## 问题\n\n为什么。\n\n## 决定\n\n怎么做。\n\n## 考虑过的其他方案\n\n别的。\n'

describe('isDateTopicName', () => {
  test('accepts a real date and a lowercase hyphenated topic', () => assert.ok(isDateTopicName('2026-12-01-sort-by-due.md')))
  test('rejects an impossible date', () => assert.ok(!isDateTopicName('2026-02-30-sort.md')))
  test('rejects uppercase or underscores in the topic', () => {
    assert.ok(!isDateTopicName('2026-12-01-Sort.md'))
    assert.ok(!isDateTopicName('2026-12-01-sort_by_due.md'))
  })
})

describe('verify-md-links', () => {
  test('accepts existing targets, anchors, and URLs', () => {
    const root = repo({ 'a.md': '[b](docs/b.md#x) [web](https://example.com) [here](#top)\n', 'docs/b.md': '# b\n' })
    assert.deepEqual(messages(verifyMdLinks(root)), [])
  })
  test('rejects a missing target and reports its line', () => {
    const root = repo({ 'a.md': '# a\n\n[gone](docs/gone.md)\n' })
    const violations = verifyMdLinks(root)
    assert.equal(violations.length, 1)
    assert.equal(violations[0]!.line, 3)
  })
  test('ignores links inside code', () => {
    const root = repo({ 'a.md': '```markdown\n[gone](gone.md)\n```\n\n`[gone](gone.md)`\n' })
    assert.deepEqual(messages(verifyMdLinks(root)), [])
  })
})

describe('verify-md-wrap', () => {
  test('accepts one line per paragraph, lists, tables, and code', () => {
    const root = repo({ 'a.md': '# t\n\none line.\n\n- item\n- item\n\n| a |\n|---|\n| b |\n\n```\ncode\ncode\n```\n' })
    assert.deepEqual(messages(verifyMdWrap(root)), [])
  })
  test('rejects a paragraph split across lines', () => {
    const root = repo({ 'a.md': '# t\n\nfirst half\nsecond half\n' })
    assert.equal(verifyMdWrap(root)[0]?.line, 3)
  })
  test('rejects a list item split across lines', () => {
    const root = repo({ 'a.md': '- first half\n  second half\n' })
    assert.equal(verifyMdWrap(root).length, 1)
  })
})

describe('verify-requirements', () => {
  test('accepts a well-formed requirement', () => {
    const root = repo({ 'docs/requirements/sources.md': REGISTRY, 'docs/requirements/2026-12-01-sort-by-due.md': REQUIREMENT })
    assert.deepEqual(messages(verifyRequirements(root)), [])
  })
  test('rejects an unregistered alias', () => {
    const root = repo({ 'docs/requirements/sources.md': REGISTRY, 'docs/requirements/2026-12-01-sort.md': REQUIREMENT.replace('2026-12-01-acme-interview', '2026-12-03-acme-chat') })
    assert.match(messages(verifyRequirements(root)).join(), /2026-12-03-acme-chat 不在/)
  })
  test('rejects a requirement with no sources', () => {
    const root = repo({ 'docs/requirements/sources.md': REGISTRY, 'docs/requirements/2026-12-01-sort.md': REQUIREMENT.replace('- 2026-12-01-acme-interview @ 03:12', '待补。') })
    assert.match(messages(verifyRequirements(root)).join(), /至少列一条/)
  })
  test('rejects a source without a position', () => {
    const root = repo({ 'docs/requirements/sources.md': REGISTRY, 'docs/requirements/2026-12-01-sort.md': REQUIREMENT.replace(' @ 03:12', '') })
    assert.match(messages(verifyRequirements(root)).join(), /简称 @ 位置/)
  })
  test('rejects missing or reordered sections', () => {
    const root = repo({ 'docs/requirements/sources.md': REGISTRY, 'docs/requirements/2026-12-01-sort.md': REQUIREMENT.replace('## 分析', '## 理解') })
    assert.match(messages(verifyRequirements(root)).join(), /依次是 需求、来源、分析/)
  })
  test('rejects a file name without a date', () => {
    const root = repo({ 'docs/requirements/sources.md': REGISTRY, 'docs/requirements/sort.md': REQUIREMENT })
    assert.match(messages(verifyRequirements(root)).join(), /首次提出日期/)
  })
  test('rejects a duplicate alias in the sources table', () => {
    const root = repo({ 'docs/requirements/sources.md': `${REGISTRY}| 2026-12-01-acme-interview | def |\n` })
    assert.match(messages(verifyRequirements(root)).join(), /重复/)
  })
  test('rejects an alias that is not <date>-<topic>', () => {
    const root = repo({ 'docs/requirements/sources.md': `${REGISTRY}| 访谈-A-1201 | def |\n` })
    assert.match(messages(verifyRequirements(root)).join(), /格式不对/)
  })
  test('rejects a missing sources table', () => {
    const root = repo({ 'docs/requirements/2026-12-01-sort.md': REQUIREMENT })
    assert.match(messages(verifyRequirements(root)).join(), /缺少需求来源表/)
  })
})

describe('verify-decisions', () => {
  test('accepts records in each status folder', () => {
    const root = repo({
      'docs/decisions/README.md': '# 设计记录\n',
      'docs/decisions/implemented/2026-12-06-a.md': DECISION,
      'docs/decisions/proposed/2026-12-06-b.md': DECISION.replace('## 决定', '## 提议'),
      'docs/decisions/rejected/2026-12-06-c.md': DECISION.replace('## 决定', '## 提议'),
    })
    assert.deepEqual(messages(verifyDecisions(root)), [])
  })
  test('rejects a record outside a status folder', () => {
    const root = repo({ 'docs/decisions/2026-12-06-a.md': DECISION })
    assert.match(messages(verifyDecisions(root)).join(), /状态目录/)
  })
  test('rejects an unknown status folder', () => {
    const root = repo({ 'docs/decisions/accepted/2026-12-06-a.md': DECISION })
    assert.match(messages(verifyDecisions(root)).join(), /只能有状态目录/)
  })
  test('rejects a proposal heading in an implemented record', () => {
    const root = repo({ 'docs/decisions/implemented/2026-12-06-a.md': DECISION.replace('## 决定', '## 提议') })
    assert.match(messages(verifyDecisions(root)).join(), /必须有"决定"一节/)
  })
  test('rejects a record without alternatives', () => {
    const root = repo({ 'docs/decisions/implemented/2026-12-06-a.md': DECISION.replace('## 考虑过的其他方案\n\n别的。\n', '') })
    assert.match(messages(verifyDecisions(root)).join(), /缺少"考虑过的其他方案"/)
  })
})
