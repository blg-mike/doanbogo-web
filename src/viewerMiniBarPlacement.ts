import type { ViewerPopupRect } from './viewerPopupResize'

const EDGE = 12
const GAP = 8
const BUTTON_HEIGHT = 44

export function clampToBounds(bounds: ViewerPopupRect, rect: ViewerPopupRect) {
  return {
    left: Math.max(bounds.left, Math.min(bounds.left + bounds.width - rect.width, rect.left)),
    top: Math.max(bounds.top, Math.min(bounds.top + bounds.height - rect.height, rect.top)),
  }
}

/**
 * Places the tool box around the spot the user chose for its collapsed button.
 * Opening it may move the box so the tools and the settings panel beside them stay on screen.
 */
export function placeViewerMiniBar({ bounds, home, height, open, panelWidth }: {
  bounds: ViewerPopupRect
  home: ViewerPopupRect
  height: number
  open: boolean
  panelWidth: number
}) {
  const right = bounds.left + bounds.width
  const bottom = bounds.top + bounds.height
  let { left, top } = clampToBounds(bounds, { ...home, height: open ? height : home.height })
  const fitsRight = left + home.width + GAP + panelWidth <= right
  const fitsLeft = left - GAP - panelWidth >= bounds.left
  const nearRight = left + home.width / 2 > bounds.left + bounds.width / 2
  if (open && !fitsRight && !fitsLeft) left = nearRight ? right - home.width : bounds.left
  const onLeft = open ? !fitsRight && (fitsLeft || nearRight) : !fitsRight
  const wantedLeft = onLeft ? left - GAP - panelWidth : left + home.width + GAP
  // The collapsed button is above or below its panel, so that panel may slide over the button's column.
  const panelLeft = open ? wantedLeft : Math.max(bounds.left, Math.min(right - panelWidth, wantedLeft))
  const panelUp = home.top + home.height / 2 > bounds.top + bounds.height / 2
  const barHeight = open ? height : home.height
  const panelMaxHeight = panelUp
    ? top + (open ? barHeight : -4) - bounds.top
    : bottom - top - BUTTON_HEIGHT - 4
  return { left, top, panelLeft: panelLeft - left, panelUp, panelMaxHeight: Math.max(0, panelMaxHeight) }
}

export const VIEWER_MINI_BAR_EDGE = EDGE
