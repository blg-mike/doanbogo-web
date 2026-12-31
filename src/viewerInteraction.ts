import type { AnnotationTool, PaneId } from './types'

export type WheelInput = {
  deltaX: number
  deltaY: number
  deltaMode: number
  ctrlKey: boolean
}

export type ZoomFocus = { x: number; y: number; clientX: number; clientY: number; zoom: number; paneId: PaneId; page: number; rotation: number }

export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 12
/** 25%p steps up to 500%, then 100%p steps so high zoom does not need dozens of clicks. */
export const ZOOM_STEP = 0.25
export const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75, 4, 4.25, 4.5, 4.75, 5, 6, 7, 8, 9, 10, 11, 12] as const
export const PAGE_SWIPE_MIN_DISTANCE = 64
export const PAGE_SWIPE_AXIS_RATIO = 1.5
export const PAGE_SWIPE_MAX_DURATION = 1000

/** Fingers, a pen tip, and the primary mouse button turn pages; a pen's side button does not. */
export function isPageSwipePointer(pointerType: string, button: number) {
  return pointerType === 'touch' || (pointerType === 'mouse' || pointerType === 'pen') && button === 0
}

/** True while typing, so single-key tool shortcuts never swallow text. Sliders and buttons do not count. */
export function isTypingTarget(target: EventTarget | null) {
  const element = target as (Element & { isContentEditable?: boolean }) | null
  if (!element || typeof element.closest !== 'function') return false
  return Boolean(element.isContentEditable || element.closest('textarea, select, [contenteditable="true"], input:not([type="range"]):not([type="color"]):not([type="checkbox"]):not([type="radio"])'))
}

export function classifyPageSwipe(deltaX: number, deltaY: number, durationMs: number): -1 | 1 | null {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY) || !Number.isFinite(durationMs)) return null
  if (durationMs < 0 || durationMs > PAGE_SWIPE_MAX_DURATION || Math.abs(deltaX) < PAGE_SWIPE_MIN_DISTANCE) return null
  if (Math.abs(deltaX) < PAGE_SWIPE_AXIS_RATIO * Math.abs(deltaY)) return null
  return deltaX > 0 ? -1 : 1
}

export function stepZoomLevel(zoom: number, direction: -1 | 1) {
  if (direction > 0) return ZOOM_LEVELS.find((level) => level > zoom + 0.0001) ?? ZOOM_LEVELS[ZOOM_LEVELS.length - 1]
  return [...ZOOM_LEVELS].reverse().find((level) => level < zoom - 0.0001) ?? ZOOM_LEVELS[0]
}

export function nearestZoomLevel(zoom: number) {
  return ZOOM_LEVELS.reduce((nearest, level) => Math.abs(level - zoom) <= Math.abs(nearest - zoom) + 1e-12 ? level : nearest, ZOOM_LEVELS[0])
}

export function regionHighlightPointerAction(tool: AnnotationTool, hitsRegion: boolean, selected = false) {
  if (hitsRegion) {
    if (tool === 'region-highlight') return selected ? 'move' as const : 'select' as const
    if (tool === 'pan') return selected ? 'move' as const : 'select' as const
    return 'ignore' as const
  }
  return tool === 'region-highlight' ? 'create' as const : 'ignore' as const
}

export function canStartPaneGesture(owner: PaneId | null, paneId: PaneId) {
  return owner === null || owner === paneId
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value))
}

export function classifyWheelInput({ deltaX, deltaY, deltaMode, ctrlKey }: WheelInput) {
  if (ctrlKey) return 'zoom'
  if (deltaY === 0) return 'pan'
  if (deltaX !== 0) return 'pan'
  if (deltaMode === 1 || deltaMode === 2) return 'zoom'
  return Number.isInteger(deltaY) && Math.abs(deltaY) >= 50 ? 'zoom' : 'pan'
}

export function wheelActionForBurst(action: 'pan' | 'zoom', now: number, burstUntil: number) {
  const inBurst = now < burstUntil
  return {
    action: action === 'zoom' && inBurst ? 'pan' as const : action,
    burstUntil: action === 'pan' || inBurst ? now + 200 : burstUntil,
  }
}

export function wheelZoom(zoom: number, input: WheelInput) {
  if (input.ctrlKey) {
    const delta = input.deltaY || input.deltaX
    return delta === 0 ? zoom : stepZoomLevel(zoom, delta < 0 ? 1 : -1)
  }
  const steps = Math.max(1, Math.min(3, input.deltaMode === 0 ? Math.round(Math.abs(input.deltaY) / 100) : Math.ceil(Math.abs(input.deltaY) / (input.deltaMode === 1 ? 3 : 1))))
  let nextZoom = zoom
  for (let index = 0; index < steps; index += 1) nextZoom = stepZoomLevel(nextZoom, input.deltaY < 0 ? 1 : -1)
  return nextZoom
}

export function anchoredScrollOffset(pageOffset: number, pageSize: number, pagePosition: number, pointerOffset: number, scrollSize: number, viewportSize: number) {
  const maximum = Math.max(0, scrollSize - viewportSize)
  return clamp(pageOffset + pageSize * pagePosition - pointerOffset, 0, maximum)
}

export function pagePositionAtClientPoint(rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, pageWidth: number, pageHeight: number, rotation: number, scale: number, clientX: number, clientY: number) {
  const radians = rotation * Math.PI / 180
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  const dx = clientX - (rect.left + rect.width / 2)
  const dy = clientY - (rect.top + rect.height / 2)
  const localX = (cosine * dx + sine * dy) / Math.max(scale, 0.0001)
  const localY = (-sine * dx + cosine * dy) / Math.max(scale, 0.0001)
  return {
    x: clamp(0.5 + localX / Math.max(pageWidth, 1), 0, 1),
    y: clamp(0.5 + localY / Math.max(pageHeight, 1), 0, 1),
  }
}

export function visiblePageFocus(pageRect: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>, viewportRect: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>, pageWidth: number, pageHeight: number, rotation: number, scale: number) {
  const left = Math.max(pageRect.left, viewportRect.left)
  const top = Math.max(pageRect.top, viewportRect.top)
  const right = Math.min(pageRect.right, viewportRect.right)
  const bottom = Math.min(pageRect.bottom, viewportRect.bottom)
  const viewportCenterX = (viewportRect.left + viewportRect.right) / 2
  const viewportCenterY = (viewportRect.top + viewportRect.bottom) / 2
  const clientX = right > left && bottom > top ? (left + right) / 2 : clamp(viewportCenterX, pageRect.left, pageRect.right)
  const clientY = right > left && bottom > top ? (top + bottom) / 2 : clamp(viewportCenterY, pageRect.top, pageRect.bottom)
  return { ...pagePositionAtClientPoint(pageRect, pageWidth, pageHeight, rotation, scale, clientX, clientY), clientX, clientY }
}

export function isZoomFocusCurrent(focus: ZoomFocus, paneId: PaneId, page: number, rotation: number, zoom: number) {
  return focus.paneId === paneId && focus.page === page && focus.rotation === rotation && Math.abs(focus.zoom - zoom) < 0.001
}

export function visiblePageCrop(pageRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, viewportRect: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>, pageWidth: number, pageHeight: number, rotation: number, scale: number) {
  const left = Math.max(pageRect.left, viewportRect.left)
  const top = Math.max(pageRect.top, viewportRect.top)
  const right = Math.min(pageRect.left + pageRect.width, viewportRect.right)
  const bottom = Math.min(pageRect.top + pageRect.height, viewportRect.bottom)
  if (right <= left || bottom <= top) return null
  const points = [
    pagePositionAtClientPoint(pageRect, pageWidth, pageHeight, rotation, scale, left, top),
    pagePositionAtClientPoint(pageRect, pageWidth, pageHeight, rotation, scale, right, top),
    pagePositionAtClientPoint(pageRect, pageWidth, pageHeight, rotation, scale, left, bottom),
    pagePositionAtClientPoint(pageRect, pageWidth, pageHeight, rotation, scale, right, bottom),
  ]
  const x = Math.min(...points.map((point) => point.x))
  const y = Math.min(...points.map((point) => point.y))
  return { x, y, width: Math.max(...points.map((point) => point.x)) - x, height: Math.max(...points.map((point) => point.y)) - y }
}

export function clientPointForPagePosition(rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, pageWidth: number, pageHeight: number, rotation: number, scale: number, x: number, y: number) {
  const radians = rotation * Math.PI / 180
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  const localX = (x - 0.5) * pageWidth * scale
  const localY = (y - 0.5) * pageHeight * scale
  return {
    x: rect.left + rect.width / 2 + cosine * localX - sine * localY,
    y: rect.top + rect.height / 2 + sine * localX + cosine * localY,
  }
}

export function pinchPreviewTranslation(centerX: number, centerY: number, pageWidth: number, pageHeight: number, rotation: number, scale: number, pageX: number, pageY: number, targetX: number, targetY: number) {
  const point = clientPointForPagePosition({ left: centerX - 0.5, top: centerY - 0.5, width: 1, height: 1 }, pageWidth, pageHeight, rotation, scale, pageX, pageY)
  return { x: targetX - point.x, y: targetY - point.y }
}

export function scrollOffsetForZoomFocus(scrollOffset: number, pagePointClient: number, pointerClient: number, scrollSize: number, viewportSize: number) {
  const maximum = Math.max(0, scrollSize - viewportSize)
  return clamp(scrollOffset + pagePointClient - pointerClient, 0, maximum)
}

export function isEditableTarget(target: EventTarget | null) {
  const element = target as (Element & { isContentEditable?: boolean }) | null
  if (!element || typeof element.closest !== 'function') return false
  return Boolean(element.isContentEditable || element.closest('input, textarea, select, button, [contenteditable="true"], [role="dialog"], [role="toolbar"]'))
}

// 손가락을 떼는 순간까지 움직이면 브라우저가 관성 이동으로 보고, 다음 첫 탭을 관성을 멈추는 데 써서 클릭을 보내지 않는다.
// 도안은 앱이 직접 움직이므로 끌기를 여기서 소비한다. 8px까지는 탭의 손떨림으로 보고 브라우저에 맡긴다.
export function suppressTouchFling(area: EventTarget) {
  let start: { x: number; y: number } | null = null
  let dragging = false
  const onTouchStart = (event: Event) => {
    const { target, touches } = event as TouchEvent
    if (touches.length > 1) return
    const native = (target as Element).closest('input, textarea, select, [contenteditable="true"], .note-display')
    start = native ? null : { x: touches[0].clientX, y: touches[0].clientY }
    dragging = false
  }
  const onTouchMove = (event: Event) => {
    if (!start) return
    const { touches } = event as TouchEvent
    dragging ||= touches.length > 1 || Math.hypot(touches[0].clientX - start.x, touches[0].clientY - start.y) > 8
    if (dragging && event.cancelable) event.preventDefault()
  }
  area.addEventListener('touchstart', onTouchStart, { passive: true })
  area.addEventListener('touchmove', onTouchMove, { passive: false })
  return () => {
    area.removeEventListener('touchstart', onTouchStart)
    area.removeEventListener('touchmove', onTouchMove)
  }
}
