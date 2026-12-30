import type { ReactNode } from 'react'
import { AnimatedNumber } from './AnimatedNumber'
import { formatNumber, getLocale, t } from './locales/index'
import { counterGoalMismatch, counterProgressState } from './smartCounter'
import type { CounterSnapshot } from './types'

// 푸터는 inline-flex라 일반 공백이 사라진다.
const SEPARATOR = '\u00a0·\u00a0'

/** 단·회는 숫자에 바로 붙는 한국어·일본어에서만 쓴다. */
export function counterUnit(key: '단' | '회') {
  return ['ko', 'ja'].includes(getLocale()) ? t(key) : ''
}

/** 푸터에서 숫자보다 작게 보이는 글자 */
function Words({ children }: { children: ReactNode }) {
  return <span className="counter-progress-words">{children}</span>
}

/** 푸터와 카운터 목록이 함께 쓰는 진행 문구 */
export function counterProgressText(counters: CounterSnapshot[], counter: CounterSnapshot) {
  const state = counterProgressState(counters, counter)
  if (state.kind === 'count') return formatNumber(state.value) + counterUnit('단')
  if (state.kind === 'waiting') return t('{row}단부터', { row: formatNumber(state.row) })
  if (state.kind === 'pattern') return formatNumber(state.row) + '/' + formatNumber(state.length) + counterUnit('단')
  if (state.kind === 'repeat') return repeatLead(state.row) + ' · ' + formatNumber(state.current) + '/' + formatNumber(state.target) + counterUnit('회')
  return taskLead(state) + ' · ' + formatNumber(state.completed) + '/' + formatNumber(state.total) + counterUnit('회')
}

function repeatLead(row: number | null) {
  return row === null ? t('완료') : t('{row}단', { row: formatNumber(row) })
}

function taskLead(state: { phase: 'next' | 'now' | 'complete'; row: number }) {
  return state.phase === 'complete' ? t('완료') : state.phase === 'now' ? t('이번 단') : t('다음 {row}단', { row: formatNumber(state.row) })
}

/** 보조 카운터가 끝나는 단과 메인 목표단이 다를 때의 경고 문구 */
export function counterGoalWarning(counters: CounterSnapshot[], counter: CounterSnapshot) {
  const gap = counterGoalMismatch(counters, counter)
  if (!gap) return ''
  const goal = formatNumber(gap.goal)
  if (gap.kind === 'before') return t('무늬는 {start}단부터인데 메인 목표단은 {goal}단이에요.', { start: formatNumber(gap.start), goal })
  if (gap.kind === 'pattern') return t('메인 목표단 {goal}단은 무늬 {row}/{length}단에서 끝나요.', { goal, row: formatNumber(gap.row), length: formatNumber(gap.length) })
  const values = { last: formatNumber(gap.last), goal, rows: formatNumber(gap.rows) }
  return gap.kind === 'short'
    ? t('마지막 단은 {last}단인데 메인 목표단은 {goal}단이에요. 목표단이 {rows}단 모자라요.', values)
    : t('마지막 단은 {last}단인데 메인 목표단은 {goal}단이에요. 끝난 뒤 {rows}단을 더 떠요.', values)
}

export function CounterProgress({ counters, counter }: { counters: CounterSnapshot[]; counter: CounterSnapshot }) {
  const state = counterProgressState(counters, counter)
  const number = (value: number) => <AnimatedNumber value={value} format={formatNumber} resetKey={counter.id} aria-hidden="true" />
  if (state.kind === 'count') return <>{number(state.value)}<Words>{counterUnit('단')}</Words></>
  if (state.kind === 'waiting') return <Words>{t('{row}단부터', { row: formatNumber(state.row) })}</Words>
  if (state.kind === 'pattern') return <>{number(state.row)}/{formatNumber(state.length)}<Words>{counterUnit('단')}</Words></>
  if (state.kind === 'repeat') return <><Words>{repeatLead(state.row)}{SEPARATOR}</Words>{number(state.current)}/{formatNumber(state.target)}<Words>{counterUnit('회')}</Words></>
  return <><Words>{taskLead(state)}{SEPARATOR}</Words>{number(state.completed)}/{formatNumber(state.total)}<Words>{counterUnit('회')}</Words></>
}
