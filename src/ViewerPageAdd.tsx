import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import { trackAnalytics } from './analytics'
import { t, type LocaleKey } from './locales'
import { openPdf } from './pdf'
import { PhotoPreparationError, photoOutputSize, preparePhotoFile, sortPhotoFiles, type PhotoPreparationErrorCode, type PreparedPhotoPage } from './photoImages'
import { appendPhotoPages, isQuotaError } from './storage'
import './ViewerPageAdd.css'

/** 한 번에 덧붙일 수 있는 최대 페이지 수 */
export const MAX_ADDED_PAGES = 200

const photoErrorKeys: Record<PhotoPreparationErrorCode, LocaleKey> = {
  empty: '빈 사진 파일입니다.',
  unsupported: '지원하지 않는 이미지 형식입니다. JPG, PNG 또는 WebP로 변환해 주세요.',
  unreadable: '사진 파일을 읽지 못했습니다. 파일 권한을 확인하고 다시 선택해 주세요.',
  decode: '사진 내용을 해독하지 못했습니다. JPG 또는 PNG로 다시 저장해 주세요.',
  convert: '사진을 JPEG로 변환하지 못했습니다. 다른 사진으로 다시 시도해 주세요.',
}
const photoAnalyticsErrorCodes: Record<PhotoPreparationErrorCode, string> = {
  empty: 'empty_input', unsupported: 'unsupported_image', unreadable: 'file_read', decode: 'image_decode', convert: 'image_convert',
}

class PageAddCancelled extends Error {}
class PageAddLimit extends Error {}
class PdfPageAddError extends Error {}

const isPdfFile = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)

function canvasJpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Canvas encoding returned no data.')), 'image/jpeg', 0.9))
}

/** PDF 각 페이지를 사진 페이지 한도 안의 JPEG로 그려 사진 페이지로 준비한다. */
async function preparePdfPages(file: File, budget: number, signal: AbortSignal, onPage: (page: number, total: number) => void): Promise<PreparedPhotoPage[]> {
  let opened: Awaited<ReturnType<typeof openPdf>>
  try {
    opened = await openPdf(file)
  } catch (error) {
    throw new PdfPageAddError(error instanceof Error ? error.message : String(error))
  }
  try {
    const total = opened.document.numPages
    if (total > budget) throw new PageAddLimit()
    const prepared: PreparedPhotoPage[] = []
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      if (signal.aborted) throw new PageAddCancelled()
      onPage(pageNumber, total)
      const page = await opened.document.getPage(pageNumber)
      const base = page.getViewport({ scale: 1 })
      // 화면 표시용 해상도를 확보하되 사진 페이지 한도(긴 변·픽셀 수)를 넘지 않는다.
      const target = photoOutputSize(base.width * 3, base.height * 3)
      const viewport = page.getViewport({ scale: target.width / base.width })
      const canvas = document.createElement('canvas')
      canvas.width = target.width
      canvas.height = target.height
      const context = canvas.getContext('2d')
      if (!context) throw new PdfPageAddError('Canvas is not available.')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      // 'print' 렌더는 requestAnimationFrame을 기다리지 않아 탭이 백그라운드여도 멈추지 않는다.
      const task = page.render({ canvas, canvasContext: context, viewport, intent: 'print' })
      const cancelRender = () => task.cancel()
      signal.addEventListener('abort', cancelRender)
      try {
        await task.promise
      } catch (error) {
        if (signal.aborted) throw new PageAddCancelled()
        throw new PdfPageAddError(error instanceof Error ? error.message : String(error))
      } finally {
        signal.removeEventListener('abort', cancelRender)
      }
      page.cleanup()
      const blob = await canvasJpeg(canvas)
      canvas.width = 0
      canvas.height = 0
      const name = file.name.replace(/\.pdf$/i, '') + ' p' + pageNumber + '.jpg'
      prepared.push(await preparePhotoFile(new File([blob], name, { type: 'image/jpeg' })))
    }
    return prepared
  } finally {
    await opened.dispose()
  }
}

interface Props {
  documentId: string
  pageCount: number
  disabled: boolean
  /** 저장이 끝난 뒤 호출한다. 첫 새 페이지 번호를 받는다. */
  onAdded: (firstNewPage: number) => void
  /** 덧붙인 페이지가 있을 때만 값이 있다. 마지막 추가 페이지를 지우고 문서를 다시 연다. */
  removableLastPage?: number
  onRemoveLast?: () => Promise<void>
  /** 파일 선택창이 열려 있는 동안 true. 모바일은 선택창이 뜨면 화면이 가려져 뷰어가 PDF를 해제하므로 그동안 막는 데 쓴다. */
  onPickerOpenChange?: (open: boolean) => void
}

type Status = { kind: 'working'; message: string } | { kind: 'error'; message: string } | { kind: 'confirm'; message: string } | null

export default function ViewerPageAdd({ documentId, pageCount, disabled, onAdded, removableLastPage, onRemoveLast, onPickerOpenChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [status, setStatus] = useState<Status>(null)
  const working = status?.kind === 'working'

  useEffect(() => () => abortRef.current?.abort(), [])

  // 선택창이 닫히면(취소 포함) 뷰어가 다시 PDF를 해제해도 되도록 알린다. 일부 브라우저는 취소 이벤트가 없어 창이 다시 포커스를 받으면 푸다.
  const pickerOpenChangeRef = useRef(onPickerOpenChange)
  pickerOpenChangeRef.current = onPickerOpenChange
  useEffect(() => {
    const input = inputRef.current
    let timer: number | undefined
    const close = () => pickerOpenChangeRef.current?.(false)
    const closeSoon = () => { window.clearTimeout(timer); timer = window.setTimeout(close, 1500) }
    input?.addEventListener('cancel', close)
    window.addEventListener('focus', closeSoon)
    return () => {
      window.clearTimeout(timer)
      input?.removeEventListener('cancel', close)
      window.removeEventListener('focus', closeSoon)
      close()
    }
  }, [])

  async function removeLast() {
    if (!onRemoveLast || abortRef.current) return
    abortRef.current = new AbortController()
    setStatus({ kind: 'working', message: t('페이지 저장 중…') })
    try {
      await onRemoveLast()
      setStatus(null)
    } catch (error) {
      console.warn('[Viewer] The added page could not be deleted.', error)
      setStatus({ kind: 'error', message: t('페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.') })
    } finally {
      abortRef.current = null
    }
  }

  async function addFiles(files: File[]) {
    if (!files.length || abortRef.current) return
    const controller = new AbortController()
    abortRef.current = controller
    const fileType = files.some(isPdfFile) ? 'pdf' : 'photos'
    let current: File | undefined
    try {
      const prepared: PreparedPhotoPage[] = []
      const ordered = sortPhotoFiles(files)
      for (const [index, file] of ordered.entries()) {
        if (controller.signal.aborted) throw new PageAddCancelled()
        current = file
        if (isPdfFile(file)) {
          prepared.push(...await preparePdfPages(file, MAX_ADDED_PAGES - prepared.length, controller.signal, (page, total) => {
            setStatus({ kind: 'working', message: t('PDF 페이지 준비 중 {page}/{total}: {name}', { page, total, name: file.name }) })
          }))
        } else {
          if (prepared.length >= MAX_ADDED_PAGES) throw new PageAddLimit()
          setStatus({ kind: 'working', message: t('사진 준비 중 {current}/{total}: {name}', { current: index + 1, total: ordered.length, name: file.name }) })
          prepared.push(await preparePhotoFile(file))
        }
      }
      current = undefined
      if (controller.signal.aborted) throw new PageAddCancelled()
      setStatus({ kind: 'working', message: t('페이지 저장 중…') })
      await appendPhotoPages(documentId, prepared)
      trackAnalytics('import_completed', { file_type: fileType })
      setStatus(null)
      onAdded(pageCount + 1)
    } catch (error) {
      if (error instanceof PageAddCancelled) { setStatus(null); return }
      console.warn('[Viewer] Pages could not be added.', error)
      const code = error instanceof PhotoPreparationError ? photoAnalyticsErrorCodes[error.code] : isQuotaError(error) ? 'storage_quota' : error instanceof PdfPageAddError || error instanceof PageAddLimit ? 'import_failed' : 'save_failed'
      trackAnalytics('import_failed', { file_type: fileType, error_code: code })
      const message = error instanceof PageAddLimit ? t('한 번에 최대 {count}페이지까지 추가할 수 있어요.', { count: MAX_ADDED_PAGES })
        : error instanceof PhotoPreparationError ? t('사진 "{name}" 처리 실패: {reason}', { name: current?.name ?? '', reason: t(photoErrorKeys[error.code]) })
          : error instanceof PdfPageAddError ? t('PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.', { name: current?.name ?? '' })
            : isQuotaError(error) ? t('저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.')
              : t('페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.')
      setStatus({ kind: 'error', message })
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  return <>
    <button ref={buttonRef} type="button" className="viewer-page-add" aria-label={t('페이지 추가')} title={t('사진·PDF를 마지막 페이지 뒤에 추가')} disabled={disabled || working} onClick={() => { onPickerOpenChange?.(true); inputRef.current?.click() }}>
      <span className="viewer-page-add-icon" aria-hidden="true"><Plus size={20} /></span>
      <strong>{t('페이지 추가')}</strong>
      <small>{t('사진·PDF')}</small>
    </button>
    {removableLastPage !== undefined && <button type="button" className="viewer-page-add viewer-page-remove" aria-label={t('마지막으로 추가한 {page}페이지를 삭제', { page: removableLastPage })} title={t('마지막으로 추가한 {page}페이지를 삭제', { page: removableLastPage })} disabled={disabled || working} onClick={() => setStatus({ kind: 'confirm', message: t('{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.', { page: removableLastPage }) })}>
      <span className="viewer-page-add-icon" aria-hidden="true"><Trash2 size={20} /></span>
      <strong>{t('추가 페이지 삭제')}</strong>
      <small>{t('{page}페이지', { page: removableLastPage })}</small>
    </button>}
    <input ref={inputRef} type="file" hidden multiple accept="application/pdf,.pdf,image/*" onChange={(event) => {
      const files = [...(event.currentTarget.files ?? [])]
      event.currentTarget.value = ''
      onPickerOpenChange?.(false)
      void addFiles(files)
    }} />
    {status && <div className={'viewer-page-add-status' + (status.kind === 'error' ? ' error' : '')} role={status.kind === 'error' ? 'alert' : status.kind === 'confirm' ? 'alertdialog' : 'status'} aria-live="polite">
      <span>{status.message}</span>
      {status.kind === 'confirm'
        ? <><button type="button" className="danger" onClick={() => void removeLast()}>{t('삭제')}</button><button type="button" onClick={() => { setStatus(null); buttonRef.current?.focus() }}>{t('취소')}</button></>
        : status.kind === 'working'
        ? <button type="button" onClick={() => abortRef.current?.abort()}>{t('취소')}</button>
        : <button type="button" className="icon" aria-label={t('닫기')} onClick={() => { setStatus(null); buttonRef.current?.focus() }}><X size={16} /></button>}
    </div>}
  </>
}
