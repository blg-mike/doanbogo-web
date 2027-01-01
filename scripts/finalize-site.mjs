import { access, copyFile, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const site = resolve(root, 'site')
const app = resolve(site, 'app')
for (const filename of ['google33404f39a80451a4.html', 'naver1f644b8cc6ed553b658077693132e8fb.html', 'robots.txt', 'f43fee99d9b4c0aef73eae85f32a40c8.txt']) {
  await copyFile(resolve(root, 'public', filename), resolve(site, filename))
}
const [homepage, homepageJs, appHtml, manifest] = await Promise.all([
  readFile(resolve(site, 'index.html'), 'utf8'),
  readFile(resolve(site, 'homepage-assets/homepage.js'), 'utf8'),
  readFile(resolve(app, 'index.html'), 'utf8'),
  readFile(resolve(app, 'manifest.webmanifest'), 'utf8').then(JSON.parse),
])
if (!homepage.includes('name="knitpeek-app-url" content="/app/"') || !homepage.includes('src="/homepage-assets/homepage.js"') || !homepageJs.includes('location.replace(appUrl + window.location.hash)')) throw new Error('Homepage app route is not configured for /app/.')
if (!homepage.includes('<link rel="canonical" href="https://knitpeek.pages.dev/">')) throw new Error('Cloudflare homepage canonical URL is missing.')
if (!homepage.includes('<meta name="naver-site-verification" content="1f644b8cc6ed553b658077693132e8fb">')) throw new Error('Cloudflare homepage Naver verification meta tag is missing.')
if (Buffer.byteLength(homepage.slice(0, homepage.indexOf('</title>'))) > 4096) throw new Error('Homepage <title> must remain near the top of <head> for crawlers.')
for (const path of homepage.matchAll(/(?:src|href)="(\/homepage-assets\/[^"]+)"/g)) await access(resolve(site, path[1].slice('/'.length)))
if (manifest.start_url !== '/app/' || manifest.scope !== '/app/' || !appHtml.includes('/app/manifest.webmanifest')) throw new Error('The app PWA manifest is not scoped to /app/.')
for (const path of appHtml.matchAll(/(?:src|href)="(\/app\/[^"]+)"/g)) await access(resolve(site, path[1].slice('/'.length)))
for (const icon of manifest.icons) await access(resolve(app, icon.src))
await access(resolve(app, 'sw.js'))
await access(resolve(site, 'naver1f644b8cc6ed553b658077693132e8fb.html'))
const analyticsSnippet = `<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "d2e427151c4b4346877074b9e67d3c93"}'></script><!-- End Cloudflare Web Analytics -->`
const gaMeasurementId = process.env.VITE_GA_MEASUREMENT_ID ?? ''
if (gaMeasurementId && !/^G-[A-Z0-9]+$/.test(gaMeasurementId)) throw new Error('VITE_GA_MEASUREMENT_ID must be a GA4 measurement ID.')
// GTM 컨테이너 ID는 공개 값이며 설정 원본은 docs/gtm/knitpeek-container.json이다.
const gtmContainerId = JSON.parse(await readFile(resolve(root, 'docs/gtm/knitpeek-container.json'), 'utf8')).containerVersion.container.publicId
if (gaMeasurementId) await access(resolve(app, 'analytics.js'))
const gaSnippet = gaMeasurementId
  ? `<script>window.KNITPEEK_GA_MEASUREMENT_ID=${JSON.stringify(gaMeasurementId)};window.KNITPEEK_GTM_CONTAINER_ID=${JSON.stringify(gtmContainerId)}</script><script defer src="/app/analytics.js"></script>`
  : ''
// build-homepage.mjs writes one page per locale and informational route, plus sitemap.xml.
const homepageLocales = ['ko', 'en', 'ja', 'de', 'da', 'nb', 'fi']
const homepageRoutes = ['', 'about', 'guide', 'features', 'faq', 'terms', 'privacy']
const homepagePaths = homepageLocales.flatMap((locale) => homepageRoutes.map((route) => `${locale === 'ko' ? '' : `${locale}/`}${route ? `${route}/` : ''}`))
const homepagePages = await Promise.all(homepagePaths.map(async (path) => {
  const page = await readFile(resolve(site, path, 'index.html'), 'utf8')
  const [locale = 'ko'] = /^(en|ja|de|da|nb|fi)\//.exec(path)?.slice(1) ?? []
  if (!page.includes(`<html lang="${locale}">`) || !page.includes(`<link rel="canonical" href="https://knitpeek.pages.dev/${path}">`) || !page.includes(`<meta name="knitpeek-page-locale" content="${locale}">`) || !page.includes('hreflang="x-default"') || page.includes('href="#page/')) throw new Error(`Homepage page /${path} is not configured.`)
  // Repeated hidden content makes search engines treat the pages as duplicates of each other.
  const route = /([a-z]{3,})\/$/.exec(path)?.[1]
  const sections = [...page.matchAll(/data-info-page="([a-z]+)"/g)].map((match) => match[1]).join()
  if (sections !== (route ?? '') || page.includes('id="home-content"') === Boolean(route) || page.includes('<template') || page.match(/<h1[\s>]/g)?.length !== 1) throw new Error(`Homepage page /${path} must contain only its own content.`)
  return [path, page]
}))
for (const locale of homepageLocales) {
  if (!(await readFile(resolve(site, locale === 'ko' ? '' : locale, '404.html'), 'utf8')).includes('content="noindex"')) throw new Error(`The ${locale} 404 page is not configured.`)
}
const sitemap = await readFile(resolve(site, 'sitemap.xml'), 'utf8')
for (const path of homepagePaths.filter((path) => !/(terms|privacy)\/$/.test(path))) {
  if (!sitemap.includes(`<loc>https://knitpeek.pages.dev/${path}</loc>`)) throw new Error(`sitemap.xml is missing /${path}.`)
}
const withAnalytics = (page) => page.replace('</head>', `  ${gaSnippet}\n</head>`).replace('</body>', `  ${analyticsSnippet}\n</body>`)
await Promise.all([
  ...homepagePages.map(([path, page]) => writeFile(resolve(site, path, 'index.html'), withAnalytics(page), 'utf8')),
  writeFile(resolve(app, 'index.html'), withAnalytics(appHtml), 'utf8'),
])
await writeFile(resolve(root, 'site/_headers'), `/*
  Cache-Control: no-cache

/app/*
  Cache-Control: no-cache
  X-Robots-Tag: noindex, nofollow

/app/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
  X-Robots-Tag: noindex, nofollow
`)
console.log('Created site/_headers')
