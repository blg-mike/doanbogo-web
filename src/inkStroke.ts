import type { AnnotationRecord, AnnotationStyle, PageRotation, PageWorkRecord } from './types'

export type InkTool = 'pen' | 'line' | 'highlight'
export type InkPoint = { x: number; y: number }
export interface InkCryptoApi {
  randomUUID?: () => string
  getRandomValues?: (array: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>
}

export interface ActiveInkStroke {
  id: string
  pointerId: number
  documentId: string
  pageNumber: number
  rotation: PageRotation
  tool: InkTool
  style: AnnotationStyle
  before: PageWorkRecord
  pageWidth: number
  pageHeight: number
  points: InkPoint[]
  /** Set once the pointer rested at the end of a roughly straight stroke. */
  straight?: boolean
}

export const STRAIGHTEN_HOLD_MS = 450
export const STRAIGHTEN_HOLD_TOLERANCE = 6
const STRAIGHTEN_MIN_LENGTH = 32
const STRAIGHTEN_AXIS_DEGREES = 4

export function appendInkPoint(points: InkPoint[], point: InkPoint, pageWidth: number, pageHeight: number): InkPoint[] {
  const last = points.at(-1)
  if (!last) return [point]
  if (Math.hypot((point.x - last.x) * pageWidth, (point.y - last.y) * pageHeight) < 1.5) return points
  return [...points, point]
}

/** True for a stroke that was meant as a line: long enough, no detours, and never far from its chord. */
export function isRoughlyStraight(points: InkPoint[], pageWidth: number, pageHeight: number) {
  if (points.length < 2) return false
  const pixels = points.map((point) => ({ x: point.x * pageWidth, y: point.y * pageHeight }))
  const first = pixels[0]
  const last = pixels.at(-1)!
  const dx = last.x - first.x
  const dy = last.y - first.y
  const length = Math.hypot(dx, dy)
  if (length < STRAIGHTEN_MIN_LENGTH) return false
  const travelled = pixels.reduce((sum, point, index) => index ? sum + Math.hypot(point.x - pixels[index - 1].x, point.y - pixels[index - 1].y) : 0, 0)
  if (travelled > length * 1.35) return false
  const tolerance = Math.max(8, length * 0.1)
  return pixels.every((point) => Math.abs((point.x - first.x) * dy - (point.y - first.y) * dx) / length <= tolerance)
}

/** The two ends of the straightened stroke. Nearly horizontal or vertical lines snap to the page axis. */
export function straightInkPoints(start: InkPoint, end: InkPoint, pageWidth: number, pageHeight: number): InkPoint[] {
  const dx = Math.abs(end.x - start.x) * pageWidth
  const dy = Math.abs(end.y - start.y) * pageHeight
  const slope = Math.tan(STRAIGHTEN_AXIS_DEGREES * Math.PI / 180)
  if (dy <= dx * slope) return [start, { x: end.x, y: start.y }]
  if (dx <= dy * slope) return [start, { x: start.x, y: end.y }]
  return [start, end]
}

/** Adds a pointer position. A straightened stroke keeps its start and moves only its far end. */
export function extendInkStroke(stroke: Pick<ActiveInkStroke, 'points' | 'straight' | 'pageWidth' | 'pageHeight'>, point: InkPoint): InkPoint[] {
  return stroke.straight
    ? straightInkPoints(stroke.points[0], point, stroke.pageWidth, stroke.pageHeight)
    : appendInkPoint(stroke.points, point, stroke.pageWidth, stroke.pageHeight)
}

export function createInkAnnotation(stroke: ActiveInkStroke, finalPoint?: InkPoint, pageWidth = 1, pageHeight = 1): AnnotationRecord {
  const points = finalPoint
    ? extendInkStroke({ ...stroke, pageWidth, pageHeight }, finalPoint)
    : stroke.points
  return {
    id: stroke.id,
    type: stroke.tool,
    points: stroke.tool === 'line' ? [points[0], points.at(-1)!] : points,
    style: stroke.style,
  }
}

export function createInkId(cryptoApi: InkCryptoApi | undefined = globalThis.crypto): string {
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID()
  if (cryptoApi?.getRandomValues) {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0'))
    return hex.slice(0, 4).join('') + '-' + hex.slice(4, 6).join('') + '-' + hex.slice(6, 8).join('') + '-' + hex.slice(8, 10).join('') + '-' + hex.slice(10).join('')
  }
  return 'ink-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
}
