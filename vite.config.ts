import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const repository = process.env.GITHUB_REPOSITORY?.split('/')[1]
const pwaIcons = ['pwa-192.png', 'pwa-512.png', 'pwa-maskable-512.png']

function pdfjsFallbackAssets(): Plugin {
  const files = ['openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js']
  const sourceDirectory = join(process.cwd(), 'node_modules/pdfjs-dist/wasm')
  return {
    name: 'pdfjs-fallback-assets',
    configureServer(server: import('vite').ViteDevServer) {
      server.middlewares.use('/pdfjs/wasm', (request, response, next) => {
        const filename = request.url?.split('?')[0]?.slice(1)
        if (!filename || !files.includes(filename)) return next()
        response.setHeader('Content-Type', 'text/javascript')
        response.end(readFileSync(join(sourceDirectory, filename)))
      })
    },
    generateBundle() {
      for (const file of files) {
        this.emitFile({ type: 'asset', fileName: 'pdfjs/wasm/' + file, source: readFileSync(join(sourceDirectory, file)) })
      }
    },
  }
}

// PWA manifest icons live in assets/pwa and are emitted at the app root.
function pwaIconAssets(): Plugin {
  return {
    name: 'pwa-icon-assets',
    generateBundle() {
      for (const file of pwaIcons) {
        this.emitFile({ type: 'asset', fileName: file, source: readFileSync(join(process.cwd(), 'assets/pwa', file)) })
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const site = mode === 'site'
  const manifest = {
    name: '니트피크',
    short_name: '니트피크',
    description: 'PDF 도안과 나만의 뜨개 차트를 모아 보세요.',
    theme_color: '#FFFFFF',
    background_color: '#FFFFFF',
    display: 'standalone' as const,
    start_url: site ? '/app/' : './',
    scope: site ? '/app/' : './',
    icons: [
      { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' as const },
      { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' as const },
      { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' as const },
    ],
  }

  return {
    base: site ? '/app/' : process.env.GITHUB_ACTIONS === 'true' && repository ? '/' + repository + '/' : '/',
    plugins: [
      react(),
      pdfjsFallbackAssets(),
      pwaIconAssets(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: 'auto',
        manifest,
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,mjs,bcmap,pfb,ttf,wasm}'],
        },
      }),
    ],
    build: site ? { outDir: 'site/app', emptyOutDir: true } : undefined,
  }
})
