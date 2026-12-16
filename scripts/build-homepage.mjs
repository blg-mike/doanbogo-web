import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { renderMarkdown } from './markdown-to-html.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const options = new Map()
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index]
  const value = process.argv[index + 1]
  if (!['--output', '--app-url', '--canonical-url'].includes(key) || !value) throw new Error(`Invalid build-homepage option: ${key}`)
  options.set(key, value)
}
const outputPath = resolve(root, options.get('--output') || 'site/index.html')
const appUrl = options.get('--app-url') || '/app/'
const canonicalUrl = options.get('--canonical-url') || 'https://knitpeek.pages.dev/'
const assetDir = resolve(dirname(outputPath), 'homepage-assets')
const fromAssets = (path) => resolve(root, 'assets', path)

// Served homepage file name -> source file under assets/.
const copiedAssets = {
  'PretendardVariable.woff2': 'fonts/PretendardVariable.woff2',
  'generated-icons.png': 'homepage/generated-icons.png',
  'knitting-hands.webp': 'homepage/knitting-hands.webp',
  'pattern-and-knitting.webp': 'homepage/pattern-and-knitting.webp',
  'knitting-pause.webp': 'homepage/knitting-pause.webp',
  'finished-knit.webp': 'homepage/finished-knit.webp',
  'viewer.png': 'homepage/viewer.png',
  'logo.png': 'brand/logo.png',
  'favicon.png': 'brand/favicon.png',
  'yarn-gift-icon.png': 'viewer/yarn-gift-icon.png',
}

const [template, stylesheet, pages, behavior] = await Promise.all([
  readFile(resolve(root, 'homepage/index.html'), 'utf8'),
  readFile(resolve(root, 'homepage/homepage.css'), 'utf8'),
  readFile(resolve(root, 'homepage/pages.js'), 'utf8'),
  readFile(resolve(root, 'homepage/homepage.js'), 'utf8'),
])
const legalLocales = ['ko', 'en', 'ja', 'de', 'da', 'nb', 'fi']
const legalTypes = ['terms', 'privacy']
const legalDocuments = await Promise.all(legalTypes.flatMap((type) => legalLocales.map(async (locale) => {
  const markdown = await readFile(resolve(root, 'homepage/legal', `${type}-${locale}.md`), 'utf8')
  const rendered = renderMarkdown(markdown).replace(/<h1>/g, '<h2 class="legal-doc-title">').replace(/<\/h1>/g, '</h2>')
  return `<template id="legal-${type}-${locale}">${rendered}</template>`
})))

const siteCss = stylesheet
  .replace('../assets/homepage/generated-icons.png', './generated-icons.png')
  .replace('@@PRETENDARD_FONT@@', './PretendardVariable.woff2')
if (siteCss.includes('@@PRETENDARD_FONT@@') || siteCss.includes('../assets/')) throw new Error('The homepage stylesheet still references source asset paths.')

await mkdir(assetDir, { recursive: true })
await Promise.all([
  writeFile(resolve(assetDir, 'homepage.css'), siteCss, 'utf8'),
  writeFile(resolve(assetDir, 'pages.js'), pages, 'utf8'),
  writeFile(resolve(assetDir, 'homepage.js'), behavior, 'utf8'),
  ...Object.entries(copiedAssets).map(([name, source]) => copyFile(fromAssets(source), resolve(assetDir, name))),
  copyFile(fromAssets('homepage/knitting-hands.webp'), resolve(dirname(outputPath), 'og-image.webp')),
])

const replacements = [
  ['@@KNITTING_HANDS@@', '/homepage-assets/knitting-hands.webp'],
  ['@@PATTERN_PHOTO@@', '/homepage-assets/pattern-and-knitting.webp'],
  ['@@PAUSE_PHOTO@@', '/homepage-assets/knitting-pause.webp'],
  ['@@FINISHED_PHOTO@@', '/homepage-assets/finished-knit.webp'],
  ['@@OG_IMAGE@@', new URL('og-image.webp', canonicalUrl).href],
  ['@@LOGO@@', '/homepage-assets/logo.png'],
  ['@@VIEWER_IMAGE@@', '/homepage-assets/viewer.png'],
  ['@@FAVICON@@', '/homepage-assets/favicon.png'],
  ['@@YARN_GIFT_ICON@@', '/homepage-assets/yarn-gift-icon.png'],
  ['@@LEGAL_DOCUMENTS@@', legalDocuments.join('\n')],
  ['@@CANONICAL_URL@@', canonicalUrl],
  ['@@APP_URL@@', appUrl],
]
let html = template
  .replace('<link rel="stylesheet" href="./homepage.css">', '<link rel="stylesheet" href="/homepage-assets/homepage.css">')
  .replace('<script src="./pages.js"></script>', '<script defer src="/homepage-assets/pages.js"></script>')
  .replace('<script src="./homepage.js"></script>', '<script defer src="/homepage-assets/homepage.js"></script>')
for (const [placeholder, value] of replacements) html = html.replaceAll(placeholder, value)
html = html.replaceAll('./index.html', appUrl)

if (/@@[A-Z_]+@@/.test(html)) throw new Error('The homepage still has an unresolved placeholder.')

// One fixed-language URL per locale with hreflang links: crawlers render with an English browser,
// so a single auto-translating URL would be indexed in English without the Korean brand name.
const messagesSource = behavior.slice(behavior.indexOf('const messages = '), behavior.indexOf('\nconst homepageCopyOverrides'))
const messages = vm.runInNewContext(`${messagesSource}\nmessages`)
const ogLocales = { ko: 'ko_KR', en: 'en_US', ja: 'ja_JP', de: 'de_DE', da: 'da_DK', nb: 'nb_NO', fi: 'fi_FI' }
if (Object.keys(messages).join() !== legalLocales.join()) throw new Error('Homepage locales and legal document locales differ.')
const localePath = (locale) => locale === 'ko' ? '' : `${locale}/`
const alternates = [
  ...legalLocales.map((locale) => `<link rel="alternate" hreflang="${locale}" href="${new URL(localePath(locale), canonicalUrl).href}">`),
  `<link rel="alternate" hreflang="x-default" href="${canonicalUrl}">`,
].map((link) => `    ${link}`).join('\n')
const escapeAttribute = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
function localizedHomepage(locale) {
  const { pageTitle, description } = messages[locale]
  const pageUrl = new URL(localePath(locale), canonicalUrl).href
  let page = html
    .replace('<html lang="ko">', `<html lang="${locale}">`)
    .replace('<meta name="knitpeek-app-url"', `<meta name="knitpeek-page-locale" content="${locale}">\n    <meta name="knitpeek-app-url"`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${pageUrl}">\n${alternates}`)
  if (locale === 'ko') return page
  page = page
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeAttribute(pageTitle)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${escapeAttribute(description)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${escapeAttribute(description)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${escapeAttribute(pageTitle)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${pageUrl}`)
    .replace(/(<meta property="og:locale" content=")[^"]*/, `$1${ogLocales[locale]}`)
    // Korean FAQ structured data would contradict the translated page.
    .replace(/\s*<script type="application\/ld\+json">\s*\{"@context":"https:\/\/schema\.org","@type":"FAQPage".*?<\/script>/s, '')
    .replace(/("@type":"SoftwareApplication",)"name":"니트피크","alternateName":"KnitPeek","description":"[^"]*/, `$1"name":"KnitPeek","alternateName":"니트피크","description":"${description.replace(/["\\]/g, '')}`)
  return page
}

const rootPage = localizedHomepage('ko')
await writeFile(outputPath, rootPage, 'utf8')
console.log(`Created ${relative(root, outputPath)} (${(Buffer.byteLength(rootPage) / 1024).toFixed(1)} KiB)`)
for (const locale of legalLocales.filter((locale) => locale !== 'ko')) {
  const localeOutput = resolve(dirname(outputPath), locale, 'index.html')
  await mkdir(dirname(localeOutput), { recursive: true })
  await writeFile(localeOutput, localizedHomepage(locale), 'utf8')
}
console.log(`Created ${legalLocales.length - 1} localized homepages`)
