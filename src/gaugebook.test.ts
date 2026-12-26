import { describe, expect, it } from 'vitest'
import { needleSize, washedMeasurement } from './gaugebook.js'

describe('gaugebook needle size', () => {
  it('adds mm to plain numbers, including sizes saved before free text was allowed', () => {
    expect(needleSize('4.5')).toBe('4.5 mm')
    expect(needleSize(' 4 ')).toBe('4 mm')
  })

  it('keeps free text as entered and treats blanks as missing', () => {
    expect(needleSize('4.5 mm')).toBe('4.5 mm')
    expect(needleSize('US 7')).toBe('US 7')
    expect(needleSize('  ')).toBe('')
    expect(needleSize(undefined)).toBe('')
  })
})

describe('gaugebook washed measurement', () => {
  it('carries over only the stitch and row counts from the previous measurement', () => {
    const blank = { id: 'new', stage: '미지정', custom: '', date: '2026-12-26', width: '', height: '', stitches: '', rows: '', edge: false, same: false }
    const previous = { ...blank, id: 'old', stage: '세탁 전', date: '2026-12-01', width: '10', height: '11', stitches: '22', rows: '30.5', edge: true }
    expect(washedMeasurement(previous, blank)).toEqual({ ...blank, stage: '세탁 후 완전 건조', stitches: '22', rows: '30.5' })
    expect(blank.stitches).toBe('')
  })
})
