import { describe, expect, it } from 'vitest'
import { createKnittingChart } from './charts'
import { resizeChartGrid } from './chartGrid'

describe('resizeChartGrid', () => {
  it('preserves the overlapping cells and clips out-of-range details', () => {
    const chart = createKnittingChart(3, 2, 'cm', 18, 24)
    chart.cells = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666']
    chart.halfStitches = [{ row: 0, col: 1, left: true, top: true, color: '#111111' }, { row: 1, col: 2, left: false, top: false, color: '#222222' }]
    chart.customLines = [{ id: 'line', x1: 0, y1: 0, x2: 3, y2: 2, color: '#111111', thickness: 2 }]

    const resized = resizeChartGrid(chart, 2, 2)

    expect(resized.cells).toEqual(['#111111', '#222222', '#444444', '#555555'])
    expect(resized.halfStitches).toHaveLength(1)
    expect(resized.customLines).toHaveLength(0)
  })

  it('clamps dimensions and leaves freeform charts unchanged', () => {
    const chart = createKnittingChart(3, 2, 'cm', 18, 24)
    expect(resizeChartGrid(chart, 500, 0)).toMatchObject({ width: 200, height: 1, cells: Array(200).fill(null) })
  })
})
