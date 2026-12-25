import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist'
import { openPdf } from './pdf'
import { documentPdfPageCount, getDocument, getPhotoPage } from './storage'
import type { DocumentRecord, PhotoPageRecord } from './types'

type PhotoViewport = {
  width: number
  height: number
  scale: number
  rotation: number
  transform: [number, number, number, number, number, number]
  viewBox: [number, number, number, number]
}

function viewportFor(width: number, height: number, scale: number): PhotoViewport {
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1
  return {
    width: width * safeScale,
    height: height * safeScale,
    scale: safeScale,
    rotation: 0,
    transform: [safeScale, 0, 0, -safeScale, 0, height * safeScale],
    viewBox: [0, 0, width, height],
  }
}

/** True for photo pages and pages appended as images, whose size is in pixels instead of PDF points. */
export function isImagePage(page: object) {
  return 'imagePage' in page && page.imagePage === true
}

function imageFromBlob(blob: Blob) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob)
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.onload = () => { URL.revokeObjectURL(url); resolve(image) }
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 표시하지 못했습니다.')) }
    image.src = url
  })
}

/** 저장된 사진 한 장을 pdf.js 페이지처럼 렌더할 수 있는 객체로 감싼다. */
function photoPageProxy(photo: PhotoPageRecord, pageNumber: number) {
      const pageProxy = {
        imagePage: true,
        pageNumber,
        rotate: 0,
        width: photo.width,
        height: photo.height,
        view: [0, 0, photo.width, photo.height],
        viewBox: [0, 0, photo.width, photo.height],
        userUnit: 1,
        ref: null,
        objs: new Map<string, unknown>(),
        getViewport: ({ scale = 1 }: { scale?: number }) => viewportFor(photo.width, photo.height, scale),
        getAnnotations: async () => [],
        getTextContent: async () => ({ items: [], styles: {} }),
        cleanup: () => undefined,
        render: ({ canvas, canvasContext, viewport, transform }: { canvas: HTMLCanvasElement; canvasContext: CanvasRenderingContext2D; viewport: PhotoViewport; transform?: [number, number, number, number, number, number] }) => {
          let cancelled = false
          const promise = (async () => {
            const image = await imageFromBlob(photo.blob)
            try {
              if (cancelled) return
              canvasContext.save()
              try {
                canvasContext.setTransform(1, 0, 0, 1, 0, 0)
                canvasContext.clearRect(0, 0, canvas.width, canvas.height)
                if (transform && transform[0] === 1 && transform[1] === 0 && transform[2] === 0 && transform[3] === 1) {
                  const sourceLeft = Math.max(0, -transform[4] / viewport.scale)
                  const sourceTop = Math.max(0, -transform[5] / viewport.scale)
                  const sourceWidth = Math.min(photo.width - sourceLeft, canvas.width / viewport.scale)
                  const sourceHeight = Math.min(photo.height - sourceTop, canvas.height / viewport.scale)
                  canvasContext.drawImage(image, sourceLeft, sourceTop, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height)
                } else {
                  if (transform) canvasContext.transform(...transform)
                  canvasContext.drawImage(image, 0, 0, viewport.width, viewport.height)
                }
              } finally {
                canvasContext.restore()
              }
            } finally {
              if ('close' in image && typeof image.close === 'function') image.close()
            }
          })()
          return { promise, cancel: () => { cancelled = true } } as RenderTask
        },
      }
      return pageProxy as unknown as PDFPageProxy
}

async function loadPhotoPage(documentId: string, pageNumber: number) {
  const photo = await getPhotoPage(documentId, pageNumber)
  if (!photo) throw new Error(pageNumber + '페이지 사진을 찾을 수 없습니다.')
  return photoPageProxy(photo, pageNumber)
}

export async function openPhotoDocument(documentId: string) {
  const record = await getDocument(documentId)
  if (!record || record.kind !== 'photos') throw new Error('사진 폴더를 찾을 수 없습니다.')
  let closed = false
  const documentProxy = {
    numPages: record.pageCount,
    getPage: async (pageNumber: number) => {
      if (closed) throw new Error('사진 폴더가 닫혔습니다.')
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > record.pageCount) throw new Error('사진 페이지를 찾을 수 없습니다.')
      return loadPhotoPage(documentId, pageNumber)
    },
    cleanup: () => undefined,
    destroy: async () => { closed = true },
  }
  return {
    document: documentProxy as unknown as PDFDocumentProxy,
    dispose: async () => { closed = true },
  }
}

export type DocumentPagesRecord = Pick<DocumentRecord, 'id' | 'kind' | 'pdf' | 'pageCount' | 'pdfPageCount'>

/**
 * 문서의 모든 페이지를 하나의 pdf.js 문서처럼 연다.
 * 사진 폴더는 사진 페이지만, PDF 문서는 앞쪽 PDF 페이지 뒤에 덧붙인 사진 페이지를 이어서 보여 준다.
 */
export async function openDocumentPages(record: DocumentPagesRecord): Promise<{ document: PDFDocumentProxy; dispose: () => Promise<void> }> {
  if (record.kind === 'photos') return openPhotoDocument(record.id)
  if (!record.pdf) throw new Error('PDF 자료를 찾을 수 없습니다.')
  const opened = await openPdf(record.pdf)
  const pdfPages = Math.min(documentPdfPageCount(record), opened.document.numPages)
  const total = record.pageCount
  if (total <= pdfPages) return opened
  let closed = false
  const getPage = async (pageNumber: number) => {
    if (closed) throw new Error('문서가 닫혔습니다.')
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > total) throw new Error('페이지를 찾을 수 없습니다.')
    return pageNumber <= pdfPages ? opened.document.getPage(pageNumber) : loadPhotoPage(record.id, pageNumber)
  }
  // 페이지 수와 페이지 읽기만 바꾸고 나머지(정리·링크 대상 등)는 원래 PDF 문서에 맡긴다.
  const document = new Proxy(opened.document, {
    get(target, property) {
      if (property === 'numPages') return total
      if (property === 'getPage') return getPage
      const value = Reflect.get(target, property, target) as unknown
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value
    },
  })
  return { document, dispose: async () => { closed = true; await opened.dispose() } }
}
