// 游戏状态。读取快照，生成题面，记录答案与连击。
import { readonly, reactive, toRaw } from 'vue'
import { dayKey, puzzleFor } from './daily.mjs'
import { isCorrect, makeChoices } from './puzzle.mjs'
import corpus from '../data/corpus.json'

const C = corpus as unknown as {
  count: number
  chars: Array<{
    id: string
    char: string
    type: string
    subtype?: string | null
    difficulty: number
    glyph: string
    tags: string[]
    license: string
    era: string
    strokes: Array<Array<string | number>> | null
    // 拓片出处三级口径：obimd 真骨片拓片 / ref Wikimedia 参考图 / null 渲染兜底
    scanKind: 'obimd' | 'ref' | null
    scan?: string | null
  }>
  history?: { since: string; through: string; days: Array<{ day: string; id: string }> }
}

interface State {
  mode: 'daily' | 'practice'
  day: string
  char: (typeof C)['chars'][number] | null
  choices: string[]
  picked: string | null
  answered: boolean
  correct: boolean
  streak: number
  solved: number
  // 每日题当天是否已计过分（P2-05：同一天重复提交不再累加 solved/streak）
  scoredDay: string | null
}

function load() {
  const day = dayKey(new Date())
  return puzzleFor(C, day)
}

// state 必须是 reactive：写入（pick/submitDraw/换题）要穿过代理触发模板更新。
// 之前直接 readonly(普通对象)，写入走裸对象不触发渲染——猜字的判定反馈
// 永远不出现在页面上（2026-10-20 练习页双模式实测实抓）。
const state: State = reactive({
  mode: 'daily',
  day: dayKey(new Date()),
  char: null,
  choices: [],
  picked: null,
  answered: false,
  correct: false,
  streak: 0,
  solved: 0,
  scoredDay: null,
})

// 初始化每日题
Object.assign(state, { char: load().char, choices: load().choices })

export function startDaily() {
  const r = load()
  state.mode = 'daily'
  state.day = dayKey(new Date())
  state.char = r.char
  state.choices = r.choices
  state.picked = null
  state.answered = false
  state.correct = false
}

// 计分闸门（P2-05）：每日题当天只计一次，练习不限次。
// solved 不在 startDaily 里清零——同一天换页/重开题面都不能靠刷分累加。
function canScore() {
  if (state.mode !== 'daily') return true
  if (state.scoredDay === state.day) return false
  state.scoredDay = state.day
  return true
}

// 自由练习：按字类/难度筛一个目标字（简单起见随机取一个）
export function startPractice(type?: string, difficulty?: number) {
  let pool = C.chars
  if (type) pool = pool.filter((c) => c.type === type)
  if (difficulty) pool = pool.filter((c) => c.difficulty === difficulty)
  if (!pool.length) pool = C.chars
  const char = pool[Math.floor(Math.random() * pool.length)]
  const choices = makeChoices(char, C.chars)
  state.mode = 'practice'
  state.char = char
  state.choices = choices
  state.picked = null
  state.answered = false
  state.correct = false
}

export function pick(choice: string) {
  if (state.answered || !state.char) return
  state.picked = choice
  state.answered = true
  state.correct = isCorrect(choice, state.char)
  if (!state.correct) {
    state.streak = 0
    return
  }
  if (!canScore()) return // 当天已计过分：答案照常反馈，计数不再涨
  state.streak += 1
  state.solved += 1
}

/** 画字提交：相似度与过/不过由 draw.mjs 判定，这里只管连击/进度。 */
export function submitDraw(_sim: number, pass: boolean) {
  if (!pass) {
    state.streak = 0
    return
  }
  if (!canScore()) return
  state.streak += 1
  state.solved += 1
}

export const store = readonly(state)
export { C as corpus }
// dev hook / 冒烟测试用：暴露 toRaw(state)——活状态（与 reactive 同一原始
// target），且不丢数组性。代理对象经浏览器序列化会把数组变成 {0:…} 对象
// （2026-10-20 smoke 实抓），必须给裸对象。
export const rawState = toRaw(state)
export const devHooks = { store: rawState, pick, submitDraw }
