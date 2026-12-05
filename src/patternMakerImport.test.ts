import { describe, expect, it } from 'vitest'
import { parsePatternMakerChart, serializePatternMakerChart } from './patternMakerImport'

function sample(version: number) {
  return JSON.stringify({
    version,
    chart: {
      cells: [[9, -1, 4], [4, 9, 9]],
      styles: [
        { id: 4, colorBackground: '#33aa55', symbol: 'knit', name: 'green' },
        { id: 9, colorBackground: '#aa3355', symbol: 'purl', name: 'rose' },
      ],
      gauge: { cellWidth: 18, cellHeight: 24 },
      ruler: { show: true, interval: 2, horizontal: 'leftToRight', vertical: 'bottomToTop' },
      lines: { highlight1: { interval: 2, color: '#444444', thickness: 2 }, highlight2: { interval: 0, color: '#000000', thickness: 1 } },
      backgroundImage: null,
      halfStitches: [{ row: 0, col: 1, left: true, top: false, styleId: 9 }],
      quarterStitches: [{ row: 1, col: 2, left: false, top: true, styleId: 4 }],
      customLines: [{ id: 'back', x1: 0, y1: 0, x2: 3, y2: 2, thickness: 2, styleId: 9 }],
    },
  })
}

describe('PatternMaker JSON compatibility', () => {
  it.each([3, 4])('imports v%s grids and keeps non-contiguous style references', (version) => {
    const chart = parsePatternMakerChart(sample(version), 'sample', 'knitting')

    expect(chart.cells).toEqual(['#aa3355', null, '#33aa55', '#33aa55', '#aa3355', '#aa3355'])
    expect(chart.cellPaletteIndexes).toEqual([1, null, 0, 0, 1, 1])
    expect(chart.paletteSymbols).toEqual(['knit', 'purl'])
    expect(chart.halfStitches?.[0].color).toBe('#aa3355')
    expect(chart.quarterStitches?.[0].color).toBe('#33aa55')
    expect(chart.customLines?.[0].x2).toBe(3)
    expect(chart.grid).toMatchObject({ horizontal: 'leftToRight', vertical: 'bottomToTop', interval: 2 })
  })

  it('exports editable grid data as v4 and reimports the same cell palette references', () => {
    const chart = parsePatternMakerChart(sample(3), 'sample', 'crossStitch')
    const exported = JSON.parse(serializePatternMakerChart(chart))
    const restored = parsePatternMakerChart(JSON.stringify(exported), 'sample', 'crossStitch')

    expect(exported.version).toBe(4)
    expect(restored.cells).toEqual(chart.cells)
    expect(restored.cellPaletteIndexes).toEqual(chart.cellPaletteIndexes)
    expect(restored.halfStitches).toEqual(chart.halfStitches)
    expect(restored.quarterStitches).toEqual(chart.quarterStitches)
    expect(restored.customLines).toEqual(chart.customLines)
  })

  it('rejects missing colors and inconsistent dimensions before save', () => {
    const missingStyle = JSON.parse(sample(4))
    missingStyle.chart.cells[0][0] = 999
    expect(() => parsePatternMakerChart(JSON.stringify(missingStyle), 'invalid', 'knitting')).toThrow()

    const inconsistent = JSON.parse(sample(4))
    inconsistent.chart.cells[1].pop()
    expect(() => parsePatternMakerChart(JSON.stringify(inconsistent), 'invalid', 'knitting')).toThrow()

    const unknownSymbol = JSON.parse(sample(4))
    unknownSymbol.chart.styles[0].symbol = '<script>'
    expect(() => parsePatternMakerChart(JSON.stringify(unknownSymbol), 'invalid', 'knitting')).toThrow()
  })
})
