import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDocument, getPhotoPage } from './storage'
import { openPdf } from './pdf'
import { openDocumentPages, openPhotoDocument } from './photoDocument'

vi.mock('./storage', () => ({
  getDocument: vi.fn(),
  getPhotoPage: vi.fn(),
  documentPdfPageCount: (record: { kind?: string; pageCount: number; pdfPageCount?: number }) => record.kind === 'photos' ? 0 : record.pdfPageCount ?? record.pageCount,
}))
vi.mock('./pdf', () => ({ openPdf: vi.fn() }))

describe('photo page detail rendering', () => {
  afterEach(() => vi.unstubAllGlobals())

  beforeEach(() => {
    vi.mocked(getDocument).mockResolvedValue({ kind: 'photos', pageCount: 1 } as never)
    vi.mocked(getPhotoPage).mockResolvedValue({ width: 1000, height: 500, blob: new Blob(), documentId: 'photo', pageNumber: 1, addedAt: 0, sourceName: 'photo.jpg' })
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 1000, height: 500, close: vi.fn() }))
  })

  it('draws only the source rectangle covered by the high-resolution canvas', async () => {
    const photoDocument = await openPhotoDocument('photo')
    const page = await photoDocument.document.getPage(1)
    const drawImage = vi.fn()
    const context = {
      save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn(), drawImage,
    } as unknown as CanvasRenderingContext2D
    const canvas = { width: 200, height: 100 } as HTMLCanvasElement
    const render = page.render({
      canvas,
      canvasContext: context,
      viewport: page.getViewport({ scale: 2 }),
      transform: [1, 0, 0, 1, -400, -200],
    })
    await render.promise

    expect(drawImage).toHaveBeenCalledWith(expect.objectContaining({ width: 1000, height: 500 }), 200, 100, 100, 50, 0, 0, 200, 100)
  })
})

describe('PDF documents with appended pages', () => {
  it('serves PDF pages first, then appended photo pages, and keeps other PDF methods', async () => {
    const pdfPage = { pageNumber: 1 }
    const pdfDocument = { numPages: 2, getPage: vi.fn().mockResolvedValue(pdfPage), cleanup: vi.fn(function (this: unknown) { return this }) }
    const dispose = vi.fn().mockResolvedValue(undefined)
    vi.mocked(openPdf).mockResolvedValue({ document: pdfDocument, dispose } as never)
    vi.mocked(getPhotoPage).mockResolvedValue({ width: 300, height: 400, blob: new Blob(), documentId: 'mixed', pageNumber: 3, addedAt: 0, sourceName: 'added.jpg' })

    const opened = await openDocumentPages({ id: 'mixed', kind: 'pdf', pdf: new Blob(['%PDF']), pageCount: 3, pdfPageCount: 2 })
    expect(opened.document.numPages).toBe(3)
    expect(await opened.document.getPage(1)).toBe(pdfPage)
    const added = await opened.document.getPage(3)
    expect(getPhotoPage).toHaveBeenCalledWith('mixed', 3)
    expect(added.getViewport({ scale: 1 })).toMatchObject({ width: 300, height: 400 })
    expect(opened.document.cleanup()).toBe(pdfDocument)
    await expect(opened.document.getPage(4)).rejects.toThrow()
    await opened.dispose()
    expect(dispose).toHaveBeenCalled()
    await expect(opened.document.getPage(1)).rejects.toThrow()
  })

  it('returns the plain PDF when nothing was appended', async () => {
    const plain = { document: { numPages: 2 }, dispose: vi.fn() }
    vi.mocked(openPdf).mockResolvedValue(plain as never)
    expect(await openDocumentPages({ id: 'plain', kind: 'pdf', pdf: new Blob(['%PDF']), pageCount: 2 })).toBe(plain)
  })
})
