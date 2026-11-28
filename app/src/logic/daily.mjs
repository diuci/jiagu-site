// 每日题的选字与种子。客户端与 tools/ 共用这一份。
//
// 机械件（日期、种子、冻结回放）与本站选题策略同文件，工具和客户端共用。
// 按字类轮转（拍板 2026-10-19，PLAN-画甲骨文 §3.4 方案 B）：六字类按天序号
// 轮转，类内再用日期种子取字，约 44 天覆盖全库；纯随机会让某几类（如抽象
// 151 字）长期霸榜、动植物长期缺席。
//
// 已经发出去的日子记在 corpus.json 的 history 里，回放一律按那份记录走
// （core 的 frozenFor 铁律：记录钉了 id 就按记录走，词库怎么变都不换题）。

// 每日题机械件保留在本站业务模块：统一核心 1.0.0 只负责外壳/主题/导航/SEO，
// 不含题库算法。实现与历史 core/daily.mjs 一致，避免改题或破坏冻结回放。
export const DAY_MS = 86400000
export function dayKey(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return y + '-' + m + '-' + day
}
export function parseDayKey(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''))
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2]), day = Number(m[3])
  if (mo < 1 || mo > 12 || day < 1 || day > 31) return null
  const dt = new Date(y, mo - 1, day)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === day ? dt : null
}
export function djb2(str) {
  let h = 5381
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0
  return h
}
export function mulberry32(seed) {
  const a = seed >>> 0
  return function () {
    let t = (a + 0x6d2b79f5) | 0
    t = Math.imul(t ^ (t >>> 15), 1 | t)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function pickFromPool(pool, day, salt) {
  if (!Array.isArray(pool) || !pool.length) throw new Error('每日题池是空的（' + salt + ' ' + day + '）')
  return pool[Math.floor(mulberry32(djb2(salt + ':' + day))() * pool.length)]
}
function frozenRecord(history, day, getChar) {
  if (!history || !Array.isArray(history.days)) return null
  const hit = history.days.find(x => x.day === day)
  if (!hit) return null
  const cur = getChar(hit.id)
  if (cur) return { char: cur, frozen: true }
  const ghost = (history.ghosts || {})[hit.id]
  if (ghost) return { char: Object.assign({ ghost: true }, ghost), frozen: true }
  throw new Error(day + ' 冻在记录里，指向「' + hit.id + '」，可词库与幽灵记录里都没有这个字')
}
import { makeChoices, verify } from './puzzle.mjs'

// 与内容仓 validate.py 的字类合法集同源同序（改那边必须同步这边）
export const CANON_TYPES = ['自然现象', '动植物', '人体动作', '器物', '数目', '抽象']

/** 当天玩哪个字：字类轮转 + 类内日期种子（salt 用本站名——不与别站同题）。 */
export function pickDaily(chars, day) {
  if (!chars.length) throw new Error('字库快照是空的')
  const have = [...new Set(chars.map((c) => c.type))]
  const types = CANON_TYPES.filter((t) => have.includes(t))
  const dayIdx = Math.floor(Date.parse(day + 'T00:00:00') / DAY_MS)
  const type = types[dayIdx % types.length]
  const pool = chars.filter((c) => c.type === type)
  const char = pickFromPool(pool, day, 'jiagu-daily')
  return { char, type, day }
}

/** 这一天冻在记录里吗？（core 机械件 + 本站词库查找） */
export function frozenFor(corpus, day) {
  return frozenRecord(
    Array.isArray(corpus) ? null : corpus.history,
    day,
    (id) => {
      const chars = Array.isArray(corpus) ? corpus : corpus.chars
      return chars.find((c) => c.id === id)
    },
  )
}

/** 一个可玩的题面：选字 + 生成四选一 + 自检。CI 与客户端走同一条路。 */
export function puzzleFor(corpus, day) {
  const chars = Array.isArray(corpus) ? corpus : corpus.chars
  if (!chars.length) throw new Error('字库快照是空的')
  const frozen = frozenFor(corpus, day)
  const picked = frozen || pickDaily(chars, day)
  const choices = makeChoices(picked.char, chars)
  const problems = verify(choices, picked.char)
  if (problems.length) throw new Error('盘面不自洽：' + picked.char.char + ' —— ' + problems[0])
  return { char: picked.char, choices, frozen: !!frozen }
}
