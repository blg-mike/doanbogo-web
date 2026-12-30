import { describe, expect, it } from 'vitest'
import { clampToBounds, placeViewerMiniBar } from './viewerMiniBarPlacement'

const bounds = { left: 12, top: 68, width: 351, height: 520 }
const button = { width: 64, height: 44 }
const place = (left: number, top: number, open: boolean, height = open ? 420 : 44) => placeViewerMiniBar({ bounds, home: { ...button, left, top }, height, open, panelWidth: 246 })

describe('viewer tool box placement', () => {
  it('keeps the button inside the free area', () => {
    expect(clampToBounds(bounds, { ...button, left: -50, top: 900 })).toEqual({ left: 12, top: 544 })
  })

  it('leaves a collapsed button where the user put it', () => {
    expect(place(150, 400, false)).toMatchObject({ left: 150, top: 400 })
  })

  it('raises an opened box so every tool stays on screen', () => {
    expect(place(12, 544, true)).toMatchObject({ left: 12, top: 168, panelLeft: 72, panelUp: true, panelMaxHeight: 520 })
  })

  it('opens settings toward the free side and leaves the middle when neither side fits', () => {
    expect(place(299, 68, true)).toMatchObject({ left: 299, panelLeft: -254 })
    expect(place(150, 68, true)).toMatchObject({ left: 12, panelLeft: 72 })
    expect(place(200, 68, true)).toMatchObject({ left: 299, panelLeft: -254 })
  })

  it('keeps the text panel of a collapsed button inside the area', () => {
    for (const left of [12, 150, 299]) for (const top of [68, 300, 544]) {
      const placed = place(left, top, false)
      expect(placed.left + placed.panelLeft).toBeGreaterThanOrEqual(12)
      expect(placed.left + placed.panelLeft + 246).toBeLessThanOrEqual(363)
      expect(placed.panelMaxHeight).toBeGreaterThan(200)
    }
  })
})
