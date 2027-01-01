import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { getPageRecognition, savePageRecognition } from './storage'

vi.mock('./storage', () => ({ getPageRecognition: vi.fn(), savePageRecognition: vi.fn() }))
vi.mock('./pdf', () => ({ openPdf: vi.fn() }))
vi.mock('./qrDecode.worker?worker&inline', () => ({ default: class { constructor() { return createWorker() } } }))
vi.mock('./photoDocument', () => ({ openDocumentPages: vi.fn() }))

const createWorker = vi.hoisted(() => vi.fn())

describe('page recognition cache failures', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('reports a cache read error without scanning or replacing the existing result', async () => {
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn() })
    vi.mocked(getPageRecognition).mockRejectedValueOnce(new Error('Storage unavailable'))
    const { requestPdfPageRecognition, subscribePdfRecognition } = await import('./pdfRecognition')
    const listener = vi.fn()
    const unsubscribe = subscribePdfRecognition(listener)
    const pdf = { getPage: vi.fn() } as unknown as PDFDocumentProxy

    requestPdfPageRecognition({ id: 'document', pageCount: 3, pdf: new Blob(), kind: 'pdf' }, 2, pdf, true)
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith('document', 2, { kind: 'error' }))

    expect(pdf.getPage).not.toHaveBeenCalled()
    expect(savePageRecognition).not.toHaveBeenCalled()
    unsubscribe()
  })

  it('reuses complete version 2 recognition records', async () => {
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn() })
    const cached = {
      documentId: 'document', pageNumber: 2, version: 2 as const,
      pdfLinksDone: true, pdfLinks: [], qrLinksDone: true, qrLinks: [], qrInputMaxDimension: 1400,
    }
    vi.mocked(getPageRecognition).mockResolvedValueOnce(cached)
    const { requestPdfPageRecognition, subscribePdfRecognition } = await import('./pdfRecognition')
    const listener = vi.fn()
    const unsubscribe = subscribePdfRecognition(listener)
    const pdf = { getPage: vi.fn() } as unknown as PDFDocumentProxy

    requestPdfPageRecognition({ id: 'document', pageCount: 3, pdf: new Blob(), kind: 'pdf' }, 2, pdf, true)
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith('document', 2, { kind: 'result', result: cached }))

    expect(pdf.getPage).not.toHaveBeenCalled()
    expect(savePageRecognition).not.toHaveBeenCalled()
    unsubscribe()
  })

  it('gives QR analysis memory back to a page render and scans again afterwards', async () => {
    const context = { fillRect: vi.fn(), getImageData: (_x: number, _y: number, width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(4) }) }
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn(), createElement: () => ({ width: 0, height: 0, getContext: () => context }) })
    vi.stubGlobal('window', globalThis)
    const workers: { postMessage: ReturnType<typeof vi.fn>; terminate: ReturnType<typeof vi.fn> }[] = []
    createWorker.mockImplementation(() => {
      const worker = { addEventListener: vi.fn(), removeEventListener: vi.fn(), postMessage: vi.fn(), terminate: vi.fn() }
      workers.push(worker)
      return worker
    })
    vi.mocked(getPageRecognition).mockResolvedValue(undefined)
    const { requestPdfPageRecognition, cancelPdfRecognitionPages, subscribePdfRecognition } = await import('./pdfRecognition')
    const { viewerCanvasMemory } = await import('./pdfRenderResources')
    const listener = vi.fn()
    const unsubscribe = subscribePdfRecognition(listener)
    const page = {
      getAnnotations: async () => [],
      getTextContent: async () => ({ items: [] }),
      getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale, scale }),
      render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
    }
    const pdf = { getPage: async () => page } as unknown as PDFDocumentProxy

    requestPdfPageRecognition({ id: 'document', pageCount: 1, pdf: new Blob(), kind: 'pdf' }, 1, pdf, true)
    await vi.waitFor(() => expect(workers[0]?.postMessage).toHaveBeenCalled())
    expect(viewerCanvasMemory.usedBytes).toBeGreaterThan(0)

    viewerCanvasMemory.reclaimBackground()
    expect(viewerCanvasMemory.usedBytes).toBe(0)
    expect(workers[0].terminate).toHaveBeenCalled()
    await vi.waitFor(() => expect(workers[1]?.postMessage).toHaveBeenCalled())
    expect(listener).not.toHaveBeenCalledWith('document', 1, { kind: 'error' })

    cancelPdfRecognitionPages('document')
    await vi.waitFor(() => expect(viewerCanvasMemory.usedBytes).toBe(0))
    unsubscribe()
  })
})
