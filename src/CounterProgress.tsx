import type { ReactNode } from 'react'
import { AnimatedNumber } from './AnimatedNumber'
import { formatNumber, getLocale, t } from './locales/index'
import { counterProgressState } from './smartCounter'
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

export function CounterProgress({ counters, counter }: { counters: CounterSnapshot[]; counter: CounterSnapshot }) {
  const state = counterProgressState(counters, counter)
  const number = (value: number) => <AnimatedNumber value={value} format={formatNumber} resetKey={counter.id} aria-hidden="true" />
  if (state.kind === 'count') return <>{number(state.value)}<Words>{counterUnit('단')}</Words></>
  if (state.kind === 'waiting') return <Words>{t('{row}단부터', { row: formatNumber(state.row) })}</Words>
  if (state.kind === 'pattern') return <>{number(state.row)}/{formatNumber(state.length)}<Words>{counterUnit('단')}</Words></>
  if (state.kind === 'repeat') return <><Words>{repeatLead(state.row)}{SEPARATOR}</Words>{number(state.current)}/{formatNumber(state.target)}<Words>{counterUnit('회')}</Words></>
  return <><Words>{taskLead(state)}{SEPARATOR}</Words>{number(state.completed)}/{formatNumber(state.total)}<Words>{counterUnit('회')}</Words></>
}
