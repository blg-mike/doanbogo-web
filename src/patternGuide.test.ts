import { describe, expect, it } from 'vitest'
import { createCounter } from './smartCounter'
import { isPatternGuide, MAX_PATTERN_STEPS, MAX_PATTERN_TEXT, normalizePatternGuide, patternGuideView, relinkPatternGuide, switchPatternPart } from './patternGuide'
import type { PatternGuide, PatternPart } from './types'

const part = (id: string, start: number, end: number, steps: PatternPart['steps']): PatternPart => ({ id, title: id, unit: 'row', start, end, steps })
const guide = (counterId: string): PatternGuide => ({
  version: 1, counterId, activePartId: 'a', updatedAt: 1,
  parts: [
    part('a', 1, 10, [{ id: 's1', from: 1, to: 10, text: '고무뜨기' }, { id: 's2', from: 5, to: 5, text: '단추 구멍' }]),
    part('b', 1, 4, [{ id: 's3', from: 1, to: 4, text: '겉뜨기' }]),
  ],
})

describe('normalizePatternGuide', () => {
  it('rejects broken structures instead of returning empty data', () => {
    expect(normalizePatternGuide({ version: 1, counterId: 'c', activePartId: null, parts: [{ id: 'x' }], updatedAt: 1 })).toBeNull()
    expect(isPatternGuide({ ...guide('c'), parts: [part('a', 1, 2, [{ id: 's', from: 3, to: 2, text: '' }])] })).toBe(false)
  })

  it('clips limits and fixes the active part', () => {
    const steps = Array.from({ length: MAX_PATTERN_STEPS + 5 }, (_, index) => ({ id: `s${index}`, from: 1, to: 1, text: 'x'.repeat(MAX_PATTERN_TEXT + 10) }))
    const normalized = normalizePatternGuide({ ...guide('c'), activePartId: 'missing', parts: [part('a', 1, 1, steps)] })!
    expect(normalized.parts[0].steps).toHaveLength(MAX_PATTERN_STEPS)
    expect(normalized.parts[0].steps[0].text).toHaveLength(MAX_PATTERN_TEXT)
    expect(normalized.activePartId).toBe('a')
  })
})

describe('pattern guide view', () => {
  it('shows the exact-row step first and previews the next row', () => {
    const counter = { ...createCounter('simple'), value: 5 }
    const view = patternGuideView(guide(counter.id), [counter])!
    expect(view.current.map((step) => step.text)).toEqual(['단추 구멍', '고무뜨기'])
    expect(view.hasExactStep).toBe(true)
    expect(view.nextRow).toBe(6)
    expect(view.next.map((step) => step.text)).toEqual(['고무뜨기'])
    expect([view.position, view.total]).toEqual([5, 10])
  })

  it('marks the part finished past its last row', () => {
    const counter = { ...createCounter('simple'), value: 11 }
    const view = patternGuideView(guide(counter.id), [counter])!
    expect(view.finished).toBe(true)
    expect(view.nextPart?.id).toBe('b')
  })
})

describe('switchPatternPart', () => {
  it('keeps the previous part row and resumes the target part', () => {
    const first = switchPatternPart(guide('c'), 'b', 7)!
    expect(first.row).toBe(1)
    expect(first.guide.parts[0].lastRow).toBe(7)
    const back = switchPatternPart({ ...first.guide, parts: first.guide.parts.map((item) => item.id === 'b' ? { ...item, lastRow: 3 } : item) }, 'a', 3)!
    expect(back.row).toBe(7)
    expect(switchPatternPart(guide('c'), 'a', 1)).toBeNull()
  })
})

describe('relinkPatternGuide', () => {
  it('relinks to the main counter when the linked counter is gone', () => {
    const main = createCounter('simple')
    expect(relinkPatternGuide(guide('deleted'), [main], main.id)?.counterId).toBe(main.id)
  })
})
