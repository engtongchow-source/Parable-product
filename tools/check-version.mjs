#!/usr/bin/env node
// 校验插件版本两处一致（package.json / lib/index.js 的 VERSION），且 CHANGELOG 有对应条目。
// 用法：node tools/check-version.mjs
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkgPath = join(root, 'packages/dsh-workbench/package.json')
const indexPath = join(root, 'packages/dsh-workbench/lib/index.js')
const changelogPath = join(root, 'packages/dsh-workbench/CHANGELOG.md')

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
const index = readFileSync(indexPath, 'utf8')
const changelog = readFileSync(changelogPath, 'utf8')

const found = /export const VERSION = '([^']+)'/.exec(index)
if (!found) {
  console.error('✗ lib/index.js 里找不到 export const VERSION')
  process.exit(1)
}

const version = found[1]
const problems = []
if (version !== pkg.version) {
  problems.push('package.json=' + pkg.version + '，lib/index.js VERSION=' + version)
}
if (!changelog.includes('## ' + version)) {
  problems.push('CHANGELOG.md 缺少「## ' + version + '」条目')
}

if (problems.length) {
  for (const line of problems) console.error('✗ ' + line)
  process.exit(1)
}

console.log('✓ 版本一致：' + version)
