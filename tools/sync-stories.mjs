// tools/sync-stories.mjs —— 从内容仓同步 100 篇字源故事，并生成可被爬虫直读的静态页。
// 用法：node tools/sync-stories.mjs / --check / --selftest
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderFooter, renderHeader, renderTabBar } from '../vendor/diuci-core/render/static.mjs'
import { THEME_BOOTSTRAP } from '../vendor/diuci-core/runtime/theme.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const CONTENT_ROOT = process.env.CONTENT_ROOT || resolve(ROOT, '../chinese-oracle-bone-script')
const SRC = resolve(CONTENT_ROOT, 'data/stories.json')
const OUT_DATA = resolve(ROOT, 'app/src/data/stories.json')
const OUT_DIR = resolve(ROOT, 'app/public/stories')
const ORIGIN = 'https://jiagu.diuci.com'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const load = () => JSON.parse(readFileSync(SRC, 'utf8'))

// 字源故事为纯静态独立页，不经过 VitePress/站点 runtime，必须复用同一套核心交互：
// 桌面下拉互斥 + Esc/点外关闭、移动菜单、明暗主题切换与记忆（mountChrome）。
const CHROME_SCRIPT = `<script type="module">import { mountChrome } from '/stories/core/navigation.mjs';mountChrome();</script>`

function shell({ title, desc, canonical, body, jsonLd }) {
  const meta = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/stories/core/tokens.css">
<link rel="stylesheet" href="/stories/core/chrome.css">
<link rel="stylesheet" href="/stories/core/ui.css">
<link rel="stylesheet" href="/stories/stories.css">
<meta name="theme-color" content="#f4ede0" id="metaTheme">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="article"><meta property="og:url" content="${canonical}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<script>${THEME_BOOTSTRAP}</script>`
  return `<!doctype html><html lang="zh-CN"><head>${meta}</head><body>
<header class="jiagu-site-head">${renderHeader({ currentSite: 'jiagu' })}</header>
<main class="story-page dc-page-in">${body}</main>
${renderFooter()}
${renderTabBar({ currentSite: 'jiagu' })}
${CHROME_SCRIPT}</body></html>\n`
}

function indexPage(items) {
  const cards = items.map((s) => `<a class="story-card" href="/stories/${esc(s.charId)}/">
  <span class="sc-char">${esc(s.char)}</span>
  <span class="sc-body"><b>${esc(s.title)}</b><small>${esc(s.pinyin)} · ${esc(s.type)}</small><span>${esc(s.origin)}</span></span>
</a>`).join('\n')
  const body = `<section class="story-hero"><nav class="crumbs" aria-label="面包屑"><a href="/">画甲骨</a><span>/</span><span>字源故事</span></nav>
<p class="eyebrow">懂汉字 · 甲骨构形 · 字形演变 · 本义引申</p>
<h1>字源故事</h1><p class="lead">100 个字，从甲骨文的一笔一画讲起：它原来画的是什么，后来怎么变成今天的写法，又怎样走进成语和诗句。</p></section>
<section class="story-list"><h2>全部 ${items.length} 篇</h2><div class="story-grid">${cards}</div></section>
<p class="story-more">想动手写一写？去 <a href="https://handle.diuci.com/">汉兜</a> 猜字，去 <a href="https://zimi.diuci.com/book/lamp/">猜灯谜·灯谜</a> 看灯谜，或回 <a href="/">画甲骨</a> 画一个字。</p>`
  return shell({
    title: '字源故事 · 100 个汉字从甲骨文讲起 | 画甲骨 · 丢词夺理',
    desc: '100 篇字源故事：每字讲清甲骨构形、形体演变、本义、引申义、成语与诗句，并配甲骨字形图。',
    canonical: `${ORIGIN}/stories/`,
    body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: '字源故事', url: `${ORIGIN}/stories/`, inLanguage: 'zh-CN', isPartOf: { '@type': 'WebSite', name: '丢词夺理', url: 'https://diuci.com/' } },
  })
}

function detailPage(s, idx, items) {
  const prev = idx > 0 ? items[idx - 1] : null
  const next = idx + 1 < items.length ? items[idx + 1] : null
  const glyphUrl = encodeURI(`/glyphs/${s.glyph || s.type + '/' + s.charId + '.png'}`)
  const idioms = (s.idioms || []).map((x) => `<span class="pill">${esc(x)}</span>`).join('')
  const body = `<article class="story-article">
<nav class="crumbs" aria-label="面包屑"><a href="/">画甲骨</a><span>/</span><a href="/stories/">字源故事</a><span>/</span><span>${esc(s.title)}</span></nav>
<header class="story-head">
  <div class="story-glyph"><img src="${glyphUrl}" alt="「${esc(s.char)}」的甲骨文字形" width="160" height="160" loading="eager"></div>
  <div><p class="eyebrow">${esc(s.type)} · 字源故事</p><h1>${esc(s.title)}</h1><p class="py">拼音：${esc(s.pinyin)} · 今字：${esc(s.char)}</p><p class="story-lead">${esc(s.story)}</p></div>
</header>
<section><h2>甲骨构形</h2><p>${esc(s.oracle)}。</p></section>
<section><h2>字形演变</h2><p>${esc(s.evolution)}</p></section>
<section class="two-col"><div><h2>本义</h2><p>${esc(s.origin)}</p></div><div><h2>引申义</h2><p>${esc(s.extension)}</p></div></section>
<section><h2>相关成语</h2><p class="pills">${idioms || '—'}</p></section>
<section><h2>相关诗句</h2><blockquote class="poem-quote">${esc(s.poem)}</blockquote></section>
<nav class="story-pager" aria-label="前后篇">
  <a href="/stories/">← 全部字源故事</a>
  ${prev ? `<a href="/stories/${esc(prev.charId)}/">上一字：${esc(prev.char)}</a>` : '<span></span>'}
  ${next ? `<a href="/stories/${esc(next.charId)}/">下一字：${esc(next.char)}</a>` : ''}
</nav>
<section class="story-cross"><h2>接着玩</h2><ul>
  <li><a href="https://k12.diuci.com/zibian/">字词辨析</a>：分清形近字、多音字和易错字</li>
  <li><a href="https://zimi.diuci.com/">猜字谜</a>：300 字谜与 50 条灯谜</li>
  <li><a href="https://handle.diuci.com/">汉兜</a>：用字形部件猜出今天这个字</li>
  <li><a href="/">画甲骨</a>：亲手画一画「${esc(s.char)}」的甲骨形</li>
</ul></section>
<p class="story-license">内容许可：${esc(s.license)} · ${esc(s.source)}</p>
</article>`
  return shell({
    title: `${s.title} · ${s.char}字的甲骨形与本义 | 画甲骨 · 丢词夺理`,
    desc: `「${s.char}」（${s.pinyin}）的字源故事：${s.oracle}；本义${s.origin}`.slice(0, 120),
    canonical: `${ORIGIN}/stories/${s.charId}/`,
    body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: s.title, description: s.oracle, inLanguage: 'zh-CN', url: `${ORIGIN}/stories/${s.charId}/`, mainEntityOfPage: `${ORIGIN}/stories/${s.charId}/`, isPartOf: { '@type': 'CollectionPage', name: '字源故事', url: `${ORIGIN}/stories/` }, publisher: { '@type': 'Organization', name: '丢词夺理', url: 'https://diuci.com/' } },
  })
}

function build() {
  const data = load()
  const items = data.items || []
  if (items.length < 100) throw new Error('stories.json 少于 100 篇：' + items.length)
  const raw = readFileSync(SRC)
  const sha256 = createHash('sha256').update(raw).digest('hex')
  mkdirSync(OUT_DIR, { recursive: true })
  // 静态故事页直接复用 diuci-core 的样式与交互 runtime，保证导航/主题/菜单/页脚/底栏与八站一致。
  mkdirSync(join(OUT_DIR, 'core'), { recursive: true })
  for (const [rel, name] of [['styles/tokens.css', 'tokens.css'], ['styles/chrome.css', 'chrome.css'], ['styles/ui.css', 'ui.css'], ['runtime/navigation.mjs', 'navigation.mjs'], ['runtime/theme.mjs', 'theme.mjs']]) {
    copyFileSync(join(ROOT, 'vendor/diuci-core', rel), join(OUT_DIR, 'core', name))
  }
  for (const ent of [OUT_DIR]) {
    for (const name of ['index.html', ...items.map((s) => s.charId)]) {
      const p = join(ent, name)
      if (existsSync(p) && !name.endsWith('.html')) rmSync(p, { recursive: true, force: true })
    }
  }
  const pages = new Map()
  pages.set('index.html', indexPage(items))
  items.forEach((s, i) => pages.set(join(s.charId, 'index.html'), detailPage(s, i, items)))
  // 只清理已有故事子目录，保留 stories.css
  if (existsSync(OUT_DIR)) {
    for (const d of ['index.html']) { /* keep */ }
  }
  for (const [rel, html] of pages) {
    const fp = join(OUT_DIR, rel)
    mkdirSync(dirname(fp), { recursive: true })
    writeFileSync(fp, html, 'utf8')
  }
  mkdirSync(dirname(OUT_DATA), { recursive: true })
  writeFileSync(OUT_DATA, JSON.stringify({ count: items.length, sourceSha256: sha256, items }, null, 2) + '\n', 'utf8')
  console.log(`[ok] 已生成字源故事 ${items.length} 篇：/stories/ 列表 + ${items.length} 个详情页`)
}

function check() {
  const problems = []
  if (!existsSync(OUT_DATA)) { console.error('[!!] 缺 app/src/data/stories.json：先跑 node tools/sync-stories.mjs'); return 1 }
  const snap = JSON.parse(readFileSync(OUT_DATA, 'utf8'))
  const items = snap.items || []
  if (existsSync(SRC)) {
    const data = load()
    if (snap.count !== (data.items || []).length || JSON.stringify(snap.items) !== JSON.stringify(data.items || [])) problems.push('字源故事快照与内容仓不一致')
  }
  const idx = join(OUT_DIR, 'index.html')
  if (!existsSync(idx)) problems.push('缺 /stories/index.html')
  else {
    const html = readFileSync(idx, 'utf8')
    for (const [needle, label] of [[`${items.length} 篇`, '总数'], ['class="story-card"', '卡片'], ['dc-tabbar', '底部导航'], ['字源故事', '标题'], ['/stories/core/tokens.css', '核心样式 tokens'], ['/stories/core/chrome.css', '核心样式 chrome'], ['/stories/core/ui.css', '核心样式 ui'], ['/stories/core/navigation.mjs', '核心交互 navigation'], ["mountChrome()", '核心交互挂载']]) if (!html.includes(needle)) problems.push('列表页缺少 ' + label)
    const cards = (html.match(/class="story-card"/g) || []).length
    if (cards !== items.length) problems.push(`列表卡片 ${cards} 张（应为 ${items.length}）`)
  }
  for (const [rel, name] of [['styles/tokens.css', 'tokens.css'], ['styles/chrome.css', 'chrome.css'], ['styles/ui.css', 'ui.css'], ['runtime/navigation.mjs', 'navigation.mjs'], ['runtime/theme.mjs', 'theme.mjs']]) {
    const src = join(ROOT, 'vendor/diuci-core', rel)
    const dst = join(OUT_DIR, 'core', name)
    if (!existsSync(dst)) problems.push('缺 /stories/core/' + name)
    else if (existsSync(src) && readFileSync(src, 'utf8') !== readFileSync(dst, 'utf8')) problems.push('/stories/core/' + name + ' 与 diuci-core 不一致，请重跑 sync-stories')
  }
  let missing = 0, bad = 0
  for (const s of items) {
    const fp = join(OUT_DIR, s.charId, 'index.html')
    if (!existsSync(fp)) { missing++; continue }
    const html = readFileSync(fp, 'utf8')
    if (!html.includes(`rel="canonical" href="${ORIGIN}/stories/${s.charId}/"`) || !html.includes('<h1>') || !html.includes(s.story) || !html.includes('application/ld+json') || !html.includes('/stories/core/navigation.mjs') || !html.includes('mountChrome()')) bad++
  }
  if (missing) problems.push(missing + ' 个故事详情页缺失')
  if (bad) problems.push(bad + ' 个故事详情页 meta/正文不合格')
  for (const p of problems) console.error('[!!] ' + p)
  if (problems.length) return 1
  console.log(`[ok] 字源故事快照与静态页一致：${items.length} 篇`)
  return 0
}

function selftest() {
  const items = [{ id: 's1', char: '日', charId: 'ri', title: '日的故事', pinyin: 'rì', type: '自然现象', glyph: '自然现象/ri.png', oracle: '圆圈加一点', evolution: '变方', origin: '太阳', extension: '日子', idioms: ['日新月异'], poem: '白日依山尽', story: '先民画太阳', license: 'cc-by-4.0', source: '自产' }]
  const html = detailPage(items[0], 0, items)
  const miss = []
  for (const n of ['rel="canonical" href="https://jiagu.diuci.com/stories/ri/"', '<h1>日的故事</h1>', '先民画太阳', 'dc-tabbar', 'https://k12.diuci.com/zibian/', '/stories/core/chrome.css', '/stories/core/navigation.mjs', 'mountChrome()']) if (!html.includes(n)) miss.push(n)
  if (miss.length) { console.error('[!!] selftest 详情页缺少：' + miss.join('、')); return 1 }
  console.log('[ok] sync-stories --selftest 通过')
  return 0
}

if (process.argv.includes('--selftest')) process.exitCode = selftest()
else if (process.argv.includes('--check')) process.exitCode = check()
else build()