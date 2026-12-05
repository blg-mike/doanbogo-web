import { describe, expect, it } from 'vitest'
import { hasReadableText, textItemsToLines, type PatternTextItem } from './patternTextExtract'

const page = { width: 600, height: 800, toViewport: (x: number, y: number) => [x, 800 - y] as [number, number] }
const item = (str: string, x: number, y: number, width = str.length * 6, height = 10): PatternTextItem => ({ str, transform: [height, 0, 0, height, x, y], width, height })

describe('textItemsToLines', () => {
  it('groups items on the same baseline and normalizes coordinates from the top', () => {
    const lines = textItemsToLines([item('1단:', 60, 700, 24), item('겉뜨기', 86, 700), item('2단: 안뜨기', 60, 684)], page, 3)
    expect(lines.map((line) => line.text)).toEqual(['1단: 겉뜨기', '2단: 안뜨기'])
    expect(lines[0]).toMatchObject({ pageNumber: 3, x: 0.1, y: 0.125 })
    expect(lines[0].height).toBeCloseTo(10 / 800)
  })

  it('splits columns separated by a wide gap', () => {
    const lines = textItemsToLines([item('왼쪽 열', 40, 700, 60), item('오른쪽 열', 340, 700, 60)], page, 1)
    expect(lines.map((line) => line.text)).toEqual(['왼쪽 열', '오른쪽 열'])
  })
})

describe('hasReadableText', () => {
  it('treats sparse pages as image-only', () => {
    expect(hasReadableText({ characters: 30, readPages: 2 })).toBe(false)
    expect(hasReadableText({ characters: 400, readPages: 2 })).toBe(true)
  })
})
