import type { CounterSnapshot, PatternGuide, PatternPart, PatternPartHistory, PatternStep } from './types'

export const MAX_PATTERN_PARTS = 60
export const MAX_PATTERN_STEPS = 2000
export const MAX_PATTERN_TEXT = 600
export const MAX_PATTERN_TITLE = 120
export const MAX_PATTERN_ROW = 9999

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isRow = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1 && (value as number) <= MAX_PATTERN_ROW
const isUnit = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1

function isStep(value: unknown): boolean {
  if (!isObject(value) || typeof value.id !== 'string' || !isRow(value.from) || !isRow(value.to) || (value.to as number) < (value.from as number) || typeof value.text !== 'string') return false
  if (value.side !== undefined && value.side !== 'rs' && value.side !== 'ws') return false
  if (value.source !== undefined) {
    const source = value.source
    if (!isObject(source) || !Number.isSafeInteger(source.pageNumber) || (source.pageNumber as number) < 1 || !isUnit(source.y as number) || !isUnit(source.height as number)) return false
  }
  return true
}

function isPart(value: unknown): boolean {
  return isObject(value) && typeof value.id === 'string' && typeof value.title === 'string' && (value.unit === 'row' || value.unit === 'step') &&
    isRow(value.start) && isRow(value.end) && (value.note === undefined || typeof value.note === 'string') &&
    (value.lastRow === undefined || isRow(value.lastRow)) && Array.isArray(value.steps) && value.steps.every(isStep)
}

/** 백업·저장 데이터의 구조 검증. 한도는 normalizePatternGuide에서 잘라낸다. */
export function isPatternGuide(value: unknown): value is PatternGuide {
  return isObject(value) && value.version === 1 && typeof value.counterId === 'string' &&
    (value.activePartId === null || typeof value.activePartId === 'string') &&
    (value.size === undefined || typeof value.size === 'string') &&
    (value.sizes === undefined || Array.isArray(value.sizes) && value.sizes.every((item) => typeof item === 'string')) &&
    Array.isArray(value.parts) && value.parts.every(isPart) && Number.isFinite(value.updatedAt)
}

function clipStep(step: PatternStep): PatternStep {
  return {
    id: step.id.slice(0, 100), from: step.from, to: step.to, text: step.text.slice(0, MAX_PATTERN_TEXT),
    ...(step.side ? { side: step.side } : {}),
    ...(step.source ? { source: { pageNumber: step.source.pageNumber, y: step.source.y, height: step.source.height } } : {}),
  }
}

/** 한도 적용·범위 재계산. 잘못된 구조는 null을 반환한다(빈 데이터로 대체하지 않음). */
export function normalizePatternGuide(value: unknown): PatternGuide | null {
  if (!isPatternGuide(value)) return null
  let budget = MAX_PATTERN_STEPS
  const parts: PatternPart[] = []
  for (const part of value.parts.slice(0, MAX_PATTERN_PARTS)) {
    if (budget <= 0) break
    const steps = part.steps.slice(0, budget).map(clipStep).sort((a, b) => a.from - b.from || a.to - b.to)
    budget -= steps.length
    if (!steps.length) continue
    const start = Math.min(part.start, ...steps.map((step) => step.from))
    const end = Math.max(part.end, ...steps.map((step) => step.to))
    parts.push({
      id: part.id.slice(0, 100), title: part.title.slice(0, MAX_PATTERN_TITLE), unit: part.unit, start, end, steps,
      ...(part.note ? { note: part.note.slice(0, MAX_PATTERN_TEXT) } : {}),
      ...(part.lastRow !== undefined ? { lastRow: Math.min(end + 1, Math.max(start, part.lastRow)) } : {}),
    })
  }
  const activePartId = parts.some((part) => part.id === value.activePartId) ? value.activePartId : parts[0]?.id ?? null
  return {
    version: 1, counterId: value.counterId.slice(0, 100), activePartId, parts, updatedAt: value.updatedAt,
    ...(value.size ? { size: value.size.slice(0, 40) } : {}),
    ...(value.sizes?.length ? { sizes: value.sizes.slice(0, 12).map((item) => item.slice(0, 40)) } : {}),
  }
}

/** 연결 카운터가 없어지면 메인 카운터(없으면 첫 카운터)로 다시 연결한다. 지시 데이터는 보존한다. */
export function relinkPatternGuide(guide: PatternGuide | undefined, counters: CounterSnapshot[], mainId?: string): PatternGuide | undefined {
  if (!guide || counters.some((counter) => counter.id === guide.counterId)) return guide
  const fallback = counters.find((counter) => counter.id === mainId) ?? counters[0]
  return fallback ? { ...guide, counterId: fallback.id } : guide
}

export function counterRow(counter: CounterSnapshot | undefined) {
  if (!counter) return 1
  return counter.kind === 'simple' ? counter.value : counter.currentRow ?? 1
}

export function activePatternPart(guide: PatternGuide | undefined) {
  if (!guide?.parts.length) return null
  return guide.parts.find((part) => part.id === guide.activePartId) ?? guide.parts[0]
}

export function patternStepsAt(part: PatternPart, row: number) {
  return part.steps
    .filter((step) => row >= step.from && row <= step.to)
    .sort((a, b) => Number(b.from === b.to) - Number(a.from === a.to))
}

export interface PatternGuideView {
  part: PatternPart
  partIndex: number
  row: number
  finished: boolean
  current: PatternStep[]
  next: PatternStep[]
  nextRow: number | null
  nextPart: PatternPart | null
  position: number
  total: number
  /** 이번 단에만 해당하는 지시가 있음 */
  hasExactStep: boolean
}

export function patternGuideView(guide: PatternGuide | undefined, counters: CounterSnapshot[]): PatternGuideView | null {
  const part = activePatternPart(guide)
  if (!guide || !part) return null
  const partIndex = guide.parts.indexOf(part)
  const row = counterRow(counters.find((counter) => counter.id === guide.counterId))
  const finished = row > part.end
  const current = finished ? [] : patternStepsAt(part, row)
  const nextRow = !finished && row < part.end ? Math.max(row + 1, part.start) : null
  return {
    part, partIndex, row, finished, current,
    next: nextRow === null ? [] : patternStepsAt(part, nextRow),
    nextRow,
    nextPart: guide.parts[partIndex + 1] ?? null,
    position: Math.min(Math.max(row, part.start), part.end) - part.start + 1,
    total: part.end - part.start + 1,
    hasExactStep: current.some((step) => step.from === step.to && step.from === row),
  }
}

export function patternPartState(guide: PatternGuide): PatternPartHistory {
  return { activePartId: guide.activePartId, lastRows: Object.fromEntries(guide.parts.flatMap((part) => part.lastRow === undefined ? [] : [[part.id, part.lastRow]])) }
}

export function restorePatternPartState(guide: PatternGuide, state: PatternPartHistory): PatternGuide {
  const parts = guide.parts.map((part) => {
    const lastRow = state.lastRows[part.id]
    const next = { ...part }
    if (lastRow === undefined) delete next.lastRow
    else next.lastRow = lastRow
    return next
  })
  const activePartId = parts.some((part) => part.id === state.activePartId) ? state.activePartId : guide.activePartId
  return { ...guide, parts, activePartId, updatedAt: Date.now() }
}

export function isPatternPartHistory(value: unknown): value is PatternPartHistory {
  return isObject(value) && (value.activePartId === null || typeof value.activePartId === 'string') && isObject(value.lastRows) &&
    Object.keys(value.lastRows).length <= MAX_PATTERN_PARTS && Object.values(value.lastRows).every(isRow)
}

/** 파트 전환: 이전 파트 진행 단을 보관하고, 새 파트의 이어 뜰 단을 돌려준다. */
export function switchPatternPart(guide: PatternGuide, partId: string, currentRow: number): { guide: PatternGuide; row: number } | null {
  const target = guide.parts.find((part) => part.id === partId)
  if (!target || target.id === guide.activePartId) return null
  const parts = guide.parts.map((part) => part.id === guide.activePartId
    ? { ...part, lastRow: Math.min(part.end + 1, Math.max(part.start, currentRow)) }
    : part)
  const row = Math.min(target.end, Math.max(target.start, target.lastRow ?? target.start))
  return { guide: { ...guide, parts, activePartId: target.id, updatedAt: Date.now() }, row }
}
