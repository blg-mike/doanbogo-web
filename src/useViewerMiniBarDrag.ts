import { useCallback, useEffect, useLayoutEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { canStartCounterPopoverDrag, COUNTER_POPOVER_LONG_PRESS_MS, shouldCancelCounterPopoverLongPress } from './counterPopoverDrag'
import { clampToBounds, placeViewerMiniBar, VIEWER_MINI_BAR_EDGE } from './viewerMiniBarPlacement'
import type { ViewerPopupRect } from './viewerPopupResize'
import { createViewerToolPosition, getViewerToolPosition, readViewerToolPosition, saveViewerToolPosition, type ViewerToolPosition } from './viewerToolPositions'

const BUTTON_SELECTOR = '.viewer-mini-accordion-button'

/** Free area between the viewer header and footer, relative to the floating layer. */
function getBounds(bar: HTMLElement): ViewerPopupRect | null {
  const layer = bar.offsetParent?.getBoundingClientRect()
  if (!layer) return null
  const shell = bar.closest('.viewer-shell')
  const header = shell?.querySelector(':scope > .viewer-header')?.getBoundingClientRect()
  const footer = shell?.querySelector(':scope > .viewer-footer')?.getBoundingClientRect()
  const top = (header?.height ? header.bottom - layer.top : 0) + VIEWER_MINI_BAR_EDGE
  const bottom = (footer?.height ? footer.top - layer.top : layer.height) - VIEWER_MINI_BAR_EDGE
  const width = layer.width - VIEWER_MINI_BAR_EDGE * 2
  return width > 0 && bottom > top ? { left: VIEWER_MINI_BAR_EDGE, top, width, height: bottom - top } : null
}

/** Long press (touch) or drag (mouse) moves the collapsed tool box. Styles are written directly so the PDF viewer does not re-render. */
export function useViewerMiniBarDrag(bar: HTMLElement | null, open: boolean, onClose: () => void) {
  const positionRef = useRef<ViewerToolPosition | null | undefined>(undefined)
  const stopRef = useRef<(() => void) | null>(null)
  const suppressClickRef = useRef(false)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  const place = useCallback(() => {
    if (!bar || bar.dataset.dragging) return
    if (positionRef.current === undefined) positionRef.current = readViewerToolPosition('miniBar')
    const bounds = positionRef.current && getBounds(bar)
    const button = bar.querySelector<HTMLElement>(BUTTON_SELECTOR)
    if (!positionRef.current || !bounds || !button) return
    const size = { width: bar.offsetWidth, height: button.offsetHeight }
    const home = getViewerToolPosition(bounds, size, positionRef.current)
    if (!home) return
    const placed = placeViewerMiniBar({ bounds, home: { ...home, ...size }, height: bar.offsetHeight, open, panelWidth: Math.min(246, window.innerWidth - 72) })
    bar.style.left = `${placed.left}px`
    bar.style.top = `${placed.top}px`
    bar.style.setProperty('--viewer-mini-panel-left', `${placed.panelLeft}px`)
    bar.style.setProperty('--viewer-mini-panel-max-height', `${placed.panelMaxHeight}px`)
    bar.dataset.moved = placed.panelUp ? 'up' : 'down'
  }, [bar, open])

  useLayoutEffect(() => {
    if (!bar) return
    place()
    const observer = new ResizeObserver(place)
    const shell = bar.closest('.viewer-shell')
    for (const element of [bar, bar.offsetParent, shell?.querySelector(':scope > .viewer-header'), shell?.querySelector(':scope > .viewer-footer')]) if (element) observer.observe(element)
    return () => observer.disconnect()
  }, [bar, place])

  useEffect(() => () => stopRef.current?.(), [bar])

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    suppressClickRef.current = false
    if (!bar || event.button !== 0 || !event.isPrimary) return
    stopRef.current?.()
    const { pointerId, pointerType, clientX: startX, clientY: startY, currentTarget: button } = event
    let start: ViewerPopupRect | null = null
    let bounds: ViewerPopupRect | null = null
    let before = ''
    let last = { x: startX, y: startY }
    let timer: number | undefined

    const begin = () => {
      const layer = bar.offsetParent?.getBoundingClientRect()
      bounds = getBounds(bar)
      if (!layer || !bounds) return stop()
      const box = button.getBoundingClientRect()
      start = { left: box.left - layer.left, top: box.top - layer.top, width: bar.offsetWidth, height: button.offsetHeight }
      before = bar.style.cssText
      suppressClickRef.current = true
      bar.dataset.dragging = 'true'
      onCloseRef.current()
      try { button.setPointerCapture(pointerId) } catch { /* Window listeners keep the drag available. */ }
      apply()
    }
    const apply = () => {
      if (!start || !bounds) return null
      const next = clampToBounds(bounds, { ...start, left: start.left + last.x - startX, top: start.top + last.y - startY })
      bar.style.left = `${next.left}px`
      bar.style.top = `${next.top}px`
      return { ...start, ...next }
    }
    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return
      last = { x: moveEvent.clientX, y: moveEvent.clientY }
      if (start) { moveEvent.preventDefault(); apply(); return }
      if (!shouldCancelCounterPopoverLongPress(last.x - startX, last.y - startY)) return
      if (canStartCounterPopoverDrag(pointerType, 0)) begin()
      else stop()
    }
    const finish = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return
      const rect = apply()
      const position = rect && bounds && shouldCancelCounterPopoverLongPress(last.x - startX, last.y - startY) ? createViewerToolPosition(bounds, rect) : null
      if (position) {
        positionRef.current = position
        saveViewerToolPosition('miniBar', position)
      } else if (start) bar.style.cssText = before
      stop()
    }
    const cancel = () => {
      if (start) bar.style.cssText = before
      stop()
    }
    const keydown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Escape' || !start) return
      keyEvent.preventDefault()
      keyEvent.stopImmediatePropagation()
      cancel()
    }
    const stop = () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('pointercancel', cancel, true)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', keydown, true)
      delete bar.dataset.dragging
      stopRef.current = null
      placeRef.current()
    }
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', cancel, true)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', keydown, true)
    stopRef.current = cancel
    if (!canStartCounterPopoverDrag(pointerType, 0)) timer = window.setTimeout(begin, COUNTER_POPOVER_LONG_PRESS_MS)
  }, [bar])

  // The drag closes an open box, so the gesture must finish with the placement of the latest render.
  const placeRef = useRef(place)
  useLayoutEffect(() => { placeRef.current = place }, [place])

  const onClickCapture = useCallback((event: ReactMouseEvent) => {
    if (!suppressClickRef.current || event.detail === 0) return
    suppressClickRef.current = false
    event.preventDefault()
    event.stopPropagation()
  }, [])

  return { onPointerDown, onClickCapture }
}
