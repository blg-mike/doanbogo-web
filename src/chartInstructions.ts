import type { ChartDocument } from './types'

export interface ChartInstructionRow {
  chartRow: number
  rowNumber: number
  side: '겉면' | '안면' | '원형'
  text: string
}

const stitchNames: Record<string, string> = {
  knit: '겉뜨기', purl: '안뜨기', yo: '바늘비우기', k2tog: '오른코 모아뜨기', ssk: '왼코 모아뜨기',
  slip: '걸러뜨기', kfb: '앞뒤 겉뜨기',
}

export function generateChartInstructions(chart: ChartDocument, mode: 'flat' | 'circular'): ChartInstructionRow[] {
  if (chart.craft === 'crochet') return []
  const grid = chart.grid
  const rowOrder = Array.from({ length: chart.height }, (_, index) => grid?.vertical === 'bottomToTop' ? chart.height - index - 1 : index)
  return rowOrder.map((chartRow, rowIndex) => {
    const side = mode === 'circular' ? '원형' : rowIndex % 2 === 0 ? '겉면' : '안면'
    const leftToRight = grid?.horizontal === 'leftToRight'
    const reverse = mode === 'flat' && side === '안면' ? !leftToRight : leftToRight
    const columns = Array.from({ length: chart.width }, (_, index) => reverse ? index : chart.width - index - 1)
    const items: { key: string; count: number }[] = []
    for (const col of columns) {
      const index = chartRow * chart.width + col
      const color = chart.cells[index]
      const paletteIndex = chart.cellPaletteIndexes?.[index] ?? (color ? chart.palette.indexOf(color) : -1)
      const symbol = paletteIndex >= 0 ? chart.paletteSymbols?.[paletteIndex] ?? null : null
      let name = symbol ? stitchNames[symbol] ?? symbol : color ? `색상 ${String.fromCharCode(65 + Math.max(0, paletteIndex) % 26)}` : '빈 칸'
      if (side === '안면') {
        if (symbol === 'knit') name = '안뜨기'
        else if (symbol === 'purl') name = '겉뜨기'
      }
      const colorName = paletteIndex >= 0 ? chart.paletteNames?.[paletteIndex] : null
      const key = colorName && symbol ? `${name} (${colorName})` : name
      const previous = items.at(-1)
      if (previous?.key === key) previous.count++
      else items.push({ key, count: 1 })
    }
    return {
      chartRow,
      rowNumber: grid?.vertical === 'bottomToTop' ? chart.height - chartRow : chartRow + 1,
      side,
      text: items.map(({ key, count }) => `${key} ${count}코`).join(', ') + ` · 총 ${chart.width}코`,
    }
  })
}

const font: Record<string, string[]> = {
  A: ['01110','10001','10001','11111','10001','10001','10001'], B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01111','10000','10000','10000','10000','10000','01111'], D: ['11110','10001','10001','10001','10001','10001','11110'],
  E: ['11111','10000','10000','11110','10000','10000','11111'], F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01111','10000','10000','10111','10001','10001','01111'], H: ['10001','10001','10001','11111','10001','10001','10001'],
  I: ['11111','00100','00100','00100','00100','00100','11111'], J: ['00111','00010','00010','00010','10010','10010','01100'],
  K: ['10001','10010','10100','11000','10100','10010','10001'], L: ['10000','10000','10000','10000','10000','10000','11111'],
  M: ['10001','11011','10101','10101','10001','10001','10001'], N: ['10001','11001','10101','10011','10001','10001','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'], P: ['11110','10001','10001','11110','10000','10000','10000'],
  Q: ['01110','10001','10001','10001','10101','10010','01101'], R: ['11110','10001','10001','11110','10100','10010','10001'],
  S: ['01111','10000','10000','01110','00001','00001','11110'], T: ['11111','00100','00100','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','10001','10001','01110'], V: ['10001','10001','10001','10001','10001','01010','00100'],
  W: ['10001','10001','10001','10101','10101','10101','01010'], X: ['10001','10001','01010','00100','01010','10001','10001'],
  Y: ['10001','10001','01010','00100','00100','00100','00100'], Z: ['11111','00001','00010','00100','01000','10000','11111'],
  0: ['01110','10001','10011','10101','11001','10001','01110'], 1: ['00100','01100','00100','00100','00100','00100','01110'],
  2: ['01110','10001','00001','00010','00100','01000','11111'], 3: ['11110','00001','00001','01110','00001','00001','11110'],
  4: ['00010','00110','01010','10010','11111','00010','00010'], 5: ['11111','10000','10000','11110','00001','00001','11110'],
  6: ['01110','10000','10000','11110','10001','10001','01110'], 7: ['11111','00001','00010','00100','01000','01000','01000'],
  8: ['01110','10001','10001','01110','10001','10001','01110'], 9: ['01110','10001','10001','01111','00001','00001','01110'],
}

export function textToChartCells(text: string, color: string): { width: number; height: number; cells: (string | null)[] } {
  const letters = [...text.toUpperCase()]
  if (!letters.length || letters.length > 20 || letters.some((letter) => letter !== ' ' && !font[letter])) throw new Error('영문 대문자와 숫자만 20자까지 입력할 수 있습니다.')
  const width = letters.reduce((sum, letter) => sum + (letter === ' ' ? 3 : 6), -1)
  const cells = Array.from({ length: width * 7 }, () => null as string | null)
  let x = 0
  for (const letter of letters) {
    const rows = font[letter]
    if (rows) rows.forEach((row, y) => [...row].forEach((pixel, col) => { if (pixel === '1') cells[y * width + x + col] = color }))
    x += letter === ' ' ? 3 : 6
  }
  return { width, height: 7, cells }
}
