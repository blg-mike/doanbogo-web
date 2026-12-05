import type { ChartCraft, ChartDocument, CrochetSymbolId } from './types'
import { formatNumber, t } from './locales'

export const defaultPalette = ['#e34b4b', '#f3b21a', '#79bb45', '#288ed4', '#694bc6', '#df72b2', '#9c694c', '#ffffff']

export const crochetSymbols: { id: CrochetSymbolId; name: string; short: string }[] = [
  { id: 'chain', name: '사슬뜨기', short: 'ch' },
  { id: 'slip', name: '빼뜨기', short: 'sl' },
  { id: 'single', name: '짧은뜨기', short: 'sc' },
  { id: 'half-double', name: '긴뜨기', short: 'hdc' },
  { id: 'double', name: '한길긴뜨기', short: 'dc' },
  { id: 'treble', name: '두길긴뜨기', short: 'tr' },
]

export function createKnittingChart(width: number, height: number, unit: 'in' | 'cm', gaugeStitches: number, gaugeRows: number): ChartDocument {
  const now = Date.now()
  return {
    id: crypto.randomUUID(), title: t('제목 없음'), craft: 'knitting', createdAt: now, updatedAt: now, lastOpenedAt: null,
    unit, width, height, gaugeStitches, gaugeRows, palette: [...defaultPalette],
    cells: Array.from({ length: width * height }, () => null), objects: [], layers: [],
    grid: { version: 1, cellWidth: 20, cellHeight: 16, horizontal: 'rightToLeft', vertical: 'bottomToTop', showRuler: true, interval: 5, highlightLines: [] },
  }
}

export function createGridChart(craft: Exclude<ChartCraft, 'crochet'>, width: number, height: number, unit: 'in' | 'cm', gaugeStitches: number, gaugeRows: number): ChartDocument {
  const chart = createKnittingChart(width, height, unit, gaugeStitches, gaugeRows)
  const cellSize: Record<ChartCraft, [number, number]> = {
    knitting: [20, 16], crochet: [20, 20], crossStitch: [18, 18], diamondPainting: [16, 16],
    fuseBeads: [18, 18], macramePixel: [18, 18], latchHook: [20, 20], quilt: [24, 24], other: [20, 20],
  }
  const highlightInterval = craft === 'crossStitch' || craft === 'latchHook' ? 10 : craft === 'fuseBeads' ? 5 : 0
  return {
    ...chart,
    craft,
    grid: {
      ...chart.grid!,
      cellWidth: cellSize[craft][0],
      cellHeight: cellSize[craft][1],
      highlightLines: highlightInterval ? [{ interval: highlightInterval, color: '#52616b', thickness: 2 }, { interval: 0, color: '#000000', thickness: 1 }] : [],
    },
  }
}

export function createCrochetChart(): ChartDocument {
  const now = Date.now()
  return {
    id: crypto.randomUUID(), title: t('제목 없음'), craft: 'crochet', createdAt: now, updatedAt: now, lastOpenedAt: null,
    unit: 'in', width: 20, height: 20, gaugeStitches: 18, gaugeRows: 24, palette: [...defaultPalette],
    cells: [], objects: [], layers: [{ id: crypto.randomUUID(), name: t('레이어 {count}', { count: formatNumber(1) }), visible: true, locked: false }],
  }
}

function symbolSvg(symbol: CrochetSymbolId) {
  if (symbol === 'chain') return '<ellipse cx="20" cy="29" rx="8" ry="13" fill="white" />'
  if (symbol === 'slip') return '<circle cx="20" cy="28" r="5" fill="currentColor" />'
  if (symbol === 'single') return '<path d="M11 20L29 38M29 20L11 38" />'
  if (symbol === 'half-double') return '<path d="M8 44H32M20 12V44M9 20H31" />'
  if (symbol === 'double') return '<path d="M8 44H32M20 12V44M9 20H31M16 29L23 26" />'
  return '<path d="M8 44H32M20 12V44M9 20H31M16 28L23 25M16 36L23 33" />'
}

function svgHeader(width: number, height: number, content: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fff"/>${content}</svg>`
}

export function chartSvg(chart: ChartDocument, crop?: { left: number; top: number; width: number; height: number }) {
  if (chart.craft !== 'crochet') {
    return gridChartSvg(chart, crop)
  }

  const layers = new Map(chart.layers.map((layer, index) => [layer.id, { index, visible: layer.visible }]))
  const visibleObjects = chart.objects.filter((item) => layers.get(item.layerId)?.visible)
  const objects = visibleObjects.sort((a, b) => (layers.get(b.layerId)?.index ?? 0) - (layers.get(a.layerId)?.index ?? 0)).map((item) =>
    `<g transform="translate(${item.x} ${item.y}) rotate(${item.rotation}) scale(${item.scale})" color="${item.color}" fill="none" stroke="${item.color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(-20 -25)">${symbolSvg(item.symbol)}</g></g>`,
  ).join('')
  const labels: Record<CrochetSymbolId, string> = { chain: 'CH  Chain', slip: 'SL  Slip stitch', single: 'X  Single crochet', 'half-double': 'T  Half double crochet', double: 'T/  Double crochet', treble: 'T//  Treble crochet' }
  const used = crochetSymbols.filter((item) => visibleObjects.some((object) => object.symbol === item.id))
  const legend = used.map((item, index) => `<text x="${18 + index * 160}" y="${824}" fill="#45546a" font-family="sans-serif" font-size="12">${labels[item.id]}</text>`).join('')
  return svgHeader(1000, used.length ? 840 : 800, objects + legend)
}

function xmlText(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!)
}

function gridChartSvg(chart: ChartDocument, crop = { left: 0, top: 0, width: chart.width, height: chart.height }) {
  const gridSettings = chart.grid
  const size = Math.max(16, Math.min(32, 2500 / Math.max(crop.width, crop.height)))
  const cellWidth = size * ((gridSettings?.cellWidth ?? 20) / 20)
  const cellHeight = size * ((gridSettings?.cellHeight ?? 20) / 20)
  const pad = 28
  const gridWidth = crop.width * cellWidth
  const gridHeight = crop.height * cellHeight
  const right = Math.min(chart.width, crop.left + crop.width)
  const bottom = Math.min(chart.height, crop.top + crop.height)
  const cellParts: string[] = []
  const usedIndexes = new Set<number>()
  for (let row = crop.top; row < bottom; row++) for (let col = crop.left; col < right; col++) {
    const index = row * chart.width + col
    const color = chart.cells[index]
    if (!color) continue
    const x = pad + (col - crop.left) * cellWidth
    const y = pad + (row - crop.top) * cellHeight
    cellParts.push(`<rect x="${x}" y="${y}" width="${cellWidth}" height="${cellHeight}" fill="${color}"/>`)
    const paletteIndex = chart.cellPaletteIndexes?.[index] ?? chart.palette.indexOf(color)
    if (paletteIndex >= 0) usedIndexes.add(paletteIndex)
    const symbol = paletteIndex >= 0 ? chart.paletteSymbols?.[paletteIndex] : null
    if (symbol) cellParts.push(`<text x="${x + cellWidth / 2}" y="${y + cellHeight * .66}" text-anchor="middle" fill="#17212b" font-family="sans-serif" font-size="${Math.min(10, size * .42)}">${xmlText(symbol.slice(0, 5))}</text>`)
  }
  for (const stitch of chart.halfStitches ?? []) {
    if (stitch.col < crop.left || stitch.col >= right || stitch.row < crop.top || stitch.row >= bottom) continue
    const x = pad + (stitch.col - crop.left) * cellWidth; const y = pad + (stitch.row - crop.top) * cellHeight
    const points = stitch.left ? stitch.top ? [[x, y], [x + cellWidth, y], [x, y + cellHeight]] : [[x, y], [x, y + cellHeight], [x + cellWidth, y + cellHeight]] : stitch.top ? [[x, y], [x + cellWidth, y], [x + cellWidth, y + cellHeight]] : [[x + cellWidth, y], [x + cellWidth, y + cellHeight], [x, y + cellHeight]]
    cellParts.push(`<path d="M${points[0][0]} ${points[0][1]}L${points[1][0]} ${points[1][1]}L${points[2][0]} ${points[2][1]}Z" fill="${stitch.color}"/>`)
    const index = stitch.paletteIndex ?? chart.palette.indexOf(stitch.color); if (index >= 0) usedIndexes.add(index)
  }
  for (const stitch of chart.quarterStitches ?? []) {
    if (stitch.col < crop.left || stitch.col >= right || stitch.row < crop.top || stitch.row >= bottom) continue
    const x = pad + (stitch.col - crop.left) * cellWidth + (stitch.left ? 0 : cellWidth / 2)
    const y = pad + (stitch.row - crop.top) * cellHeight + (stitch.top ? 0 : cellHeight / 2)
    cellParts.push(`<rect x="${x}" y="${y}" width="${cellWidth / 2}" height="${cellHeight / 2}" fill="${stitch.color}"/>`)
    const index = stitch.paletteIndex ?? chart.palette.indexOf(stitch.color); if (index >= 0) usedIndexes.add(index)
  }
  const image = chart.backgroundImage ? `<image href="${chart.backgroundImage}" x="${pad}" y="${pad}" width="${gridWidth}" height="${gridHeight}" opacity=".28" preserveAspectRatio="none"/>` : ''
  const vertical = Array.from({ length: crop.width + 1 }, (_, i) => `<path d="M${pad + i * cellWidth} ${pad}V${pad + gridHeight}"/>`).join('')
  const horizontal = Array.from({ length: crop.height + 1 }, (_, i) => `<path d="M${pad} ${pad + i * cellHeight}H${pad + gridWidth}"/>`).join('')
  const highlights = (gridSettings?.highlightLines ?? []).filter((line) => line.interval > 0).map((line) => {
    const verticals = Array.from({ length: chart.width }, (_, offset) => offset + 1).filter((offset) => offset % line.interval === 0 && offset < chart.width).map((offset) => {
      const gridCol = gridSettings?.horizontal === 'leftToRight' ? offset : chart.width - offset
      return gridCol >= crop.left && gridCol <= right ? `<path d="M${pad + (gridCol - crop.left) * cellWidth} ${pad}V${pad + gridHeight}"/>` : ''
    }).join('')
    const horizontals = Array.from({ length: chart.height }, (_, offset) => offset + 1).filter((offset) => offset % line.interval === 0 && offset < chart.height).map((offset) => {
      const gridRow = gridSettings?.vertical === 'topToBottom' ? offset : chart.height - offset
      return gridRow >= crop.top && gridRow <= bottom ? `<path d="M${pad} ${pad + (gridRow - crop.top) * cellHeight}H${pad + gridWidth}"/>` : ''
    }).join('')
    return `<g fill="none" stroke="${line.color}" stroke-width="${line.thickness}">${verticals}${horizontals}</g>`
  }).join('')
  const customLines = (chart.customLines ?? []).map((line) => `<path d="M${pad + (line.x1 - crop.left) * cellWidth} ${pad + (line.y1 - crop.top) * cellHeight}L${pad + (line.x2 - crop.left) * cellWidth} ${pad + (line.y2 - crop.top) * cellHeight}" fill="none" stroke="${line.color}" stroke-width="${line.thickness}"/>`).join('')
  const grid = `<g>${image}${cellParts.join('')}<g fill="none" stroke="#c8cdd4" stroke-width=".7">${vertical}${horizontal}</g>${highlights}${customLines}</g>`
  const colNums = gridSettings?.showRuler === false ? '' : Array.from({ length: crop.width }, (_, offset) => {
    const col = crop.left + offset; const number = gridSettings?.horizontal === 'leftToRight' ? col + 1 : chart.width - col
    return (number - 1) % (gridSettings?.interval ?? 5) === 0 || col === chart.width - 1 ? `<text x="${pad + (offset + .5) * cellWidth}" y="${pad - 8}" text-anchor="middle">${number}</text>` : ''
  }).join('')
  const rowNums = gridSettings?.showRuler === false ? '' : Array.from({ length: crop.height }, (_, offset) => {
    const row = crop.top + offset; const number = gridSettings?.vertical === 'topToBottom' ? row + 1 : chart.height - row
    return (number - 1) % (gridSettings?.interval ?? 5) === 0 || row === chart.height - 1 ? `<text x="${pad - 7}" y="${pad + (offset + .65) * cellHeight}" text-anchor="end">${number}</text>` : ''
  }).join('')
  const labels = `<g fill="#667085" font-family="sans-serif" font-size="10">${colNums}${rowNums}</g>`
  if (!usedIndexes.size) chart.palette.forEach((color, index) => { if (chart.cells.includes(color)) usedIndexes.add(index) })
  const used = [...usedIndexes].sort((a, b) => a - b)
  const legendColumns = Math.max(1, Math.floor(Math.max(gridWidth, 174) / 90))
  const legendRows = Math.ceil(used.length / legendColumns)
  const legend = used.map((paletteIndex, index) => {
    const color = chart.palette[paletteIndex] ?? '#000000'
    const col = index % legendColumns; const row = Math.floor(index / legendColumns)
    const x = pad + col * 90; const y = pad + gridHeight + 10 + row * 16
    const symbol = chart.paletteSymbols?.[paletteIndex]
    const name = chart.paletteNames?.[paletteIndex] || color.toUpperCase()
    return `<rect x="${x}" y="${y}" width="11" height="11" rx="2" fill="${color}" stroke="#abb3bf" stroke-width=".5"/><text x="${x + 15}" y="${y + 9}" fill="#45546a" font-family="sans-serif" font-size="9">${xmlText([symbol, name].filter(Boolean).join(' · '))}</text>`
  }).join('')
  const outputWidth = Math.max(gridWidth + pad * 2, legendColumns * 90 + pad * 2)
  const outputHeight = pad + gridHeight + (legendRows ? 10 + legendRows * 16 : 0) + pad
  return svgHeader(outputWidth, outputHeight, grid + labels + legend)
}

export async function exportChart(chart: ChartDocument, format: 'png' | 'pdf') {
  if (format === 'pdf' && chart.craft !== 'crochet') {
    const size = Math.max(16, Math.min(32, 2500 / Math.max(chart.width, chart.height)))
    const cellWidth = size * ((chart.grid?.cellWidth ?? 20) / 20)
    const cellHeight = size * ((chart.grid?.cellHeight ?? 20) / 20)
    const tileWidth = Math.max(1, Math.floor(640 / cellWidth))
    const tileHeight = Math.max(1, Math.floor(730 / cellHeight))
    const pages: { jpeg: Uint8Array; width: number; height: number }[] = []
    for (let top = 0; top < chart.height; top += tileHeight) for (let left = 0; left < chart.width; left += tileWidth) {
      const svg = chartSvg(chart, { left, top, width: Math.min(tileWidth, chart.width - left), height: Math.min(tileHeight, chart.height - top) })
      const { canvas, width, height } = await rasterizeChartSvg(svg, 2200)
      const jpegUrl = canvas.toDataURL('image/jpeg', .94)
      pages.push({ jpeg: Uint8Array.from(atob(jpegUrl.slice(jpegUrl.indexOf(',') + 1)), (char) => char.charCodeAt(0)), width, height })
    }
    downloadBlob(makeRasterPdf(pages), sanitizeFileName(chart.title) + '.pdf')
    return
  }
  const svg = chartSvg(chart)
  const { canvas, width, height } = await rasterizeChartSvg(svg, 2800)

  let blob: Blob
  if (format === 'png') {
    blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('PNG 파일을 만들지 못했습니다.')), 'image/png'))
  } else {
    const jpegUrl = canvas.toDataURL('image/jpeg', .94)
    const jpeg = Uint8Array.from(atob(jpegUrl.slice(jpegUrl.indexOf(',') + 1)), (char) => char.charCodeAt(0))
    blob = makeImagePdf(jpeg, width, height)
  }
  downloadBlob(blob, sanitizeFileName(chart.title) + '.' + format)
}

async function rasterizeChartSvg(svg: string, maxDimension: number) {
  const match = svg.match(/width="([\d.]+)" height="([\d.]+)"/)
  const sourceWidth = Number(match?.[1] ?? 1000)
  const sourceHeight = Number(match?.[2] ?? 800)
  const scale = Math.min(1, maxDimension / sourceWidth, maxDimension / sourceHeight)
  const width = Math.max(1, Math.round(sourceWidth * scale))
  const height = Math.max(1, Math.round(sourceHeight * scale))
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('차트 이미지를 만들지 못했습니다.'))
  })
  const canvas = window.document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('이미지 내보내기를 시작하지 못했습니다.')
  context.fillStyle = '#fff'; context.fillRect(0, 0, width, height); context.drawImage(image, 0, 0, width, height)
  return { canvas, width, height }
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = window.document.createElement('a')
  anchor.href = url; anchor.download = name; anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function sanitizeFileName(value: string) {
  const name = value.trim().replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)
  return name || '차트'
}

function makeImagePdf(jpeg: Uint8Array, width: number, height: number) {
  return makeRasterPdf([{ jpeg, width, height }])
}

export function makeRasterPdf(pages: { jpeg: Uint8Array; width: number; height: number }[]) {
  const pageWidth = 595
  const pageHeight = 842
  const encoder = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = [0]
  let length = 0
  const append = (part: Uint8Array) => { parts.push(part); length += part.length }
  const ascii = (value: string) => encoder.encode(value)
  append(ascii('%PDF-1.4\n'))
  const objects: (string | Uint8Array)[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [' + pages.map((_, index) => (3 + index * 3) + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>',
  ]
  pages.forEach((page, index) => {
    const pageId = 3 + index * 3
    const imageId = pageId + 1
    const contentId = pageId + 2
    const fit = Math.min(pageWidth / page.width, pageHeight / page.height)
    const drawWidth = page.width * fit
    const drawHeight = page.height * fit
    const x = (pageWidth - drawWidth) / 2
    const y = (pageHeight - drawHeight) / 2
    const commands = encoder.encode(`q\n${drawWidth.toFixed(3)} 0 0 ${drawHeight.toFixed(3)} ${x.toFixed(3)} ${y.toFixed(3)} cm\n/Im${index} Do\nQ\n`)
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im${index} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`)
    objects.push(new Uint8Array())
    objects.push(`<< /Length ${commands.length} >>\nstream\n${new TextDecoder().decode(commands)}endstream`)
  })
  for (let index = 0; index < objects.length; index++) {
    const objectId = index + 1
    offsets.push(length)
    append(ascii(`${objectId} 0 obj\n`))
    if (objectId >= 4 && (objectId - 4) % 3 === 0) {
      const pageIndex = (objectId - 4) / 3
      const page = pages[pageIndex]
      append(ascii(`<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`))
      append(page.jpeg)
      append(ascii('\nendstream'))
    } else {
      const object = objects[index]
      append(typeof object === 'string' ? ascii(object) : object)
    }
    append(ascii('\nendobj\n'))
  }
  const xref = length
  append(ascii(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`))
  for (const offset of offsets.slice(1)) append(ascii(`${String(offset).padStart(10, '0')} 00000 n \n`))
  append(ascii(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`))
  const blobParts = parts.map((part) => part.buffer.slice(part.byteOffset, part.byteOffset + part.byteLength) as ArrayBuffer)
  return new Blob(blobParts, { type: 'application/pdf' })
}
