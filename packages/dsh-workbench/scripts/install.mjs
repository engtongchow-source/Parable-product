/**
 * 把本插件装进一个 DSH profile。
 *
 * 用法：
 *   node scripts/install.mjs                     # 默认装进桌面版 profile
 *   node scripts/install.mjs <profileDir>       # 指定目录
 *
 * 只做两件事：备份并修改 profile 的 package.json（加 link 依赖与 bundle 条目），
 * 然后打印接下来要执行的安装命令。不会自动运行 pnpm，也不会重启 DSH。
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE = '@parable/dsh-workbench'
const repoDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const arg = process.argv[2]
const profileDir = arg
  ? resolve(arg)
  : join(homedir(), '.dsh', 'profiles', 'desktop')

const pkgPath = join(profileDir, 'package.json')
if (!existsSync(pkgPath)) {
  console.error(`找不到 profile：${pkgPath}`)
  console.error('先启动一次 DSH，或把 profile 目录作为参数传进来。')
  process.exit(1)
}

const backupPath = `${pkgPath}.bak`
copyFileSync(pkgPath, backupPath)

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
pkg.dependencies = pkg.dependencies ?? {}
pkg.dependencies[PACKAGE] = `link:${repoDir.split('\\').join('/')}`
pkg.dsh = pkg.dsh ?? {}
pkg.dsh.profile = pkg.dsh.profile ?? {}
const bundles = Array.isArray(pkg.dsh.profile.bundles) ? pkg.dsh.profile.bundles : []
if (!bundles.includes(PACKAGE)) bundles.push(PACKAGE)
pkg.dsh.profile.bundles = bundles

writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8')

console.log(`已修改 ${pkgPath}`)
console.log(`备份：${backupPath}`)
console.log(`bundles：${bundles.join(', ')}`)
console.log('')
console.log('接下来：')
console.log(`  1. cd "${profileDir}"`)
console.log('  2. pnpm install --node-linker=hoisted')
console.log('  3. 完全退出并重新打开 DSH，左侧栏会出现 Parable 图标')
console.log('')
console.log(`（可选）把 Jobs 语料放到 ${join(homedir(), '.dsh', 'parable', 'jobs', '0.7.0')}`)
