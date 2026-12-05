import type { PatternPart, PatternSide, PatternStep } from './types'
import { MAX_PATTERN_PARTS, MAX_PATTERN_ROW, MAX_PATTERN_STEPS, MAX_PATTERN_TEXT, MAX_PATTERN_TITLE } from './patternGuide'

/** 추출된 한 줄. 위치 정보는 PDF에서 읽은 경우에만 있다(정규화 좌표, y는 위에서부터). */
export interface PatternLine {
  text: string
  pageNumber?: number
  x?: number
  y?: number
  height?: number
}

export interface PatternParseWarnings {
  /** 머리글·바닥글·쪽번호로 제외한 줄 */
  removedLines: number
  /** 단 번호 없이 이어 붙일 수 없어 파트 메모로 보낸 줄 */
  movedToNote: number
  /** 같은 파트 안에서 같은 단에 지시가 두 번 이상 나온 곳 */
  duplicateRows: number
}

export interface PatternParseResult {
  parts: PatternPart[]
  sizes: string[]
  size: string
  warnings: PatternParseWarnings
}

export interface PatternParseOptions {
  sizeIndex?: number
  /** 사이즈 감지만 수행 */
  detectOnly?: boolean
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `p${Math.random().toString(36).slice(2)}`)
const clean = (text: string) => text.replace(/[ ​﻿]/g, ' ').replace(/\s+/g, ' ').trim()

/* ---------- 사이즈 ---------- */
const PAREN_RE = /(\d+(?:\.\d+)?)\s*[(（]\s*((?:\d+(?:\.\d+)?|[-–—])(?:\s*[,，/·]\s*(?:\d+(?:\.\d+)?|[-–—]))+)\s*[)）]/g
const SLASH_RE = /(\d+(?:\s*\/\s*(?:\d+|[-–—])){1,7})(?=\s*(?:코|단|cm|CM|mm|g|번|회|개|줄|sts?\b|rows?\b))/g
// (XXS) XS/S (M) L … 처럼 괄호 값과 맨 값이 번갈아 나오는 사이즈 배열
const ALT_VALUE = '(?:\\d+(?:\\.\\d+)?(?:\\s*[-–]\\s*\\d+(?:\\.\\d+)?)?|[A-Za-z]|[-–—])'
const ALT_RE = new RegExp(`[(（]\\s*${ALT_VALUE}\\s*[)）](?:\\s*${ALT_VALUE}\\s*[(（]\\s*${ALT_VALUE}\\s*[)）])+(?:\\s*${ALT_VALUE}(?![\\w.]))?`, 'g')
const altItems = (text: string) => [...text.matchAll(/[(（]\s*([^()（）]+?)\s*[)）]|([^\s()（）]+)/g)].map((match) => (match[1] ?? match[2]).trim())
const splitValues = (text: string) => text.split(/\s*[,，/·]\s*/).map((item) => item.trim()).filter(Boolean)
const SIZE_TOKEN = /^(?:XXS|XS|S|M|L|XL|XXL|2XL|3XL|4XL|F|FREE|프리|\d{1,3})$/i

export function detectPatternSizes(text: string): { count: number; names: string[] } {
  const counts = new Map<number, number>()
  for (const match of text.matchAll(new RegExp(PAREN_RE.source, 'g'))) {
    const count = 1 + splitValues(match[2]).length
    counts.set(count, (counts.get(count) ?? 0) + 1)
  }
  for (const match of text.matchAll(new RegExp(ALT_RE.source, 'g'))) {
    const count = altItems(match[0]).length
    if (count >= 3) counts.set(count, (counts.get(count) ?? 0) + 1)
  }
  if (!counts.size) {
    for (const match of text.matchAll(new RegExp(SLASH_RE.source, 'g'))) {
      const count = match[1].split('/').length
      counts.set(count, (counts.get(count) ?? 0) + 1)
    }
  }
  let count = 1
  let best = 0
  counts.forEach((hits, size) => { if (hits > best || hits === best && size > count) { best = hits; count = size } })
  if (count < 2 || best < 2) return { count: 1, names: [] }
  const tokens = (line: string) => {
    const alt = /[(（]/.test(line) ? altItems(line) : []
    if (alt.length === count && alt.every((item) => item.split('/').every((part) => SIZE_TOKEN.test(part.trim())))) return alt
    const items = line.replace(/[()（）[\]]/g, ' ').split(/[\s,，/·|]+/).map((item) => item.trim()).filter(Boolean)
    return items.length === count && items.every((item) => SIZE_TOKEN.test(item)) ? items : null
  }
  const lines = text.split('\n')
  for (const line of lines) {
    const match = line.match(/(?:사이즈|size)\s*[:：]?\s*(.+)$/i)
    const found = match && tokens(match[1])
    if (found) return { count, names: found }
  }
  for (const line of lines) {
    const found = line.trim().length <= 40 ? tokens(line) : null
    if (found && found.some((item) => /^(?:XXS|XS|S|M|L|XL|XXL|F)$/i.test(item) || Number(item) >= 40)) return { count, names: found }
  }
  return { count, names: Array.from({ length: count }, (_, index) => `${index + 1}`) }
}

export function resolveSizeValues(line: string, index: number, count: number) {
  if (count < 2) return line
  const pick = (values: string[], all: string) => {
    if (values.length !== count) return all
    const value = values[index]
    if (value === undefined) return all
    return /^[-–—]$/.test(value) ? '(해당 없음)' : value
  }
  return line
    .replace(new RegExp(PAREN_RE.source, 'g'), (all, first: string, rest: string) => pick([first, ...splitValues(rest)], all))
    .replace(new RegExp(SLASH_RE.source, 'g'), (all, values: string) => pick(values.split('/').map((item) => item.trim()), all))
    .replace(new RegExp(ALT_RE.source, 'g'), (all: string) => pick(altItems(all), all))
}

// '사이즈 XS/S (M): …'처럼 특정 사이즈에만 해당하는 줄
const SIZE_LINE_RE = /^(?:사이즈|sizes?)\s+([^:：]{1,40})[:：]\s*(.*)$/i

/** 특정 사이즈 줄이면 고른 사이즈에 해당하는 본문, 다른 사이즈 줄이면 'other', 아니면 null */
function sizeLineFor(text: string, names: string[], chosen: string): { other: true } | { text: string } | null {
  const match = text.match(SIZE_LINE_RE)
  if (!match || !chosen) return null
  // '(XXS) - (M) L (-)'처럼 빠진 사이즈 자리의 '-'는 무시한다.
  const all = altItems(match[1])
  const labels = all.filter((label) => !/^[-–—]$/.test(label))
  if (!labels.length || !labels.every((label) => names.includes(label))) return null
  if (!labels.includes(chosen)) return { other: true }
  // 줄 안의 '85 (85)'처럼 머리말 사이즈 모양과 같은 값 배열은 고른 사이즈 자리 값으로 바꾼다.
  if (all.length < 2) return { text: match[2] }
  const shape = [...match[1].matchAll(/[(（][^()（）]+[)）]|[^\s()（）]+/g)].map((item) => /^[(（]/.test(item[0]))
  const value = '(\\d+(?:\\.\\d+)?|[-–—])'
  const pattern = new RegExp(shape.map((paren) => paren ? `[(（]\\s*${value}\\s*[)）]` : value).join('\\s*'), 'g')
  const index = all.indexOf(chosen)
  return { text: match[2].replace(pattern, (whole, ...groups: string[]) => groups[index] && !/^[-–—]$/.test(groups[index]) ? groups[index] : whole) }
}

/* ---------- 머리글·바닥글 ---------- */
const FOOTER_RE = /^(?:\[?\d{1,3}\s*(?:페이지|page|p\.?)\]?|-?\s*\d{1,3}\s*-?|\d{1,3}\s*\/\s*\d{1,3}|page\s*\d+(?:\s*of\s*\d+)?)$/i
// "(c) b" 같은 차트 기호와 구분하려고 (c)는 연도·대문자 이름이 따를 때만 저작권 표시로 본다.
const COPYRIGHT_RE = /(?:©|ⓒ|\([cC]\)\s*(?:\d{4}|[A-Z][A-Za-z])|[Cc]opyright\b|[Aa]ll [Rr]ights [Rr]eserved|무단\s*(?:복제|전재|배포))/
// 번역본의 '원문 p.5' 같은 원본 쪽 표시
const PAGE_REF_RE = /^(?:원문|원본|original)?\s*pp?\.\s*\d{1,3}(?:\s*[-–]\s*\d{1,3})?$/i
const footerKey = (text: string) => text.replace(/\d+/g, '#').replace(/\s+/g, '').toLowerCase()

function removeRepeatedMargins(lines: PatternLine[]) {
  const pagesByKey = new Map<string, Set<number>>()
  for (const line of lines) {
    if (line.pageNumber === undefined || line.y === undefined || line.y > 0.08 && line.y < 0.92) continue
    const key = footerKey(line.text)
    if (!pagesByKey.has(key)) pagesByKey.set(key, new Set())
    pagesByKey.get(key)!.add(line.pageNumber)
  }
  let removed = 0
  const kept = lines.filter((line) => {
    const text = line.text
    const inMargin = line.y !== undefined && (line.y <= 0.08 || line.y >= 0.92)
    const repeated = inMargin && (pagesByKey.get(footerKey(text))?.size ?? 0) >= 2
    const drop = repeated || FOOTER_RE.test(text) || PAGE_REF_RE.test(text) || COPYRIGHT_RE.test(text) && (inMargin || text.length <= 120)
    if (drop) removed++
    return !drop
  })
  return { kept, removed }
}

/* ---------- 줄 종류 ---------- */
const UNIT = '(단계|번째\\s*단|단째|단|줄)'
// 단 표시 뒤에는 구분 기호·공백·끝만 허용한다. '1단을', '2단마다', '3단씩' 같은 문장은 단 줄이 아니다.
const AFTER_UNIT = '(?=$|\\s|[:：.)\\]·,(（]|까지(?=\\s*(?:$|[:：])))(?!\\s*(?:마다|씩|간격|동안|후(?=$|\\s|에)))'
const ROW_RE = new RegExp(`^(?:[•·▪●○◆◇▶▷\\-*]\\s*)?(\\d{1,4})\\s*(?:[~∼～\\-–—]\\s*(\\d{1,4}))?\\s*${UNIT}${AFTER_UNIT}(?:까지)?\\s*(.*)$`)
const ROW_LIST_RE = new RegExp(`^(\\d{1,4}(?:\\s*[,，]\\s*\\d{1,4})+)\\s*${UNIT}${AFTER_UNIT}\\s*(.*)$`)
const ROW_EN_RE = /^(?:rows?|rnds?|rounds?)\s*\.?\s*(\d{1,4})\s*(?:(?:[~∼～\-–—]|to|and|&)\s*(\d{1,4}))?(?![\d])\s*(.*)$/i
const STEP_EN_RE = /^step\s*\.?\s*(\d{1,3})(?![\d])\s*(.*)$/i
const NEXT_ROW_RE = /^다음\s*단(?=$|\s|[:：·(])\s*(.*)$/
// 줄 중간의 [N단 · 겉면(RS)] / [다음 단 · 안면(WS)] 표시
const INLINE_MARK_RE = /\[\s*(?:\d{1,4}(?:\s*[~\-–—,，]\s*\d{1,4})*\s*(?:단계|단)|다음\s*단)[^\]]{0,24}\]/g
const HEAD_MARK_RE = /^(?:##\s*|[■▣◈◆●▶▷□◇]\s*|【\s*|<\s*)(.+?)\s*(?:】|>)?$/
const BRACKET_HEAD_RE = /^\[\s*([^\]\d][^\]]{0,38})\s*\]$/
// '01 이중 손목단'처럼 두 자리 번호가 붙은 섹션 제목
const SECTION_RE = /^0\d\s+[^\d\s].{0,30}$/
// '뒷판 상단 (Upper part of the back)'처럼 영문을 병기한 제목
const BILINGUAL_HEAD_RE = /^[^\d()（）]{1,30}?\s*[(（]\s*[A-Za-z][A-Za-z\s'’,&/-]{2,60}[)）]$/
// 표 머리글('단 색상 작업 코수', 'Row …')과 그 아래 '2–16 아이보리 K32' 같은 행
const TABLE_HEAD_RE = /^(?:단|rows?|rnds?|rounds?)\s+\S+(?:\s+\S+)+$/i
const TABLE_ROW_RE = /^(\d{1,4})(?:\s*[~∼～\-–—]\s*(\d{1,4}))?\s+([^\d\s].*)$/
const PART_RE = /^(?:part|파트|파츠)\s*[\d\-.]*\b/i
const KEYWORD_RE = /^(?:몸판|앞판|뒤판|뒷판|등판|앞\s?몸판|뒤\s?몸판|소매|슬리브|목선|목둘레|넥밴드|넥라인|네크|밑단|고무단|암홀|진동|어깨|요크|포켓|주머니|칼라|카라|플라켓|버튼\s*밴드|밴드|조립|마무리|잇기|코막음|웰트|트임|단추|body|sleeves?|front|back|neck(?:band)?|hem|cuffs?|collar|pockets?|yoke|button\s*band|band|assembly|finishing|left|right|왼쪽|오른쪽)/i
/** 제목에서 섹션 번호와(한글이 있으면) 병기한 영문을 뺀다. */
const titleOf = (text: string) => {
  const title = clean(text.replace(/^0\d\s+/, ''))
  const korean = title.replace(/\s*[(（]\s*[A-Za-z][^)）]*[)）]$/, '')
  return /[가-힣]/.test(korean) ? korean : title
}
const STOP_RE = /^(?:기법|준비물|사용량|사용\s*실|권장\s*실|게이지|바늘|사이즈|size\b|완성\s*치수|난이도|치수|참고\s*영상|유튜브|영상|링크|http|www\.|약어|용어|abbreviations?|materials?|gauge\b|needles?\b|yarn\b|notes?\s*[:：]?$|tips?\s*[:：]?$)/i
const SENTENCE_END = /[.。다요죠서고며게면어아로는은을를에,，]$/
const SIDE_RE = /^[·・:：\-\s]*(?:(겉면|안면|겉|안)\s*)?[(（]?\s*(RS|WS)\s*[)）]?|^[·・:：\-\s]*(겉면|안면)(?=$|[\s:：\]·])/i

function isRowLine(text: string) {
  return ROW_RE.test(text) || ROW_LIST_RE.test(text) || ROW_EN_RE.test(text) || STEP_EN_RE.test(text) || NEXT_ROW_RE.test(text)
}

function splitInlineMarks(lines: PatternLine[]): PatternLine[] {
  const out: PatternLine[] = []
  for (const line of lines) {
    const marks = [...line.text.matchAll(new RegExp(INLINE_MARK_RE.source, 'g'))].map((match) => match.index ?? 0).filter((index) => index > 0)
    if (!marks.length) { out.push(line); continue }
    let start = 0
    for (const index of [...marks, line.text.length]) {
      const piece = clean(line.text.slice(start, index))
      if (piece) out.push({ ...line, text: piece })
      start = index
    }
  }
  // 줄 맨 앞의 [N단 · …] 괄호는 단 표시로 풀어 둔다.
  return out.map((line) => ({ ...line, text: line.text.replace(/^\[\s*((?:\d{1,4}(?:\s*[~\-–—,，]\s*\d{1,4})*\s*(?:단계|단)|다음\s*단)[^\]]{0,24})\]\s*/, '$1: ') }))
}

function takeSide(text: string): { side?: PatternSide; text: string } {
  const match = text.match(SIDE_RE)
  if (!match || !match[0].trim()) return { text }
  const token = (match[2] ?? match[1] ?? match[3] ?? '').toUpperCase()
  const side: PatternSide | undefined = token === 'RS' || token.startsWith('겉') ? 'rs' : token === 'WS' || token.startsWith('안') ? 'ws' : undefined
  return { side, text: text.slice(match[0].length) }
}

const tidy = (text: string) => clean(text.replace(/^[\]:：.)·・,|\s]+/, '').replace(/^(?:까지|은|는|에는|에서는?|동안)\s*[:：]?\s*/, ''))

interface RowMatch { rows: { from: number; to: number }[]; unit: 'row' | 'step'; rest: string; relative?: boolean }

function matchRow(text: string): RowMatch | null {
  let match = text.match(ROW_LIST_RE)
  if (match) return { rows: match[1].split(/\s*[,，]\s*/).map(Number).map((row) => ({ from: row, to: row })), unit: /계/.test(match[2]) ? 'step' : 'row', rest: match[3] }
  match = text.match(ROW_RE)
  if (match) {
    const from = Number(match[1])
    return { rows: [{ from, to: match[2] ? Number(match[2]) : from }], unit: /계/.test(match[3]) ? 'step' : 'row', rest: match[4] }
  }
  match = text.match(ROW_EN_RE)
  if (match) {
    const from = Number(match[1])
    return { rows: [{ from, to: match[2] ? Number(match[2]) : from }], unit: 'row', rest: match[3] }
  }
  match = text.match(STEP_EN_RE)
  if (match) return { rows: [{ from: Number(match[1]), to: Number(match[1]) }], unit: 'step', rest: match[2] }
  match = text.match(NEXT_ROW_RE)
  if (match) return { rows: [], unit: 'row', rest: match[1], relative: true }
  return null
}

interface Draft {
  title: string
  section: string
  note: string[]
  /** 마지막 지시 뒤에 나온 설명. 번호가 다시 시작되면 새 파트의 메모가 된다. */
  trailing: string[]
  steps: (PatternStep & { line: PatternLine })[]
  kinds: { row: number; step: number }
}

export function parsePattern(input: PatternLine[] | string, options: PatternParseOptions = {}): PatternParseResult {
  const source: PatternLine[] = typeof input === 'string' ? input.split(/\r?\n/).map((text) => ({ text })) : input
  const normalized = source.map((line) => ({ ...line, text: clean(line.text) })).filter((line) => line.text)
  const { kept, removed } = removeRepeatedMargins(normalized)
  const sizes = detectPatternSizes(kept.map((line) => line.text).join('\n'))
  const warnings: PatternParseWarnings = { removedLines: removed, movedToNote: 0, duplicateRows: 0 }
  if (options.detectOnly) return { parts: [], sizes: sizes.names, size: '', warnings }
  const sizeIndex = Math.min(Math.max(0, options.sizeIndex ?? 0), Math.max(0, sizes.count - 1))
  const chosenSize = sizes.count > 1 ? sizes.names[sizeIndex] ?? '' : ''
  const resolve = (text: string) => sizes.count > 1 ? resolveSizeValues(text, sizeIndex, sizes.count) : text
  const lines = splitInlineMarks(kept.map((line) => ({ ...line, text: resolve(line.text) })))

  const drafts: Draft[] = []
  let current: Draft | null = null
  let pendingTitle: string | null = null
  let pendingNote: string[] = []
  let section = ''
  let last: (PatternStep & { line: PatternLine }) | null = null
  let skipping = false
  let inTable = false

  const open = (title: string | null, carry: string[] = []) => {
    if (title !== null) section = title
    const sameSection = drafts.filter((draft) => draft.section === section).length
    const name = title ?? (section ? `${section} ${sameSection + 1}` : '')
    current = { title: name, section, note: [...pendingNote, ...carry], trailing: [], steps: [], kinds: { row: 0, step: 0 } }
    drafts.push(current)
    pendingNote = []
    pendingTitle = null
    last = null
    return current
  }
  const addStep = (from: number, to: number, unit: 'row' | 'step', rest: string, line: PatternLine) => {
    let draft: Draft = current ?? open(pendingTitle)
    if (draft.steps.length) {
      const first = draft.steps[0].from
      const maxTo = Math.max(...draft.steps.map((step) => step.to))
      if (pendingTitle !== null) draft = open(pendingTitle)
      else if (from <= Math.max(1, first) && maxTo >= from && from < draft.steps[draft.steps.length - 1].from) {
        // 번호가 다시 시작되면 새 파트. 앞 지시 뒤의 설명은 새 파트의 메모로 옮긴다.
        const carry = draft.trailing
        draft.trailing = []
        draft = open(null, carry)
      }
    } else if (pendingTitle !== null) {
      draft.title = draft.title ? `${draft.title} · ${pendingTitle}` : pendingTitle
      section = draft.title
      draft.section = section
      pendingTitle = null
    }
    draft.note.push(...draft.trailing)
    draft.trailing = []
    const sided = takeSide(rest)
    const text = tidy(sided.text)
    // 표와 본문에 같은 단이 함께 적힌 경우 한 지시로 합친다.
    const same = draft.steps.find((step) => step.from === from && step.to === Math.max(from, to))
    if (same) {
      same.text = clean(`${same.text} · ${text}`).slice(0, MAX_PATTERN_TEXT)
      if (!same.side && sided.side) same.side = sided.side
      same.line = { ...line, y: line.y ?? same.line.y }
      last = same
      return
    }
    const step = { id: newId(), from, to: Math.max(from, to), text, ...(sided.side ? { side: sided.side } : {}), line }
    draft.steps.push(step)
    draft.kinds[unit]++
    last = step
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    // '모든 사이즈:' 머리말은 떼고 본문만 쓴다.
    let text = line.text.replace(/^(?:모든\s*사이즈|all\s*sizes)\s*[:：]\s*/i, '')
    if (!text) continue
    const sized = sizeLineFor(text, sizes.names, chosenSize)
    if (sized && 'other' in sized) continue
    if (sized) {
      // 고른 사이즈 줄은 바로 앞 지시에 붙인다.
      text = clean(sized.text)
      const previous = last as (PatternStep & { line: PatternLine }) | null
      if (previous && text) { previous.text = clean(`${previous.text} ${text}`).slice(0, MAX_PATTERN_TEXT); continue }
      if (!text) continue
    }
    if (inTable) {
      const cell = text.match(TABLE_ROW_RE)
      if (cell) {
        const from = Number(cell[1])
        const to = cell[2] ? Number(cell[2]) : from
        if (from >= 1 && to <= MAX_PATTERN_ROW) addStep(from, to, 'row', cell[3], line)
        continue
      }
      inTable = false
    }
    const row = matchRow(text)
    if (row) {
      skipping = false
      if (row.relative) {
        const previous = last as (PatternStep & { line: PatternLine }) | null
        if (previous) addStep(previous.to + 1, previous.to + 1, 'row', row.rest, line)
        continue
      }
      for (const item of row.rows) {
        if (item.from > MAX_PATTERN_ROW || item.to > MAX_PATTERN_ROW) continue
        addStep(item.from, item.to, row.unit, row.rest, line)
      }
      continue
    }
    if (TABLE_HEAD_RE.test(text) && index + 1 < lines.length && TABLE_ROW_RE.test(lines[index + 1].text)) {
      skipping = false
      inTable = true
      continue
    }
    const noteMatch = text.match(/^※\s*(.*)$/)
    if (noteMatch) {
      const note = noteMatch[1].trim()
      if (note) (current ? (current as Draft).note : pendingNote).push(note)
      continue
    }
    if (text.length <= 30 && STOP_RE.test(text) && !KEYWORD_RE.test(text)) {
      skipping = true
      current = null
      last = null
      pendingTitle = null
      pendingNote = []
      continue
    }
    const nextIsRow = index + 1 < lines.length && isRowLine(lines[index + 1].text)
    const marked = text.match(HEAD_MARK_RE) ?? text.match(BRACKET_HEAD_RE)
    const short = text.length <= 26 && !SENTENCE_END.test(text)
    const isHead = marked && (text.length <= 40 || nextIsRow) ||
      SECTION_RE.test(text) && !SENTENCE_END.test(text) ||
      BILINGUAL_HEAD_RE.test(text) ||
      PART_RE.test(text) && text.length <= 40 ||
      KEYWORD_RE.test(text) && text.length <= 26 && !SENTENCE_END.test(text) && (nextIsRow || !last) ||
      short && nextIsRow && (!last || text.length <= 16)
    if (isHead) {
      skipping = false
      inTable = false
      const title = titleOf(marked ? marked[1] : text)
      const draft = current as Draft | null
      if (draft && !draft.steps.length) {
        draft.title = draft.title ? `${draft.title} · ${title}` : title
        draft.section = section = draft.title
      } else {
        current = null
        last = null
        // 바로 이어진 제목(상위·하위 제목)만 잇고, 사이에 본문이 있었으면 새 제목으로 바꾼다.
        pendingTitle = pendingTitle && !pendingNote.length ? `${pendingTitle} · ${title}` : title
        pendingNote = []
      }
      continue
    }
    if (skipping) continue
    const previous = last as (PatternStep & { line: PatternLine }) | null
    if (previous && canContinue(previous, line)) {
      previous.text = clean(`${previous.text} ${text}`).slice(0, MAX_PATTERN_TEXT)
      previous.line = { ...previous.line, y: line.y, height: line.height ?? previous.line.height }
      continue
    }
    const draft = current as Draft | null
    if (draft) {
      if (draft.steps.length) { draft.trailing.push(text); warnings.movedToNote++ }
      else draft.note.push(text)
    } else if (pendingTitle !== null) pendingNote.push(text)
  }

  const parts: PatternPart[] = []
  let budget = MAX_PATTERN_STEPS
  for (const draft of drafts) {
    if (!draft.steps.length || parts.length >= MAX_PATTERN_PARTS || budget <= 0) continue
    const steps = draft.steps.slice(0, budget).map(({ line, ...step }) => ({
      ...step,
      text: resolve(step.text) || '(도안 참고)',
      ...(line.pageNumber !== undefined && line.y !== undefined ? { source: { pageNumber: line.pageNumber, y: Math.min(1, Math.max(0, line.y)), height: Math.min(1, Math.max(0, line.height ?? 0)) } } : {}),
    }))
    budget -= steps.length
    const seen = new Set<number>()
    for (const step of steps) if (step.from === step.to) { if (seen.has(step.from)) warnings.duplicateRows++; seen.add(step.from) }
    const sorted = [...steps].sort((a, b) => a.from - b.from || a.to - b.to)
    const note = resolve(clean([...draft.note, ...draft.trailing].join(' '))).slice(0, MAX_PATTERN_TEXT)
    parts.push({
      id: newId(),
      title: (draft.title || `파트 ${parts.length + 1}`).slice(0, MAX_PATTERN_TITLE),
      unit: draft.kinds.step > draft.kinds.row ? 'step' : 'row',
      start: sorted[0].from,
      end: Math.max(...sorted.map((step) => step.to)),
      ...(note ? { note } : {}),
      steps: sorted,
    })
  }
  return { parts, sizes: sizes.names, size: chosenSize, warnings }
}

function canContinue(previous: PatternStep & { line: PatternLine }, line: PatternLine) {
  if (previous.text.length >= MAX_PATTERN_TEXT) return false
  const before = previous.line
  // 위치 정보가 없으면(직접 붙여 넣은 글) 바로 앞 지시에 이어 붙인다.
  if (before.y === undefined || line.y === undefined || before.pageNumber === undefined) return true
  if (before.pageNumber !== line.pageNumber) return false
  const height = Math.max(before.height ?? 0, line.height ?? 0, 0.004)
  if (line.y - before.y > height * 1.6 || line.y < before.y) return false
  return before.x === undefined || line.x === undefined || line.x >= before.x - 0.01
}

/* ---------- 글 편집 형식 ---------- */
const sideLabel = (side?: PatternSide) => side === 'rs' ? '(RS)' : side === 'ws' ? '(WS)' : ''

export function patternToText(parts: PatternPart[]) {
  return parts.map((part) => {
    const unit = part.unit === 'step' ? '단계' : '단'
    const lines = [`## ${part.title}`]
    if (part.note) lines.push(`※ ${part.note}`)
    for (const step of part.steps) lines.push(`${step.from === step.to ? step.from : `${step.from}~${step.to}`}${unit}${sideLabel(step.side)}: ${step.text}`)
    return lines.join('\n')
  }).join('\n\n')
}

const EDIT_ROW_RE = /^(\d{1,4})\s*(?:[~∼～\-–—]\s*(\d{1,4}))?\s*(단계|단)\s*(?:[(（]\s*(RS|WS)\s*[)）])?\s*[:：]\s*(.*)$/i

/**
 * 편집기 글을 파트로 되돌린다. `## 제목`, `※ 메모`, `3단(RS): 지시`만 구조로 읽고
 * 나머지 줄은 바로 앞 지시(없으면 메모)에 이어 붙인다. 이전 결과와 같은 지시는 원문 위치를 유지한다.
 */
export function parsePatternText(text: string, previous: PatternPart[] = []): { parts: PatternPart[]; errorLine: number | null } {
  const sources = new Map<string, PatternStep['source']>()
  for (const part of previous) for (const step of part.steps) if (step.source) sources.set(`${step.from}|${step.to}|${step.text}`, step.source)
  const drafts: { title: string; note: string[]; steps: PatternStep[]; kinds: { row: number; step: number } }[] = []
  let errorLine: number | null = null
  const lines = text.split(/\r?\n/)
  lines.forEach((raw, index) => {
    const line = clean(raw)
    if (!line) return
    const head = line.match(/^##\s*(.+)$/)
    if (head) { drafts.push({ title: head[1].trim(), note: [], steps: [], kinds: { row: 0, step: 0 } }); return }
    const draft = drafts.at(-1)
    if (!draft) { errorLine ??= index + 1; return }
    const note = line.match(/^※\s*(.*)$/)
    if (note) { if (note[1]) draft.note.push(note[1]); return }
    const row = line.match(EDIT_ROW_RE)
    if (row) {
      const from = Number(row[1])
      const to = Math.max(from, row[2] ? Number(row[2]) : from)
      if (from < 1 || to > MAX_PATTERN_ROW) { errorLine ??= index + 1; return }
      const side = row[4] ? row[4].toLowerCase() as PatternSide : undefined
      const body = row[5].trim().slice(0, MAX_PATTERN_TEXT) || '(도안 참고)'
      const source = sources.get(`${from}|${to}|${body}`)
      draft.steps.push({ id: newId(), from, to, text: body, ...(side ? { side } : {}), ...(source ? { source } : {}) })
      draft.kinds[row[3] === '단계' ? 'step' : 'row']++
      return
    }
    const lastStep = draft.steps.at(-1)
    if (lastStep) lastStep.text = clean(`${lastStep.text} ${line}`).slice(0, MAX_PATTERN_TEXT)
    else draft.note.push(line)
  })
  const parts = drafts.filter((draft) => draft.steps.length).slice(0, MAX_PATTERN_PARTS).map((draft): PatternPart => {
    const steps = [...draft.steps].sort((a, b) => a.from - b.from || a.to - b.to)
    const note = clean(draft.note.join(' ')).slice(0, MAX_PATTERN_TEXT)
    const old = previous.find((part) => part.title === draft.title)
    const start = steps[0].from
    const end = Math.max(...steps.map((step) => step.to))
    return {
      id: old?.id ?? newId(), title: draft.title.slice(0, MAX_PATTERN_TITLE), unit: draft.kinds.step > draft.kinds.row ? 'step' : 'row', start, end, steps,
      ...(note ? { note } : {}),
      ...(old?.lastRow !== undefined ? { lastRow: Math.min(end + 1, Math.max(start, old.lastRow)) } : {}),
    }
  })
  return { parts, errorLine }
}
