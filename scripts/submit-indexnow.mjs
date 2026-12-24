// Tells IndexNow search engines (Naver, Bing, ...) which live pages to recrawl. Run after a deploy that changes the homepage.
// The key is public by design: the engines check it against https://knitpeek.pages.dev/<key>.txt.
const origin = 'https://knitpeek.pages.dev'
const key = 'f43fee99d9b4c0aef73eae85f32a40c8'
const keyLocation = `${origin}/${key}.txt`

async function readLive(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`)
  return response.text()
}

const [liveKey, sitemap] = await Promise.all([readLive(keyLocation), readLive(`${origin}/sitemap.xml`)])
if (liveKey.trim() !== key) throw new Error('The live IndexNow key file does not match. Deploy the site first.')
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
if (!urlList.length || urlList.some((url) => !url.startsWith(`${origin}/`))) throw new Error('The live sitemap has no usable URLs.')

if (process.argv.includes('--dry-run')) {
  console.log(`Ready to submit ${urlList.length} URLs.`)
} else {
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(origin).host, key, keyLocation, urlList }),
    signal: AbortSignal.timeout(30000),
  })
  // 200: accepted. 202: accepted, key validation pending.
  if (![200, 202].includes(response.status)) throw new Error(`IndexNow answered ${response.status}: ${(await response.text()).slice(0, 300)}`)
  console.log(`Submitted ${urlList.length} URLs to IndexNow (${response.status}).`)
}
