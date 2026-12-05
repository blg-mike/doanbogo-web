import { describe, expect, it } from 'vitest'
import { createPatternGuide, patternOfferFromLines, readOfferState, writeOfferState } from './patternGuideOffer'
import { parsePattern, type PatternLine } from './patternParser'

const lines = (texts: string[]): PatternLine[] => texts.map((text, index) => ({ pageNumber: 1, y: 0.1 + index * 0.02, x: 0.1, height: 0.015, text }))

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => { map.delete(key) },
    setItem: (key, value) => { map.set(key, value) },
  }
}

describe('patternOfferFromLines', () => {
  it('offers a single-size pattern with parts', () => {
    const offer = patternOfferFromLines('doc', lines(['앞판', '1단: 겉뜨기', '2단: 안뜨기']))
    expect(offer).toMatchObject({ documentId: 'doc', sizes: [] })
  })

  it('keeps size names so the sheet can ask for one', () => {
    const offer = patternOfferFromLines('doc', lines(['사이즈: S M L', '앞판', '1단: 90(100, 110)코를 잡습니다', '3단: 4(5, 6)코 줄임']))
    expect(offer?.sizes).toEqual(['S', 'M', 'L'])
  })

  it('does not offer text without row instructions', () => {
    expect(patternOfferFromLines('doc', lines(['게이지 안내', '바늘 4mm를 사용합니다']))).toBeNull()
  })
})

describe('createPatternGuide', () => {
  it('links the first part to the counter', () => {
    const result = parsePattern(['앞판', '1단: 겉뜨기', '뒤판', '1단: 안뜨기'].join('\n'))
    const guide = createPatternGuide(result, 'counter-1', 42)
    expect(guide).toMatchObject({ version: 1, counterId: 'counter-1', activePartId: result.parts[0].id, updatedAt: 42 })
    expect(guide?.parts).toHaveLength(2)
  })

  it('needs parts and a counter', () => {
    expect(createPatternGuide(parsePattern('설명뿐인 글'), 'counter-1')).toBeNull()
    expect(createPatternGuide(parsePattern(['앞판', '1단: 겉뜨기'].join('\n')), '')).toBeNull()
  })
})

describe('offer state', () => {
  it('remembers the answer per document', () => {
    const storage = memoryStorage()
    expect(readOfferState('a', storage)).toBeNull()
    writeOfferState('a', 'dismissed', storage)
    expect(readOfferState('a', storage)).toBe('dismissed')
    expect(readOfferState('b', storage)).toBeNull()
  })

  it('ignores unknown stored values', () => {
    const storage = memoryStorage()
    storage.setItem('doanbogo:pattern-guide-offer:v1:a', 'maybe')
    expect(readOfferState('a', storage)).toBeNull()
  })
})
