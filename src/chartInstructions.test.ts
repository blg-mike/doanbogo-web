import { describe, expect, it } from 'vitest'
import { createKnittingChart } from './charts'
import { generateChartInstructions, textToChartCells } from './chartInstructions'

describe('chart instructions', () => {
  it('follows ruler direction and alternates flat knitting sides', () => {
    const chart = createKnittingChart(3, 2, 'cm', 18, 24)
    chart.cells = ['#111111', '#111111', '#222222', null, '#222222', '#222222']
    chart.palette = ['#111111', '#222222']
    chart.paletteSymbols = ['knit', 'purl']
    const rows = generateChartInstructions(chart, 'flat')

    expect(rows.map((row) => [row.rowNumber, row.side])).toEqual([[1, '겉면'], [2, '안면']])
    expect(rows[0].text).toContain('안뜨기 2코')
    expect(rows[1].text).toContain('겉뜨기 1코')
  })
})

describe('textToChartCells', () => {
  it('creates a bounded 5-by-7 letter grid', () => {
    const stamp = textToChartCells('A1', '#ff0000')
    expect(stamp.width).toBe(11)
    expect(stamp.height).toBe(7)
    expect(stamp.cells).toContain('#ff0000')
  })

  it('rejects unsupported text and excessive length', () => {
    expect(() => textToChartCells('한글', '#ff0000')).toThrow()
    expect(() => textToChartCells('A'.repeat(21), '#ff0000')).toThrow()
  })
})
