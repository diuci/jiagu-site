// tools/sync-stories.mjs —— 从内容仓同步 100 篇字源故事，并生成可被爬虫直读的静态页。
// 用法：node tools/sync-stories.mjs / --check / --selftest
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderStandalonePage } from '../vendor/diuci-core/render/static.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const CONTENT_ROOT = process.env.CONTENT_ROOT || resolve(ROOT, '../chinese-oracle-bone-script')
const SRC = resolve(CONTENT_ROOT, 'data/stories.json')
const OUT_DATA = resolve(ROOT, 'app/src/data/stories.json')
const OUT_DIR = resolve(ROOT, 'app/public/stories')
const ORIGIN = 'https://jiagu.diuci.com'
const GUSHI_SRC = resolve(ROOT, '../chinese-language-k12/data/gushi.json')
const GUSHI_ORIGIN = 'https://ciju.diuci.com/gushi/'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const load = () => JSON.parse(readFileSync(SRC, 'utf8'))
const loadGushi = () => existsSync(GUSHI_SRC) ? JSON.parse(readFileSync(GUSHI_SRC, 'utf8')) : null

// 字源故事 → 积累馆故事馆的反向入口：同一汉字在成语/历史故事里出现时，给读字源的孩子一条延伸阅读路径。
function gushiRelated(s, gushi) {
  const refs = gushi?.indices?.jiaguIndex?.[s.charId] || []
  if (!refs.length) return ''
  const bySlug = new Map((gushi.stories || []).map(x => [x.slug, x]))
  const rows = refs.map(r => {
    const st = bySlug.get(r.slug)
    if (!st) return ''
    return `<li><a href="${GUSHI_ORIGIN}${esc(r.slug)}/"><b>${esc(st.title)}</b><span>${esc(st.hook)}</span><em>${esc(st.kind)} · 约 ${st.readingMinutes} 分钟</em></a></li>`
  }).filter(Boolean).join('')
  if (!rows) return ''
  return `<section class="story-gushi"><h2>与「${esc(s.char)}」有关的故事</h2><p class="story-gushi-lead">这个字出现在下面的成语故事里，点进去读全文、看原文出处和小问答。</p><ul class="story-gushi-list">${rows}</ul><p class="story-gushi-more"><a href="https://ciju.diuci.com/gushi/">故事馆 · 读故事，认成语 ›</a></p></section>`
}

// 字源故事为纯静态独立页，统一走 diuci-core 的 renderStandalonePage，
// 不再由站点脚本手拼 <head>/主题脚本/顶栏/页脚，避免与核心版本漂移。
const CHROME_SCRIPT = `<script type="module">import { mountChrome } from '/stories/core/navigation.mjs';import { bindLearning } from '/stories/core/progress.mjs';mountChrome();bindLearning(document,'jiagu');</script>`

function shell({ title, desc, canonical, body, jsonLd }) {
  return renderStandalonePage({
    title,
    description: desc,
    canonical,
    type: 'article',
    jsonLd,
    currentSite: 'jiagu',
    headerClass: 'jiagu-site-head',
    mainClass: 'story-page dc-page-in',
    mainHtml: body,
    stylesheets: ['/stories/core/tokens.css', '/stories/core/chrome.css', '/stories/core/ui.css', '/stories/stories.css'],
    scripts: [CHROME_SCRIPT]
  })
}

function indexPage(items) {
  const cards = items.map((s) => `<a class="story-card" href="/stories/${esc(s.charId)}/">
  <span class="sc-char">${esc(s.char)}</span>
  <span class="sc-body"><b>${esc(s.title)}</b><small>${esc(s.pinyin)} · ${esc(s.type)}</small><span>${esc(s.origin)}</span></span>
</a>`).join('\n')
  const body = `<section class="story-hero"><nav class="crumbs" aria-label="面包屑"><a href="/">画甲骨</a><span>/</span><span>字源故事</span></nav>
<span class="dc-kicker">画甲骨 · 字源故事</span>
<h1>字源故事</h1><p class="lead">${items.length} 个字，从甲骨文的一笔一画讲起：它原来画的是什么，后来怎么变成今天的写法，又怎样走进成语和诗句。</p></section>
<section class="story-list dc-prose"><h2>全部 ${items.length} 篇</h2><div class="story-grid">${cards}</div></section>
<p class="story-more">想动手写一写？去 <a href="https://handle.diuci.com/">汉兜</a> 猜字，去 <a href="https://zimi.diuci.com/book/lamp/">猜灯谜·灯谜</a> 看灯谜，或回 <a href="/">画甲骨</a> 画一个字。</p>`
  return shell({
    title: `字源故事 · ${items.length} 个汉字从甲骨文讲起 | 画甲骨 · 丢词夺理`,
    desc: `${items.length} 篇字源故事：每字讲清甲骨构形、形体演变、本义、引申义、成语与诗句，并配甲骨字形图。`,
    canonical: `${ORIGIN}/stories/`,
    body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: '字源故事', url: `${ORIGIN}/stories/`, inLanguage: 'zh-CN', isPartOf: { '@type': 'WebSite', name: '丢词夺理', url: 'https://diuci.com/' } },
  })
}

function detailPage(s, idx, items, gushi = null) {
  const prev = idx > 0 ? items[idx - 1] : null
  const next = idx + 1 < items.length ? items[idx + 1] : null
  const glyphUrl = encodeURI(`/glyphs/${s.glyph || s.type + '/' + s.charId + '.png'}`)
  const idioms = (s.idioms || []).map((x) => `<span class="pill">${esc(x)}</span>`).join('')
  const related = gushiRelated(s, gushi)
  const body = `<article class="story-article dc-prose">
<nav class="crumbs" aria-label="面包屑"><a href="/">画甲骨</a><span>/</span><a href="/stories/">字源故事</a><span>/</span><span>${esc(s.title)}</span></nav>
<header class="story-head">
  <div class="story-glyph"><img src="${glyphUrl}" alt="「${esc(s.char)}」的甲骨文字形" width="160" height="160" loading="eager"></div>
  <div><span class="dc-kicker">${esc(s.type)} · 字源故事</span><h1>${esc(s.title)}</h1><p class="py">拼音：${esc(s.pinyin)} · 今字：${esc(s.char)}</p><p class="story-lead">${esc(s.story)}</p><div class="dc-toolbar"><button class="dc-button dc-fav-btn" type="button" data-dc-fav="${esc(JSON.stringify({ type: 'story', id: s.charId, title: s.title, url: `/stories/${s.charId}/`, sub: '字源故事' }))}" data-dc-fav-text aria-pressed="false">收藏</button><button class="dc-button dc-fav-btn" type="button" data-dc-review="${esc(JSON.stringify({ type: 'story', id: s.charId, title: s.title, url: `/stories/${s.charId}/`, sub: '字源故事' }))}" data-dc-review-text aria-pressed="false">要复习</button><span class="dc-sr-only" data-dc-learning="${esc(JSON.stringify({ type: 'story', id: s.charId, title: s.title, url: `/stories/${s.charId}/`, sub: '字源故事' }))}"></span><span class="dc-badge">字源故事</span></div></div>
</header>
<section><h2>甲骨构形</h2><p>${esc(s.oracle)}。</p></section>
<section><h2>字形演变</h2><p>${esc(s.evolution)}</p></section>
<section class="two-col"><div><h2>本义</h2><p>${esc(s.origin)}</p></div><div><h2>引申义</h2><p>${esc(s.extension)}</p></div></section>
<section><h2>相关成语</h2><p class="pills">${idioms || '—'}</p></section>
<section><h2>相关诗句</h2><blockquote class="dc-quote">${esc(s.poem)}</blockquote></section>
<nav class="story-pager" aria-label="前后篇">
  <a href="/stories/">← 全部字源故事</a>
  ${prev ? `<a href="/stories/${esc(prev.charId)}/">上一字：${esc(prev.char)}</a>` : '<span></span>'}
  ${next ? `<a href="/stories/${esc(next.charId)}/">下一字：${esc(next.char)}</a>` : ''}
</nav>
${related}
<section class="story-cross"><h2>接着玩</h2><ul>
  <li><a href="https://k12.diuci.com/zibian/">字词辨析</a>：分清形近字、多音字和易错字</li>
  <li><a href="https://zimi.diuci.com/">猜字谜</a>：字谜与灯谜，边猜边认字</li>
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
  for (const [rel, name] of [['styles/tokens.css', 'tokens.css'], ['styles/chrome.css', 'chrome.css'], ['styles/ui.css', 'ui.css'], ['runtime/navigation.mjs', 'navigation.mjs'], ['runtime/theme.mjs', 'theme.mjs'], ['runtime/progress.mjs', 'progress.mjs']]) {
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
  const gushi = loadGushi()
  items.forEach((s, i) => pages.set(join(s.charId, 'index.html'), detailPage(s, i, items, gushi)))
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
  for (const [rel, name] of [['styles/tokens.css', 'tokens.css'], ['styles/chrome.css', 'chrome.css'], ['styles/ui.css', 'ui.css'], ['runtime/navigation.mjs', 'navigation.mjs'], ['runtime/theme.mjs', 'theme.mjs'], ['runtime/progress.mjs', 'progress.mjs']]) {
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
  const gushi = loadGushi()
  if (gushi) {
    let gCount = 0, gMiss = 0
    for (const [charId, refs] of Object.entries(gushi.indices?.jiaguIndex || {})) {
      for (const r of refs || []) {
        gCount++
        const fp = join(OUT_DIR, charId, 'index.html')
        if (!existsSync(fp) || !readFileSync(fp, 'utf8').includes(`/gushi/${r.slug}/`)) gMiss++
      }
    }
    if (gMiss) problems.push(`${gMiss}/${gCount} 条故事馆联动链接未写进字源故事页`)
  }
  for (const p of problems) console.error('[!!] ' + p)
  if (problems.length) return 1
  console.log(`[ok] 字源故事快照与静态页一致：${items.length} 篇`)
  return 0
}

function selftest() {
  const items = [{ id: 's1', char: '日', charId: 'ri', title: '日的故事', pinyin: 'rì', type: '自然现象', glyph: '自然现象/ri.png', oracle: '圆圈加一点', evolution: '变方', origin: '太阳', extension: '日子', idioms: ['日新月异'], poem: '白日依山尽', story: '先民画太阳', license: 'cc-by-4.0', source: '自产' }]
  const gushi = { indices: { jiaguIndex: { ri: [{ slug: 'kua-fu-zhu-ri', title: '夸父逐日' }] } }, stories: [{ slug: 'kua-fu-zhu-ri', title: '夸父逐日', hook: '一个追太阳的人。', kind: '神话传说', readingMinutes: 3 }] }
  const html = detailPage(items[0], 0, items, gushi)
  const miss = []
  for (const n of ['rel="canonical" href="https://jiagu.diuci.com/stories/ri/"', '<h1>日的故事</h1>', '先民画太阳', 'dc-tabbar', 'https://k12.diuci.com/zibian/', '/stories/core/chrome.css', '/stories/core/navigation.mjs', 'mountChrome()', 'https://ciju.diuci.com/gushi/kua-fu-zhu-ri/', '与「日」有关的故事']) if (!html.includes(n)) miss.push(n)
  if (miss.length) { console.error('[!!] selftest 详情页缺少：' + miss.join('、')); return 1 }
  console.log('[ok] sync-stories --selftest 通过')
  return 0
}

if (process.argv.includes('--selftest')) process.exitCode = selftest()
else if (process.argv.includes('--check')) process.exitCode = check()
else build()