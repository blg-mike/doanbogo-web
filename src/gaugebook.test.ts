import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { fiberBlend, labelDoubt, listProjectPlans, localeCurrency, money, needleSize, pickUpText, roughWeights, swatchSize, usageError, washedMeasurement, weighingDoubts, withUsage, yarnCost, yarnLength, yarnPlan, yarnUsage } from './gaugebook.js'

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
    const blank = { id: 'new', stage: '미지정', custom: '', date: '2026-12-26', width: '', height: '', stitches: '', rows: '', same: false }
    const previous = { ...blank, id: 'old', stage: '세탁 전', date: '2026-12-01', width: '10', height: '11', stitches: '22', rows: '30.5' }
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
    expect(yarnUsage(swatch([['20', '20']])).yarns[0].used).toBeNull()
  })

  it('prefers the washed swatch weight', () => {
    expect(yarnUsage(swatch([['20', '10']], { unwashed: '10.4', washed: '9.9' })).swatch).toBe(9.9)
    expect(yarnUsage(swatch([['20', '10']], { unwashed: '10.4', washed: '' })).swatch).toBe(10.4)
  })

  it('follows the latest washed and dried measurement while asked to, and returns to typed values afterwards', () => {
    const typed = { stitches: '40', rows: '50', width: '16', height: '18' }
    const latest = { stage: '세탁 후 완전 건조', stitches: '30', rows: '30', width: '12', height: '15' }
    const record = { ...swatch([['20', '12']], { ...typed, measured: true }), measurements: [{ ...latest, width: '13' }, latest, { ...latest, stage: '세탁 전', width: '20' }] }
    expect(swatchSize(record)).toEqual({ stitches: '30', rows: '30', width: '12', height: '15' })
    expect(yarnUsage(record)).toMatchObject({ area: 180, cells: 900 })
    expect(yarnPlan(record, { stitches: '9000' })[0].need).toBe(80)
    expect(swatchSize({ ...record, usage: { ...record.usage, measured: false } })).toEqual(typed)
    expect(yarnUsage({ ...record, measurements: [{ ...latest, stage: '세탁 전' }] })).toMatchObject({ area: null, cells: null })
  })

  it('derives the whole swatch from its size and gauge when the stitch count is unknown', () => {
    const measurements = [{ stitches: '20', rows: '28', width: '10', height: '10' }]
    expect(yarnUsage({ ...swatch([['20', '12']], { width: '15', height: '20' }), measurements }).cells).toBeCloseTo(1680)
    expect(yarnUsage({ ...swatch([['20', '12']], { width: '15', height: '20', stitches: '31', rows: '55' }), measurements }).cells).toBe(1705)
  })

  it('turns grams into metres only for yarns with a known length per gram', () => {
    expect(yarnLength({ labelGrams: '50', labelMeters: '110' }, 25)).toBeCloseTo(55)
    expect(yarnLength({ labelGrams: '50', labelMeters: '110' }, null)).toBeNull()
    expect([{}, { labelGrams: '50' }, { labelGrams: '0', labelMeters: '110' }].map((y) => yarnLength(y, 50))).toEqual([null, null, null])
  })

  it('prices grams by the label weight and leaves unknown prices unknown', () => {
    expect(yarnCost({ labelGrams: '50', price: '12000' }, 375)).toBe(90000)
    expect(yarnCost({ labelGrams: '50', price: '0' }, 375)).toBe(0)
    expect([{ price: '12000' }, { labelGrams: '50' }, { labelGrams: '50', price: '' }].map((y) => yarnCost(y, 375))).toEqual([null, null, null])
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

describe('gaugebook fibre blend', () => {
  const wool = { fibers: [{ name: '울', percent: '80' }, { name: '나일론', percent: '20' }] }
  const mohair = { fibers: [{ name: '모헤어', percent: '70' }, { name: '울', percent: '30' }] }
  const rounded = (record: Parameters<typeof fiberBlend>[0]) => {
    const blend = fiberBlend(record)
    return blend && !blend.missing ? blend.parts?.map(({ name, percent }) => `${name} ${percent.toFixed(1)}`) : blend
  }

  it('shows a single yarn as written, scaling label rounding to 100', () => {
    expect(rounded({ yarns: [wool] })).toEqual(['울 80.0', '나일론 20.0'])
    expect(rounded({ yarns: [{ fibers: ['면', '울', '실크'].map((name) => ({ name, percent: '33' })) }] })).toEqual(['면 33.3', '울 33.3', '실크 33.3'])
  })

  it('weights several yarns by the grams used', () => {
    const yarns = [{ ...wool, usage: { before: '50', after: '20' } }, { ...mohair, usage: { before: '25', after: '15' } }]
    expect(rounded({ yarns })).toEqual(['울 67.5', '모헤어 17.5', '나일론 15.0'])
  })

  it('falls back to strands and label weight per metre', () => {
    // 1m에 0.4g(2합)과 0.2g
    const yarns = [{ ...wool, strands: 2, labelGrams: '50', labelMeters: '250' }, { ...mohair, strands: '1', labelGrams: '25', labelMeters: '125' }]
    expect(rounded({ yarns })).toEqual(['울 63.3', '모헤어 23.3', '나일론 13.3'])
  })

  it('says what is missing instead of guessing', () => {
    expect(fiberBlend({ yarns: [{ name: '실' }] })).toBeNull()
    expect(fiberBlend({ yarns: [wool, {}] })?.missing).toContain('실 2')
    expect(fiberBlend({ yarns: [{ fibers: [{ name: '울', percent: '80' }] }] })?.missing).toContain('80%')
    expect(fiberBlend({ yarns: [{ fibers: [{ name: '울', percent: '' }] }] })?.missing).toContain('비율')
    expect(fiberBlend({ yarns: [wool, mohair] })?.missing).toContain('라벨')
    const unused = { before: '20', after: '20' }
    expect(fiberBlend({ yarns: [{ ...wool, usage: unused }, { ...mohair, usage: unused }] })?.missing).toContain('라벨')
  })

  it('moves readable old text into rows and keeps the rest untouched', () => {
    const open = (fiber: string) => withUsage({ yarns: [{ fiber }] }).yarns[0]
    const rows = [{ name: '메리노 울', percent: '80' }, { name: '나일론', percent: '20' }]
    for (const text of ['메리노 울 80% 나일론 20%', '메리노 울-80, 나일론-20', '80% 메리노 울 / 20% 나일론']) expect(open(text).fibers).toEqual(rows)
    expect(open('울 혼방')).toMatchObject({ fiber: '울 혼방', fibers: [{ name: '', percent: '' }] })
    for (const text of ['울 80% 나머지 나일론', '100% 메리노 울, 50g 110m', '메리노 4ply 100%', '100% 울 (19.5마이크론)']) expect(open(text).fibers).toEqual([{ name: '', percent: '' }])
    for (const text of ['울 80%; 나일론 20%', '울 80% & 나일론 20%', '80％ 울 20％ 나일론']) expect(open(text).fibers).toEqual([{ name: '울', percent: '80' }, { name: '나일론', percent: '20' }])
  })
})

describe('gaugebook label, scale and price checks', () => {
  it('flags labels no knitting yarn can have', () => {
    expect(labelDoubt({ labelGrams: '150', labelMeters: '1500' })).toBeNull()
    expect(labelDoubt({ labelGrams: '200', labelMeters: '824' })).toBeNull()
    expect(labelDoubt({ labelGrams: '15', labelMeters: '1500' })).toBe(100)
    expect(labelDoubt({ labelGrams: '1500', labelMeters: '150' })).toBe(0.1)
    expect(labelDoubt({ labelGrams: '150' })).toBeNull()
  })

  it('tells how far off a whole-gram scale can be only when it matters', () => {
    const weighed = (before: string, after: string) => ({ yarns: [{ usage: { before, after } }] })
    expect(roughWeights(weighed('154', '150'))).toEqual([{ index: 0, low: 3, high: 5 }])
    expect(roughWeights(weighed('14', '13'))).toEqual([{ index: 0, low: 0, high: 2 }])
    expect(roughWeights(weighed('154.2', '150'))).toEqual([])
    expect(roughWeights(weighed('100', '50'))).toEqual([])
    expect(roughWeights(weighed('150', ''))).toEqual([])
  })

  it('keeps saved prices in won and formats other currencies for the language', () => {
    expect(withUsage({ yarns: [] })).toMatchObject({ currency: 'KRW' })
    expect(withUsage({ currency: 'EUR', yarns: [] })).toMatchObject({ currency: 'EUR' })
    expect(money(12000)).toBe('12,000원')
    expect(money(12.5, 'USD', 'en')).toBe('$12.50')
    expect(money(12.5, 'EUR', 'de').replace(/\s/, ' ')).toBe('12,50 €')
    expect(money(12000, 'KRW', 'en')).toBe('₩12,000')
    expect((['ko', 'en', 'ja', 'de', 'da', 'nb', 'fi'] as const).map(localeCurrency)).toEqual(['KRW', 'USD', 'JPY', 'EUR', 'DKK', 'NOK', 'EUR'])
  })

  it('shows the edge pick-up ratio with the report calculation', () => {
    expect(pickUpText(21, 28)).toBe('4단마다 3코')
    expect(pickUpText(30 / 14 * 10, 28.5 / 11 * 10)).toBe('약 6단마다 5코')
    expect(pickUpText(0, 28)).toBe('')
  })

  it('doubts weights that held yarns or the finished swatch contradict', () => {
    const yarns = [{ labelGrams: '150', labelMeters: '1500', strands: 1, usage: { before: '14', after: '13' } }, { labelGrams: '200', labelMeters: '824', strands: 1, usage: { before: '154', after: '150' } }]
    const doubts = weighingDoubts({ mode: '합사', yarns, usage: { unwashed: '7' } })
    expect(doubts.lengths?.map(Math.round)).toEqual([10, 16])
    expect(doubts.heavier).toEqual({ swatch: 7, total: 5 })
    const even = [{ ...yarns[0], usage: { before: '14', after: '12.4' } }, yarns[1]]
    expect(weighingDoubts({ mode: '합사', yarns: even, usage: { unwashed: '5.6' } })).toEqual({ lengths: null, heavier: null })
    expect(weighingDoubts({ mode: '합사', yarns: [{ ...yarns[0], strands: 2, usage: { before: '14', after: '10.8' } }, yarns[1]] }).lengths).toBeNull()
    expect(weighingDoubts({ mode: '합사', yarns: [{}, {}] })).toEqual({ lengths: null, heavier: null })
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
