import type { ChartDocument } from './types'

export function resizeChartGrid(chart: ChartDocument, width: number, height: number): ChartDocument {
  const nextWidth = Math.max(1, Math.min(200, Math.floor(width)))
  const nextHeight = Math.max(1, Math.min(200, Math.floor(height)))
  if (chart.craft === 'crochet') return chart
  const cells = Array.from({ length: nextWidth * nextHeight }, () => null as string | null)
  const cellPaletteIndexes = chart.cellPaletteIndexes
    ? Array.from({ length: nextWidth * nextHeight }, () => null as number | null)
    : undefined
  for (let row = 0; row < Math.min(chart.height, nextHeight); row++) {
    for (let col = 0; col < Math.min(chart.width, nextWidth); col++) {
      const sourceIndex = row * chart.width + col
      const targetIndex = row * nextWidth + col
      cells[targetIndex] = chart.cells[sourceIndex]
      if (cellPaletteIndexes) cellPaletteIndexes[targetIndex] = chart.cellPaletteIndexes?.[sourceIndex] ?? null
    }
  }
  const keepCell = ({ row, col }: { row: number; col: number }) => row < nextHeight && col < nextWidth
  return {
    ...chart,
    width: nextWidth,
    height: nextHeight,
    cells,
    cellPaletteIndexes,
    halfStitches: chart.halfStitches?.filter(keepCell),
    quarterStitches: chart.quarterStitches?.filter(keepCell),
    customLines: chart.customLines?.filter((line) => line.x1 <= nextWidth && line.x2 <= nextWidth && line.y1 <= nextHeight && line.y2 <= nextHeight),
  }
}
