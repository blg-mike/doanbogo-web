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
  'wordmark-ko.png': 'brand/wordmark-ko.png',
  'wordmark-en.png': 'brand/wordmark-en.png',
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
  .replace('../assets/brand/wordmark-ko.png', './wordmark-ko.png')
  .replace('../assets/brand/wordmark-en.png', './wordmark-en.png')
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

// Every locale and informational page gets its own crawlable URL (/, /guide/, /en/, /en/guide/, ...).
// Crawlers render with an English browser and ignore #fragments, so one auto-translating URL with
// #page/... routes was indexed as a single English page without the Korean brand name.
const dictionaryContext = vm.createContext({ window: {} })
vm.runInContext(pages, dictionaryContext)
const messages = vm.runInContext(`${behavior.slice(behavior.indexOf('const messages = '), behavior.indexOf('\nconst supported'))}\nmessages`, dictionaryContext)
if (Object.keys(messages).join() !== legalLocales.join()) throw new Error('Homepage locales and legal document locales differ.')
const ogLocales = { ko: 'ko_KR', en: 'en_US', ja: 'ja_JP', de: 'de_DE', da: 'da_DK', nb: 'nb_NO', fi: 'fi_FI' }
// Route -> [title key, description key]; mirrors routeKeys in homepage.js.
const infoRoutes = {
  about: ['navAbout', 'aboutLead'],
  guide: ['navGuide', 'guideLead'],
  features: ['navFeatureGuide', 'featuresLead'],
  faq: ['navFaqPage', 'faqPageLead'],
  terms: ['navTerms', 'legalKicker'],
  privacy: ['navPrivacy', 'legalKicker'],
}
const sitemapRoutes = ['', 'about', 'guide', 'features', 'faq']
const pagePath = (locale, route = '') => `${locale === 'ko' ? '' : `${locale}/`}${route ? `${route}/` : ''}`
const pageUrl = (locale, route) => new URL(pagePath(locale, route), canonicalUrl).href
const escapeText = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const escapeAttribute = (value) => escapeText(value).replace(/"/g, '&quot;')
const alternatesFor = (route) => [
  ...legalLocales.map((locale) => `<link rel="alternate" hreflang="${locale}" href="${pageUrl(locale, route)}">`),
  `<link rel="alternate" hreflang="x-default" href="${pageUrl('ko', route)}">`,
].map((link) => `    ${link}`).join('\n')
const legalHtml = new Map(legalDocuments.map((template) => {
  const [, id, body] = /^<template id="([^"]+)">([\s\S]*)<\/template>$/.exec(template)
  return [id, body]
}))

// Pre-render the copy homepage.js would apply, so crawlers that skip JavaScript read the page language too.
function translateMarkup(page, dictionary) {
  return page
    .replace(/<(\w+)((?:\s[^>]*)?\sdata-i18n="([^"]+)"[^>]*)>([^<]*|(?:<span class="homepage-title-line">[^<]*<\/span>)+)<\/\1>/g, (whole, tag, attributes, key) => {
      const message = dictionary[key]
      if (typeof message !== 'string') return whole
      if (!message.includes('\n')) return `<${tag}${attributes}>${escapeText(message)}</${tag}>`
      const lines = message.split('\n').map((line) => `<span class="homepage-title-line">${escapeText(line)}</span>`).join('')
      const labelled = /\saria-label="[^"]*"/.test(attributes) ? attributes.replace(/\saria-label="[^"]*"/, ` aria-label="${escapeAttribute(message.replace(/\n/g, ' '))}"`) : `${attributes} aria-label="${escapeAttribute(message.replace(/\n/g, ' '))}"`
      return `<${tag}${labelled}>${lines}</${tag}>`
    })
    .replace(/<[^>]*\sdata-i18n-alt="([^"]+)"[^>]*>/g, (tag, key) => typeof dictionary[key] === 'string' ? tag.replace(/\salt="[^"]*"/, ` alt="${escapeAttribute(dictionary[key])}"`) : tag)
    .replace(/<[^>]*\sdata-i18n-aria-label="([^"]+)"[^>]*>/g, (tag, key) => typeof dictionary[key] === 'string' ? tag.replace(/\saria-label="[^"]*"/, ` aria-label="${escapeAttribute(dictionary[key])}"`) : tag)
}

// Each URL ships only its own content. Hidden copies of the other sections and every legal document made the pages
// near-identical in raw HTML, and Google then filed them as duplicates of another URL.
function keepOwnContent(page, locale, route) {
  const homeStart = page.indexOf('<div class="home-content" id="home-content">')
  const infoStart = page.indexOf('<section class="info-page')
  const mainEnd = page.indexOf('</main>')
  if (homeStart < 0 || infoStart < homeStart || mainEnd < infoStart) throw new Error('The homepage content sections are not in the expected order.')
  let content = page.slice(homeStart, infoStart)
  if (route) {
    content = page.slice(infoStart, mainEnd).split(/(?=<section class="info-page)/).find((section) => section.includes(`data-info-page="${route}"`))
    if (!content) throw new Error(`The homepage has no ${route} section.`)
    content = content
      .replace(`data-info-page="${route}" hidden`, `data-info-page="${route}"`)
      .replace(/<h2 (id="[^"]*" class="info-page-title"[^>]*)>([\s\S]*?)<\/h2>/, '<h1 $1>$2</h1>')
      .replace(`data-legal-document="${route}"></article>`, () => `data-legal-document="${route}">${legalHtml.get(`legal-${route}-${locale}`)}</article>`)
  }
  return `${page.slice(0, homeStart)}${content.trimEnd()}\n    ${page.slice(mainEnd)}`
    .replace(/\s*<div class="legal-template-bank" hidden>[\s\S]*?<\/template><\/div>/, '')
}

function buildPage(locale, route = '') {
  const dictionary = messages[locale]
  const brand = locale === 'ko' ? '니트피크' : 'KnitPeek'
  const title = route ? `${dictionary[infoRoutes[route][0]]} | ${brand}` : dictionary.pageTitle
  const description = route ? dictionary[infoRoutes[route][1]] : dictionary.description
  const url = pageUrl(locale, route)
  const home = `/${pagePath(locale)}`
  let page = keepOwnContent(html, locale, route)
    .replace('<html lang="ko">', `<html lang="${locale}">`)
    .replace('<meta name="knitpeek-app-url"', `<meta name="knitpeek-page-locale" content="${locale}">\n    <meta name="knitpeek-page-route" content="${route}">\n    <meta name="knitpeek-app-url"`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeText(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${escapeAttribute(description)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${escapeAttribute(description)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${escapeAttribute(title)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:locale" content=")[^"]*/, `$1${ogLocales[locale]}`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">\n${alternatesFor(route)}`)
    .replace(/href="#page\/([a-z]+)"/g, (whole, target) => infoRoutes[target] ? `href="/${pagePath(locale, target)}"` : whole)
  if (route || locale !== 'ko') {
    // The Korean FAQ structured data matches only the Korean home page.
    page = page.replace(/\s*<script type="application\/ld\+json">\s*\{"@context":"https:\/\/schema\.org","@type":"FAQPage".*?<\/script>/s, '')
  }
  if (locale !== 'ko') {
    page = page.replace(/("@type":"SoftwareApplication",)"name":"니트피크","alternateName":"KnitPeek","description":"[^"]*/, `$1"name":"KnitPeek","alternateName":"니트피크","description":"${dictionary.description.replace(/["\\]/g, '')}`)
  }
  if (route) {
    page = page
      .replace(/href="#top"/g, `href="${home}"`)
      .replace(/href="#(features|faq)"/g, `href="${home}#$1"`)
  }
  return locale === 'ko' ? page : translateMarkup(page, dictionary)
}

const siteRoot = dirname(outputPath)
let created = 0
for (const locale of legalLocales) {
  for (const route of ['', ...Object.keys(infoRoutes)]) {
    const target = resolve(siteRoot, pagePath(locale, route), 'index.html')
    const page = buildPage(locale, route)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, page, 'utf8')
    if (!route && locale === 'ko') console.log(`Created ${relative(root, target)} (${(Buffer.byteLength(page) / 1024).toFixed(1)} KiB)`)
    created += 1
  }
}
console.log(`Created ${created} homepage pages (${legalLocales.length} locales x ${Object.keys(infoRoutes).length + 1} pages)`)

// Without a 404.html Cloudflare Pages answers every unknown URL with the home page and status 200.
const notFoundTitles = {
  ko: '페이지를 찾을 수 없어요', en: 'Page not found', ja: 'ページが見つかりません', de: 'Seite nicht gefunden',
  da: 'Siden blev ikke fundet', nb: 'Fant ikke siden', fi: 'Sivua ei löytynyt',
}
for (const locale of legalLocales) {
  const title = escapeText(notFoundTitles[locale])
  await writeFile(resolve(siteRoot, pagePath(locale), '404.html'), `<!doctype html>
<html lang="${locale}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>${title} | ${locale === 'ko' ? '니트피크' : 'KnitPeek'}</title>
    <meta name="robots" content="noindex">
    <link rel="icon" type="image/png" href="/homepage-assets/favicon.png">
    <link rel="stylesheet" href="/homepage-assets/homepage.css">
  </head>
  <body>
    <main class="info-page page-width">
      <header class="info-page-head"><h1 class="info-page-title">${title}</h1></header>
      <a class="button button-primary" href="/${pagePath(locale)}">${escapeText(messages[locale].backHome)}</a>
    </main>
  </body>
</html>
`, 'utf8')
}

const lastmod = new Date().toISOString().slice(0, 10)
const sitemapEntries = sitemapRoutes.flatMap((route) => legalLocales.map((locale) => [
  '  <url>',
  `    <loc>${pageUrl(locale, route)}</loc>`,
  `    <lastmod>${lastmod}</lastmod>`,
  ...legalLocales.map((alternate) => `    <xhtml:link rel="alternate" hreflang="${alternate}" href="${pageUrl(alternate, route)}"/>`),
  `    <xhtml:link rel="alternate" hreflang="x-default" href="${pageUrl('ko', route)}"/>`,
  '  </url>',
].join('\n')))
await writeFile(resolve(siteRoot, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${sitemapEntries.join('\n')}\n</urlset>\n`, 'utf8')
console.log(`Created ${relative(root, resolve(siteRoot, 'sitemap.xml'))} (${sitemapEntries.length} URLs)`)
