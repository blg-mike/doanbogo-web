import type { PatternLine } from './patternParser'

export const MAX_PATTERN_PAGES = 60
export const MAX_PATTERN_CHARS = 200_000

export interface PatternTextItem {
  str: string
  transform: number[]
  width: number
  height?: number
}

export interface PatternPageGeometry {
  width: number
  height: number
  /** PDF 좌표(x, 아래에서 위로 y) → 화면 좌표(위에서 아래로 y) */
  toViewport: (x: number, y: number) => [number, number]
}

/**
 * pdf.js 텍스트 항목을 읽는 순서대로 줄로 묶는다.
 * 기준선 y가 글자 높이의 절반 이상 달라지거나, 왼쪽으로 되돌아가거나, 큰 가로 간격(다단 편집)이 생기면 새 줄이다.
 */
export function textItemsToLines(items: PatternTextItem[], page: PatternPageGeometry, pageNumber: number): PatternLine[] {
  const lines: PatternLine[] = []
  let current: { text: string; x: number; y: number; height: number; endX: number } | null = null
  const flush = () => {
    if (current && current.text.trim()) {
      lines.push({ text: current.text.replace(/\s+/g, ' ').trim(), pageNumber, x: current.x / page.width, y: current.y / page.height, height: current.height / page.height })
    }
    current = null
  }
  for (const item of items) {
    if (!item.str || item.transform.length < 6) continue
    const [x, y] = page.toViewport(item.transform[4], item.transform[5])
    const height = Math.max(1, item.height || Math.hypot(item.transform[2], item.transform[3]))
    const width = Math.max(0, item.width || 0)
    const line = current as { text: string; x: number; y: number; height: number; endX: number } | null
    if (line) {
      const sameRow = Math.abs(y - line.y) <= Math.max(line.height, height) * 0.5
      const gap = x - line.endX
      if (!sameRow || gap < -height || gap > page.width * 0.12) flush()
      else {
        const needsSpace = gap > height * 0.15 && !line.text.endsWith(' ') && !item.str.startsWith(' ')
        line.text += (needsSpace ? ' ' : '') + item.str
        line.endX = Math.max(line.endX, x + width)
        line.height = Math.max(line.height, height)
        continue
      }
    }
    current = { text: item.str, x, y, height, endX: x + width }
  }
  flush()
  // 스트림 순서를 유지한다(다단 편집에서 열 순서 보존).
  return lines
}

export interface PatternExtractResult {
  lines: PatternLine[]
  pageCount: number
  readPages: number
  characters: number
  truncated: boolean
}

export class PatternExtractCancelled extends Error {
  constructor() {
    super('cancelled')
  }
}

/** 문서 원본 PDF를 따로 열어 글자를 줄 단위로 추출한다. Viewer의 PDF 렌더 자원과 분리된다. */
export async function extractPatternLines(pdfBlob: Blob, options: { signal?: AbortSignal; onProgress?: (page: number, total: number) => void } = {}): Promise<PatternExtractResult> {
  const { openPdf } = await import('./pdf')
  const opened = await openPdf(pdfBlob)
  try {
    const pdf = opened.document
    const total = Math.min(pdf.numPages, MAX_PATTERN_PAGES)
    const lines: PatternLine[] = []
    let characters = 0
    let readPages = 0
    let truncated = pdf.numPages > MAX_PATTERN_PAGES
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      if (options.signal?.aborted) throw new PatternExtractCancelled()
      options.onProgress?.(pageNumber, total)
      const page = await pdf.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      if (options.signal?.aborted) throw new PatternExtractCancelled()
      const items = content.items.flatMap((item) => 'str' in item ? [item as PatternTextItem] : [])
      const pageLines = textItemsToLines(items, {
        width: viewport.width,
        height: viewport.height,
        toViewport: (x, y) => viewport.convertToViewportPoint(x, y) as [number, number],
      }, pageNumber)
      page.cleanup()
      readPages = pageNumber
      for (const line of pageLines) {
        if (characters + line.text.length > MAX_PATTERN_CHARS) { truncated = true; break }
        characters += line.text.length
        lines.push(line)
      }
      if (characters >= MAX_PATTERN_CHARS) break
    }
    return { lines, pageCount: pdf.numPages, readPages, characters, truncated }
  } finally {
    await opened.dispose()
  }
}

/** 페이지당 평균 40자 미만이면 글자가 없는(스캔·사진) PDF로 본다. */
export function hasReadableText(result: Pick<PatternExtractResult, 'characters' | 'readPages'>) {
  return result.readPages > 0 && result.characters >= result.readPages * 40
}
