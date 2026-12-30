import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import screenSource from './gaugebook.js?raw'
import pageSource from './GaugebookPage.tsx?raw'
import { gaugebookText, say, textLanguages } from './gaugebookText.js'
import { setLanguagePreference } from './locales'

const source = screenSource + '\n' + pageSource
const placeholders = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort().join()

afterEach(async () => { await setLanguagePreference('ko'); vi.unstubAllGlobals() })

describe('gaugebook screen text', () => {
  it('translates every sentence into all six languages with the same values', () => {
    for (const [korean, row] of Object.entries(gaugebookText)) {
      expect(row, korean).toHaveLength(textLanguages.length)
      for (const text of row) {
        expect(text.trim(), korean).not.toBe('')
        expect(text, korean).not.toMatch(/[가-힣<>&"]/)
        for (const form of text.split('|')) if (korean !== '개 스와치') expect(placeholders(form), korean).toBe(placeholders(korean))
      }
    }
  })

  it('has a translation for every sentence the screen asks for', () => {
    const asked = [...source.matchAll(/say\((?:[^"'()]*\?)?["']([^"']+)["'](?::["']([^"']+)["'])?/g)].flatMap((match) => match.slice(1, 3)).filter(Boolean)
    expect(asked.length).toBeGreaterThan(150)
    expect([...new Set(asked)].filter((text) => !gaugebookText[text])).toEqual([])
  })

  it('leaves no Korean on the screen outside the translation table', () => {
    const screen = source.slice(source.indexOf('export function mountGaugebook'))
      .split('\n').filter((line) => !/^\s*\/\//.test(line) && !line.includes('const stages=') && !line.includes('const sizeFields=')).join('\n')
      .replace(/say\((?:[^"'()]*\?)?["'][^"']+["'](?::["'][^"']+["'])?/g, '')
      .replace(/["'](?:단사|합사|미지정|사용자 지정|원)["']/g, '')
    expect(screen.match(/[^\n]{0,30}[가-힣]+/g)).toBeNull()
  })

  it('follows the app language and singular forms', async () => {
    vi.stubGlobal('document', { documentElement: { lang: '' }, title: '' } as Document)
    expect(say('실 {number}', { number: 2 })).toBe('실 2')
    await setLanguagePreference('en')
    expect(say('{count}합', { count: 1 })).toBe('1 strand')
    expect(say('{count}합', { count: '2' })).toBe('2 strands')
    await setLanguagePreference('ja')
    expect(say('게이지북')).toBe('ゲージ記録')
  })
})
