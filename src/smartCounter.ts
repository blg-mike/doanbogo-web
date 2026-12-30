import type { CounterHistoryEntry, CounterKind, CounterSnapshot, CounterTaskKind, CounterTaskOccurrence, CounterTaskRule, CounterTaskStatus, ProgressGuide } from './types'
import { guideRowPosition } from './progressLines'
import { guideGeometryForRotation } from './focusGeometry'
import { DEFAULT_COUNTER_COLORS } from './designTokens'

export const MAX_COUNTER_ROW = 9999
export const MAX_COUNTER_TASK_RULES = 10
export const MAX_COUNTERS_PER_TYPE = 5
export const MAX_COUNTERS = 80
export const MAX_COUNTER_HISTORY = 200
const MAX_COUNTER_TASK_OCCURRENCES = MAX_COUNTER_ROW * MAX_COUNTER_TASK_RULES

type LegacyCounter = {
  mode?: unknown
  value?: unknown
  repeatName?: unknown
  startRow?: unknown
  repeatLength?: unknown
  repeatCount?: unknown
  taskRules?: unknown
  taskOccurrences?: unknown
}

export function createDefaultCounters(): CounterSnapshot[] {
  return []
}

export function createCounter(kind: CounterKind, name?: string): CounterSnapshot {
  const id = crypto.randomUUID()
  const color = DEFAULT_COUNTER_COLORS[kind]
  const common = { id, kind, name: name?.trim() || defaultName(kind), color, pinned: false, value: kind === 'task' || kind === 'repeat' ? 0 : 1 }
  if (kind === 'simple') return { ...common, unit: 'row', knittingMode: 'flat', firstSide: 'rs', goalAlertEnabled: true }
  if (kind === 'pattern') return { ...common, currentRow: 1, patternRow: 1, repeatLength: 1, startRow: 1, instructions: [], patternAlertEnabled: true }
  if (kind === 'repeat') return { ...common, repeatStartRow: 1, repeatEndRow: 2, repeatTarget: 5 }
  return { ...common, currentRow: 1, taskKind: 'decrease', firstTaskRow: 4, interval: 6, total: 4, completedCount: 0, nextTaskRow: 4, taskRecords: [] }
}

function defaultName(kind: CounterKind) {
  return kind === 'simple' ? '단순 카운터' : kind === 'pattern' ? '무늬 카운터' : kind === 'task' ? '줄임·늘림 카운터' : '반복 카운터'
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function integer(value: unknown, fallback: number, min = 0, max = MAX_COUNTER_ROW) {
  return Number.isSafeInteger(value) ? Math.max(min, Math.min(max, Number(value))) : fallback
}

function isLegacyCounter(value: unknown): value is LegacyCounter {
  return isObject(value) && (value.mode === 'simple' || value.mode === 'repeat')
}

function isLegacyTaskRule(value: unknown): value is CounterTaskRule {
  if (!isObject(value)) return false
  return typeof value.id === 'string' && (value.kind === 'decrease' || value.kind === 'increase') &&
    Number.isSafeInteger(value.interval) && Number(value.interval) >= 1 && Number.isSafeInteger(value.total) && Number(value.total) >= 1
}

function isLegacyOccurrence(value: unknown, ruleIds: Set<string>): value is CounterTaskOccurrence {
  return isObject(value) && typeof value.ruleId === 'string' && ruleIds.has(value.ruleId) && Number.isSafeInteger(value.occurrence) &&
    Number(value.occurrence) >= 1 && (value.status === 'done' || value.status === 'missed')
}

export function isCurrentCounterSnapshots(value: unknown): value is CounterSnapshot[] {
  if (!Array.isArray(value) || value.length > MAX_COUNTERS || !value.every(isObject)) return false
  const ids = new Set<string>()
  const counts: Record<CounterKind, number> = { simple: 0, pattern: 0, task: 0, repeat: 0 }
  for (const raw of value) {
    const counter = raw as Record<string, unknown>
    if (typeof counter.id !== 'string' || !counter.id || counter.id.length > 100 || ids.has(counter.id) ||
      !['simple', 'pattern', 'task', 'repeat'].includes(String(counter.kind)) || typeof counter.name !== 'string' || counter.name.length < 1 || counter.name.length > 100 || typeof counter.color !== 'string' || !/^#[\da-f]{6}$/i.test(counter.color) ||
      typeof counter.pinned !== 'boolean' || !Number.isSafeInteger(counter.value) || Number(counter.value) < 0 || Number(counter.value) > MAX_COUNTER_ROW ||
      (counter.linkedToId !== undefined && (typeof counter.linkedToId !== 'string' || counter.linkedToId.length > 100)) ||
      (counter.legacyOverflow !== undefined && typeof counter.legacyOverflow !== 'boolean') ||
      (counter.knittingMode !== undefined && counter.knittingMode !== 'flat' && counter.knittingMode !== 'round')) return false
    ids.add(counter.id)
    counts[counter.kind as CounterKind]++
    if (counter.kind === 'simple' && !['row', 'stitch', 'round'].includes(String(counter.unit))) return false
    if (counter.kind === 'simple' && (counter.goalRow !== undefined && counter.goalRow !== null && (!Number.isSafeInteger(counter.goalRow) || Number(counter.goalRow) < 1 || Number(counter.goalRow) > MAX_COUNTER_ROW) || counter.goalFinalSide !== undefined && counter.goalFinalSide !== 'rs' && counter.goalFinalSide !== 'ws' || counter.firstSide !== undefined && counter.firstSide !== 'rs' && counter.firstSide !== 'ws' || counter.goalAlertEnabled !== undefined && typeof counter.goalAlertEnabled !== 'boolean' || counter.goalCompleted !== undefined && typeof counter.goalCompleted !== 'boolean')) return false
    if (counter.kind === 'pattern' && (!Number.isSafeInteger(counter.currentRow) || Number(counter.currentRow) < 1 ||
      !Number.isSafeInteger(counter.patternRow) || Number(counter.patternRow) < 1 ||
      !Number.isSafeInteger(counter.repeatLength) || Number(counter.repeatLength) < 1 ||
      !Number.isSafeInteger(counter.startRow) || Number(counter.startRow) < 1 ||
      !(counter.repeatCount === undefined || counter.repeatCount === null || Number.isSafeInteger(counter.repeatCount) && Number(counter.repeatCount) >= 1) ||
      !(counter.repeatStartNumber === undefined || Number.isSafeInteger(counter.repeatStartNumber) && Number(counter.repeatStartNumber) >= 1) ||
      (counter.patternAlertEnabled !== undefined && typeof counter.patternAlertEnabled !== 'boolean') ||
      (counter.patternPreviewEnabled !== undefined && typeof counter.patternPreviewEnabled !== 'boolean') ||
      (counter.instructions !== undefined && (!Array.isArray(counter.instructions) || !counter.instructions.every((item) => isObject(item) && typeof item.id === 'string' && Number.isSafeInteger(item.row) && Number(item.row) >= 1 && typeof item.message === 'string' && item.message.length <= 2000))))) return false
    if (counter.kind === 'task' && (!['decrease', 'increase'].includes(String(counter.taskKind)) || !Number.isSafeInteger(counter.currentRow) || Number(counter.currentRow) < 1 ||
      !Number.isSafeInteger(counter.firstTaskRow) || Number(counter.firstTaskRow) < 1 || !Number.isSafeInteger(counter.interval) || Number(counter.interval) < 1 ||
      !Number.isSafeInteger(counter.total) || Number(counter.total) < 1 || !Number.isSafeInteger(counter.completedCount) || Number(counter.completedCount) < 0 ||
      !Number.isSafeInteger(counter.nextTaskRow) || Number(counter.nextTaskRow) < 1 || !Array.isArray(counter.taskRecords) ||
      !counter.taskRecords.every((item) => isObject(item) && Number.isSafeInteger(item.row) && Number(item.row) >= 1 && (item.status === 'done' || item.status === 'missed')))) return false
    if (counter.kind === 'repeat' && (counter.linkedToId !== undefined || !Number.isSafeInteger(counter.repeatStartRow) || Number(counter.repeatStartRow) < 1 || Number(counter.repeatStartRow) > MAX_COUNTER_ROW ||
      !Number.isSafeInteger(counter.repeatEndRow) || Number(counter.repeatEndRow) < Number(counter.repeatStartRow) || Number(counter.repeatEndRow) > MAX_COUNTER_ROW ||
      !Number.isSafeInteger(counter.repeatTarget) || Number(counter.repeatTarget) < 1 ||
      (Number(counter.repeatEndRow) - Number(counter.repeatStartRow) + 1) * Number(counter.repeatTarget) > MAX_COUNTER_ROW ||
      Number(counter.value) > (Number(counter.repeatEndRow) - Number(counter.repeatStartRow) + 1) * Number(counter.repeatTarget) ||
      (counter.repeatLinkedToId !== undefined && (typeof counter.repeatLinkedToId !== 'string' || counter.repeatLinkedToId.length > 100)))) return false
  }
  for (const kind of ['simple', 'pattern', 'task', 'repeat'] as const) {
    const items = value.filter((item) => (item as Record<string, unknown>).kind === kind) as Record<string, unknown>[]
    if (items.length > MAX_COUNTERS_PER_TYPE && items.filter((item) => item.legacyOverflow === true).length < items.length - MAX_COUNTERS_PER_TYPE) return false
  }
  return value.every((raw) => {
    const counter = raw as Record<string, unknown>
    return counter.linkedToId === undefined || counter.linkedToId !== counter.id && value.some((candidate) => {
      const base = candidate as Record<string, unknown>
      return base.id === counter.linkedToId && base.kind === 'simple' && base.unit === 'row'
    })
  }) && value.every((raw) => {
    const counter = raw as Record<string, unknown>
    return counter.kind !== 'repeat' || counter.repeatLinkedToId === undefined || counter.repeatLinkedToId !== counter.id && value.some((candidate) => {
      const base = candidate as Record<string, unknown>
      return base.id === counter.repeatLinkedToId && base.kind === 'simple' && base.unit === 'row' && base.linkedToId === undefined
    })
  })
}

export function isLegacyCounterSnapshots(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== 5 || !value.every(isLegacyCounter)) return false
  return value.every((raw) => {
    const counter = raw as LegacyCounter
    return Number.isSafeInteger(counter.value) && typeof counter.repeatName === 'string' && Array.isArray(counter.taskRules) && counter.taskRules.every(isLegacyTaskRule) &&
      Array.isArray(counter.taskOccurrences) && counter.taskOccurrences.every((item) => isLegacyOccurrence(item, new Set((counter.taskRules as CounterTaskRule[]).map((rule) => rule.id))))
  })
}

export function isCounterSnapshots(value: unknown): value is CounterSnapshot[] {
  return isCurrentCounterSnapshots(value) || isLegacyCounterSnapshots(value)
}

function migrateLegacyCounters(value: unknown): CounterSnapshot[] {
  if (!Array.isArray(value) || !value.length || !value.every(isLegacyCounter)) return []
  const entries = value as LegacyCounter[]
  const isUnusedDefaults = entries.every((entry) => entry.mode === 'simple' && entry.value === 0 && (!Array.isArray(entry.taskRules) || !entry.taskRules.length))
  if (isUnusedDefaults) return []
  const result: CounterSnapshot[] = []
  entries.forEach((entry, index) => {
    const sourceId = 'legacy-counter-' + index
    const valueNumber = integer(entry.value, entry.mode === 'repeat' ? 1 : 0, entry.mode === 'repeat' ? 1 : 0)
    if (entry.mode === 'simple') {
       result.push({ id: sourceId, kind: 'simple', name: '카운터 ' + (index + 1), color: DEFAULT_COUNTER_COLORS.simple, pinned: false, value: valueNumber, unit: 'row', knittingMode: 'flat' })
      return
    }
    const oldRules = Array.isArray(entry.taskRules) ? entry.taskRules.filter(isLegacyTaskRule).slice(0, MAX_COUNTER_TASK_RULES) : []
    const ruleIds = new Set(oldRules.map((rule) => rule.id))
    const oldOccurrences = Array.isArray(entry.taskOccurrences) ? entry.taskOccurrences.filter((item) => isLegacyOccurrence(item, ruleIds)) : []
    const repeatLength = integer(entry.repeatLength, 12, 1)
    const startRow = integer(entry.startRow, 1, 1)
    const offset = Math.max(0, valueNumber - startRow)
    const baseId = sourceId + '-row'
    result.push({ id: baseId, kind: 'simple', name: (typeof entry.repeatName === 'string' && entry.repeatName.trim() || '무늬') + ' 단', color: DEFAULT_COUNTER_COLORS.simple, pinned: false, value: valueNumber, unit: 'row' })
    const pattern: CounterSnapshot = {
      id: sourceId, kind: 'pattern', name: typeof entry.repeatName === 'string' && entry.repeatName.trim() ? entry.repeatName.trim().slice(0, 100) : '무늬', color: DEFAULT_COUNTER_COLORS.pattern,
      pinned: false, linkedToId: baseId, value: offset % repeatLength + 1, currentRow: valueNumber, patternRow: offset % repeatLength + 1,
      repeatLength, startRow, ...(Number.isSafeInteger(entry.repeatCount) && Number(entry.repeatCount) > 0 ? { repeatCount: Number(entry.repeatCount) } : {}), instructions: [],
    }
    result.push(pattern)
    for (const rule of oldRules) {
      const records = oldOccurrences.filter((item) => item.ruleId === rule.id).map((item) => ({ row: item.occurrence * rule.interval, status: item.status }))
      const nextTaskRow = rule.interval + Math.max(0, Math.ceil((valueNumber - rule.interval) / rule.interval)) * rule.interval
      const taskId = sourceId + '-task-' + rule.id
      result.push({
        id: taskId, kind: 'task', name: (rule.kind === 'decrease' ? '줄임' : '늘림') + ' ' + (result.filter((item) => item.kind === 'task' && item.taskKind === rule.kind).length + 1), color: DEFAULT_COUNTER_COLORS.task,
        pinned: false, linkedToId: baseId, value: records.filter((item) => item.status === 'done').length,
        currentRow: valueNumber, taskKind: rule.kind, firstTaskRow: rule.interval, interval: rule.interval, total: rule.total,
        completedCount: records.filter((item) => item.status === 'done').length, nextTaskRow, taskRecords: records,
      })
    }
    // The old counter advanced from the currently displayed row after completion.
    if (pattern.repeatCount !== undefined && pattern.repeatCount !== null) pattern.repeatStartNumber = 1
  })
  const counts = { simple: 0, pattern: 0, task: 0, repeat: 0 }
  result.forEach((counter) => {
    counts[counter.kind]++
    if (counts[counter.kind] > MAX_COUNTERS_PER_TYPE) counter.legacyOverflow = true
  })
  return result
}

function normalizeNewCounter(value: unknown): CounterSnapshot | null {
  if (!isObject(value) || !['simple', 'pattern', 'task', 'repeat'].includes(String(value.kind))) return null
  const kind = value.kind as CounterKind
  const id = typeof value.id === 'string' && value.id ? value.id.slice(0, 100) : crypto.randomUUID()
  const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 100) : defaultName(kind)
  const common: CounterSnapshot = {
    id, kind, name, color: typeof value.color === 'string' && /^#[\da-f]{6}$/i.test(value.color) ? value.color : DEFAULT_COUNTER_COLORS[kind], pinned: value.pinned === true,
    value: integer(value.value, kind === 'pattern' ? 1 : 0, 0),
    ...(kind !== 'repeat' && typeof value.linkedToId === 'string' ? { linkedToId: value.linkedToId.slice(0, 100) } : {}),
    ...(value.legacyOverflow === true ? { legacyOverflow: true } : {}),
  }
  if (kind === 'simple') return {
    ...common,
    unit: 'row',
    knittingMode: value.knittingMode === 'round' ? 'round' : 'flat',
    ...(value.goalRow === null ? { goalRow: null } : Number.isSafeInteger(value.goalRow) && Number(value.goalRow) > 0 ? { goalRow: integer(value.goalRow, 1, 1) } : {}),
    ...(value.goalFinalSide === 'rs' || value.goalFinalSide === 'ws' ? { goalFinalSide: value.goalFinalSide } : {}),
    firstSide: value.firstSide === 'ws' ? 'ws' : 'rs',
    goalAlertEnabled: value.goalAlertEnabled !== false,
    goalCompleted: value.goalCompleted === true,
  }
  if (kind === 'pattern') {
    const repeatLength = integer(value.repeatLength, 1, 1)
    const instructions = Array.isArray(value.instructions) ? value.instructions.filter((item) => isObject(item) && typeof item.id === 'string' && Number.isSafeInteger(item.row) && Number(item.row) >= 1 && typeof item.message === 'string').slice(0, 40).map((item) => ({ id: String(item.id).slice(0, 100), row: integer(item.row, 1, 1), message: String(item.message).slice(0, 2000) })) : []
    return { ...common, value: integer(value.value, 1, 1), currentRow: integer(value.currentRow, 1, 1), patternRow: integer(value.patternRow, 1, 1, repeatLength), repeatLength, startRow: integer(value.startRow, 1, 1), ...(Number.isSafeInteger(value.repeatStartNumber) && Number(value.repeatStartNumber) > 0 ? { repeatStartNumber: integer(value.repeatStartNumber, 1, 1) } : {}), ...(value.repeatCount === null ? { repeatCount: null } : Number.isSafeInteger(value.repeatCount) ? { repeatCount: integer(value.repeatCount, 1, 1) } : {}), patternAlertEnabled: value.patternAlertEnabled !== false, patternPreviewEnabled: value.patternPreviewEnabled === true, instructions }
  }
  if (kind === 'repeat') {
    const repeatStartRow = integer(value.repeatStartRow, 1, 1)
    const repeatEndRow = integer(value.repeatEndRow, Math.min(MAX_COUNTER_ROW, repeatStartRow + 1), repeatStartRow)
    const rangeLength = repeatEndRow - repeatStartRow + 1
    const repeatTarget = integer(value.repeatTarget, 5, 1, Math.floor(MAX_COUNTER_ROW / rangeLength))
    const totalRows = rangeLength * repeatTarget
    return {
      ...common,
      value: integer(value.value, 0, 0, totalRows),
      repeatStartRow,
      repeatEndRow,
      repeatTarget,
      ...(Number.isSafeInteger(value.repeatRowOffset) && value.repeatRowOffset !== 0 ? { repeatRowOffset: integer(value.repeatRowOffset, 0, -MAX_COUNTER_ROW) } : {}),
      ...(typeof value.repeatLinkedToId === 'string' ? { repeatLinkedToId: value.repeatLinkedToId.slice(0, 100) } : {}),
    }
  }
  const taskKind: CounterTaskKind = value.taskKind === 'increase' ? 'increase' : 'decrease'
  const taskRecords = Array.isArray(value.taskRecords) ? value.taskRecords.filter((item) => isObject(item) && Number.isSafeInteger(item.row) && Number(item.row) > 0 && (item.status === 'done' || item.status === 'missed')).slice(-MAX_COUNTER_TASK_OCCURRENCES).map((item) => ({ row: integer(item.row, 1, 1), status: item.status as CounterTaskStatus })) : []
  const completedCount = integer(value.completedCount, taskRecords.filter((item) => item.status === 'done').length)
  return { ...common, value: completedCount, currentRow: integer(value.currentRow, 1, 1), taskKind, firstTaskRow: integer(value.firstTaskRow, 1, 1), interval: integer(value.interval, 1, 1), total: integer(value.total, 1, 1), completedCount, nextTaskRow: integer(value.nextTaskRow, 1, 1), taskRecords }
}

export function normalizeCounterSnapshots(value: unknown): CounterSnapshot[] {
  if (!Array.isArray(value)) return []
  const legacy = value.some(isLegacyCounter)
  if (legacy) return migrateLegacyCounters(value)
  const result: CounterSnapshot[] = []
  const ids = new Set<string>()
  for (const candidate of value.slice(0, MAX_COUNTERS)) {
    const counter = normalizeNewCounter(candidate)
    if (!counter || ids.has(counter.id)) continue
    ids.add(counter.id)
    result.push(counter)
  }
  return result.map((counter) => ({
    ...counter,
    ...(counter.linkedToId && !result.some((base) => base.id === counter.linkedToId && base.kind === 'simple' && base.unit === 'row') ? { linkedToId: undefined } : {}),
    ...(counter.kind === 'repeat' && counter.repeatLinkedToId && !result.some((base) => base.id === counter.repeatLinkedToId && base.kind === 'simple' && base.unit === 'row' && !base.linkedToId) ? { repeatLinkedToId: undefined } : {}),
  }))
}

export function repeatCounterProgress(counter: CounterSnapshot) {
  if (counter.kind !== 'repeat') return null
  const startRow = counter.repeatStartRow ?? 1
  const endRow = counter.repeatEndRow ?? startRow
  const target = counter.repeatTarget ?? 1
  const rangeLength = endRow - startRow + 1
  const totalRows = rangeLength * target
  const completedRows = Math.min(counter.value, totalRows)
  const complete = completedRows >= totalRows
  return { startRow, endRow, target, rangeLength, totalRows, completedRows, completedRepeats: Math.floor(completedRows / rangeLength), currentRepeat: Math.min(target, Math.floor(completedRows / rangeLength) + 1), nextRow: complete ? null : startRow + completedRows % rangeLength, complete }
}

/** 연결된 카운터가 따르는 지금 뜨는 단. 목표 단까지 끝냈으면 그다음 단으로 본다. */
export function linkedCounterRow(counters: CounterSnapshot[], counter: CounterSnapshot) {
  const baseId = counter.kind === 'repeat' ? counter.repeatLinkedToId : counter.linkedToId
  const base = baseId ? counters.find((item) => item.id === baseId && item.kind === 'simple') : undefined
  return base ? groupRow(base) : undefined
}

function groupRow(base: CounterSnapshot) {
  return base.goalCompleted ? base.value + 1 : base.value
}

export type CounterProgressState =
  | { kind: 'count'; value: number }
  | { kind: 'waiting'; row: number }
  | { kind: 'pattern'; row: number; length: number }
  | { kind: 'task'; phase: 'next' | 'now' | 'complete'; row: number; completed: number; total: number }
  | { kind: 'repeat'; row: number | null; current: number; target: number }

/** 푸터·목록·설정이 함께 쓰는 진행 상태. 줄임·늘림은 실제로 끝낸 횟수만 센다. */
export function counterProgressState(counters: CounterSnapshot[], counter: CounterSnapshot): CounterProgressState {
  const row = linkedCounterRow(counters, counter)
  if (counter.kind === 'pattern') {
    if (row !== undefined && row < (counter.startRow ?? 1)) return { kind: 'waiting', row: counter.startRow ?? 1 }
    return { kind: 'pattern', row: counter.patternRow ?? 1, length: counter.repeatLength ?? 1 }
  }
  if (counter.kind === 'repeat') {
    const progress = repeatCounterProgress(counter)!
    if (row !== undefined && !counter.value && row < progress.startRow) return { kind: 'waiting', row: progress.startRow }
    return { kind: 'repeat', row: progress.nextRow, current: progress.currentRepeat, target: progress.target }
  }
  if (counter.kind === 'task') {
    const total = counter.total ?? 1
    const completed = Math.min(total, counter.completedCount ?? 0)
    const next = settleTask(counter, row).nextTaskRow ?? 1
    return { kind: 'task', phase: completed >= total ? 'complete' : next === row ? 'now' : 'next', row: next, completed, total }
  }
  return { kind: 'count', value: counter.value }
}

type TaskRecords = NonNullable<CounterSnapshot['taskRecords']>

function withTaskProgress(counter: CounterSnapshot, completed: number, nextTaskRow: number, taskRecords: TaskRecords): CounterSnapshot {
  return { ...counter, value: completed, completedCount: completed, nextTaskRow: Math.max(1, Math.min(MAX_COUNTER_ROW, nextTaskRow)), taskRecords: taskRecords.slice(-MAX_COUNTER_TASK_OCCURRENCES) }
}

/** 이미 기록했거나 지나간 단을 건너뛰어 다음 작업 단을 맞춘다. */
function settleTask(counter: CounterSnapshot, row?: number): CounterSnapshot {
  if (counter.kind !== 'task' || (counter.completedCount ?? 0) >= (counter.total ?? 1)) return counter
  const interval = counter.interval ?? 1
  const recorded = new Set((counter.taskRecords ?? []).map((item) => item.row))
  let next = counter.nextTaskRow ?? counter.firstTaskRow ?? 1
  while (recorded.has(next) || row !== undefined && next < row) next += interval
  return { ...counter, nextTaskRow: Math.min(MAX_COUNTER_ROW, next) }
}

/** 연결된 단이 from에서 to로 바뀔 때 지나온 작업은 완료로, 되돌아간 작업은 아직 안 한 것으로 맞춘다. */
function moveTaskCounter(counter: CounterSnapshot, from: number, to: number): CounterSnapshot {
  const interval = counter.interval ?? 1
  const total = counter.total ?? 1
  let records = [...(counter.taskRecords ?? [])]
  let completed = counter.completedCount ?? 0
  let next = counter.nextTaskRow ?? counter.firstTaskRow ?? 1
  if (to < from) {
    // 지금 서 있던 단에서 끝낸 작업도 다시 뜨게 되므로 함께 뺀다. 더 앞 단을 미리 끝낸 기록은 둔다.
    const removed = records.filter((item) => item.row >= to && item.row <= from)
    records = records.filter((item) => item.row < to || item.row > from)
    completed = Math.max(0, completed - removed.filter((item) => item.status === 'done').length)
    const earliest = Math.max(counter.firstTaskRow ?? 1, to)
    while (next - interval >= earliest) next -= interval
    next = Math.min(next, ...removed.map((item) => item.row))
  } else {
    const recorded = new Set(records.map((item) => item.row))
    let last = next
    while (completed < total && next < to) {
      if (next >= from && !recorded.has(next)) {
        records.push({ row: next, status: 'done' })
        completed += 1
      }
      last = next
      next += interval
    }
    if (completed >= total) next = last
  }
  return { ...settleTask(withTaskProgress(counter, completed, next, records), to), currentRow: to }
}

/** 시작 단·간격·횟수 설정을 진행 상태에 반영한다. row가 있으면 이미 지난 작업 단을 완료로 센다. */
export function applyTaskSettings(counter: CounterSnapshot, previous?: CounterSnapshot, row?: number): CounterSnapshot {
  if (counter.kind !== 'task') return counter
  const first = counter.firstTaskRow ?? 1
  const interval = counter.interval ?? 1
  if (previous && previous.firstTaskRow === counter.firstTaskRow && previous.interval === counter.interval) {
    if (row !== undefined && previous.linkedToId !== counter.linkedToId) return alignCounterToRow(counter, row)
    const settled = settleTask(counter, row)
    return row === undefined ? settled : { ...settled, currentRow: row }
  }
  if (row !== undefined) return moveTaskCounter(withTaskProgress(counter, 0, first, []), 1, row)
  const completed = Math.min(counter.total ?? 1, counter.completedCount ?? 0)
  return withTaskProgress(counter, completed, first + interval * completed, Array.from({ length: completed }, (_, index) => ({ row: first + interval * index, status: 'done' as const })).filter((item) => item.row <= MAX_COUNTER_ROW))
}

/** 단 카운터에 새로 연결할 때 현재 횟수는 두고 위치만 맞춘다. */
export function alignCounterToRow(counter: CounterSnapshot, row: number): CounterSnapshot {
  if (counter.kind === 'pattern') return { ...counter, currentRow: row }
  if (counter.kind === 'repeat') return moveRepeatCounter(counter, row, row)
  if (counter.kind !== 'task') return counter
  // 다른 기준에서 멀리 가 있던 다음 작업 단은 새 기준의 단부터 다시 찾는다.
  const interval = counter.interval ?? 1
  const first = counter.firstTaskRow ?? 1
  const nextTaskRow = first + Math.max(0, Math.ceil((row - first) / interval)) * interval
  return { ...settleTask({ ...counter, nextTaskRow }, row), currentRow: row }
}

/** 반복 범위 설정을 진행 상태에 반영한다. 연결된 반복은 기준 단에서 지나온 단을 센다. */
export function applyRepeatSettings(counter: CounterSnapshot, previous?: CounterSnapshot, row?: number): CounterSnapshot {
  if (counter.kind !== 'repeat' || row === undefined) return counter
  if (previous && previous.repeatStartRow === counter.repeatStartRow && previous.repeatEndRow === counter.repeatEndRow) return alignCounterToRow(counter, row)
  return moveRepeatCounter({ ...counter, value: 0, repeatRowOffset: undefined }, 1, row)
}

function moveRepeatCounter(counter: CounterSnapshot, from: number, to: number): CounterSnapshot {
  const progress = repeatCounterProgress(counter)
  if (!progress) return counter
  const offset = counter.repeatRowOffset ?? 0
  const started = counter.value > 0 || offset !== 0
  // 아직 시작하지 않은 반복은 시작 단에 닿을 때부터 센다.
  if (!started && to <= Math.max(from, progress.startRow)) return counter
  const reached = counter.value + offset + to - (started ? from : Math.max(from, progress.startRow))
  const value = Math.max(0, Math.min(progress.totalRows, reached))
  return { ...counter, value, repeatRowOffset: reached - value || undefined }
}

function movePatternCounter(counter: CounterSnapshot, from: number, to: number): CounterSnapshot {
  const start = counter.startRow ?? 1
  const length = counter.repeatLength ?? 1
  const offset = to < start ? 0 : from < start ? to - start : (counter.patternRow ?? 1) - 1 + to - from
  const patternRow = ((offset % length) + length) % length + 1
  return { ...counter, currentRow: to, patternRow, value: patternRow }
}

export type RepeatCounterStepBlockReason = 'missing' | 'minimum' | 'complete' | 'missing-base' | 'base-complete' | 'base-limit'

export function repeatCounterStepBlock(counters: CounterSnapshot[], counterId: string, direction: -1 | 1): RepeatCounterStepBlockReason | null {
  const repeat = counters.find((counter) => counter.id === counterId && counter.kind === 'repeat')
  if (!repeat || repeat.kind !== 'repeat') return 'missing'
  if (direction < 0) return repeat.value ? null : 'minimum'
  if (repeatCounterProgress(repeat)?.complete) return 'complete'
  const base = repeat.repeatLinkedToId ? counters.find((counter) => counter.id === repeat.repeatLinkedToId && counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId) : undefined
  if (repeat.repeatLinkedToId && !base) return 'missing-base'
  if (base?.kind === 'simple' && (base.goalCompleted || base.goalRow != null && base.value >= base.goalRow)) return 'base-complete'
  if (base?.kind === 'simple' && base.value >= MAX_COUNTER_ROW) return 'base-limit'
  return null
}

export function stepRepeatCounter(counters: CounterSnapshot[], counterId: string, direction: -1 | 1): { counters: CounterSnapshot[]; blocked: RepeatCounterStepBlockReason | null } {
  const repeat = counters.find((counter) => counter.id === counterId && counter.kind === 'repeat')
  if (!repeat || repeat.kind !== 'repeat') return { counters, blocked: 'missing' }
  const blocked = repeatCounterStepBlock(counters, counterId, direction)
  if (blocked) return { counters, blocked }
  if (direction < 0) return { counters: counters.map((counter) => counter.id === repeat.id ? { ...counter, value: counter.value - 1, repeatRowOffset: undefined } : counter), blocked: null }
  return {
    counters: counters.map((counter) => counter.id === repeat.id
      ? { ...counter, value: counter.value + 1 }
      : counter.id === repeat.repeatLinkedToId && counter.kind === 'simple' ? { ...counter, value: counter.value + 1 } : counter),
    blocked: null,
  }
}

function trimDoneRecords(records: TaskRecords, excess: number): TaskRecords {
  if (excess <= 0) return [...records]
  const removed = new Set(records.filter((item) => item.status === 'done').sort((a, b) => b.row - a.row).slice(0, excess))
  return records.filter((item) => !removed.has(item))
}

export function stepAuxiliaryCounter(counters: CounterSnapshot[], counterId: string, direction: -1 | 1) {
  const selected = counters.find((counter) => counter.id === counterId)
  if (!selected || selected.kind === 'repeat') return { counters, blocked: 'missing' as const }
  if (selected.kind === 'simple') {
    if (direction < 0 && selected.value <= 1) return { counters, blocked: 'minimum' as const }
    const value = Math.min(MAX_COUNTER_ROW, selected.value + direction)
    if (value === selected.value) return { counters, blocked: 'maximum' as const }
    // 다른 카운터가 함께 진행하는 단 카운터는 묶음 전체를 옮긴다.
    if (!selected.linkedToId && selected.unit === 'row') return { counters: setCounterGroupRow(counters, selected.id, value), blocked: null }
    return { counters: counters.map((counter) => counter.id === selected.id ? { ...counter, value } : counter), blocked: null }
  }
  if (selected.kind === 'pattern') {
    const length = selected.repeatLength ?? 1
    const current = selected.patternRow ?? 1
    const patternRow = direction > 0 ? current % length + 1 : (current - 2 + length) % length + 1
    return { counters: counters.map((counter) => counter.id === selected.id ? { ...counter, value: patternRow, patternRow } : counter), blocked: null }
  }
  const completedCount = Math.min(selected.total ?? 1, selected.completedCount ?? 0)
  const mainRow = linkedCounterRow(counters, selected)
  // 총 횟수를 끝낸 횟수보다 줄였다면 넘치는 완료 기록은 뒤에서부터 뺀다.
  const records = trimDoneRecords(selected.taskRecords ?? [], (selected.completedCount ?? 0) - completedCount)
  const interval = selected.interval ?? 1
  const replace = (next: CounterSnapshot) => ({ counters: counters.map((counter) => counter.id === selected.id ? next : counter), blocked: null })
  if (direction > 0) {
    if (completedCount >= (selected.total ?? 0)) return { counters, blocked: 'maximum' as const }
    const settled = settleTask(selected, mainRow)
    let row = settled.nextTaskRow ?? 1
    // 지난 단에서 못 한 작업을 채우되, 지금 할 작업이 있으면 그것부터 센다.
    const missed = mainRow === undefined || row === mainRow ? -1 : records.findLastIndex((item) => item.status === 'missed' && item.row < mainRow)
    let next = row
    if (missed >= 0) {
      row = records[missed].row
      records[missed] = { row, status: 'done' }
    } else {
      records.push({ row, status: 'done' })
      if (completedCount + 1 < (selected.total ?? 0)) next = row + interval
    }
    return replace(settleTask(withTaskProgress(selected, completedCount + 1, next, records), mainRow))
  }
  if (completedCount <= 0) return { counters, blocked: 'minimum' as const }
  let lastDone = -1
  records.forEach((item, index) => { if (item.status === 'done' && (lastDone < 0 || item.row >= records[lastDone].row)) lastDone = index })
  const row = lastDone < 0 ? undefined : records[lastDone].row
  let next = selected.nextTaskRow ?? selected.firstTaskRow ?? 1
  if (row === undefined) next = Math.max(selected.firstTaskRow ?? 1, next - interval)
  else if (mainRow !== undefined && row < mainRow) records[lastDone] = { row, status: 'missed' }
  else {
    records.splice(lastDone, 1)
    next = row
  }
  return replace(settleTask(withTaskProgress(selected, completedCount - 1, next, records), mainRow))
}

/** 설정만 복제한다. row는 연결된 단 카운터의 현재 단이다. */
export function duplicateCounterSnapshot(counter: CounterSnapshot, name: string, row?: number): CounterSnapshot {
  const copy = { ...counter, id: crypto.randomUUID(), name, pinned: false }
  if (counter.kind === 'simple') return { ...copy, value: 1, goalCompleted: false }
  if (counter.kind === 'pattern') return setPatternCounterStartRow({ ...copy, value: 1, currentRow: row ?? 1, patternRow: 1, instructions: counter.instructions?.map((item) => ({ ...item })) }, counter.startRow ?? 1)
  if (counter.kind === 'task') return applyTaskSettings({ ...copy, value: 0, completedCount: 0, currentRow: 1, taskRecords: [] }, undefined, row)
  return applyRepeatSettings({ ...copy, value: 0, repeatRowOffset: undefined }, undefined, row)
}

export function setPatternCounterStartRow(counter: CounterSnapshot, startRow: number) {
  if (counter.kind !== 'pattern') return counter
  const currentRow = counter.currentRow ?? 1
  const repeatLength = counter.repeatLength ?? 1
  const patternRow = !counter.linkedToId ? Math.min(repeatLength, counter.patternRow ?? 1) : currentRow < startRow ? 1 : ((currentRow - startRow) % repeatLength) + 1
  return { ...counter, startRow, patternRow, value: patternRow }
}

/** 앞으로 할 작업 단 */
export function taskSchedule(counter: CounterSnapshot, count = 4) {
  if (counter.kind !== 'task') return []
  const first = counter.nextTaskRow ?? counter.firstTaskRow ?? 1
  const interval = counter.interval ?? 1
  const total = counter.total ?? count
  return Array.from({ length: Math.min(count, Math.max(0, total - (counter.completedCount ?? 0))) }, (_, index) => first + interval * index).filter((row) => row <= MAX_COUNTER_ROW)
}

export type CounterGoalMismatch =
  | { kind: 'short' | 'long'; last: number; goal: number; rows: number }
  | { kind: 'pattern'; goal: number; row: number; length: number }
  | { kind: 'before'; start: number; goal: number }

/** 연결된 카운터가 끝나는 단과 기준 카운터의 목표단이 다르면 그 차이를 돌려준다. */
export function counterGoalMismatch(counters: CounterSnapshot[], counter: CounterSnapshot): CounterGoalMismatch | null {
  const baseId = counter.kind === 'repeat' ? counter.repeatLinkedToId : counter.linkedToId
  const goal = baseId ? counters.find((item) => item.id === baseId && item.kind === 'simple')?.goalRow : undefined
  const row = linkedCounterRow(counters, counter)
  if (!goal || row === undefined) return null
  if (counter.kind === 'pattern') {
    const start = counter.startRow ?? 1
    const length = counter.repeatLength ?? 1
    if (goal < start) return { kind: 'before', start, goal }
    const offset = row < start ? goal - start : (counter.patternRow ?? 1) - 1 + goal - row
    const patternRow = (offset % length + length) % length + 1
    return patternRow === length ? null : { kind: 'pattern', goal, row: patternRow, length }
  }
  const last = counter.kind === 'task' ? lastTaskRow(counter, row) : counter.kind === 'repeat' ? lastRepeatRow(counter, row) : goal
  return last === goal ? null : { kind: last > goal ? 'short' : 'long', last, goal, rows: Math.abs(last - goal) }
}

function lastTaskRow(counter: CounterSnapshot, row: number) {
  const interval = counter.interval ?? 1
  const remaining = (counter.total ?? 1) - (counter.completedCount ?? 0)
  if (remaining > 0) return (settleTask(counter, row).nextTaskRow ?? 1) + (remaining - 1) * interval
  const recorded = (counter.taskRecords ?? []).map((item) => item.row)
  return recorded.length ? Math.max(...recorded) : (counter.firstTaskRow ?? 1) + ((counter.total ?? 1) - 1) * interval
}

function lastRepeatRow(counter: CounterSnapshot, row: number) {
  const progress = repeatCounterProgress(counter)!
  if (row < progress.startRow || progress.complete) return progress.startRow + progress.totalRows - 1
  return row + progress.totalRows - progress.completedRows - 1
}

/** 단 카운터와 함께 진행하는 카운터를 from단에서 to단으로 옮긴다. */
function moveLinkedCounters(counters: CounterSnapshot[], baseCounterId: string, from: number, to: number): CounterSnapshot[] {
  return counters.map((counter) => {
    if (counter.kind === 'repeat') return counter.repeatLinkedToId === baseCounterId ? moveRepeatCounter(counter, from, to) : counter
    if (counter.linkedToId !== baseCounterId) return counter
    if (counter.kind === 'pattern') return movePatternCounter(counter, from, to)
    if (counter.kind === 'task') return moveTaskCounter(counter, from, to)
    return { ...counter, value: Math.max(Math.min(1, counter.value), Math.min(MAX_COUNTER_ROW, counter.value + to - from)) }
  })
}

export function advanceLinkedCounters(counters: CounterSnapshot[], baseCounterId: string, row: number): CounterSnapshot[] {
  return moveLinkedCounters(counters, baseCounterId, row, row + 1).map((counter) => counter.id === baseCounterId ? { ...counter, value: Math.min(MAX_COUNTER_ROW, counter.value + 1) } : counter)
}

export function setCounterGroupRow(counters: CounterSnapshot[], baseCounterId: string, nextRow: number): CounterSnapshot[] {
  const base = counters.find((counter) => counter.id === baseCounterId)
  if (!base || base.kind !== 'simple' || base.unit !== 'row' || base.linkedToId) return counters
  const boundedRow = Math.max(1, Math.min(MAX_COUNTER_ROW, Math.trunc(nextRow)))
  return moveLinkedCounters(counters, baseCounterId, groupRow(base), boundedRow).map((counter) => counter.id === baseCounterId ? { ...counter, value: boundedRow, ...(counter.goalCompleted ? { goalCompleted: false } : {}) } : counter)
}

export function counterSideForRow(counter: CounterSnapshot, row: number): 'rs' | 'ws' {
  if (counter.knittingMode === 'round') return 'rs'
  const target = counter.goalRow && counter.goalFinalSide ? counter.goalRow : 1
  const endSide = counter.goalRow && counter.goalFinalSide ? counter.goalFinalSide : counter.firstSide ?? 'rs'
  return Math.abs(target - row) % 2 === 0 ? endSide : endSide === 'rs' ? 'ws' : 'rs'
}

export function counterAlertState(counters: CounterSnapshot[], baseId?: string, previewEnabled = false) {
  const base = counters.find((counter) => counter.id === baseId && counter.kind === 'simple' && counter.unit === 'row') ?? counters.find((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
  if (!base || base.kind !== 'simple') return { key: '', messages: [] as string[], alerts: [] as { counterId: string; message: string }[] }
  const row = groupRow(base)
  const related = counters.filter((counter) => counter.linkedToId === base.id)
  const alerts: { counterId: string; message: string }[] = []
  if (base.goalCompleted && base.goalAlertEnabled !== false) alerts.push({ counterId: base.id, message: '목표 ' + base.goalRow + '단을 완료했어요.' })
  related.forEach((counter) => {
    if (counter.kind === 'task' && (
      counter.taskRecords?.some((record) => record.row === row && record.status === 'done') ||
      counter.nextTaskRow === row && (counter.completedCount ?? 0) < (counter.total ?? 0)
    )) alerts.push({ counterId: counter.id, message: counter.name + ' · ' + (counter.taskKind === 'increase' ? '늘림' : '줄임') + ' 작업 단이에요.' })
    if (counter.kind === 'pattern' && row >= (counter.startRow ?? 1)) {
      const patternRow = counter.patternRow ?? 1
      if (counter.patternAlertEnabled !== false && patternRow === 1) alerts.push({ counterId: counter.id, message: counter.name + ' · 무늬 반복 단이에요.' })
      counter.instructions?.forEach((item) => { if (item.row === patternRow && item.message.trim()) alerts.push({ counterId: counter.id, message: counter.name + ' · ' + item.message.trim() }) })
    }
  })
  if (previewEnabled && !base.goalCompleted) {
    if (base.goalRow === row + 1 && base.goalAlertEnabled !== false) alerts.push({ counterId: base.id, message: '다음 단에 목표 ' + base.goalRow + '단이에요.' })
    related.forEach((counter) => {
      if (counter.kind === 'task' && counter.nextTaskRow === row + 1 && (counter.completedCount ?? 0) < (counter.total ?? 0)) alerts.push({ counterId: counter.id, message: '다음 단에 ' + counter.name + ' ' + (counter.taskKind === 'increase' ? '늘림' : '줄임') + ' 작업이 있어요.' })
      if (counter.kind === 'pattern' && counter.patternAlertEnabled !== false && (row + 1 === (counter.startRow ?? 1) || row >= (counter.startRow ?? 1) && (counter.patternRow ?? 1) === (counter.repeatLength ?? 1))) alerts.push({ counterId: counter.id, message: '다음 단에 ' + counter.name + ' 무늬단이 시작돼요.' })
    })
  }
  const messages = alerts.map((alert) => alert.message)
  return { key: messages.length ? base.id + ':' + row + ':' + messages.join('|') : '', messages, alerts }
}

export function findCounterRewindCheckpoint(history: CounterHistoryEntry[], counters: CounterSnapshot[], baseId: string, targetRow: number) {
  const base = counters.find((counter) => counter.id === baseId)
  if (!base || base.kind !== 'simple' || targetRow < 1 || targetRow > base.value || targetRow === base.value && !base.goalCompleted) return undefined
  const duplicateName = counters.filter((counter) => counter.kind === 'simple' && counter.unit === 'row' && counter.name === base.name).length > 1
  const recent = [...history].reverse()
  const checkpoint = recent.find((entry) => {
    if (entry.actualRow !== targetRow || !(entry.label.endsWith('단 완료') || entry.label.endsWith('목표 완료'))) return false
    const savedBase = entry.counters.find((counter) => counter.id === baseId)
    if (!savedBase || savedBase.kind !== 'simple' || savedBase.value !== targetRow) return false
    if (entry.baseCounterId !== undefined) return entry.baseCounterId === baseId
    return !duplicateName && entry.label.startsWith(base.name + ' · ')
  })
  const latestCorrection = recent.find((entry) => {
    if (entry.label !== base.name + ' 숫자 보정') return false
    if (entry.baseCounterId !== undefined) return entry.baseCounterId === baseId
    const savedBase = entry.counters.find((counter) => counter.id === baseId)
    return savedBase?.kind === 'simple' && savedBase.value !== base.value
  })
  return checkpoint && (!latestCorrection || history.indexOf(checkpoint) > history.indexOf(latestCorrection)) ? checkpoint : undefined
}

export function maxCountersForType(counters: CounterSnapshot[], kind: CounterKind) {
  return counters.filter((counter) => counter.kind === kind).length
}

export function guidePositionForRow(guide: ProgressGuide, row: number) {
  const effectiveRow = row - (guide.counterRowOffset ?? 0)
  const region = guide.chartRegion
  if (!region) return guideRowPosition(guide, effectiveRow)
  if (region.rowRanges?.length) return guideGeometryForRotation(guide, row, region.analysisRotation ?? 0).position
  const rowCount = Math.max(1, region.lastRow - region.firstRow + 1)
  let index = effectiveRow - region.startCounterRow
  if (region.repeat) index = ((index % rowCount) + rowCount) % rowCount
  else index = Math.max(0, Math.min(rowCount - 1, index))
  if (region.rowPositions?.length === rowCount) return Math.min(1, Math.max(0, region.rowPositions[index] + (guide.positionOffset ?? 0)))
  const fraction = rowCount < 2 ? 0 : index / (rowCount - 1)
  const direction = region.direction === 'bottom-to-top' ? 1 - fraction : fraction
  return Math.min(1, Math.max(0, region.y + region.height * direction + (guide.positionOffset ?? 0)))
}

export function progressGuideForCounter(guide: ProgressGuide, counter: CounterSnapshot, previousRow?: number): ProgressGuide {
  const row = counter.kind === 'simple' ? counter.value : counter.currentRow ?? 1
  const rowDelta = previousRow === undefined ? undefined : row - previousRow
  const advanceCalibratedGuide = (target: ProgressGuide) => {
    if (target.chartRegion?.rowRanges?.length) return target.position
    if (rowDelta === undefined || target.chartRegion || target.rowSpacing === undefined || !target.rowSpacingDirection) return guidePositionForRow(target, row)
    return Math.min(1, Math.max(0, target.position + rowDelta * target.rowSpacing * (target.rowSpacingDirection === 'down' ? 1 : -1)))
  }
  const position = advanceCalibratedGuide(guide)
  const rotationPositions = guide.rotationPositions ? { ...guide.rotationPositions } : undefined
  if (rotationPositions) {
    for (const key of Object.keys(rotationPositions) as ('0' | '90' | '180' | '270')[]) {
      const entry = rotationPositions[key]
      if (entry) {
        const oriented = { ...guide, ...entry }
        const position = advanceCalibratedGuide(oriented)
        rotationPositions[key] = { ...entry, position, ...(entry.rowSpacingStartRow === undefined ? {} : { rowSpacingStartRow: row - (guide.counterRowOffset ?? 0) }) }
      }
    }
  }
  const counterMoved = previousRow !== undefined ? previousRow !== row : position !== guide.position
  return {
    ...guide,
    name: guide.role ? guide.name ?? counter.name : counter.name,
    color: guide.role ? guide.color ?? counter.color : counter.color,
    position,
    ...(guide.rowSpacingStartRow === undefined ? {} : { rowSpacingStartRow: row - (guide.counterRowOffset ?? 0) }),
    ...(rotationPositions ? { rotationPositions } : {}),
    ...(counterMoved ? { markerProgress: undefined } : {}),
  }
}

export function reanchorProgressGuideForCounter(guide: ProgressGuide, previousRow: number, nextRow: number): ProgressGuide {
  if (previousRow === nextRow) return guide
  if (guide.chartRegion) return { ...guide, counterRowOffset: (guide.counterRowOffset ?? 0) + nextRow - previousRow }
  const effectiveRow = nextRow - (guide.counterRowOffset ?? 0)
  const rotationPositions = guide.rotationPositions
    ? Object.fromEntries(Object.entries(guide.rotationPositions).map(([rotation, entry]) => [rotation, entry?.rowSpacingStartRow === undefined ? entry : { ...entry, rowSpacingStartRow: effectiveRow }])) as ProgressGuide['rotationPositions']
    : undefined
  return {
    ...guide,
    ...(guide.rowSpacingStartRow === undefined ? {} : { rowSpacingStartRow: effectiveRow }),
    ...(rotationPositions ? { rotationPositions } : {}),
  }
}
