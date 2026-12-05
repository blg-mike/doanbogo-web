import { describe, expect, it } from 'vitest'
import { quantizePixels } from './chartImage'

describe('quantizePixels', () => {
  it('leaves transparent pixels empty and caps the palette', () => {
    const pixels = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 255, 0,
    ])

    const result = quantizePixels(pixels, 2)

    expect(result.palette).toHaveLength(2)
    expect(result.cells[3]).toBeNull()
    expect(result.cells.slice(0, 3).every((cell) => result.palette.includes(cell!))).toBe(true)
  })

  it('handles fully transparent input without inventing colors', () => {
    const result = quantizePixels(new Uint8ClampedArray([0, 0, 0, 0]), 8)

    expect(result).toEqual({ cells: [null], palette: [] })
  })
})
