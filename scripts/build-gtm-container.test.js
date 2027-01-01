import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { buildContainer, eventContract } from './build-gtm-container.mjs'

test('GTM 가져오기 파일이 analytics.js 이벤트 계약과 같다', async () => {
  const source = await readFile('public/analytics.js', 'utf8')
  const saved = JSON.parse(await readFile('docs/gtm/knitpeek-container.json', 'utf8'))
  expect(saved).toEqual(buildContainer(source, saved.containerVersion.container.publicId))
})

test('모든 이벤트와 매개변수가 GA4 문서에 있다', async () => {
  const { events, parameters } = eventContract(await readFile('public/analytics.js', 'utf8'))
  const doc = await readFile('docs/GA4_EVENT_MANAGEMENT.md', 'utf8')
  for (const name of events) expect(doc).toContain(`| \`${name}\` |`)
  for (const name of parameters.filter((name) => !name.startsWith('utm_'))) expect(doc).toContain(`\`${name}\``)
})
