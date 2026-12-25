import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = path.join(ROOT, 'app', 'dist')
const GENERATED = ['.nojekyll', 'CNAME', 'favicon.svg', 'index.html', '404.html', 'robots.txt', 'sitemap.xml', 'assets', 'glyphs']
const check = process.argv.includes('--check')

function walk(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

function snapshot() {
  const files = walk(SOURCE).map(file => path.relative(SOURCE, file).split(path.sep).join('/')).sort()
  return Object.fromEntries(files.map(rel => [rel, crypto.createHash('sha256').update(fs.readFileSync(path.join(SOURCE, rel))).digest('hex')]))
}

function targetProblems(expected) {
  const problems = []
  for (const rel of Object.keys(expected)) {
    const file = path.join(ROOT, rel)
    if (!fs.existsSync(file)) problems.push(`缺少发布根文件 ${rel}`)
    else if (crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== expected[rel]) problems.push(`发布根文件过期 ${rel}`)
  }
  const allowed = new Set(Object.keys(expected))
  for (const name of GENERATED) {
    const target = path.join(ROOT, name)
    if (!fs.existsSync(target)) continue
    const files = fs.statSync(target).isDirectory() ? walk(target) : [target]
    for (const file of files) {
      const rel = path.relative(ROOT, file).split(path.sep).join('/')
      if (!allowed.has(rel)) problems.push(`发布根存在陈旧文件 ${rel}`)
    }
  }
  return problems
}

if (check) {
  const problems = targetProblems(snapshot())
  if (problems.length) throw new Error(problems.join('\n'))
  console.log('[pages] 发布根与 app/dist 一致')
} else {
  if (!fs.existsSync(path.join(SOURCE, 'index.html'))) throw new Error('缺少 app/dist/index.html，请先构建')
  for (const name of GENERATED) fs.rmSync(path.join(ROOT, name), { recursive: true, force: true })
  fs.cpSync(SOURCE, ROOT, { recursive: true })
  console.log('[pages] app/dist 已同步到发布根')
}
