#!/usr/bin/env node
// tools/gen-extras.mjs —— 生成「六书字族」「A4 描红字帖」「字源小测」三个静态专题页。
// 数据只取本站已冻结的字库快照（app/src/data/corpus.json）与字源故事快照（app/src/data/stories.json），
// 不改动内容真源，也不引入任何外部图片、字体或脚本。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderStandalonePage } from '../vendor/diuci-core/render/static.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const ORIGIN = 'https://jiagu.diuci.com'
const OUT = resolve(ROOT, 'app/public')

const corpus = JSON.parse(readFileSync(resolve(ROOT, 'app/src/data/corpus.json'), 'utf8'))
const chars = corpus.chars || []
const byChar = new Map(chars.map((c) => [c.char, c]))
const stories = JSON.parse(readFileSync(resolve(ROOT, 'app/src/data/stories.json'), 'utf8'))
const storyIds = new Set((stories.items || []).map((s) => s.charId))

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const glyphUrl = (c) => encodeURI('/glyphs/' + c.glyph)

// 50 组主题字族：按字义与造字理据聚类，允许同一字在不同视角下复现。
const FAMILIES = [
  ['天象', '仰观', '日月星辰、云雨雷电，先民把抬头看见的天空写成最直观的象形字。', '日 月 星 云 雨 雷 天'],
  ['山川', '俯察', '山有峰、川有流、丘有高起、石有崖下，这些都是先民脚下的地理。', '山 川 水 丘 土 石'],
  ['田耕', '农事', '田是方格田亩，井是井田水井，禾米是收成，刈是割禾，土是根本。', '田 井 禾 米 刈 土'],
  ['火光', '光明', '火苗向上、光从人顶、明是日月同辉，白黑丹则记录了先民辨色的眼光。', '火 光 明 白 黑 丹'],
  ['方位', '空间', '上下以横画为基准，中像旗杆立于中央，左右南北西各守一方。', '上 下 中 左 北 南 西'],
  ['数目', '记数', '一二三用横画记数，五丩相结，六七八九十各有旧形，百千万表示更大的量。', '一 二 三 五 六 七 八 九 十 百 千 万'],
  ['干支', '历日', '甲乙丙丁与丑亥等字，后来成为天干地支，用来纪日、纪年。', '甲 乙 丙 丁 丑 亥'],
  ['草木', '植物', '木像树形，竹像两竿，禾像垂穗，米像谷粒，四个字撑起先民的植物世界。', '木 竹 禾 米'],
  ['鸟兽', '动物', '鸟有喙、牛有角、马有鬃、犬有尾、豕有腹、兔有耳、兕有独角、鱼有鳞。', '鸟 牛 羊 马 犬 豕 兔 兕 鱼'],
  ['人体', '自身', '人侧立、身有孕、首有发、目有瞳、耳有廓、口有唇、舌在口、鼻自指、心有形、肉有纹、手有指、足有趾。', '人 身 首 目 耳 口 舌 鼻 心 肉 手 足'],
  ['亲族', '人伦', '父母兄子、女性伯长，甲骨文用最简的人形记下了上古家庭关系。', '人 女 子 母 父 兄 兒 伯'],
  ['言行', '表达', '言从口出，舌在口中，名从口夕，文像人胸前文身，都是人与人的表达。', '言 口 舌 名 文'],
  ['行走', '道路', '走像摆臂迈步，步是前后两脚，止是脚趾，行是十字路口，从是两人相随，出入离去各有所向。', '走 步 止 行 从 出 入 去'],
  ['手作', '劳作', '手张五指，作像人缝衣领，企是踮脚，任是肩负，休是人倚树，伐是戈加人，俘是手捉人。', '手 作 企 任 休 伐 俘'],
  ['力量', '担当', '力像农具，克像能肩负，企是盼望，任是承担，力量从劳作中来。', '力 克 企 任'],
  ['王权', '邦国', '王像斧钺，令是发号，侯像箭靶，伯是长子，公是公共，元是元首。', '王 令 侯 伯 公 元'],
  ['祭祀', '礼敬', '示是祭台，祭是手持肉献于神前，卜是龟甲兆纹，且是神主，典是双手捧册。', '示 祭 卜 且 典 冊'],
  ['礼玉', '玉帛', '玉是绳串美玉，璧圆孔、琮方孔、珏双玉，册典则是礼制的记录。', '玉 璧 琮 珏 冊 典'],
  ['兵戈', '武备', '兵是双手持斤，戈是横刃长柄，刀有柄、刃有锋，斧斤并用，盾弓甲冑各司攻守。', '兵 戈 刀 刃 斧 盾 弓 甲 冑'],
  ['征伐', '战事', '伐以戈加人，俘以手捉人，兵戈甲冑则是征伐所需的兵员与装备。', '伐 俘 兵 戈 甲 冑'],
  ['车舟', '行旅', '车有两轮一轴，舟有船舷横梁，乘是人登木，行是四通路口。', '车 舟 乘 行'],
  ['器皿', '用器', '鼎有三足两耳，皿是浅盘，网是结绳，具是双手捧鼎，册是编简。', '鼎 皿 网 具 冊'],
  ['衣甲', '穿戴', '衣有领襟，履有鞋形，甲像甲片，冑是头盔，先民把穿戴画进字里。', '衣 履 甲 冑'],
  ['饮食', '五味', '禾是谷穗、米是谷粒、鼎是炊器、皿是盛器、㱃像人俯身饮酒。', '禾 米 鼎 皿 㱃'],
  ['建筑', '居邑', '京是台基上的高楼，亳是城邑，丘是高地，井是井田与水井。', '京 亳 丘 井'],
  ['时间', '光阴', '今是话到口边，之是迈步前行，乍是起始，乃是拖曳，未是树梢，且是神主借作时间。', '今 之 乍 乃 且 未'],
  ['变化', '往来', '作出入去来，五个字都像脚步与动作，记录位置和状态的变化。', '作 出 入 去 来'],
  ['大小', '度量', '大是张臂的人，小是散落的细点，多是两块肉相叠，大小多少由此立。', '大 小 多'],
  ['否定', '是非', '不只是花萼，非是两翅相背，未是树梢未尽，勿是刀旁血滴，莫是日落草中。', '不 非 未 勿 莫'],
  ['人旁', '亻部', '保、伯、何、休、作、使、俘、任、企等字都带人旁，字义多与人的身份、动作相关。', '保 伯 何 休 作 使 俘 任 企 伇 侚 侜 係 伓 倗 倿 偁 備'],
  ['刀割', '刂部', '刀、刃、利、刈、刖、刓、刞、刵、刜，多以刀为义符，记录切割、刑罚与农事。', '刀 刃 利 刈 刖 刓 刞 刵 刜'],
  ['口言', '口部', '口、名、言、舌，四个字都与嘴和说话有关，是汉语表达的核心字。', '口 名 言 舌'],
  ['头面', '面容', '目是眼睛、耳是耳朵、鼻是鼻子、首是头颅，五官在甲骨文里各有其形。', '目 耳 鼻 首'],
  ['止足', '脚步', '止是脚趾、步是两脚、走是迈步、出是脚出洞口、行是十字路。', '止 步 走 出 行'],
  ['日月', '天体', '日圆有光、月弯有缺、星点成群、明是日月同辉、光是人顶火炬。', '日 月 星 明 光'],
  ['云雨', '天气', '云气卷曲、雨点自天而降、雷有闪与鼓、天是人顶之上，都是天气。', '云 雨 雷 天'],
  ['水土', '大地', '水有分流、川有三股、山有三峰、丘有高台、土有土堆、田有阡陌。', '水 川 山 丘 土 田'],
  ['禾米', '稼穑', '禾是垂穗、米是白粒、田是耕地、刈是割禾，讲的是从种到收。', '禾 米 田 刈 土'],
  ['禽畜', '六畜', '牛角上弯、羊角下卷、马有长鬃、犬尾上卷、豕腹圆滚、兕有独角。', '牛 羊 马 犬 豕 兕'],
  ['鱼鸟', '鳞羽', '鱼有鳞尾、鸟有喙爪、兔有长耳，都是先民猎物与观察的对象。', '鱼 鸟 兔 马 犬'],
  ['心身', '身心', '心是心脏、身是身躯、首是头颅、目是眼睛，身体是最近的造字素材。', '心 身 首 目 肉'],
  ['父母子', '家人', '父手持杖、母有两乳、子裹襁褓、女跪坐交手、兄在人上、兒是幼儿。', '父 母 子 女 兄 兒'],
  ['公侯', '爵位', '王、公、侯、伯、元、令，记录商周王权、封爵与号令。', '王 公 侯 伯 元 令'],
  ['典册', '文籍', '冊是编绳竹简，典是双手捧册，文是人胸花纹，言出于口，名从口夕。', '冊 典 文 言 名'],
  ['璧琮', '玉礼', '玉、璧、琮、珏都是玉器：璧圆、琮方、珏成对，玉则是温润美石。', '玉 璧 琮 珏'],
  ['鼎皿', '炊盛', '鼎有三足两耳用于炊煮，皿是浅盘，具是双手捧鼎，网用于渔猎。', '鼎 皿 具 网'],
  ['金鼓', '军旅', '戈是长柄横刃，兵是双手持斤，甲是甲片，冑是头盔，斧与盾是攻防之器。', '戈 兵 甲 冑 斧 盾'],
  ['舟车', '交通', '舟像独木船，车有两轮，乘是登木，行是道路，都是出行工具。', '舟 车 乘 行'],
  ['东西南北', '四方', '东未见于本库，西像鸟巢，南像乐器，北像二人相背，加上中与左右，构成方位认识。', '西 南 北 中 左 上 下'],
  ['吉凶', '占问', '卜是灼甲裂兆，示是祭台，祭是献肉，且是神主，兌、兇、亡则记吉凶祸福。', '卜 示 祭 且 兌 兇 亡']
]

function resolveFamily([name, tag, desc, charStr]) {
  const list = charStr.split(/\s+/).map((ch) => {
    const c = byChar.get(ch)
    if (!c) throw new Error(`字族「${name}」引用了字库中不存在的字：${ch}`)
    return c
  })
  return { name, tag, desc, chars: list }
}
const families = FAMILIES.map(resolveFamily)

const page = ({ title, description, canonical, heading, body, jsonLd, script = '' }) => renderStandalonePage({
  title,
  description,
  canonical,
  type: 'website',
  jsonLd,
  currentSite: 'jiagu',
  mainClass: 'story-page extras-page dc-page-in',
  mainHtml: body,
  stylesheets: ['/stories/core/tokens.css', '/stories/core/chrome.css', '/stories/core/ui.css', '/stories/stories.css', '/extras/extras.css'],
  scripts: [
    `<script type="module">import { mountChrome } from '/stories/core/navigation.mjs';import { bindLearning } from '/stories/core/progress.mjs';mountChrome();bindLearning(document,'jiagu');</script>`,
    ...(script ? [script] : [])
  ]
})

function charChip(c, withGlyph = true) {
  const href = storyIds.has(c.id) ? `/stories/${c.id}/` : `/`
  return `<a class="fam-char" href="${href}" title="「${esc(c.char)}」${storyIds.has(c.id) ? '· 读字源故事' : '· 回画甲骨'}">
    ${withGlyph ? `<img src="${glyphUrl(c)}" alt="「${esc(c.char)}」甲骨字形" width="72" height="72" loading="lazy">` : ''}
    <b>${esc(c.char)}</b><small>${esc(c.type)}</small>
  </a>`
}

// ---------- 1. 六书字族 ----------
function buildFamilies() {
  const covered = new Set(families.flatMap((f) => f.chars.map((c) => c.id)))
  const cards = families.map((f, i) => `<article class="fam-card" id="fam-${i + 1}">
    <header><span class="fam-no">${String(i + 1).padStart(2, '0')}</span><h2>${esc(f.name)}字族</h2><span class="pill">${esc(f.tag)}</span></header>
    <p>${esc(f.desc)}</p>
    <div class="fam-grid">${f.chars.map((c) => charChip(c)).join('')}</div>
  </article>`).join('\n')
  const body = `<nav class="crumbs" aria-label="面包屑"><a href="/">画甲骨</a><span>/</span><span>六书字族</span></nav>
<section class="story-hero">
  <p class="dc-kicker">六书 · 部首 · 字族</p>
  <h1>六书字族</h1>
  <p class="lead">把 ${chars.length} 个甲骨字按「天象、山川、人体、器物、兵戈、礼玉」等 50 个字族重新串起来：同一族里，往往能看到同一个偏旁、同一种造字思路，或同一段先民生活。本页覆盖 ${covered.size} 个不同字，点每个字可读字源故事。</p>
  <div class="dc-toolbar"><a class="dc-button" href="/zitie/">去描红字帖</a><a class="dc-button" href="/quiz/">做 100 题字源小测</a></div>
</section>
<section class="fam-index" aria-label="字族目录"><h2>50 个字族一览</h2><ol>${families.map((f, i) => `<li><a href="#fam-${i + 1}">${esc(f.name)}</a></li>`).join('')}</ol></section>
<section class="fam-list">${cards}</section>
<p class="story-license">字族说明为本站据甲骨字形与通行字源知识整理（CC BY 4.0）；字形图来自内容仓「画甲骨」字库，逐字许可见各字条。</p>`
  return page({
    title: `六书字族 · 50 组甲骨字族图谱 | 画甲骨 · 丢词夺理`,
    description: `按天象、山川、人体、器物等主题整理 50 组甲骨字族，串起 ${chars.length} 个甲骨字，附字形图与字源故事入口。`,
    canonical: `${ORIGIN}/families/`,
    heading: '六书字族',
    body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: '六书字族', description: '50 组甲骨文字族', inLanguage: 'zh-CN', url: `${ORIGIN}/families/` }
  })
}

// ---------- 2. 描红字帖 100 页 ----------
function buildZitie() {
  const ordered = []
  const seen = new Set()
  for (const f of families) for (const c of f.chars) if (!seen.has(c.id)) { seen.add(c.id); ordered.push(c) }
  for (const c of chars) if (!seen.has(c.id)) { seen.add(c.id); ordered.push(c) }
  const lessons = []
  const themes = ['天象与山川', '草木与鸟兽', '身体与亲族', '言行与行走', '手作与力量', '王权与祭祀', '礼玉与兵戈', '器用与衣食', '居邑与时间', '文字与方位']
  let cursor = 0
  for (let i = 0; i < 100; i++) {
    const picked = []
    for (let k = 0; k < 6; k++) {
      const c = ordered[cursor % ordered.length]
      cursor++
      if (!picked.some((p) => p.id === c.id)) picked.push(c)
      else { k--; if (cursor > ordered.length * 2) break }
    }
    lessons.push({ no: i + 1, theme: themes[i % themes.length], chars: picked })
  }
  const sheets = lessons.map((l, i) => {
    const cells = l.chars.map((c) => `<div class="zt-cell">
      <div class="zt-model"><img src="${glyphUrl(c)}" alt="「${esc(c.char)}」甲骨字形" width="120" height="120" loading="lazy"></div>
      <div class="zt-write" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
      <div class="zt-char">${esc(c.char)}<small>${esc(c.type)}</small></div>
    </div>`).join('')
    return `<section class="zt-sheet" id="sheet-${l.no}" data-sheet="${l.no}">
      <header class="zt-head"><span>画甲骨 · 描红字帖</span><b>第 ${l.no} / 100 页</b><span>${esc(l.theme)}</span></header>
      <h2 class="zt-title">第 ${l.no} 页 · ${esc(l.theme)}</h2>
      <div class="zt-grid">${cells}</div>
      <footer class="zt-foot"><span>姓名：____________</span><span>日期：____________</span><span>先把甲骨形描一遍，再在旁边田字格里写今字。</span></footer>
    </section>`
  }).join('\n')
  const script = `<script>
(function(){
  var cur=1,total=100,input=document.getElementById('zt-page'),counter=document.getElementById('zt-counter'),sheets=[].slice.call(document.querySelectorAll('.zt-sheet'));
  function show(n){ n=Math.max(1,Math.min(total,parseInt(n,10)||1)); cur=n; sheets.forEach(function(s){ s.classList.toggle('active', parseInt(s.dataset.sheet,10)===cur); }); input.value=cur; counter.textContent='第 '+cur+' / '+total+' 页'; try{ history.replaceState(null,'','?page='+cur); }catch(e){} }
  document.getElementById('zt-prev').addEventListener('click',function(){ show(cur-1); });
  document.getElementById('zt-next').addEventListener('click',function(){ show(cur+1); });
  document.getElementById('zt-go').addEventListener('click',function(){ show(input.value); });
  input.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); show(input.value); } });
  document.getElementById('zt-print').addEventListener('click',function(){ window.print(); });
  var initial=parseInt((new URLSearchParams(location.search).get('page')||'1'),10);
  show(initial);
})();
</script>`
  const body = `<nav class="crumbs" aria-label="面包屑"><a href="/">画甲骨</a><span>/</span><span>描红字帖</span></nav>
<section class="story-hero no-print">
  <p class="dc-kicker">可打印 · A4 · 100 页</p>
  <h1>甲骨描红字帖</h1>
  <p class="lead">100 页 A4 字帖，每页 6 个字：左边是甲骨字形供描摹，右边是田字格练写今字。直接点「打印本页」交给浏览器打印，不下载 PDF、不装插件。</p>
  <div class="zt-controls no-print">
    <button type="button" class="dc-button" id="zt-prev">上一页</button>
    <input id="zt-page" type="number" min="1" max="100" value="1" aria-label="页码">
    <span id="zt-counter">第 1 / 100 页</span>
    <button type="button" class="dc-button" id="zt-next">下一页</button>
    <button type="button" class="dc-button" id="zt-go">跳转</button>
    <button type="button" class="dc-button" id="zt-print">打印本页</button>
  </div>
  <p class="dim">也可以直接在网址后加 <code>?page=12</code> 打开指定页；全部 100 页共编排 ${lessons.reduce((a, l) => a + l.chars.length, 0)} 个字位。</p>
</section>
<div class="zt-stack">${sheets}</div>
<p class="story-license no-print">字形图来自「画甲骨」字库，逐字许可见各字条；字帖版式为本站自产（CC BY 4.0）。</p>`
  return page({
    title: `甲骨描红字帖 · 100 页 A4 可打印 | 画甲骨 · 丢词夺理`,
    description: '100 页 A4 甲骨描红字帖，每页 6 字，含甲骨字形、田字格与今字，浏览器直接打印。',
    canonical: `${ORIGIN}/zitie/`,
    heading: '甲骨描红字帖 100 页',
    body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: '甲骨描红字帖', description: '100 页可打印描红字帖', inLanguage: 'zh-CN', url: `${ORIGIN}/zitie/` },
    script
  })
}

// ---------- 3. 字源小测 100 题 ----------
function buildQuiz() {
  // 固定种子，保证每次生成题目一致，CI 可复现。
  let seed = 20261217
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
  const glyphGroups = new Map()
  for (const c of chars) {
    const fp = c.glyphFingerprint || c.id
    if (!glyphGroups.has(fp)) glyphGroups.set(fp, [])
    glyphGroups.get(fp).push(c)
  }
  const pool = shuffle(chars.filter((c) => !/^[a-z]+\d+$/.test(c.id) || c.char.length === 1))
  const targets = shuffle(chars).slice(0, 100)
  const questions = targets.map((c, i) => {
    const mode = i % 5 < 3 ? 'glyph2char' : 'char2glyph'
    const fp = c.glyphFingerprint || c.id
    const sameShape = new Set((glyphGroups.get(fp) || []).map((x) => x.id))
    const distractors = []
    for (const d of shuffle(chars)) {
      if (d.id === c.id || sameShape.has(d.id) || distractors.some((x) => x.char === d.char)) continue
      // 优先同字类干扰项，让题目靠字形而不是靠类别排除
      if (distractors.length < 3 && (d.type === c.type || rnd() > 0.35)) distractors.push(d)
      if (distractors.length === 3) break
    }
    if (distractors.length < 3) for (const d of pool) { if (d.id !== c.id && d.char !== c.char && !distractors.some((x) => x.char === d.char)) distractors.push(d); if (distractors.length === 3) break }
    const opts = shuffle([c, ...distractors])
    return {
      n: i + 1,
      mode,
      answer: c.id,
      answerChar: c.char,
      options: opts.map((o) => ({ id: o.id, char: o.char, glyph: encodeURI('/glyphs/' + o.glyph) })),
      answerIndex: opts.findIndex((o) => o.id === c.id),
      type: c.type
    }
  })
  const data = JSON.stringify(questions).replace(/</g, '\\u003c')
  const script = `<script id="quiz-data" type="application/json">${data}</script>
<script>
(function(){
  var QS=JSON.parse(document.getElementById('quiz-data').textContent);
  var order=QS.slice(), idx=0, score=0, answered=false, done=0;
  var elQ=document.getElementById('q-card'), elProg=document.getElementById('q-progress'), elScore=document.getElementById('q-score'), elNext=document.getElementById('q-next'), elRestart=document.getElementById('q-restart');
  function shuffled(a){ a=a.slice(); for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;} return a; }
  function start(){ order=shuffled(QS); idx=0; score=0; done=0; elScore.textContent='0'; render(); }
  function render(){
    answered=false;
    if(idx>=order.length){
      elQ.innerHTML='<div class="q-done"><h2>这一轮完成</h2><p>答对 <b>'+score+'</b> / '+order.length+' 题。</p><button type="button" class="dc-button" id="q-again">再来一轮</button></div>';
      elProg.textContent='共 '+order.length+' 题';
      document.getElementById('q-again').addEventListener('click',start);
      elNext.hidden=true; return;
    }
    var q=order[idx];
    elProg.textContent='第 '+(idx+1)+' / '+order.length+' 题';
    var prompt = q.mode==='glyph2char'
      ? '<p class="q-kicker">看甲骨形 · 选今字</p><div class="q-media"><img src="'+q.options[q.answerIndex].glyph+'" alt="甲骨文字形" width="160" height="160"></div>'
      : '<p class="q-kicker">看今字 · 选甲骨形</p><div class="q-media q-char-big">'+q.answerChar+'</div>';
    var opts = q.options.map(function(o,i){
      var inner = q.mode==='glyph2char' ? '<b>'+o.char+'</b>' : '<img src="'+o.glyph+'" alt="候选甲骨字形" width="84" height="84"><b class="sr-only">'+o.char+'</b>';
      return '<button type="button" class="q-opt" data-i="'+i+'"><span class="q-no">'+(i+1)+'</span>'+inner+'</button>';
    }).join('');
    elQ.innerHTML=prompt+'<div class="q-opts">'+opts+'</div><p class="q-fb" id="q-fb" role="status"></p><p class="q-link" id="q-link"></p>';
    elNext.hidden=true;
    [].forEach.call(elQ.querySelectorAll('.q-opt'),function(btn){
      btn.addEventListener('click',function(){
        if(answered) return; answered=true; var pick=parseInt(btn.dataset.i,10); var ok=pick===q.answerIndex; if(ok){score++; done++;}
        elScore.textContent=String(score);
        [].forEach.call(elQ.querySelectorAll('.q-opt'),function(b){ var bi=parseInt(b.dataset.i,10); b.disabled=true; if(bi===q.answerIndex) b.classList.add('ok'); if(bi===pick&&!ok) b.classList.add('bad'); });
        var fb=document.getElementById('q-fb'); fb.textContent=(ok?'答对了！':'不对，正确答案是「'+q.answerChar+'」。')+' 本字属「'+q.type+'」类。';
        var link=document.getElementById('q-link');
        link.innerHTML='<a href="/stories/'+q.answer+'/">读「'+q.answerChar+'」的字源故事 →</a> · <a href="/">回画甲骨画一画</a>';
        elNext.hidden=false; elNext.focus();
      });
    });
  }
  elNext.addEventListener('click',function(){ idx++; render(); });
  elRestart.addEventListener('click',start);
  start();
})();
</script>`
  const body = `<nav class="crumbs" aria-label="面包屑"><a href="/">画甲骨</a><span>/</span><span>字源小测</span></nav>
<section class="story-hero">
  <p class="dc-kicker">100 题 · 看图选字 · 看字选形</p>
  <h1>字源小测</h1>
  <p class="lead">从「画甲骨」${chars.length} 个字库里抽出 100 道题：60 道看甲骨形选今字，40 道看今字选甲骨形。答完立刻看答案与字类，并可直接跳去读该字的字源故事。不登录、不排名，成绩只在本页显示。</p>
</section>
<section class="quiz-wrap">
  <div class="quiz-hud"><span id="q-progress">准备中</span><span>答对 <b id="q-score">0</b> 题</span><button type="button" class="dc-button" id="q-restart">重新洗牌</button></div>
  <div id="q-card" class="quiz-card" aria-live="polite">题目加载中…</div>
  <button type="button" class="dc-button dc-button--lg q-next" id="q-next" hidden>下一题 →</button>
</section>
<p class="story-license">题库由本站字库快照自动生成（CC BY 4.0）；字形图来自「画甲骨」内容仓，逐字许可见各字条。</p>`
  return page({
    title: `字源小测 · 100 题看甲骨形猜今字 | 画甲骨 · 丢词夺理`,
    description: `100 道甲骨文字源小测：看甲骨形选今字、看今字选甲骨形，答后即看字类与字源故事。`,
    canonical: `${ORIGIN}/quiz/`,
    heading: '字源小测 100 题',
    body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Quiz', name: '字源小测', description: '100 道甲骨文看图选字题', inLanguage: 'zh-CN', url: `${ORIGIN}/quiz/` },
    script
  })
}

const CHECK = process.argv.includes('--check')
const built = [['families', buildFamilies()], ['zitie', buildZitie()], ['quiz', buildQuiz()]]
let stale = 0
for (const [dir, html] of built) {
  const out = resolve(OUT, dir)
  const target = join(out, 'index.html')
  if (CHECK) {
    if (readFileSync(target, 'utf8') !== html) { stale++; console.error(`[stale] ${dir}/index.html 与生成器不一致，请运行 npm run gen:extras`) }
    continue
  }
  mkdirSync(out, { recursive: true })
  writeFileSync(target, html)
  console.log(`[extras] ${dir}/index.html ${(html.length / 1024).toFixed(1)} KB`)
}
if (CHECK) {
  if (stale) process.exit(1)
  console.log('[ok] check:extras：六书字族 / 描红字帖 / 字源小测 均与生成器一致')
} else {
  console.log(`[ok] 六书字族 ${families.length} 组 / 描红字帖 100 页 / 字源小测 100 题 已生成`)
}