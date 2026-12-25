import { describe, expect, it } from 'vitest'
import { createDefaultPrimaryProgressGuide, DEFAULT_PROGRESS_LINE_THICKNESS, ensurePrimaryProgressGuide, guideRowPosition, keepProgressLinePopoverOpenDuringZoom, migrateProgressGuides, prepareProgressGuidesForDirectInteraction, progressGuideCandidates, progressGuideMoveExceededThreshold, progressLinePopoverPageAnchor, progressLinePopoverPlacement, progressLinePopoverScreenPoint, progressLineStrokeWidth, progressMarkerPin, progressMarkerProgressFromPointer, shouldDismissProgressLinePopoverAfterTouch } from './progressLines'
import { imagePageStrokeScale } from './pageGeometry'
import type { PageWorkRecord } from './types'

function legacyWork(): PageWorkRecord {
  return {
    documentId: 'doc', pageNumber: 2, horizontalPosition: 0.4, verticalPosition: 0.7, annotations: [],
    horizontalGuides: [{ id: 'h1', position: 0.4, linkedCounterId: 'counter' }, { id: 'h2', position: 0.6 }],
    verticalGuides: [{ id: 'v1', position: 0.7 }], progressMigration: 'pending',
  }
}

describe('progress line migration', () => {
  it('offers old horizontal and vertical guides as migration choices', () => {
    expect(progressGuideCandidates(legacyWork()).map(({ axis, guide }) => axis + ':' + guide.id)).toEqual(['horizontal:h1', 'horizontal:h2', 'vertical:v1'])
  })

  it('keeps one primary and up to two references while archiving every old guide', () => {
    const work = legacyWork()
    const migrated = migrateProgressGuides(work, 'vertical:v1', ['horizontal:h1', 'horizontal:h2', 'horizontal:h2'])
    expect(migrated.horizontalGuides).toEqual([
      expect.objectContaining({ id: 'v1', role: 'primary', position: 0.7, xStartRatio: 0.15, xEndRatio: 0.85 }),
      expect.objectContaining({ id: 'h1', role: 'reference', linkedCounterId: undefined }),
      expect.objectContaining({ id: 'h2', role: 'reference' }),
    ])
    expect(migrated.verticalGuides).toEqual([])
    expect(migrated.progressMigration).toBe('complete')
    expect(migrated.legacyProgressGuides).toEqual({ horizontalGuides: work.horizontalGuides, verticalGuides: work.verticalGuides })
  })

  it('prepares legacy baselines for direct interaction and preserves their source data', () => {
    const work = legacyWork()

    const prepared = prepareProgressGuidesForDirectInteraction(work)

    expect(prepared).toMatchObject({
      progressMigration: 'complete',
      horizontalGuides: [{ id: 'h1', role: 'primary', xStartRatio: 0.15, xEndRatio: 0.85 }],
      verticalGuides: [],
      legacyProgressGuides: { horizontalGuides: work.horizontalGuides, verticalGuides: work.verticalGuides },
    })
  })

  it('migrates explicitly complete records that still contain roleless legacy guides', () => {
    const work = { ...legacyWork(), progressMigration: 'complete' as const }

    expect(prepareProgressGuidesForDirectInteraction(work).horizontalGuides).toContainEqual(
      expect.objectContaining({ id: 'h1', role: 'primary' }),
    )
  })

  it('leaves a new page with no guides empty', () => {
    const work: PageWorkRecord = { documentId: 'doc', pageNumber: 1, horizontalPosition: 0.5, verticalPosition: 0.5, annotations: [], horizontalGuides: [], verticalGuides: [], progressMigration: 'complete' }

    expect(prepareProgressGuidesForDirectInteraction(work)).toBe(work)
  })

  it('rejects an unknown primary and clamps automatic row positions to the page', () => {
    expect(() => migrateProgressGuides(legacyWork(), 'missing', [])).toThrow('주 진행선')
    const work = migrateProgressGuides(legacyWork(), 'horizontal:h1', [])
    const guide = { ...work.horizontalGuides![0], rowSpacing: 0.08, rowSpacingStartRow: 4, rowSpacingDirection: 'down' as const }
    expect(guideRowPosition(guide, 5)).toBeCloseTo(0.48)
    expect(guideRowPosition(guide, 30)).toBe(1)
  })

  it('starts a new line when there are no legacy guides to migrate', () => {
    const work: PageWorkRecord = { documentId: 'doc', pageNumber: 1, horizontalPosition: 0.37, verticalPosition: 0.5, annotations: [], horizontalGuides: [], verticalGuides: [], progressMigration: 'pending' }
    const migrated = migrateProgressGuides(work, '', [])
    expect(migrated.horizontalGuides).toEqual([expect.objectContaining({ role: 'primary', position: 0.37, xStartRatio: 0, xEndRatio: 1, thickness: 12 })])
    expect(migrated.progressMigration).toBe('complete')
    expect(migrated.legacyProgressGuides).toEqual({ horizontalGuides: [], verticalGuides: [] })
  })

  it('creates new primary guides at full page width with lighter default opacity and enlarged thickness', () => {
    expect(createDefaultPrimaryProgressGuide(0.62)).toMatchObject({
      role: 'primary', position: 0.62, xStartRatio: 0, xEndRatio: 1,
      opacity: 0.4,
      thickness: DEFAULT_PROGRESS_LINE_THICKNESS,
    })
  })
})

describe('default progress line', () => {
  it('adds one centered primary guide only when the page has none', () => {
    const work: PageWorkRecord = { documentId: 'doc', pageNumber: 1, horizontalPosition: 0.37, verticalPosition: 0.5, annotations: [], horizontalGuides: [], verticalGuides: [], progressMigration: 'complete' }
    const initialized = ensurePrimaryProgressGuide(work)

    expect(initialized.horizontalGuides).toEqual([expect.objectContaining({ role: 'primary', position: 0.37 })])
    expect(ensurePrimaryProgressGuide(initialized)).toBe(initialized)
  })
})

describe('progress line zoom thickness', () => {
  it('keeps the eight-pixel gesture threshold for line dragging', () => {
    expect(progressGuideMoveExceededThreshold(10, 20, 17, 20)).toBe(false)
    expect(progressGuideMoveExceededThreshold(10, 20, 18, 20)).toBe(false)
    expect(progressGuideMoveExceededThreshold(10, 20, 18.01, 20)).toBe(true)
    expect(progressGuideMoveExceededThreshold(10, 20, 16, 26)).toBe(true)
  })

  it('keeps line thickness proportional to the page when the Viewer resizes', () => {
    const pageWidth = 600
    const storedThickness = 4
    const previewCssWidth = 300
    const resizedCssWidth = 150

    const previewStroke = progressLineStrokeWidth(storedThickness)
    const resizedStroke = progressLineStrokeWidth(storedThickness)
    const previewCssThickness = previewStroke * previewCssWidth / pageWidth
    const resizedCssThickness = resizedStroke * resizedCssWidth / pageWidth

    expect(previewCssThickness).toBeCloseTo(2)
    expect(resizedCssThickness).toBeCloseTo(1)
    expect(previewCssThickness / previewCssWidth).toBeCloseTo(resizedCssThickness / resizedCssWidth)

  })

  it('draws the marker pin at a constant screen size above the line, pointing at the marker', () => {
    const pin = progressMarkerPin(300, 200, 12, 2, 2, 600, 800)
    expect(pin.flipped).toBe(false)
    expect(pin.tipX).toBe(300)
    expect(pin.tipY).toBe(200 - 6 - 2)
    expect(pin.tipY - pin.headY).toBe(17 * 2)
    expect(pin.tickTop).toBe(200 - 6 - 6)
    expect(pin.tickBottom).toBe(200 + 6 + 6)
    const zoomed = progressMarkerPin(300, 200, 12, 1, 1, 600, 800)
    expect((zoomed.tipY - zoomed.headY) / 1).toBe((pin.tipY - pin.headY) / 2)
  })

  it('keeps line thickness proportional to page dimensions during zoom preview and final rendering', () => {
    const pageWidth = 600
    const initialCssWidth = 300
    const previewScale = 1.25
    const targetCssWidth = initialCssWidth * previewScale
    const previewStroke = progressLineStrokeWidth(4)
    const settledStroke = progressLineStrokeWidth(4)
    const previewCssThickness = previewStroke * initialCssWidth / pageWidth * previewScale
    const settledCssThickness = settledStroke * targetCssWidth / pageWidth

    expect(previewCssThickness).toBeCloseTo(settledCssThickness)
  })

  it('draws lines on photo pages as thick as on an A4 PDF', () => {
    const photo = { width: 1920, height: 2560 }
    const cssWidth = 700
    const onPhoto = progressLineStrokeWidth(12, imagePageStrokeScale(photo)) * cssWidth / photo.width
    expect(onPhoto).toBeCloseTo(progressLineStrokeWidth(12) * cssWidth / 595)
    expect(imagePageStrokeScale({ width: 2560, height: 1920 })).toBe(imagePageStrokeScale(photo))
    expect(imagePageStrokeScale({ width: 400, height: 500 })).toBe(1)
  })

  it('flips the pin below the line near the top edge and keeps its head inside the page', () => {
    const top = progressMarkerPin(2, 10, 4, 1, 1, 600, 800)
    expect(top.flipped).toBe(true)
    expect(top.headY).toBeGreaterThan(top.tipY)
    expect(top.tipX).toBe(2)
    expect(top.headX).toBe(8)
    const right = progressMarkerPin(599, 400, 4, 1, 1, 600, 800)
    expect(right.headX).toBe(592)
  })
})

describe('progress line popover placement', () => {
  const bounds = { left: 0, top: 0, right: 800, bottom: 600 }
  const size = { width: 220, height: 160 }

  it('keeps the popup anchor attached to the selected line as it moves', () => {
    const first = progressLinePopoverPageAnchor(0.7, 0.02, 0.4)
    const moved = progressLinePopoverPageAnchor(0.7, 0.02, 0.6)
    expect(first.x).toBe(0.7)
    expect(first.y).toBeCloseTo(0.42)
    expect(moved.x).toBe(0.7)
    expect(moved.y).toBeCloseTo(0.62)
    expect(progressLinePopoverPageAnchor(-1, 0, 0)).toEqual({ x: 0, y: 0 })
    expect(progressLinePopoverScreenPoint({ x: 0.25, y: 0.5 }, 400, 600, { a: 2, b: 0, c: 0, d: 2, e: 20, f: 40 })).toEqual({ x: 220, y: 640 })
  })

  it('tries left, right, below, then above and keeps the menu inside the viewer', () => {
    expect(progressLinePopoverPlacement({ x: 400, y: 300 }, size, bounds)).toEqual({ left: 172, top: 220 })

    const nearLeft = progressLinePopoverPlacement({ x: 100, y: 300 }, size, bounds)
    expect(nearLeft).toEqual({ left: 108, top: 220 })

    const constrained = progressLinePopoverPlacement({ x: 12, y: 300 }, size, bounds)
    expect(constrained).toEqual({ left: 20, top: 220 })
  })

  it('keeps the popup open for zoom controls and touch gestures on the page', () => {
    expect(keepProgressLinePopoverOpenDuringZoom('mouse', true, false)).toBe(true)
    expect(keepProgressLinePopoverOpenDuringZoom('touch', false, true)).toBe(true)
    expect(keepProgressLinePopoverOpenDuringZoom('mouse', false, true)).toBe(false)
    expect(keepProgressLinePopoverOpenDuringZoom('touch', false, false)).toBe(false)
  })

  it('closes after a single outside touch and keeps open through pinch and cancellation', () => {
    expect(shouldDismissProgressLinePopoverAfterTouch(0, false, false)).toBe(true)
    expect(shouldDismissProgressLinePopoverAfterTouch(1, false, false)).toBe(false)
    expect(shouldDismissProgressLinePopoverAfterTouch(0, true, false)).toBe(false)
    expect(shouldDismissProgressLinePopoverAfterTouch(0, false, true)).toBe(false)
  })
})

describe('progress line marker dragging', () => {
  it('preserves the pointer grab offset and clamps the marker to the line', () => {
    const start = 0.1
    const end = 0.9
    const currentMarker = 0.6
    const pointer = 0.65
    const grabOffset = pointer - (start + (end - start) * currentMarker)

    expect(progressMarkerProgressFromPointer(pointer, start, end, grabOffset)).toBeCloseTo(currentMarker)
    expect(progressMarkerProgressFromPointer(pointer + 0.08, start, end, grabOffset)).toBeCloseTo(0.7)
    expect(progressMarkerProgressFromPointer(-1, start, end, grabOffset)).toBe(0)
    expect(progressMarkerProgressFromPointer(2, start, end, grabOffset)).toBe(1)
  })
})
