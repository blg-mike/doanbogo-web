import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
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

await writeFile(outputPath, html, 'utf8')
console.log(`Created ${relative(root, outputPath)} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB)`)
