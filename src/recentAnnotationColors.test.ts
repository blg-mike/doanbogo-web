import { describe, expect, it } from 'vitest'
import { MAX_RECENT_ANNOTATION_COLORS, readRecentAnnotationColors, rememberAnnotationColor } from './recentAnnotationColors'

function memoryStorage(initial?: string) {
  let saved = initial ?? null
  return { getItem: () => saved, setItem: (_key: string, value: string) => { saved = value } }
}

describe('recent annotation colors', () => {
  it('keeps the latest custom colors first, without duplicates', () => {
    const storage = memoryStorage()
    for (const color of ['#111111', '#222222', '#333333', '#444444', '#555555', '#333333']) rememberAnnotationColor(color, storage)
    expect(readRecentAnnotationColors(storage)).toEqual(['#333333', '#555555', '#444444', '#222222'])
    expect(readRecentAnnotationColors(storage)).toHaveLength(MAX_RECENT_ANNOTATION_COLORS)
  })

  it('leaves out the ten approved presets', () => {
    expect(rememberAnnotationColor('#EC4899', memoryStorage())).toEqual([])
  })

  it('ignores damaged saved values and unavailable storage', () => {
    expect(readRecentAnnotationColors(memoryStorage('{broken'))).toEqual([])
    expect(readRecentAnnotationColors(memoryStorage('["red", 3, "#ABCDEF"]'))).toEqual(['#abcdef'])
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(rememberAnnotationColor('#123456', blocked)).toEqual(['#123456'])
  })
})
