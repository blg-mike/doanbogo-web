import { describe, expect, it } from 'vitest'
import { detectPatternSizes, parsePattern, parsePatternText, patternToText, resolveSizeValues, type PatternLine } from './patternParser'

const at = (pageNumber: number, y: number, text: string, x = 0.1): PatternLine => ({ pageNumber, y, x, height: 0.015, text })

describe('parsePattern', () => {
  it('splits inline [N단 · 면] marks, reads sides and next-row marks, and drops page footers', () => {
    const lines: PatternLine[] = [
      at(1, 0.1, '## 앞판'),
      at(1, 0.12, '[1단 · 겉면(RS)] k3, 마지막 코만 남을 때까지 [p2, k2]를 뜨고 p1. [다음 단 · 안면(WS)] k1, 마지막 코만 남을 때까지 p, k1.'),
      at(1, 0.135, '1단을 한 번 더 뜹니다.'),
      at(1, 0.95, '© leKnit.com | 개인 작업용 한국어 참조 번역 8 원문 p.7'),
      at(2, 0.95, '© leKnit.com | 개인 작업용 한국어 참조 번역 9 원문 p.8'),
      at(2, 0.1, '[3단 · 겉면(RS)] k3, p2, 단 끝까지 [k2, p2]를 뜨고 단 끝에서 감아코잡기로 1코를 잡습니다.'),
    ]
    const result = parsePattern(lines)
    expect(result.parts).toHaveLength(1)
    const [part] = result.parts
    expect(part.title).toBe('앞판')
    expect(part.steps.map((step) => [step.from, step.side])).toEqual([[1, 'rs'], [2, 'ws'], [3, 'rs']])
    expect(part.steps[0].text).toBe('k3, 마지막 코만 남을 때까지 [p2, k2]를 뜨고 p1.')
    expect(part.steps[1].text).toBe('k1, 마지막 코만 남을 때까지 p, k1. 1단을 한 번 더 뜹니다.')
    expect(part.steps.some((step) => step.text.includes('leKnit'))).toBe(false)
    expect(result.warnings.removedLines).toBe(2)
    expect(part.steps[2].source).toEqual({ pageNumber: 2, y: 0.1, height: 0.015 })
  })

  it('does not treat sentences like "1단을" or "2단마다" as row lines', () => {
    const result = parsePattern(['몸판', '1단: 겉뜨기', '2단마다 양 끝에서 1코씩 줄입니다', '3단을 반복'].join('\n'))
    expect(result.parts[0].steps.map((step) => step.from)).toEqual([1])
    expect(result.parts[0].steps[0].text).toBe('겉뜨기 2단마다 양 끝에서 1코씩 줄입니다 3단을 반복')
  })

  it('reads ranges, lists, English rows and step units, and starts a new part when numbering restarts', () => {
    const text = ['■ 밑단', '1~10단: 2×2 고무뜨기', '11, 13, 15단: 양 끝 1코 늘림', '■ 소매', 'Row 1 (WS): purl', 'Rows 2-4: knit', '마무리', 'Step 1: 코막음', 'Step 2: 실 정리'].join('\n')
    const { parts } = parsePattern(text)
    expect(parts.map((part) => [part.title, part.unit, part.start, part.end])).toEqual([
      ['밑단', 'row', 1, 15], ['소매', 'row', 1, 4], ['마무리', 'step', 1, 2],
    ])
    expect(parts[0].steps.map((step) => [step.from, step.to])).toEqual([[1, 10], [11, 11], [13, 13], [15, 15]])
    expect(parts[1].steps[0]).toMatchObject({ side: 'ws', text: 'purl' })
  })

  it('skips material blocks until the next heading', () => {
    const text = ['준비물', '실: 메리노 4합', '1단: 이건 무시', '앞판', '1단: 겉뜨기'].join('\n')
    const { parts } = parsePattern(text)
    expect(parts).toHaveLength(2)
    expect(parts.at(-1)!.title).toBe('앞판')
  })

  it('moves far-away unnumbered lines to the part note instead of merging them', () => {
    const lines = [at(1, 0.1, '앞판'), at(1, 0.12, '1단: 겉뜨기'), at(1, 0.5, '사진처럼 배색합니다.')]
    const result = parsePattern(lines)
    expect(result.parts[0].steps[0].text).toBe('겉뜨기')
    expect(result.parts[0].note).toBe('사진처럼 배색합니다.')
    expect(result.warnings.movedToNote).toBe(1)
  })

  it('selects the chosen size values', () => {
    const text = ['사이즈: S M L', '앞판', '1단: 90(100, 110)코를 잡습니다', '2단: 20/22/-코 겉뜨기', '3단: 4(5, 6)코 줄임'].join('\n')
    expect(parsePattern(text, { detectOnly: true }).sizes).toEqual(['S', 'M', 'L'])
    const result = parsePattern(text, { sizeIndex: 2 })
    expect(result.size).toBe('L')
    expect(result.parts[0].steps.map((step) => step.text)).toEqual(['110코를 잡습니다', '(해당 없음)코 겉뜨기', '6코 줄임'])
  })
})

describe('sizes', () => {
  it('needs repeated evidence before splitting sizes', () => {
    expect(detectPatternSizes('1단: 90(100, 110)코').count).toBe(1)
    expect(resolveSizeValues('8(9, 10)코', 1, 3)).toBe('9코')
    expect(resolveSizeValues('8(9)코', 1, 3)).toBe('8(9)코')
  })
})

describe('pattern text editor', () => {
  it('round-trips text and keeps source positions for unchanged steps', () => {
    const { parts } = parsePattern([at(1, 0.1, '앞판'), at(1, 0.12, '1단(RS): 겉뜨기'), at(1, 0.14, '2~4단: 안뜨기')])
    const text = patternToText(parts)
    expect(text).toBe('## 앞판\n1단(RS): 겉뜨기\n2~4단: 안뜨기')
    const again = parsePatternText(text, parts)
    expect(again.errorLine).toBeNull()
    expect(patternToText(again.parts)).toBe(text)
    expect(again.parts[0].id).toBe(parts[0].id)
    expect(again.parts[0].steps[0].source).toEqual(parts[0].steps[0].source)
    const edited = parsePatternText(text.replace('겉뜨기', '겉뜨기 2번'), parts)
    expect(edited.parts[0].steps[0].source).toBeUndefined()
  })

  it('reports text before the first heading', () => {
    expect(parsePatternText('1단: 겉뜨기\n## 앞판\n1단: 겉뜨기').errorLine).toBe(1)
  })
})

describe('real pattern layouts', () => {
  it('reads numbered sections, row tables and merges a table row with its paragraph', () => {
    const { parts } = parsePattern([
      '01 손목단', '단 색상 작업 코수', '1 흰색 코잡기 32', '2–10 흰색 K32 32', '11 분홍 접어 잇기 32',
      '11단 | 접어서 연결', '단이 끝나면 접어서 잇는다.',
      '02 몸통', '1단 | 4코 늘림', '2–20단 | 겉뜨기', '20단까지 뜨되 길이를 맞춘다.',
      '단 작업 코수', '19 K1, SKP 32', '20 K16 32',
    ].join('\n'))
    expect(parts.map((part) => part.title)).toEqual(['손목단', '몸통'])
    expect(parts[0].steps.map((step) => [step.from, step.to])).toEqual([[1, 1], [2, 10], [11, 11]])
    expect(parts[0].steps[2].text).toBe('분홍 접어 잇기 32 · 접어서 연결 단이 끝나면 접어서 잇는다.')
    expect(parts[1].steps.map((step) => [step.from, step.to])).toEqual([[1, 1], [2, 20], [19, 19], [20, 20]])
    expect(parts[1].steps[0].text).toBe('4코 늘림')
  })

  it('reads alternating (A) B (C) size arrays and keeps only the chosen size lines', () => {
    const text = [
      '사이즈', '(S) M (L) XL', '뒷판 (Back)',
      '(80) 88 (96) 104코를 잡습니다.',
      '1단: k (1) 2 (3) 4코, “(a) b (c) d”에서 시작',
      '2단: k',
      '사이즈 (S) M: 3단으로 갑니다.',
      '사이즈 XL (L): 4단으로 갑니다 = 50 (48)코.',
      '모든 사이즈: 계속합니다.',
      '원문 p.5',
    ].join('\n')
    expect(parsePattern(text, { detectOnly: true }).sizes).toEqual(['S', 'M', 'L', 'XL'])
    const result = parsePattern(text, { sizeIndex: 2 })
    expect(result.size).toBe('L')
    expect(result.parts[0].title).toBe('뒷판')
    expect(result.parts[0].note).toBe('96코를 잡습니다.')
    expect(result.parts[0].steps.map((step) => step.text)).toEqual(['k 3코, “c”에서 시작', 'k 4단으로 갑니다 = 48코. 계속합니다.'])
    expect(parsePattern(text, { sizeIndex: 0 }).parts[0].steps[1].text).toBe('k 3단으로 갑니다. 계속합니다.')
  })

  it('restarts numbering into a numbered part and carries the intro sentence', () => {
    const { parts } = parsePattern(['앞판', '1단: k', '2단: p', '다음과 같이 메리야스 2단을 뜹니다.', '1단: k', '2단: p'].map((text, index) => at(1, 0.1 + index * 0.04, text)))
    expect(parts.map((part) => part.title)).toEqual(['앞판', '앞판 2'])
    expect(parts[1].note).toBe('다음과 같이 메리야스 2단을 뜹니다.')
  })

  it('keeps chart letters like (c) but drops copyright footers', () => {
    const { parts, warnings } = parsePattern([at(1, 0.1, '앞판'), at(1, 0.12, '1단: “(c) b”에서 끝냅니다.'), at(1, 0.97, '(c) 2026 Knit Studio')])
    expect(parts[0].steps[0].text).toBe('“(c) b”에서 끝냅니다.')
    expect(warnings.removedLines).toBe(1)
  })
})
