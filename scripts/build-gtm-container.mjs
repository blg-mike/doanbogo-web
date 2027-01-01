// public/analytics.js의 이벤트 계약으로 GTM 가져오기 파일을 만든다. 실행: node scripts/build-gtm-container.mjs GTM-XXXXXXX
import { readFile, writeFile } from 'node:fs/promises'

const measurementId = 'G-38SHZWCP19'

export function eventContract(source) {
  const events = [...source.match(/const events = new Set\(\[([\s\S]*?)\]\)/)[1].matchAll(/'([a-z_]+)'/g)].map((match) => match[1])
  const block = source.match(/const parameters = \{([\s\S]*?)\n {2}\}/)[1]
  const parameters = [...new Set([...block.matchAll(/\[([^\]]*)\]/g)].flatMap((list) => [...list[1].matchAll(/'([a-z_]+)'/g)].map((match) => match[1])))]
  return { events, parameters }
}

export function buildContainer(source, publicId) {
  const { events, parameters } = eventContract(source)
  const base = { accountId: '0', containerId: '0' }
  const text = (key, value) => ({ type: 'TEMPLATE', key, value })
  const flag = (key, value) => ({ type: 'BOOLEAN', key, value: String(value) })
  const table = (key, rows) => ({ type: 'LIST', key, list: rows.map(([parameter, parameterValue]) => ({ type: 'MAP', map: [text('parameter', parameter), text('parameterValue', parameterValue)] })) })
  const trigger = (triggerId, name, type, value) => ({
    ...base, triggerId, name, type: 'CUSTOM_EVENT',
    customEventFilter: [{ type, parameter: [text('arg0', '{{_event}}'), text('arg1', value)] }],
  })
  const consent = { consentStatus: 'NEEDED', consentType: { type: 'LIST', list: [{ type: 'TEMPLATE', value: 'analytics_storage' }] } }
  return {
    exportFormatVersion: 2,
    exportTime: '2027-01-01 00:00:00',
    containerVersion: {
      ...base, containerVersionId: '0',
      container: { ...base, name: 'knitpeek.pages.dev', publicId, usageContext: ['WEB'] },
      tag: [
        {
          ...base, tagId: '1', name: 'Google 태그 - KnitPeek', type: 'googtag',
          parameter: [text('tagId', measurementId), table('configSettingsTable', [
            ['send_page_view', 'false'], ['allow_google_signals', 'false'], ['allow_ad_personalization_signals', 'false'],
            ['page_location', '{{DLV - page_location}}'], ['page_title', '{{DLV - page_title}}'], ['page_referrer', '{{DLV - page_referrer}}'],
          ])],
          priority: { type: 'INTEGER', value: '100' },
          firingTriggerId: ['1'], tagFiringOption: 'ONCE_PER_EVENT', consentSettings: consent,
        },
        {
          ...base, tagId: '2', name: 'GA4 이벤트 - KnitPeek', type: 'gaawe',
          parameter: [flag('sendEcommerceData', false), text('eventName', '{{Event}}'), text('measurementIdOverride', measurementId),
            table('eventSettingsTable', parameters.map((name) => [name, `{{DLV - ${name}}}`]))],
          firingTriggerId: ['2'], tagFiringOption: 'ONCE_PER_EVENT', consentSettings: consent,
        },
      ],
      trigger: [
        trigger('1', 'page_view', 'EQUALS', 'page_view'),
        trigger('2', 'KnitPeek 이벤트', 'MATCH_REGEX', `^(${events.join('|')})$`),
      ],
      variable: parameters.map((name, index) => ({
        ...base, variableId: String(index + 1), name: `DLV - ${name}`, type: 'v',
        parameter: [{ type: 'INTEGER', key: 'dataLayerVersion', value: '2' }, flag('setDefaultValue', false), text('name', name)],
      })),
      builtInVariable: [{ ...base, type: 'EVENT', name: 'Event' }],
    },
  }
}

if (process.argv[1]?.endsWith('build-gtm-container.mjs')) {
  const publicId = process.argv[2]
  if (!/^GTM-[A-Z0-9]+$/.test(publicId ?? '')) throw new Error('GTM 컨테이너 ID를 적어 주세요.')
  const container = buildContainer(await readFile('public/analytics.js', 'utf8'), publicId)
  await writeFile('docs/gtm/knitpeek-container.json', JSON.stringify(container, null, 2) + '\n')
  console.log('이벤트', eventContract(await readFile('public/analytics.js', 'utf8')).events.length, '매개변수', container.containerVersion.variable.length)
}
