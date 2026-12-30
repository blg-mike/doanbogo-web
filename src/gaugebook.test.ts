import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { listProjectPlans, needleSize, usageError, washedMeasurement, withUsage, yarnPlan, yarnUsage } from './gaugebook.js'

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

describe('gaugebook yarn usage', () => {
  const swatch = (weights: [string, string][], usage = {}) => ({ yarns: weights.map(([before, after]) => ({ name: '', usage: { before, after } })), usage })

  it('converts each yarn by the whole swatch, whether or not a cone core was weighed along', () => {
    const result = yarnUsage(swatch([['508', '500'], ['50', '44']], { width: '12', height: '15', stitches: '30', rows: '30', washed: '13.8' }))
    expect(result.yarns.map((y) => y.used)).toEqual([8, 6])
    expect(result.total.used).toBe(14)
    expect(result.yarns.map((y) => y.share?.toFixed(1))).toEqual(['57.1', '42.9'])
    expect(result.yarns.map((y) => y.per100?.toFixed(2))).toEqual(['4.44', '3.33'])
    expect(result.yarns.map((y) => y.per1000?.toFixed(2))).toEqual(['8.89', '6.67'])
    expect(result.difference?.toFixed(1)).toBe('-0.2')
  })

  it('leaves totals and conversions unknown instead of zero while inputs are missing', () => {
    const result = yarnUsage(swatch([['20', '12'], ['', '']], { width: '12' }))
    expect(result.yarns[0]).toEqual({ used: 8, per100: null, per1000: null, share: null })
    expect(result.yarns[1].used).toBeNull()
    expect(result.total.used).toBeNull()
    expect(yarnUsage(swatch([['20', '']])).yarns[0].used).toBeNull()
    expect(yarnUsage(swatch([['20', '0']])).yarns[0].used).toBe(20)
  })

  it('prefers the washed swatch weight', () => {
    expect(yarnUsage(swatch([['20', '10']], { unwashed: '10.4', washed: '9.9' })).swatch).toBe(9.9)
    expect(yarnUsage(swatch([['20', '10']], { unwashed: '10.4', washed: '' })).swatch).toBe(10.4)
  })

  it('names the yarn that weighs more after knitting', () => {
    expect(usageError(swatch([['20', '10'], ['10', '12']]))).toContain('실 2')
    expect(usageError(swatch([['20', '10'], ['', '12']]))).toBe('')
  })

  it('opens records saved before yarn usage existed and keeps saved values', () => {
    const old = { id: 'a', yarns: [{ name: '메리노' }] }
    expect(yarnUsage(old).total.used).toBeNull()
    expect(usageError(old)).toBe('')
    expect(withUsage(old)).toMatchObject({ id: 'a', usage: { width: '', washed: '' }, yarns: [{ name: '메리노', usage: { before: '', after: '' } }] })
    expect(withUsage(swatch([['20', '10']], { width: '12' }))).toMatchObject({ usage: { width: '12' }, yarns: [{ usage: { before: '20', after: '10' } }] })
  })
})

describe('gaugebook yarn plan', () => {
  // 900코에 8g과 6g을 쓴 스와치
  const swatch = {
    yarns: [{ name: '퓨어그레이', usage: { before: '508', after: '500' } }, { name: '', usage: { before: '50', after: '44' } }],
    usage: { stitches: '30', rows: '30' },
  }

  it('scales each yarn by the expected stitches and compares it with the stock', () => {
    const plan = yarnPlan(swatch, { stitches: '45000', margin: '10', have: ['500', '250.5'] })
    expect(plan).toEqual([
      { name: '퓨어그레이', need: 440, have: 500, short: 0 },
      { name: '', need: 330, have: 250.5, short: 79.5 },
    ])
  })

  it('rounds up to whole grams without adding a gram for floating point noise', () => {
    expect(yarnPlan(swatch, { stitches: '45000' }).map((y) => y.need)).toEqual([400, 300])
    expect(yarnPlan(swatch, { stitches: '45100' }).map((y) => y.need)).toEqual([401, 301])
  })

  it('keeps missing swatch data and stock unknown instead of zero', () => {
    expect(yarnPlan(swatch, { stitches: '' })[0]).toMatchObject({ need: null, short: null })
    expect(yarnPlan({ yarns: swatch.yarns }, { stitches: '45000', have: ['10'] })[0]).toMatchObject({ need: null, have: 10, short: null })
    expect(yarnPlan(swatch, { stitches: '45000', have: ['', '0'] }).map((y) => y.short)).toEqual([null, 300])
  })

  it('finds only the swatches linked to a project and tolerates older records', async () => {
    expect(await listProjectPlans('document:a')).toEqual([])
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('knitpeek-gaugebook')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve) => {
      const transaction = db.transaction('swatches', 'readwrite')
      transaction.objectStore('swatches').put({ id: 'old', name: '옛 기록', yarns: [{ name: '' }] })
      transaction.objectStore('swatches').put({ ...swatch, id: 'one', name: '합사', plans: [{ id: 'p', project: 'document:a', stitches: '45000', have: [] }] })
      transaction.oncomplete = () => resolve()
    })
    db.close()
    const plans = await listProjectPlans('document:a')
    expect(plans).toHaveLength(1)
    expect(plans[0]).toMatchObject({ recordId: 'one', swatch: '합사', stitches: 45000 })
    expect(plans[0].yarns.map((y) => y.need)).toEqual([400, 300])
    expect(await listProjectPlans('document:b')).toEqual([])
  })
})
