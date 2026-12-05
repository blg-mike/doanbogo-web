import { createGridChart } from './charts'
import type { ChartCraft, ChartDocument, ChartGridLine, ChartGridSubStitch } from './types'

const HEX_COLOR = /^#[\da-f]{6}$/i
const PATTERNMAKER_SYMBOLS = new Set(['knit', 'purl', 'yo', 'k2tog', 'ssk', 'slip', 'kfb', 'ch', 'sc', 'dc'])
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

export function canExportPatternMakerChart(chart: ChartDocument) {
  if (chart.craft === 'crochet' || chart.palette.length > 128) return false
  if (chart.paletteSymbols?.some((symbol) => symbol !== null && !PATTERNMAKER_SYMBOLS.has(symbol))) return false
  if (chart.cells.some((color, index) => {
    if (color === null) return false
    const paletteIndex = chart.cellPaletteIndexes?.[index] ?? chart.palette.indexOf(color)
    return paletteIndex < 0 || chart.palette[paletteIndex] !== color
  })) return false
  if ([...(chart.halfStitches ?? []), ...(chart.quarterStitches ?? []), ...(chart.customLines ?? [])].some((item) => {
    const index = item.paletteIndex ?? chart.palette.indexOf(item.color)
    return index < 0 || chart.palette[index] !== item.color
  })) return false
  return true
}

function fail(reason: string): never {
  throw new Error(`PatternMaker 파일을 가져올 수 없습니다. ${reason}`)
}

export function parsePatternMakerChart(text: string, title: string, craft: Exclude<ChartCraft, 'crochet'>): ChartDocument {
  let data: unknown
  try { data = JSON.parse(text) } catch { return fail('JSON 형식이 올바르지 않습니다.') }
  if (!isRecord(data) || data.version !== 3 && data.version !== 4 || !isRecord(data.chart)) fail('v3 또는 v4 파일이 필요합니다.')
  const raw = data.chart
  if (!Array.isArray(raw.styles) || raw.styles.length < 1 || raw.styles.length > 128) fail('색상 팔레트 크기가 올바르지 않습니다.')
  const styleIds = new Set<number>()
  const styles = raw.styles.map((value) => {
    if (!isRecord(value) || !Number.isSafeInteger(value.id) || (value.id as number) < 0 || typeof value.colorBackground !== 'string' || !HEX_COLOR.test(value.colorBackground) || value.symbol !== null && !(typeof value.symbol === 'string' && PATTERNMAKER_SYMBOLS.has(value.symbol)) || value.name !== undefined && typeof value.name !== 'string') fail('색상 또는 기호 정보가 올바르지 않습니다.')
    if (styleIds.has(value.id as number)) fail('중복된 스타일 ID가 있습니다.')
    styleIds.add(value.id as number)
    return value as { id: number; colorBackground: string; symbol: string | null; name?: string }
  })
  if (!Array.isArray(raw.cells) || raw.cells.length < 1 || raw.cells.length > 200 || !Array.isArray(raw.cells[0]) || raw.cells[0].length < 1 || raw.cells[0].length > 200) fail('모눈은 가로·세로 각각 1~200칸이어야 합니다.')
  const height = raw.cells.length
  const width = (raw.cells[0] as unknown[]).length
  const styleById = new Map(styles.map((style, index) => [style.id, { ...style, index }]))
  const cells = (raw.cells as unknown[][]).flatMap((row) => {
    if (!Array.isArray(row) || row.length !== width) fail('모든 행의 칸 수가 같아야 합니다.')
    return row.map((value) => {
      if (value === -1) return null
      const style = styleById.get(value as number)
      if (!style) fail('모르는 색상 스타일을 참조합니다.')
      return style.colorBackground
    })
  })
  const cellPaletteIndexes = (raw.cells as unknown[][]).flatMap((row) => row.map((value) => value === -1 ? null : styleById.get(value as number)?.index ?? fail('모르는 색상 스타일을 참조합니다.')))
  if (!isRecord(raw.gauge) || !Number.isFinite(raw.gauge.cellWidth) || !Number.isFinite(raw.gauge.cellHeight) || (raw.gauge.cellWidth as number) < 4 || (raw.gauge.cellWidth as number) > 80 || (raw.gauge.cellHeight as number) < 4 || (raw.gauge.cellHeight as number) > 80) fail('셀 비율이 올바르지 않습니다.')
  if (!isRecord(raw.ruler) || typeof raw.ruler.show !== 'boolean' || !Number.isInteger(raw.ruler.interval) || (raw.ruler.interval as number) < 1 || (raw.ruler.interval as number) > 100 || !['leftToRight', 'rightToLeft'].includes(String(raw.ruler.horizontal)) || !['topToBottom', 'bottomToTop'].includes(String(raw.ruler.vertical))) fail('눈금 설정이 올바르지 않습니다.')
  if (!isRecord(raw.lines)) fail('강조선 설정이 없습니다.')
  const lineSettings = raw.lines
  const highlightLines = (['highlight1', 'highlight2'] as const).map((key) => lineSettings[key]).map((value) => {
    if (!isRecord(value) || !Number.isInteger(value.interval) || (value.interval as number) < 0 || (value.interval as number) > 100 || typeof value.color !== 'string' || !HEX_COLOR.test(value.color) || !Number.isInteger(value.thickness) || (value.thickness as number) < 1 || (value.thickness as number) > 4) fail('강조선 정보가 올바르지 않습니다.')
    return { interval: value.interval as number, color: value.color, thickness: value.thickness as number }
  })
  if (raw.backgroundImage !== null && !(typeof raw.backgroundImage === 'string' && raw.backgroundImage.startsWith('data:image/') && raw.backgroundImage.length <= 8 * 1024 * 1024)) fail('배경 이미지를 확인해 주세요.')

  const parseSubStitches = (key: 'halfStitches' | 'quarterStitches'): ChartGridSubStitch[] => {
    const entries = raw[key] ?? []
    if (!Array.isArray(entries) || entries.length > width * height * 4) fail('부분 스티치 정보가 올바르지 않습니다.')
    return entries.map((value) => {
      if (!isRecord(value) || !Number.isInteger(value.row) || (value.row as number) < 0 || (value.row as number) >= height || !Number.isInteger(value.col) || (value.col as number) < 0 || (value.col as number) >= width || typeof value.left !== 'boolean' || typeof value.top !== 'boolean' || !Number.isSafeInteger(value.styleId)) fail('부분 스티치 좌표가 올바르지 않습니다.')
      const style = styleById.get(value.styleId as number)
      if (!style) fail('부분 스티치가 모르는 색상을 참조합니다.')
      return { row: value.row as number, col: value.col as number, left: value.left, top: value.top, color: style.colorBackground, paletteIndex: style.index }
    })
  }
  const customLines: ChartGridLine[] = []
  if (raw.customLines !== undefined && !Array.isArray(raw.customLines)) fail('백스티치 정보가 올바르지 않습니다.')
  for (const value of (raw.customLines ?? []) as unknown[]) {
    if (!isRecord(value) || typeof value.id !== 'string' || ![value.x1, value.y1, value.x2, value.y2].every((point) => typeof point === 'number' && Number.isFinite(point)) || !Number.isSafeInteger(value.styleId)) fail('백스티치 좌표가 올바르지 않습니다.')
    const points = [value.x1 as number, value.y1 as number, value.x2 as number, value.y2 as number]
    if (points[0] < 0 || points[0] > width || points[2] < 0 || points[2] > width || points[1] < 0 || points[1] > height || points[3] < 0 || points[3] > height) fail('백스티치가 모눈 밖에 있습니다.')
    const style = styleById.get(value.styleId as number)
    if (!style) fail('백스티치가 모르는 색상을 참조합니다.')
    const thickness = typeof value.thickness === 'number' ? value.thickness : 2
    if (thickness < 0.5 || thickness > 20) fail('백스티치 굵기가 올바르지 않습니다.')
    customLines.push({ id: value.id, x1: points[0], y1: points[1], x2: points[2], y2: points[3], color: style.colorBackground, thickness, paletteIndex: style.index })
  }

  const chart = createGridChart(craft, width, height, 'cm', raw.gauge.cellWidth as number, raw.gauge.cellHeight as number)
  return {
    ...chart,
    title: title.trim() || '가져온 도안',
    palette: styles.map((style) => style.colorBackground),
    paletteSymbols: styles.map((style) => style.symbol),
    paletteNames: styles.map((style) => style.name ?? null),
    cells,
    cellPaletteIndexes,
    grid: {
      ...chart.grid!,
      cellWidth: raw.gauge.cellWidth as number,
      cellHeight: raw.gauge.cellHeight as number,
      horizontal: raw.ruler.horizontal as 'leftToRight' | 'rightToLeft',
      vertical: raw.ruler.vertical as 'topToBottom' | 'bottomToTop',
      showRuler: raw.ruler.show,
      interval: raw.ruler.interval as number,
      highlightLines,
    },
    backgroundImage: raw.backgroundImage as string | null,
    halfStitches: parseSubStitches('halfStitches'),
    quarterStitches: parseSubStitches('quarterStitches'),
    customLines,
  }
}

export function serializePatternMakerChart(chart: ChartDocument) {
  if (!canExportPatternMakerChart(chart)) throw new Error('PatternMaker JSON 형식으로 표현할 수 없는 모눈 데이터가 있습니다.')
  const styles = chart.palette.map((color, id) => ({ id, colorBackground: color, symbol: chart.paletteSymbols?.[id] ?? null, ...(chart.paletteNames?.[id] ? { name: chart.paletteNames[id] } : {}) }))
  const styleByColor = new Map(chart.palette.map((color, index) => [color, index]))
  const grid = chart.grid
  return JSON.stringify({
    version: 4,
    chart: {
      cells: Array.from({ length: chart.height }, (_, row) => Array.from({ length: chart.width }, (_, col) => {
        const color = chart.cells[row * chart.width + col]
        return color ? chart.cellPaletteIndexes?.[row * chart.width + col] ?? styleByColor.get(color) ?? -1 : -1
      })),
      styles,
      gauge: { cellWidth: grid?.cellWidth ?? 20, cellHeight: grid?.cellHeight ?? 20 },
      lines: { highlight1: grid?.highlightLines[0] ?? { interval: 0, color: '#000000', thickness: 1 }, highlight2: grid?.highlightLines[1] ?? { interval: 0, color: '#000000', thickness: 1 } },
      ruler: { show: grid?.showRuler ?? true, interval: grid?.interval ?? 5, horizontal: grid?.horizontal ?? 'rightToLeft', vertical: grid?.vertical ?? 'bottomToTop' },
      backgroundImage: chart.backgroundImage ?? null,
      halfStitches: (chart.halfStitches ?? []).map((stitch) => ({ row: stitch.row, col: stitch.col, left: stitch.left, top: stitch.top, styleId: stitch.paletteIndex ?? styleByColor.get(stitch.color) ?? 0 })),
      quarterStitches: (chart.quarterStitches ?? []).map((stitch) => ({ row: stitch.row, col: stitch.col, left: stitch.left, top: stitch.top, styleId: stitch.paletteIndex ?? styleByColor.get(stitch.color) ?? 0 })),
      customLines: (chart.customLines ?? []).map((line) => ({ ...line, styleId: line.paletteIndex ?? styleByColor.get(line.color) ?? 0 })),
    },
  })
}
