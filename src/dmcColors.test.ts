import { describe, expect, it } from 'vitest'
import { DMC_COLORS } from './dmcColors'

describe('DMC color reference', () => {
  it('provides the sourced color codes and valid display colors', () => {
    expect(DMC_COLORS).toHaveLength(454)
    expect(DMC_COLORS.find((color) => color.code === '310')).toMatchObject({ name: 'Black', hex: '#000000' })
    expect(DMC_COLORS.every((color) => /^#[\da-f]{6}$/i.test(color.hex) && color.code && color.name)).toBe(true)
  })
})
