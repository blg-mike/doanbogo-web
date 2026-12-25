import type { PageRotation } from './types'

export function inverseRotatePoint(point: { x: number; y: number }, rotation: PageRotation) {
  if (rotation === 90) return { x: point.y, y: 1 - point.x }
  if (rotation === 180) return { x: 1 - point.x, y: 1 - point.y }
  if (rotation === 270) return { x: 1 - point.y, y: point.x }
  return point
}

const A4_SHORT_SIDE = 595

/** Stroke widths are stored in A4-sized page units. Photo pages are measured in pixels, so their strokes are drawn wider to look the same. */
export function imagePageStrokeScale(size: { width: number; height: number }) {
  return Math.max(1, Math.min(size.width, size.height) / A4_SHORT_SIDE)
}

export function rotatedPageSize(size: { width: number; height: number }, rotation: PageRotation) {
  return rotation === 90 || rotation === 270
    ? { width: size.height, height: size.width }
    : size
}
