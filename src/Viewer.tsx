import { formatNumber, t, translateMessage } from './locales/index'
import { trackAnalytics } from './analytics'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent as ReactDragEvent, type FormEvent as ReactFormEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type UIEvent as ReactUIEvent } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Bell, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleHelp, Columns2, Eraser, Eye, EyeClosed, EyeOff, Files, Grid3X3, Highlighter, LassoSelect, ListChecks, Maximize2, Minimize2, Minus, MoreHorizontal, MousePointer2, Pencil, Plus, Redo2, RefreshCw, ScanLine, Settings2, Square, Type, Undo2, X, ZoomIn } from 'lucide-react'
import { createPortal } from 'react-dom'
import BrandLoading from './BrandLoading'
import { AnimatedNumber } from './AnimatedNumber'
import BrandWordmark from './BrandWordmark'
import yyLogo from '../assets/brand/logo.png'
import yarnGiftIcon from '../assets/viewer/yarn-gift-icon.png'
import viewerToolsIcon from '../assets/viewer/viewer-tools-icon.png'
import viewerAdBannerImage from '../assets/viewer/ad-banner.webp'
import { cancelThumbnailRenders, PdfPage, PdfThumbnail, setThumbnailRenderingPaused, waitForThumbnailQueueIdle } from './PdfPage'
import { documentPdfPageCount, getDocument, getPageRecognition, getPageWork, getPageWorks, getPages, getPreference, getViewer, markOpened, renameDocument, savePageWork, savePreference, removeLastAddedPage, saveViewer, saveViewerAndPageWorks, setPageFlag } from './storage'
import { pdfPageRenderQueue } from './pdfPageRenderQueue'
import { pdfErrorMessage } from './pdf'
import { openDocumentPages, type DocumentPagesRecord } from './photoDocument'
import ViewerPageAdd from './ViewerPageAdd'
import KnittingReport from './KnittingReport'
import type { AnnotationSettings, AnnotationStyle, AnnotationTool, ColorworkCreateRequest, ColorworkSettings, CounterHistoryEntry, CounterSnapshot, CounterTimerLinkMode, DocumentWorkTimeDay, PageRecognitionRecord, PageRecord, PageRotation, PageWorkRecord, PaneId, PaneSnapshot, ProgressGuide, ProgressSettings, ThumbnailGroup, ThumbnailRailOrderItem, ViewerSnapshot, PatternGuide } from './types'
import { defaultColorworkSettings, getColorworkDimensions, resizeColorworkGrid } from './colorwork'
import { MAX_COUNTER_HISTORY, MAX_COUNTER_ROW, advanceLinkedCounters, counterAlertState, counterProgressState, counterSideForRow, createCounter, findCounterRewindCheckpoint, normalizeCounterSnapshots, progressGuideForCounter, reanchorProgressGuideForCounter, repeatCounterProgress, repeatCounterStepBlock, setCounterGroupRow, stepAuxiliaryCounter, stepRepeatCounter } from './smartCounter'
import { CounterStepButton } from './CounterStepButton'
import { CounterProgress } from './CounterProgress'
import { useCounterAlertFeedback } from './useCounterAlertFeedback'
import { counterFooterName } from './counterFooterDisplay'
import './PatternGuide.css'
import CounterPanel from './CounterPanel'
import { repeatCounterBlockLabel, translateCounterAlert } from './counterAlertText'
import DocumentWorkTimer, { type DocumentTimerClock, type DocumentWorkTimeTotals } from './DocumentWorkTimer'
import { isCounterTimerLinkMode, resolveCounterTimerAction, type CounterTimerChoice } from './timerCounterLink'
import type { PdfQrLink } from './qr'
import { orderVisibleRecognitionPages, withRecentPdfLinks } from './pdfRecognitionState'
import { applyColorworkCellChanges, type ColorworkCellChange } from './colorworkHistory'
import { PageWorkPersistence } from './pageWorkPersistence'
import { cancelPdfRecognitionExceptPages, cancelPdfRecognitionPages, pausePdfRecognitionForReport, releasePdfRecognitionViewer, requestPdfPageRecognition, resumePdfRecognitionFromReport, subscribePdfRecognition } from './pdfRecognition'
import { getViewerResourcePolicy, setThumbnailPagesExcluded } from './pdfRenderResources'
import { guidePositionForRotation, isChartAutoFollowRotationCompatible } from './focusGeometry'
import { compactPageThumbnails, completePageList, createThumbnailGroupFromPages, createThumbnailGroupId, movePagesToThumbnailGroup, moveThumbnailRailItem, normalizeThumbnailRailOrder, reconcileThumbnailRailOrder, removePagesFromThumbnailGroups, reorderThumbnailGroups, thumbnailPagesForDrag, thumbnailRailOrderKey, visiblePageRange, type PageThumbnailItem } from './pageManagement'
import { ensurePrimaryProgressGuide, prepareProgressGuidesForDirectInteraction } from './progressLines'
import { AnnotationColorPicker } from './AnnotationColorPicker'
import { ANNOTATION_COLOR_PRESETS, DEFAULT_VERTICAL_GUIDE_COLOR } from './designTokens'
import { addedLimitedAnnotations, applyLimitedAnnotationAdditions, exceededAnnotationLimit, isAnnotationLimitReached, PAGE_ANNOTATION_LIMITS, type LimitedAnnotationKind } from './annotationLimits'
import { useDismissiblePopover } from './useDismissiblePopover'
import { useViewerMiniBarDrag } from './useViewerMiniBarDrag'
import { getRequiredPageWorkPages, loadPageWorkWithTimeout, PageWorkLoadTimeoutError } from './pageWorkLoading'
import { normalizeWorkTimeDays } from './workTime'
import { isTypingTarget, nearestZoomLevel, stepZoomLevel, ZOOM_LEVELS } from './viewerInteraction'
import { PDF_RECOGNITION_VERSION } from './pdfRecognitionVersion'
import ViewerTutorial from './ViewerTutorial'
import PatternGuideBar from './PatternGuideBar'
import PatternGuideSheet from './PatternGuideSheet'
import { patternGuideView, patternPartState, relinkPatternGuide, restorePatternPartState, switchPatternPart, counterRow as patternCounterRow } from './patternGuide'
import { patternGuideEnabled } from './features'
import { viewerTutorialSteps } from './ViewerTutorialUtils'

type Size = { width: number; height: number }
type WorkAction = { before?: PageWorkRecord; after?: PageWorkRecord; cellChanges?: ColorworkCellChange[] }
type PageHistory = { actions: WorkAction[]; cursor: number; byteCosts: number[] }
type PageWorkLoadUiEntry = { requestId: number; status: 'loading' } | { requestId: number; status: 'error'; message: string }
type PageWorkLoadRequest = { requestId: number; promise: Promise<PageWorkRecord | null> }
const RECOGNITION_AUTO_RETRY_DELAYS_MS = [2500, 6000] as const
const MAX_CACHED_PAGE_WORKS = getViewerResourcePolicy().cachedPageWorks
const MAX_PAGE_HISTORY_ACTIONS = 30
const MAX_PAGE_HISTORY_BYTES = getViewerResourcePolicy().tablet ? 8 * 1024 * 1024 : 32 * 1024 * 1024
const colorworkEnabled = false
const EMPTY_THUMBNAIL_GROUPS: ThumbnailGroup[] = []
type ThumbnailSelection = { pages: number[]; anchor: number; lastPage: number }
type ThumbnailTouchGesture = {
  pointerId: number
  pointerType: 'mouse' | 'touch'
  pageNumber: number
  draggedPages: number[]
  startX: number
  startY: number
  startScrollLeft: number
  clientX: number
  clientY: number
  button: HTMLButtonElement
  mode: 'pending' | 'scroll' | 'select' | 'drag'
  dragPreview?: HTMLDivElement
  dropTarget?: { kind: 'outside'; key: string } | { kind: 'label'; groupId: string; key: string }
  timer: number
  frameId?: number
}
type ThumbnailReorderTarget = { kind: 'labels' | 'rail'; itemKey: string; position: 'before' | 'after' }
type ThumbnailReorderGesture = {
  kind: 'labels' | 'rail'
  pointerId: number
  pointerType: 'mouse' | 'touch'
  sourceKey: string
  startX: number
  startY: number
  startScrollLeft: number
  clientX: number
  clientY: number
  button: HTMLButtonElement
  sourceElement: HTMLElement
  scrollElement: HTMLDivElement
  mode: 'pending' | 'scroll' | 'drag' | 'cancel'
  timer: number
  frameId?: number
  preview?: HTMLDivElement
  target?: ThumbnailReorderTarget
}
type CounterGuideAction = { kind: 'advance' | 'correct'; pageNumber: number; guideId: string }
type ViewerTutorialUi = { mode: 'welcome' | 'steps'; step: number }
type ViewerTutorialRestore = {
  focusView: boolean
  thumbnailCollapsed: boolean
  counterPanelVisible: boolean
  workTimeRecordOpen: boolean
  miniBarOpen: boolean
  miniBarSettingsOpen: boolean
  headerMoreOpen: boolean
  footerMoreOpen: boolean
  zoomMenuOpen: boolean
  thumbnailScrollLeft: number
  scrollPositions: { element: HTMLElement; top: number; left: number }[]
}
function createCounterSession(documentId: string) { return { documentId, visible: false } }

const defaultProgressSettings: ProgressSettings = {
  horizontal: { visible: true, color: ANNOTATION_COLOR_PRESETS[0].color, thickness: 4, opacity: 0.8 },
  vertical: { visible: true, color: DEFAULT_VERTICAL_GUIDE_COLOR, thickness: 1, opacity: 1 },
}

const defaultAnnotationSettings: AnnotationSettings = {
  pen: { color: ANNOTATION_COLOR_PRESETS[9].color, thickness: 2, opacity: 1, fontSize: 16 },
  line: { color: ANNOTATION_COLOR_PRESETS[9].color, thickness: 2, opacity: 1, fontSize: 16 },
  highlight: { color: ANNOTATION_COLOR_PRESETS[3].color, thickness: 16, opacity: 0.3, fontSize: 16 },
  text: { color: ANNOTATION_COLOR_PRESETS[9].color, thickness: 2, opacity: 1, fontSize: 18 },
}
const annotationToolLabelKeys: Record<LimitedAnnotationKind, '펜' | '형광펜' | '텍스트' | '구간 강조'> = {
  pen: '펜',
  highlight: '형광펜',
  text: '텍스트',
  'region-highlight': '구간 강조',
}
const viewerSaveErrorMessage = '뷰어 위치를 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.'
const pageWorkSaveErrorMessage = '페이지 작업을 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.'
let zoomHintShownInSession = false

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value))
}

function thumbnailGroupLabel(name: string) {
  const characters = Array.from(name)
  return characters.length > 7 ? characters.slice(0, 7).join('') + '...' : name
}

function dividerRatio(position: number, start: number, extent: number) {
  const handleSize = 14
  return clamp((position - start - handleSize / 2) / Math.max(1, extent - handleSize), 0.25, 0.75)
}

function preventViewerContextMenu(event: ReactMouseEvent<HTMLElement>) {
  const target = event.target
  if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return
  event.preventDefault()
}

function splitBasis(ratio: number) {
  return 'calc(' + ratio * 100 + '% - ' + ratio * 14 + 'px)'
}

function estimatePageWorkBytes(work: PageWorkRecord) {
  const gridBytes = (work.colorworkGrid?.cells.length ?? 0) * 8
  const annotationBytes = work.annotations.reduce((sum, annotation) => sum + annotation.points.length * 16 + (annotation.text?.length ?? 0) * 2 + 96, 0)
  const guideBytes = ((work.horizontalGuides?.length ?? 0) + (work.verticalGuides?.length ?? 0)) * 32
  const regionHighlightBytes = (work.regionHighlights?.length ?? 0) * 64
  return gridBytes + annotationBytes + guideBytes + regionHighlightBytes + 256
}

function estimateHistoryActionBytes(action: WorkAction) {
  if (action.cellChanges) return action.cellChanges.length * 48
  return (action.before ? estimatePageWorkBytes(action.before) : 0) + (action.after ? estimatePageWorkBytes(action.after) : 0)
}

function cancelPageWorksFrame(frame: { current: number | undefined }) {
  if (frame.current === undefined) return
  cancelAnimationFrame(frame.current)
  frame.current = undefined
}

interface ViewerPdfSession {
  pdf: PDFDocumentProxy
  dispose: () => Promise<void>
  released: boolean
}

async function releaseViewerPdfSession(session: ViewerPdfSession) {
  if (session.released) return
  session.released = true
  await session.dispose()
}

function rememberRecentPage<T>(cache: Map<number, T>, pageNumber: number, value: T, limit = 4) {
  cache.delete(pageNumber)
  cache.set(pageNumber, value)
  while (cache.size > limit) cache.delete(cache.keys().next().value!)
}

function blankWork(documentId: string, pageNumber: number): PageWorkRecord {
  return {
    documentId, pageNumber, horizontalPosition: 0.5, verticalPosition: 0.5, annotations: [], regionHighlights: [], progressMigration: 'complete',
    horizontalGuides: [],
    verticalGuides: [],
  }
}

function ColorworkSettingsDialog({ initial, onClose, onApply }: {
  initial: ColorworkSettings
  onClose: () => void
  onApply: (settings: ColorworkSettings) => boolean
}) {
  const [chartWidthCm, setChartWidthCm] = useState(initial.chartWidthCm)
  const [chartHeightCm, setChartHeightCm] = useState(initial.chartHeightCm)
  const [gaugeStitches, setGaugeStitches] = useState(initial.gaugeStitches)
  const [gaugeRows, setGaugeRows] = useState(initial.gaugeRows)
  const settings = { chartWidthCm, chartHeightCm, gaugeStitches, gaugeRows }
  let dimensions: ReturnType<typeof getColorworkDimensions> | null = null
  let error = ''
  try {
    dimensions = getColorworkDimensions(settings)
  } catch (cause) {
    error = cause instanceof Error ? translateMessage(cause.message) : t('차트 설정을 확인해 주세요.')
  }

  function apply(event: ReactFormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (dimensions && onApply(settings)) onClose()
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <form className="modal-card colorwork-settings-modal" role="dialog" aria-modal="true" aria-label={t("컬러워크 설정")} onSubmit={apply}>
        <div className="modal-heading"><div><p className="eyebrow">{t('컬러워크 설정')}</p><h2>{t("컬러워크 설정")}</h2></div><button type="button" className="icon-button" aria-label={t("닫기")} onClick={onClose}><X size={20} /></button></div>
        <p className="colorwork-settings-note">{t("게이지는 10×10cm 기준으로 계산합니다.")}</p>
        <div className="colorwork-input-grid">
          <label>{t("차트 가로 ")}<span>cm</span><input aria-label={t("차트 가로 cm")} type="number" min="1" max="200" step="0.1" value={chartWidthCm} onChange={(event) => setChartWidthCm(Number(event.currentTarget.value))} /></label>
          <label>{t("차트 세로 ")}<span>cm</span><input aria-label={t("차트 세로 cm")} type="number" min="1" max="200" step="0.1" value={chartHeightCm} onChange={(event) => setChartHeightCm(Number(event.currentTarget.value))} /></label>
          <label>{t("게이지 코 ")}<span>/ 10cm</span><input aria-label={t("게이지 코 수")} type="number" min="1" max="200" step="1" value={gaugeStitches} onChange={(event) => setGaugeStitches(Number(event.currentTarget.value))} /></label>
          <label>{t("게이지 단 ")}<span>/ 10cm</span><input aria-label={t("게이지 단 수")} type="number" min="1" max="200" step="1" value={gaugeRows} onChange={(event) => setGaugeRows(Number(event.currentTarget.value))} /></label>
        </div>
        {dimensions && <div className="colorwork-dimension-result">
          <span>{t("격자 ")}{dimensions.columns} × {dimensions.rows}{t("칸")}</span>
          <small>{t("계산 크기 약 ")}{dimensions.actualWidthCm.toFixed(1)} × {dimensions.actualHeightCm.toFixed(1)}cm</small>
        </div>}
        {error && <p className="colorwork-settings-error" role="alert">{error}</p>}
        <div className="colorwork-settings-actions"><button type="button" className="secondary-button" onClick={onClose}>{t("취소")}</button><button type="submit" className="primary-button" disabled={!dimensions}>{t("격자 적용")}</button></div>
      </form>
    </div>
  )
}

function CounterAlertToast({ alerts, counters }: {
  alerts: { counterId: string; message: string }[]
  counters: CounterSnapshot[]
}) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const timeout = window.setTimeout(() => setVisible(false), 5000)
    return () => window.clearTimeout(timeout)
  }, [])
  if (!visible) return null
  return <div className="viewer-counter-alert-toast" role="status" aria-live="polite" aria-atomic="true">
    <div className="viewer-counter-alert-toast-messages">{alerts.map((alert) => {
      const counterColor = counters.find((counter) => counter.id === alert.counterId)?.color ?? 'var(--color-primary)'
      return <div className="viewer-counter-alert-toast-message" key={`${alert.counterId}:${alert.message}`} style={{ '--counter-color': counterColor } as CSSProperties}><Bell size={16} aria-hidden="true" /><span>{translateCounterAlert(alert.message)}</span></div>
    })}</div>
    <button type="button" className="viewer-counter-alert-toast-close" aria-label={t('알림 닫기')} onClick={() => setVisible(false)}><X size={16} /></button>
  </div>
}

export default function Viewer() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabletResourcePolicy = getViewerResourcePolicy().tablet
  const reportMode = searchParams.get('report') === '1'
  const [dismissedAdBanner, setDismissedAdBanner] = useState<{ documentId: string; dismissed: boolean }>(() => ({ documentId: id, dismissed: false }))
  if (dismissedAdBanner.documentId !== id) setDismissedAdBanner({ documentId: id, dismissed: false })
  const viewerAdBannerVisible = !dismissedAdBanner.dismissed
  useEffect(() => {
    if (reportMode) return
    const roots = [document.documentElement, document.body]
    const previous = roots.map((root) => root.style.overscrollBehaviorY)
    roots.forEach((root) => { root.style.overscrollBehaviorY = 'none' })
    return () => roots.forEach((root, index) => { root.style.overscrollBehaviorY = previous[index] })
  }, [reportMode])
  const [showZoomHint, setShowZoomHint] = useState(() => {
    if (tabletResourcePolicy || zoomHintShownInSession) return false
    try {
      return !window.localStorage.getItem('doanbogo:pc-zoom-hint:v1')
    } catch { return true }
  })
  const areaRef = useRef<HTMLDivElement>(null)
  const viewerShellRef = useRef<HTMLElement>(null)
  const timerClockRef = useRef<DocumentTimerClock | null>(null)
  const counterTimerModeRef = useRef<CounterTimerLinkMode>('ask-once')
  const counterTimerChoiceRef = useRef<CounterTimerChoice>(null)
  const counterTimerPromptLockRef = useRef(false)
  const thumbnailGroupSavePromiseRef = useRef<Promise<boolean> | null>(null)
  const thumbnailRailRef = useRef<HTMLDivElement>(null)
  const thumbnailGroupListRef = useRef<HTMLDivElement>(null)
  const thumbnailMouseDragRef = useRef<{ pointerId: number; startX: number; scrollLeft: number; dragging: boolean } | null>(null)
  const counterActionQueueRef = useRef<Promise<void>>(Promise.resolve())
  const counterActionRetryRef = useRef<(() => Promise<boolean>) | null>(null)
  const counterActionLockRef = useRef(false)
  const counterSettingsSavingRef = useRef(false)
  const snapshotRef = useRef<ViewerSnapshot | null>(null)
  const paneGestureOwnerRef = useRef<PaneId | null>(null)
  const pageSwipeDoubleClickSuppressionRef = useRef(0)
  const saveTimer = useRef<number | undefined>(undefined)
  const pdfSessionRef = useRef<ViewerPdfSession | null>(null)
  const viewerLifecycleRef = useRef<'active' | 'suspending' | 'suspended' | 'resuming'>('active')
  const resumeAfterSuspendRef = useRef(false)
  const suspendAfterOpenRef = useRef(false)
  const initializedDocumentRef = useRef('')
  const linkTasksRef = useRef(new Set<Promise<void>>())
  const pdfCleanupTasksRef = useRef(new Set<Promise<void>>())
  const thumbnailScrollRef = useRef(0)
  const thumbnailScrollTimerRef = useRef<number | undefined>(undefined)
  const [pdfOpenCycle, setPdfOpenCycle] = useState(0)
  const [suspended, setSuspended] = useState(false)
  const [suspendError, setSuspendError] = useState('')
  const [annotationLimitNotice, setAnnotationLimitNotice] = useState('')
  const annotationLimitNoticeTimerRef = useRef<number | undefined>(undefined)
  useEffect(() => () => {
    if (annotationLimitNoticeTimerRef.current !== undefined) window.clearTimeout(annotationLimitNoticeTimerRef.current)
  }, [])
  const pageWorksFrameRef = useRef<number | undefined>(undefined)
  const [pageWorkPersistence] = useState(() => new PageWorkPersistence(savePageWork, 300, () => {
    setSuspendError(pageWorkSaveErrorMessage)
  }))
  const workRef = useRef<Record<number, PageWorkRecord>>({})
  const pageWorkLoadRef = useRef(new Map<number, PageWorkLoadRequest>())
  const pageWorkLoadRequestIdRef = useRef(0)
  const pageWorkOrderRef = useRef<number[]>([])
  const pageWorkCacheTrimRef = useRef<Promise<void> | null>(null)
  const workDocumentIdRef = useRef(id)
  const historyRef = useRef(new Map<number, PageHistory>())
  const dragRef = useRef<{ pointerId: number; orientation: 'wide' | 'tall'; rect: DOMRect } | null>(null)
  const [documentName, setDocumentName] = useState('')
  const [documentKind, setDocumentKind] = useState<'pdf' | 'photos'>('pdf')
  const [addedPageCount, setAddedPageCount] = useState(0)
  // 페이지 추가 파일 선택창이 열린 동안에는 화면이 가려져도 PDF를 해제하지 않는다(해제하면 선택 결과를 받을 화면이 사라진다).
  const pagePickerOpenRef = useRef(false)
  const handlePagePickerOpenChange = useCallback((open: boolean) => { pagePickerOpenRef.current = open }, [])
  const viewerOpenTrackedRef = useRef('')
  const [documentWorkTimeMs, setDocumentWorkTimeMs] = useState(0)
  const [todayWorkDate, setTodayWorkDate] = useState('')
  const [todayWorkTimeMs, setTodayWorkTimeMs] = useState(0)
  const [documentWorkTimeDays, setDocumentWorkTimeDays] = useState<DocumentWorkTimeDay[]>([])
  const [counterTimerMode, setCounterTimerMode] = useState<CounterTimerLinkMode>('ask-once')
  const [counterTimerPromptOpen, setCounterTimerPromptOpen] = useState(false)
  const [counterTimerPromptSaving, setCounterTimerPromptSaving] = useState(false)
  const [counterTimerPromptError, setCounterTimerPromptError] = useState('')
  const [timerPortalHost, setTimerPortalHost] = useState<HTMLDivElement | null>(null)
  const [timerErrorUi, setTimerErrorUi] = useState(() => ({ documentId: id, hasError: false }))
  if (timerErrorUi.documentId !== id) setTimerErrorUi({ documentId: id, hasError: false })
  const [timerHasUnsaved, setTimerHasUnsaved] = useState(false)
  const [timerSaving, setTimerSaving] = useState(false)
  const [counterActionSaving, setCounterActionSaving] = useState(false)
  const [counterSettingsSaving, setCounterSettingsSaving] = useState(false)
  const [counterPanelRequest, setCounterPanelRequest] = useState<{ id: number; action: 'add' | 'edit'; counterId?: string }>({ id: 0, action: 'add' })
  const [exitPromptOpen, setExitPromptOpen] = useState(false)
  const [exitPromptTarget, setExitPromptTarget] = useState<'home' | 'report'>('home')
  const [timerSessionKey, setTimerSessionKey] = useState(0)
  const displayDocumentName = documentKind === 'photos' ? documentName : documentName.replace(/\.pdf$/i, '')
  const onTimerUnsavedChange = useCallback((unsaved: boolean) => setTimerHasUnsaved(unsaved), [])
  const onTimerSavingChange = useCallback((saving: boolean) => setTimerSaving(saving), [])
  const onTimerErrorChange = useCallback((hasError: boolean) => setTimerErrorUi({ documentId: id, hasError }), [id])
  const onTimerWorkTimeChange = useCallback((totals: DocumentWorkTimeTotals) => {
    setDocumentWorkTimeMs(totals.totalWorkTimeMs)
    setTodayWorkDate(totals.todayWorkDate)
    setTodayWorkTimeMs(totals.todayWorkTimeMs)
    setDocumentWorkTimeDays(totals.workTimeDays)
  }, [])
  const onTimerTodayWorkTimeChange = useCallback((date: string, elapsedMs: number) => {
    setTodayWorkDate(date)
    setTodayWorkTimeMs(elapsedMs)
  }, [])
  const onTimerClockChange = useCallback((clock: DocumentTimerClock | null) => {
    timerClockRef.current = clock
  }, [])
  const addViewerWorkTime = useCallback((workDate: string, elapsedMs: number) => {
    const clock = timerClockRef.current
    if (!clock) return Promise.reject(new Error('작업시간 입력을 준비하지 못했습니다.'))
    return clock.addWorkTime(workDate, elapsedMs)
  }, [])
  const [viewerExitSaving, setViewerExitSaving] = useState(false)
  const [viewerExitError, setViewerExitError] = useState('')
  const viewerExitInFlightRef = useRef(false)
  const [workTimePanelBlockUi, setWorkTimePanelBlockUi] = useState(() => ({ documentId: id, blocked: false }))
  if (workTimePanelBlockUi.documentId !== id) setWorkTimePanelBlockUi({ documentId: id, blocked: false })
  const workTimePanelBlocking = workTimePanelBlockUi.documentId === id && workTimePanelBlockUi.blocked
  const onWorkTimePanelBlockingChange = useCallback((blocked: boolean) => setWorkTimePanelBlockUi({ documentId: id, blocked }), [id])
  const [workTimeRecordUi, setWorkTimeRecordUi] = useState(() => ({ documentId: id, open: false }))
  if (workTimeRecordUi.documentId !== id) setWorkTimeRecordUi({ documentId: id, open: false })
  const workTimeRecordOpen = workTimeRecordUi.documentId === id && workTimeRecordUi.open
  const onWorkTimeRecordOpenChange = useCallback((open: boolean) => setWorkTimeRecordUi({ documentId: id, open }), [id])
  const [focusViewUi, setFocusViewUi] = useState(() => ({ documentId: id, enabled: false }))
  if (focusViewUi.documentId !== id) setFocusViewUi({ documentId: id, enabled: false })
  const focusView = focusViewUi.documentId === id && focusViewUi.enabled && !reportMode
  const headerMoreTriggerRef = useRef<HTMLButtonElement>(null)
  const headerMorePanelRef = useRef<HTMLDivElement>(null)
  const desktopFocusTriggerRef = useRef<HTMLButtonElement>(null)
  const focusRestoreButtonRef = useRef<HTMLButtonElement>(null)
  const footerMoreTriggerRef = useRef<HTMLButtonElement>(null)
  const footerMorePanelRef = useRef<HTMLDivElement>(null)
  const zoomMenuTriggerRef = useRef<HTMLButtonElement>(null)
  const zoomMenuPanelRef = useRef<HTMLDivElement>(null)
  const counterPanelFocusRef = useRef<HTMLButtonElement>(null)
  const [patternSheetOpen, setPatternSheetOpen] = useState(false)
  const patternSheetReturnFocusRef = useRef<HTMLElement | null>(null)
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false)
  const [footerMoreOpen, setFooterMoreOpen] = useState(false)
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false)
  const viewerTutorialHelpRef = useRef<HTMLButtonElement>(null)
  const viewerTutorialStateRef = useRef<ViewerTutorialUi | null>(null)
  const viewerTutorialRestoreRef = useRef<ViewerTutorialRestore | null>(null)
  const viewerTutorialPreferenceCheckedRef = useRef(false)
  const viewerTutorialPreferencePendingRef = useRef(false)
  const [viewerTutorial, setViewerTutorial] = useState<ViewerTutorialUi | null>(null)
  viewerTutorialStateRef.current = viewerTutorial
  const requestViewerExit = useCallback(async () => {
    if (viewerExitInFlightRef.current) return
    viewerExitInFlightRef.current = true
    setViewerExitSaving(true)
    setViewerExitError('')
    try {
      await timerClockRef.current?.pauseAndSave()
      await counterActionQueueRef.current
      const retryCounterAction = counterActionRetryRef.current
      if (retryCounterAction && !await retryCounterAction()) {
        setViewerExitError(t('카운터와 진행선을 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.'))
        setViewerExitSaving(false)
        viewerExitInFlightRef.current = false
        return
      }
      const pendingGroupSave = thumbnailGroupSavePromiseRef.current
      if (pendingGroupSave && !await pendingGroupSave) throw new Error('그룹 저장에 실패했습니다.')
      if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current)
      saveTimer.current = undefined
      await pageWorkPersistence.flushAll()
      const storedWorks = await getPageWorks(id)
      const latestWorks = new Map(storedWorks.map((work) => [work.pageNumber, work]))
      Object.values(workRef.current).forEach((work) => latestWorks.set(work.pageNumber, work))
      const latestSnapshot = snapshotRef.current
      if (latestSnapshot) await saveViewerAndPageWorks(latestSnapshot, [...latestWorks.values()])
      navigate('/projects')
    } catch (error) {
      console.warn('[PDF] Viewer exit save failed.', error)
      setViewerExitError(t('저장하지 못했습니다. 저장 공간을 확인한 뒤 다시 시도해 주세요.'))
      setViewerExitSaving(false)
      viewerExitInFlightRef.current = false
    }
  }, [id, navigate, pageWorkPersistence])
  const [renameDialog, setRenameDialog] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const [renameError, setRenameError] = useState('')
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [snapshot, setSnapshot] = useState<ViewerSnapshot | null>(null)
  const [loadedId, setLoadedId] = useState('')
  const canDismissAdBanner = !reportMode && !focusView && !snapshot?.split && viewerAdBannerVisible
  useEffect(() => {
    if (reportMode || loadedId !== id || !pdf || viewerOpenTrackedRef.current === id) return
    viewerOpenTrackedRef.current = id
    trackAnalytics('viewer_opened', { document_type: documentKind })
  }, [id, loadedId, pdf, documentKind, reportMode])
  const [savedCounterSession, setSavedCounterSession] = useState(() => createCounterSession(id))
  const counterSession = savedCounterSession.documentId === id ? savedCounterSession : createCounterSession(id)
  const counterPanelVisible = counterSession.visible
  const counters = normalizeCounterSnapshots(snapshot?.counters)
  const mainCounterBases = counters.filter((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
  const mainCounter = mainCounterBases.find((counter) => counter.id === snapshot?.counterMainId) ?? mainCounterBases[0]
  const patternView = snapshot ? patternGuideView(snapshot.patternGuide, counters) : null
  const patternGuideButtonRef = useRef<HTMLButtonElement>(null)
  // 목표 단까지 끝낸 뒤의 −는 그 단을 아직 뜨는 중인 상태로 되돌린다.
  const mainCounterBackRow = mainCounter ? mainCounter.goalCompleted ? mainCounter.value : mainCounter.value - 1 : 0
  const auxiliaryCounters = counters.filter((counter) => counter.id !== mainCounter?.id)
  const [counterRowEditing, setCounterRowEditing] = useState(false)
  const [counterRowDraft, setCounterRowDraft] = useState('1')
  const counterRowInputRef = useRef<HTMLInputElement>(null)
  const skipCounterRowBlurRef = useRef(false)
  const currentCounterAlerts = snapshot ? counterAlertState(counters, snapshot.counterMainId, snapshot.counterPreviewEnabled === true) : { key: '', messages: [] as string[], alerts: [] as { counterId: string; message: string }[] }
  const counterAlertPending = Boolean(currentCounterAlerts.key && snapshot?.counterAlertAcknowledged !== currentCounterAlerts.key)
  useCounterAlertFeedback(snapshot, currentCounterAlerts.key, mainCounter?.id)
  const [pages, setPages] = useState<PageRecord[]>([])
  const [thumbnailUi, setThumbnailUi] = useState<{ documentId: string; selection: ThumbnailSelection | null }>(() => ({ documentId: id, selection: null }))
  const thumbnailSelection = thumbnailUi.documentId === id ? thumbnailUi.selection : null
  const thumbnailTouchGestureRef = useRef<ThumbnailTouchGesture | null>(null)
  const thumbnailReorderGestureRef = useRef<ThumbnailReorderGesture | null>(null)
  const [thumbnailReorderFeedbackUi, setThumbnailReorderFeedbackUi] = useState<{ documentId: string; target: ThumbnailReorderTarget | null }>(() => ({ documentId: id, target: null }))
  const thumbnailReorderFeedback = thumbnailReorderFeedbackUi.documentId === id ? thumbnailReorderFeedbackUi.target : null
  const thumbnailReorderFeedbackRef = useRef<ThumbnailReorderTarget | null>(null)
  const suppressThumbnailClickRef = useRef(false)
  const draggedThumbnailPageRef = useRef<number | null>(null)
  const draggedThumbnailPagesRef = useRef<number[]>([])
  const thumbnailGroupSavingRef = useRef(false)
  const [thumbnailDropTargetUi, setThumbnailDropTargetUi] = useState<{ documentId: string; target: string | null }>(() => ({ documentId: id, target: null }))
  const thumbnailDropTarget = thumbnailDropTargetUi.documentId === id ? thumbnailDropTargetUi.target : null
  const thumbnailDropTargetRef = useRef<string | null>(null)
  const [thumbnailGroupState, setThumbnailGroupState] = useState(() => ({ documentId: id, expandedGroupId: null as string | null }))
  if (thumbnailGroupState.documentId !== id) setThumbnailGroupState({ documentId: id, expandedGroupId: null })
  const expandedThumbnailGroupId = thumbnailGroupState.documentId === id ? thumbnailGroupState.expandedGroupId : null
  const [thumbnailGroupDialog, setThumbnailGroupDialog] = useState(false)
  const [thumbnailGroupTarget, setThumbnailGroupTarget] = useState<{ documentId: string; pages: number[] } | null>(null)
  const [thumbnailGroupDraft, setThumbnailGroupDraft] = useState('')
  const [thumbnailGroupSaving, setThumbnailGroupSaving] = useState(false)
  const [thumbnailGroupError, setThumbnailGroupError] = useState('')
  const [thumbnailRailScrolling, setThumbnailRailScrolling] = useState(false)
  const [thumbnailGroupPopover, setThumbnailGroupPopover] = useState<{ documentId: string; groupId: string; left: number; top: number; mode: 'menu' | 'rename' | 'order' | 'rail-order' } | null>(null)
  const [thumbnailGroupOrderDraft, setThumbnailGroupOrderDraft] = useState<string[]>([])
  const [thumbnailRailOrderDraft, setThumbnailRailOrderDraft] = useState<ThumbnailRailOrderItem[]>([])
  const thumbnailGroupPopoverRef = useRef<HTMLFormElement>(null)
  const [thumbnailCollapsed, setThumbnailCollapsed] = useState(() => tabletResourcePolicy)
  const [miniBarState, setMiniBarState] = useState(() => ({ documentId: id, open: false }))
  if (miniBarState.documentId !== id) setMiniBarState({ documentId: id, open: false })
  const miniBarOpen = miniBarState.documentId === id && miniBarState.open
  const closeMiniBarOnPdfActionRef = useRef(false)
  const miniBarAccordionButtonRef = useRef<HTMLButtonElement>(null)
  const miniBarControlsRef = useRef<HTMLDivElement>(null)
  const miniBarControlsId = 'viewer-tools-' + id.replace(/[^a-zA-Z0-9_-]/g, '-')
  const [miniBarSettingsState, setMiniBarSettingsState] = useState(() => ({ documentId: id, open: false }))
  if (miniBarSettingsState.documentId !== id) setMiniBarSettingsState({ documentId: id, open: false })
  const miniBarSettingsOpen = miniBarSettingsState.documentId === id && miniBarSettingsState.open
  const [textStylePortalTarget, setTextStylePortalTarget] = useState<HTMLDivElement | null>(null)
  const setMiniBarSettingsOpen = useCallback((nextOpen: boolean | ((open: boolean) => boolean)) => {
    setMiniBarSettingsState((current) => ({ documentId: id, open: typeof nextOpen === 'function' ? nextOpen(current.documentId === id && current.open) : nextOpen }))
  }, [id])
  const miniBarSettingsPanelRef = useRef<HTMLDivElement>(null)
  const miniBarSettingsTriggerRef = useRef<HTMLButtonElement>(null)
  const thumbnailContentId = 'viewer-thumbnails-' + id.replace(/[^a-zA-Z0-9_-]/g, '-')
  const [pageWorks, setPageWorks] = useState<Record<number, PageWorkRecord>>({})
  const [pageWorkLoadUi, setPageWorkLoadUi] = useState<{ documentId: string; pages: Record<number, PageWorkLoadUiEntry> }>(() => ({ documentId: id, pages: {} }))
  const pageWorkLoadEntries = pageWorkLoadUi.documentId === id ? pageWorkLoadUi.pages : {}
  const updatePageWorkLoadUi = useCallback((page: number, requestId: number, entry: PageWorkLoadUiEntry | null) => {
    setPageWorkLoadUi((current) => {
      if (current.documentId !== id && current.documentId === workDocumentIdRef.current) return current
      const pages = { ...(current.documentId === id ? current.pages : {}) }
      const existing = pages[page]
      if (entry === null) {
        if (existing?.requestId !== requestId) return current
        delete pages[page]
      } else {
        if (existing && existing.requestId > requestId) return current
        pages[page] = entry
      }
      return { documentId: id, pages }
    })
  }, [id])
  const [histories, setHistories] = useState<Record<number, PageHistory>>({})
  const [tool, setTool] = useState<AnnotationTool>('pan')
  const toolBeforeEraserRef = useRef<AnnotationTool>('pen')
  const [colorworkRequest, setColorworkRequest] = useState<ColorworkCreateRequest | null>(null)
  const [colorworkDialog, setColorworkDialog] = useState(false)
  const [colorworkBrushColor, setColorworkBrushColor] = useState('#F1C40F')
  const [colorworkBrushOpacity, setColorworkBrushOpacity] = useState(0.25)
  const [colorworkEraser, setColorworkEraser] = useState(false)
  const [pdfLinksByPage, setPdfLinksByPage] = useState<Record<number, PdfQrLink[]>>({})
  const pdfLinkPagesRef = useRef(new Map<number, true>())
  const recognitionLoadPendingRef = useRef(new Set<string>())
  const recognitionCacheLoadedRef = useRef(new Set<number>())
  const recognitionStateRef = useRef(new Map<number, Pick<PageRecognitionRecord, 'version' | 'pdfLinksDone' | 'qrLinksDone'>>())
  const [qrLinksByPage, setQrLinksByPage] = useState<Record<number, PdfQrLink[]>>({})
  const qrLinksRef = useRef(new Map<number, PdfQrLink[]>())
  const recognitionRecordRef = useRef<DocumentPagesRecord | null>(null)
  const recognitionRequestTimerRef = useRef<number | undefined>(undefined)
  const recognitionRequestViewKeyRef = useRef('')
  const [recognitionErrorPages, setRecognitionErrorPages] = useState<Record<number, true>>({})
  const recognitionAutoRetryRef = useRef({ attempts: new Map<number, number>(), timers: new Set<number>() })
  const [recognitionRescanPages, setRecognitionRescanPages] = useState<Record<number, true>>({})
  const [recognitionVisible, setRecognitionVisible] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<{ id: string; message: string } | null>(null)
  const [splitPreview, setSplitPreview] = useState<number | null>(null)
  const [areaSize, setAreaSize] = useState<Size>({ width: 0, height: 0 })
  useEffect(() => {
    if (tabletResourcePolicy || reportMode || !showZoomHint || !pdf || loadedId !== id || loading || suspended || zoomHintShownInSession) return
    try {
      window.localStorage.setItem('doanbogo:pc-zoom-hint:v1', '1')
    } catch { /* Show once per session when browser storage is unavailable. */ }
    zoomHintShownInSession = true
  }, [tabletResourcePolicy, reportMode, showZoomHint, pdf, loadedId, id, loading, suspended])

  const saveViewerWithNotice = useCallback((next: ViewerSnapshot) => saveViewer(next).then(() => {
    setSuspendError((current) => current === viewerSaveErrorMessage ? '' : current)
  }).catch((error: unknown) => {
    console.warn('[PDF] Viewer state could not be saved.', error)
    setSuspendError(viewerSaveErrorMessage)
    throw error
  }), [])

  const requestPdfSuspend = useCallback(() => {
    if (viewerLifecycleRef.current === 'suspending') {
      resumeAfterSuspendRef.current = false
      return
    }
    if (viewerLifecycleRef.current === 'resuming') viewerLifecycleRef.current = 'active'
    if (viewerLifecycleRef.current !== 'active') return
    if (!pdfSessionRef.current) {
      suspendAfterOpenRef.current = true
      return
    }
    suspendAfterOpenRef.current = false
    viewerLifecycleRef.current = 'suspending'
    thumbnailScrollRef.current = thumbnailRailRef.current?.scrollLeft ?? thumbnailScrollRef.current
    window.clearTimeout(thumbnailScrollTimerRef.current)
    thumbnailScrollTimerRef.current = undefined
    setThumbnailRailScrolling(false)
    cancelThumbnailRenders()
    setLoading(true)
    setSuspended(true)
  }, [])

  // 페이지를 덧붙인 뒤 현재 작업을 저장하고 문서를 다시 연다. 활성 영역은 첫 새 페이지로 옮긴다.
  const reopenAfterPagesAdded = useCallback((firstNewPage: number) => {
    const current = snapshotRef.current
    if (current) {
      const pane = current.activePane
      const next = { ...current, [pane]: { ...current[pane], page: firstNewPage } }
      snapshotRef.current = next
      setSnapshot(next)
    }
    resumeAfterSuspendRef.current = true
    requestPdfSuspend()
  }, [requestPdfSuspend])

  // 마지막으로 덧붙인 페이지를 지운다. 먼저 현재 작업을 저장하고, 지운 뒤 문서를 다시 연다.
  const removeLastAddedPageAction = useCallback(async () => {
    const current = snapshotRef.current
    const last = pdf?.numPages ?? 0
    if (!current || last < 2) throw new Error('삭제할 페이지가 없습니다.')
    const fallback = Math.max(1, last - 1)
    const next = {
      ...current,
      primary: { ...current.primary, page: Math.min(current.primary.page, fallback) },
      secondary: { ...current.secondary, page: Math.min(current.secondary.page, fallback) },
    }
    snapshotRef.current = next
    setSnapshot(next)
    await pageWorkPersistence.flushAll()
    await saveViewer(next)
    await removeLastAddedPage(id)
    resumeAfterSuspendRef.current = true
    requestPdfSuspend()
  }, [id, pdf, pageWorkPersistence, requestPdfSuspend])

  const requestPdfResume = useCallback(() => {
    if (viewerLifecycleRef.current === 'suspending') {
      resumeAfterSuspendRef.current = true
      return
    }
    if (viewerLifecycleRef.current !== 'suspended') return
    resumeAfterSuspendRef.current = false
    viewerLifecycleRef.current = 'resuming'
    setLoadError(null)
    void Promise.all([
      pageWorkPersistence.flushAll(),
      snapshotRef.current ? saveViewer(snapshotRef.current) : Promise.resolve(),
    ]).then(() => setSuspendError('')).catch(() => {
      setSuspendError(viewerSaveErrorMessage)
    })
    setLoading(true)
    setSuspended(false)
    setPdfOpenCycle((current) => current + 1)
  }, [pageWorkPersistence])

  useEffect(() => {
    const rail = thumbnailRailRef.current
    return () => {
      const reorderGesture = thumbnailReorderGestureRef.current
      if (reorderGesture) {
        window.clearTimeout(reorderGesture.timer)
        if (reorderGesture.frameId !== undefined) window.cancelAnimationFrame(reorderGesture.frameId)
        reorderGesture.sourceElement.classList.remove('thumbnail-reordering-source')
        reorderGesture.preview?.remove()
        thumbnailReorderGestureRef.current = null
        thumbnailReorderFeedbackRef.current = null
        setThumbnailReorderFeedbackUi({ documentId: id, target: null })
        try {
          if (reorderGesture.button.hasPointerCapture(reorderGesture.pointerId)) reorderGesture.button.releasePointerCapture(reorderGesture.pointerId)
        } catch { /* The browser may already have released the pointer. */ }
      }
      const gesture = thumbnailTouchGestureRef.current
      if (!gesture) return
      window.clearTimeout(gesture.timer)
      if (gesture.frameId !== undefined) window.cancelAnimationFrame(gesture.frameId)
      gesture.draggedPages.forEach((pageNumber) => rail?.querySelector<HTMLElement>('.page-thumbnail[data-page-number="' + pageNumber + '"]')?.classList.remove('dragging-source'))
      gesture.dragPreview?.remove()
      thumbnailTouchGestureRef.current = null
      try {
        if (gesture.button.hasPointerCapture(gesture.pointerId)) gesture.button.releasePointerCapture(gesture.pointerId)
      } catch { /* The browser may already have released the pointer. */ }
    }
  }, [id, loadedId, thumbnailCollapsed])

  const cancelThumbnailReorder = useCallback(() => {
    const gesture = thumbnailReorderGestureRef.current
    if (!gesture) return
    window.clearTimeout(gesture.timer)
    if (gesture.frameId !== undefined) window.cancelAnimationFrame(gesture.frameId)
    gesture.sourceElement.classList.remove('thumbnail-reordering-source')
    gesture.preview?.remove()
    thumbnailReorderGestureRef.current = null
    thumbnailReorderFeedbackRef.current = null
    setThumbnailReorderFeedbackUi({ documentId: id, target: null })
    suppressThumbnailClickRef.current = true
    window.setTimeout(() => { suppressThumbnailClickRef.current = false }, 0)
    try {
      if (gesture.button.hasPointerCapture(gesture.pointerId)) gesture.button.releasePointerCapture(gesture.pointerId)
    } catch { /* The browser may already have released the pointer. */ }
  }, [id])

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !thumbnailReorderGestureRef.current) return
      event.preventDefault()
      event.stopPropagation()
      cancelThumbnailReorder()
    }
    window.addEventListener('keydown', handleEscape, true)
    return () => window.removeEventListener('keydown', handleEscape, true)
  }, [cancelThumbnailReorder])

  function setThumbnailSelection(next: ThumbnailSelection | null | ((current: ThumbnailSelection | null) => ThumbnailSelection | null)) {
    setThumbnailUi((current) => {
      const sameDocument = current.documentId === id
      const selection = typeof next === 'function' ? next(sameDocument ? current.selection : null) : next
      if (sameDocument && current.selection?.anchor === selection?.anchor && current.selection?.lastPage === selection?.lastPage &&
        current.selection?.pages.length === selection?.pages.length && current.selection?.pages.every((page, index) => page === selection?.pages[index])) return current
      return { documentId: id, selection }
    })
  }

  function updateThumbnailDropTarget(nextTarget: string | null) {
    if (thumbnailDropTargetRef.current === nextTarget) return
    thumbnailDropTargetRef.current = nextTarget
    setThumbnailDropTargetUi({ documentId: id, target: nextTarget })
  }

  const flushPendingPageWorks = useCallback(() => pageWorkPersistence.flushAll().then(() => {
    setSuspendError((current) => current === pageWorkSaveErrorMessage ? '' : current)
  }).catch((error: unknown) => {
    console.warn('[PDF] Page work could not be saved.', error)
    setSuspendError(pageWorkSaveErrorMessage)
  }), [pageWorkPersistence])

  const pushSnapshot = useCallback((next: ViewerSnapshot, immediate = false) => {
    const previous = snapshotRef.current
    if (previous && (previous.primary.page !== next.primary.page || previous.secondary.page !== next.secondary.page)) {
      void flushPendingPageWorks()
    }
    snapshotRef.current = next
    setSnapshot(next)
    if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current)
    if (immediate) {
      void saveViewerWithNotice(next).catch(() => {})
      return
    }
    saveTimer.current = window.setTimeout(() => void saveViewerWithNotice(next).catch(() => {}), 350)
  }, [flushPendingPageWorks, saveViewerWithNotice])

  const updateHistory = useCallback((page: number, history: PageHistory) => {
    historyRef.current.delete(page)
    historyRef.current.set(page, history)
    const totalBytes = () => [...historyRef.current.values()].reduce((sum, value) => sum + value.byteCosts.reduce((pageSum, bytes) => pageSum + bytes, 0), 0)
    while (totalBytes() > MAX_PAGE_HISTORY_BYTES && historyRef.current.size) {
      const oldest = historyRef.current.entries().next().value as [number, PageHistory] | undefined
      if (!oldest) break
      const [oldestPage, oldestHistory] = oldest
      const actions = oldestHistory.actions.slice(1)
      const byteCosts = oldestHistory.byteCosts.slice(1)
      if (!actions.length) historyRef.current.delete(oldestPage)
      else historyRef.current.set(oldestPage, { actions, byteCosts, cursor: Math.max(0, oldestHistory.cursor - 1) })
    }
    setHistories(Object.fromEntries(historyRef.current))
  }, [])

  const requestVisibleRecognition = useCallback(() => {
    const record = recognitionRecordRef.current
    const viewerPdf = pdfSessionRef.current?.pdf
    const current = snapshotRef.current
    if (reportMode || !record || record.id !== id || !viewerPdf || !current || viewerLifecycleRef.current !== 'active' || document.visibilityState !== 'visible') return
    const activePage = current[current.activePane].page
    const otherPane = current.activePane === 'primary' ? 'secondary' : 'primary'
    const visiblePages = orderVisibleRecognitionPages(activePage, current.split ? [current[otherPane].page] : [])
    setRecognitionRescanPages((pending) => Object.keys(pending).some((page) => !visiblePages.includes(Number(page)))
      ? Object.fromEntries(Object.entries(pending).filter(([page]) => visiblePages.includes(Number(page))))
      : pending)
    for (const pageNumber of visiblePages) {
      const recognition = recognitionStateRef.current.get(pageNumber)
      if (recognition?.version === PDF_RECOGNITION_VERSION && recognition.pdfLinksDone && recognition.qrLinksDone) continue
      requestPdfPageRecognition(record, pageNumber, viewerPdf, pageNumber === activePage)
    }
  }, [id, reportMode])

  const scheduleVisibleRecognition = useCallback(() => {
    if (recognitionRequestTimerRef.current !== undefined) window.clearTimeout(recognitionRequestTimerRef.current)
    const current = snapshotRef.current
    recognitionRequestViewKeyRef.current = [id, reportMode, current?.primary.page, current?.primary.zoom, current?.secondary.page, current?.secondary.zoom, current?.activePane, current?.split].join(':')
    recognitionRequestTimerRef.current = window.setTimeout(() => {
      recognitionRequestTimerRef.current = undefined
      requestVisibleRecognition()
    }, 300)
  }, [id, reportMode, requestVisibleRecognition])

  const onPageRendered = useCallback((pageNumber: number) => {
    const scanKey = id + ':' + pageNumber
    if (reportMode || viewerLifecycleRef.current !== 'active') return
    scheduleVisibleRecognition()
    if (recognitionStateRef.current.get(pageNumber)?.version === PDF_RECOGNITION_VERSION && recognitionStateRef.current.get(pageNumber)?.pdfLinksDone && recognitionStateRef.current.get(pageNumber)?.qrLinksDone || recognitionCacheLoadedRef.current.has(pageNumber) || recognitionLoadPendingRef.current.has(scanKey)) return
    recognitionLoadPendingRef.current.add(scanKey)
    const task = (async () => {
      const storedRecognition = await getPageRecognition(id, pageNumber).catch(() => undefined)
      recognitionCacheLoadedRef.current.add(pageNumber)
      if (viewerLifecycleRef.current !== 'active' || recognitionRecordRef.current?.id !== id) return
      if (recognitionStateRef.current.get(pageNumber)?.version === PDF_RECOGNITION_VERSION && recognitionStateRef.current.get(pageNumber)?.pdfLinksDone && recognitionStateRef.current.get(pageNumber)?.qrLinksDone) return
      const cached = storedRecognition?.version === 1 || storedRecognition?.version === PDF_RECOGNITION_VERSION ? storedRecognition : undefined
      if (cached && (!recognitionStateRef.current.has(pageNumber) || (recognitionStateRef.current.get(pageNumber)?.version ?? 0) <= cached.version)) {
        recognitionStateRef.current.set(pageNumber, { version: cached.version, pdfLinksDone: cached.pdfLinksDone, qrLinksDone: cached.qrLinksDone })
      }

      if (!pdfLinkPagesRef.current.has(pageNumber) && cached?.pdfLinksDone) {
        rememberRecentPage(pdfLinkPagesRef.current, pageNumber, true)
        setPdfLinksByPage((current) => withRecentPdfLinks(current, pageNumber, cached.pdfLinks))
      }

      if (!qrLinksRef.current.has(pageNumber) && cached?.qrLinksDone) {
        rememberRecentPage(qrLinksRef.current, pageNumber, cached.qrLinks)
        setQrLinksByPage((current) => withRecentPdfLinks(current, pageNumber, cached.qrLinks))
      }
    })().finally(() => {
      recognitionLoadPendingRef.current.delete(scanKey)
    })
    linkTasksRef.current.add(task)
    void task.finally(() => linkTasksRef.current.delete(task)).catch(() => {})
  }, [id, reportMode, scheduleVisibleRecognition])

  useEffect(() => subscribePdfRecognition((documentId, pageNumber, result) => {
    if (documentId !== id || viewerLifecycleRef.current !== 'active') return
    if (result.kind === 'error') {
      // 메모리 부족 같은 일시적 실패는 알림 없이 잠시 뒤 두 번까지 다시 검사한다.
      const retry = recognitionAutoRetryRef.current
      const attempts = retry.attempts.get(pageNumber) ?? 0
      const record = recognitionRecordRef.current
      if (attempts < RECOGNITION_AUTO_RETRY_DELAYS_MS.length && record?.id === id) {
        retry.attempts.set(pageNumber, attempts + 1)
        const timer = window.setTimeout(() => {
          retry.timers.delete(timer)
          const viewerPdf = pdfSessionRef.current?.pdf
          const current = snapshotRef.current
          if (!viewerPdf || !current || viewerLifecycleRef.current !== 'active' || recognitionRecordRef.current?.id !== id) return
          requestPdfPageRecognition(record, pageNumber, viewerPdf, current[current.activePane].page === pageNumber)
        }, RECOGNITION_AUTO_RETRY_DELAYS_MS[attempts])
        retry.timers.add(timer)
        return
      }
      setRecognitionRescanPages((current) => {
        if (!current[pageNumber]) return current
        const next = { ...current }
        delete next[pageNumber]
        return next
      })
      setRecognitionErrorPages((current) => ({ ...current, [pageNumber]: true }))
      return
    }
    if (result.result.pdfLinksDone && result.result.qrLinksDone) recognitionAutoRetryRef.current.attempts.delete(pageNumber)
    recognitionStateRef.current.set(pageNumber, { version: result.result.version, pdfLinksDone: result.result.pdfLinksDone, qrLinksDone: result.result.qrLinksDone })
    if (result.result.pdfLinksDone) {
      rememberRecentPage(pdfLinkPagesRef.current, pageNumber, true)
      setPdfLinksByPage((current) => withRecentPdfLinks(current, pageNumber, result.result.pdfLinks))
    }
    if (result.result.qrLinksDone) {
      rememberRecentPage(qrLinksRef.current, pageNumber, result.result.qrLinks)
      setQrLinksByPage((current) => withRecentPdfLinks(current, pageNumber, result.result.qrLinks))
    }
    if (result.result.pdfLinksDone && result.result.qrLinksDone) {
      setRecognitionRescanPages((current) => {
        if (!current[pageNumber]) return current
        const next = { ...current }
        delete next[pageNumber]
        return next
      })
      setRecognitionErrorPages((current) => {
        if (!current[pageNumber]) return current
        const next = { ...current }
        delete next[pageNumber]
        return next
      })
    }
  }), [id])

  useEffect(() => {
    const retry = recognitionAutoRetryRef.current
    return () => {
      retry.timers.forEach((timer) => window.clearTimeout(timer))
      retry.timers.clear()
      retry.attempts.clear()
    }
  }, [id])

  useEffect(() => {
    const clearPendingWhenHidden = () => { if (document.visibilityState === 'hidden') setRecognitionRescanPages({}) }
    document.addEventListener('visibilitychange', clearPendingWhenHidden)
    return () => document.removeEventListener('visibilitychange', clearPendingWhenHidden)
  }, [])

  useEffect(() => {
    const linkTasks = linkTasksRef.current
    const pdfCleanupTasks = pdfCleanupTasksRef.current
    if (viewerLifecycleRef.current === 'suspending' || viewerLifecycleRef.current === 'suspended') return
    const firstOpen = initializedDocumentRef.current !== id
    if (firstOpen) {
      workDocumentIdRef.current = id
      pageWorkLoadRef.current.clear()
      pageWorkOrderRef.current = []
      pageWorkCacheTrimRef.current = null
      cancelPageWorksFrame(pageWorksFrameRef)
    }
    let disposed = false
    let session: ViewerPdfSession | undefined
    let recognitionPdf: PDFDocumentProxy | null = null
    void (async () => {
      const record = await getDocument(id)
      if (!record) throw new Error('이 PDF를 찾을 수 없습니다. 도안 목록에서 다시 열어 주세요.')
      const [savedTimerMode, savedTimerChoice] = await Promise.all([getPreference('counterTimerLinkMode'), getPreference('counterTimerAskOnceChoice')])
      const nextTimerMode = isCounterTimerLinkMode(savedTimerMode) ? savedTimerMode : 'ask-once'
      const nextTimerChoice: CounterTimerChoice = savedTimerChoice === 'start' || savedTimerChoice === 'skip' ? savedTimerChoice : null
      counterTimerModeRef.current = nextTimerMode
      counterTimerChoiceRef.current = nextTimerChoice
      setCounterTimerMode(nextTimerMode)
      setDocumentKind(record.kind === 'photos' ? 'photos' : 'pdf')
      setAddedPageCount(record.kind === 'photos' ? 0 : Math.max(0, record.pageCount - documentPdfPageCount(record)))
      const storedSnapshot = await getViewer(id, record.pageCount)
      let restored = initializedDocumentRef.current === id && snapshotRef.current ? snapshotRef.current : storedSnapshot
      const restoredBases = normalizeCounterSnapshots(restored.counters).filter((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
      if (!restoredBases.length) {
        const main = createCounter('simple', t('메인 카운터'))
        restored = { ...restored, counters: [...normalizeCounterSnapshots(restored.counters), main], counterMainId: main.id }
        try { await saveViewer(restored) } catch (error) {
          console.warn('[PDF] Default main counter could not be saved.', error)
          setSuspendError(viewerSaveErrorMessage)
        }
      } else if (!restoredBases.some((counter) => counter.id === restored.counterMainId)) {
        restored = { ...restored, counterMainId: restoredBases[0].id }
        try { await saveViewer(restored) } catch (error) {
          console.warn('[PDF] Main counter selection could not be saved.', error)
          setSuspendError(viewerSaveErrorMessage)
        }
      }
      const primaryZoom = nearestZoomLevel(restored.primary.zoom)
      const secondaryZoom = nearestZoomLevel(restored.secondary.zoom)
      if (primaryZoom !== restored.primary.zoom || secondaryZoom !== restored.secondary.zoom) {
        restored = { ...restored, primary: { ...restored.primary, zoom: primaryZoom }, secondary: { ...restored.secondary, zoom: secondaryZoom } }
        try { await saveViewer(restored) } catch (error) {
          console.warn('[PDF] Viewer zoom could not be normalized.', error)
          setSuspendError(viewerSaveErrorMessage)
        }
      }
      restored.primary.page = clamp(restored.primary.page, 1, record.pageCount)
      restored.secondary.page = clamp(restored.secondary.page, 1, record.pageCount)
      const opened = await openDocumentPages(record)
      if (disposed || viewerLifecycleRef.current === 'suspending' || viewerLifecycleRef.current === 'suspended') {
        await opened.dispose()
        return
      }
      recognitionPdf = opened.document
      recognitionRecordRef.current = { id, pageCount: record.pageCount, pdf: record.pdf, kind: record.kind, ...(record.pdfPageCount !== undefined ? { pdfPageCount: record.pdfPageCount } : {}) }
      pdfLinkPagesRef.current.clear()
      recognitionLoadPendingRef.current.clear()
      recognitionCacheLoadedRef.current.clear()
      recognitionStateRef.current.clear()
      qrLinksRef.current.clear()
      setRecognitionErrorPages({})
      setRecognitionRescanPages({})
      session = { pdf: opened.document, dispose: opened.dispose, released: false }
      pdfSessionRef.current = session
      if (firstOpen) {
        workRef.current = {}
        pageWorkLoadRef.current.clear()
        pageWorkOrderRef.current = []
        pageWorkCacheTrimRef.current = null
        historyRef.current.clear()
        setPageWorks({})
        setHistories({})
      }
      setPdfLinksByPage({})
      setQrLinksByPage({})
      setDocumentName(record.fileName)
      setDocumentKind(record.kind === 'photos' ? 'photos' : 'pdf')
      setAddedPageCount(record.kind === 'photos' ? 0 : Math.max(0, record.pageCount - documentPdfPageCount(record)))
      setDocumentWorkTimeMs(record.totalWorkTimeMs ?? 0)
      setTodayWorkDate(record.todayWorkDate ?? '')
      setTodayWorkTimeMs(record.todayWorkTimeMs ?? 0)
      setDocumentWorkTimeDays(normalizeWorkTimeDays(record.workTimeDays, record.todayWorkDate, record.todayWorkTimeMs))
      setSnapshot(restored)
      snapshotRef.current = restored
      setPdf(opened.document)
      setLoadedId(id)
      initializedDocumentRef.current = id
      setLoadError(null)
      await markOpened(id)
      const storedPages = await getPages(id)
      setPages(completePageList(id, opened.document.numPages, storedPages))
      setLoading(false)
      if (document.visibilityState === 'hidden' && (suspendAfterOpenRef.current || tabletResourcePolicy)) {
        suspendAfterOpenRef.current = false
        requestPdfSuspend()
      } else {
        if (viewerLifecycleRef.current === 'resuming') viewerLifecycleRef.current = 'active'
        suspendAfterOpenRef.current = false
      }
    })().catch((error: unknown) => {
      if (!disposed) {
        viewerLifecycleRef.current = 'suspended'
        setLoadError({ id, message: error instanceof Error ? translateMessage(error.message) : translateMessage(pdfErrorMessage(error)) })
        setLoading(false)
      }
    })
    return () => {
      disposed = true
      if (recognitionRequestTimerRef.current !== undefined) window.clearTimeout(recognitionRequestTimerRef.current)
      recognitionRequestTimerRef.current = undefined
      cancelPdfRecognitionPages(id)
      const recognitionRelease = recognitionPdf ? releasePdfRecognitionViewer(id, recognitionPdf) : Promise.resolve()
      if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current)
      const current = snapshotRef.current
      if (current) void saveViewer(current)
      void pageWorkPersistence.flushAll().catch(() => {})
      cancelPageWorksFrame(pageWorksFrameRef)
      if (session && !session.released) void (async () => {
        await Promise.allSettled([
          recognitionRelease,
          ...linkTasks,
          ...pdfCleanupTasks,
          pdfPageRenderQueue.whenIdle(),
          waitForThumbnailQueueIdle(),
        ])
        await releaseViewerPdfSession(session)
      })()
      if (pdfSessionRef.current === session) pdfSessionRef.current = null
    }
  }, [id, pdfOpenCycle, pageWorkPersistence, tabletResourcePolicy, requestPdfSuspend])

  useEffect(() => {
    const record = recognitionRecordRef.current
    if (loadedId !== id || !pdf || !record) return
    if (reportMode) pausePdfRecognitionForReport(record)
    else resumePdfRecognitionFromReport(record)
  }, [id, loadedId, pdf, reportMode])

  useEffect(() => {
    if (!suspended || viewerLifecycleRef.current !== 'suspending') return
    let cancelled = false
    void (async () => {
      setSuspendError('')
      let saveFailed = false
      if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current)
      saveTimer.current = undefined
      const current = snapshotRef.current
      if (current) {
        try {
          await saveViewer(current)
        } catch {
          saveFailed = true
        }
      }
      try {
        await pageWorkPersistence.flushAll()
      } catch {
        saveFailed = true
      }

      const session = pdfSessionRef.current
      await Promise.allSettled([
        ...(session ? [releasePdfRecognitionViewer(id, session.pdf)] : []),
        ...linkTasksRef.current,
        ...pdfCleanupTasksRef.current,
      ])
      await Promise.allSettled([pdfPageRenderQueue.whenIdle(), waitForThumbnailQueueIdle()])

      if (session) await releaseViewerPdfSession(session)
      if (pdfSessionRef.current === session) pdfSessionRef.current = null
      if (cancelled) return

      setPdf(null)
      viewerLifecycleRef.current = 'suspended'
      setPdfOpenCycle((cycle) => cycle + 1)
      if (saveFailed) setSuspendError('일부 작업을 저장하지 못했습니다. 인터넷 연결을 확인하고 복귀 후 다시 저장해 주세요.')
      if (resumeAfterSuspendRef.current || document.visibilityState === 'visible') requestPdfResume()
    })().catch(() => {
      if (!cancelled) {
        viewerLifecycleRef.current = 'suspended'
        setPdf(null)
        setPdfOpenCycle((cycle) => cycle + 1)
        setSuspendError('PDF 메모리를 해제하지 못했습니다. 다시 열어 주세요.')
        if (resumeAfterSuspendRef.current || document.visibilityState === 'visible') requestPdfResume()
      }
    })
    return () => { cancelled = true }
  }, [suspended, pageWorkPersistence, requestPdfResume, id])

  useEffect(() => {
    const handleVisibilityChange = () => {
      setRecognitionVisible(document.visibilityState === 'visible')
      if (document.visibilityState === 'hidden') {
        if (recognitionRequestTimerRef.current !== undefined) window.clearTimeout(recognitionRequestTimerRef.current)
        recognitionRequestTimerRef.current = undefined
        if (tabletResourcePolicy && !pagePickerOpenRef.current) requestPdfSuspend()
        else {
          void pageWorkPersistence.flushAll().catch(() => {})
          if (snapshotRef.current) void saveViewerWithNotice(snapshotRef.current).catch(() => {})
        }
      } else if (tabletResourcePolicy) requestPdfResume()
    }
    const handlePageHide = () => {
      if (tabletResourcePolicy && !pagePickerOpenRef.current) requestPdfSuspend()
      else {
        void pageWorkPersistence.flushAll().catch(() => {})
        if (snapshotRef.current) void saveViewerWithNotice(snapshotRef.current).catch(() => {})
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('pagehide', handlePageHide)
    }
  }, [pageWorkPersistence, tabletResourcePolicy, requestPdfResume, requestPdfSuspend, saveViewerWithNotice])

  useEffect(() => {
    if (!timerHasUnsaved) return
    const viewerHref = window.location.href
    const viewerState = window.history.state as { idx?: number; [key: string]: unknown } | null
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const interceptBackNavigation = (event: PopStateEvent) => {
      event.stopImmediatePropagation()
      const previousState = event.state as { idx?: number } | null
      const previousIndex = previousState?.idx
      const nextIndex = typeof previousIndex === 'number' && Number.isSafeInteger(previousIndex) ? previousIndex + 1 : (viewerState?.idx ?? 0)
      window.history.pushState({ ...viewerState, idx: nextIndex }, '', viewerHref)
      setExitPromptTarget('home')
      setExitPromptOpen(true)
    }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    window.addEventListener('popstate', interceptBackNavigation, true)
    return () => {
      window.removeEventListener('beforeunload', warnBeforeLeaving)
      window.removeEventListener('popstate', interceptBackNavigation, true)
    }
  }, [timerHasUnsaved])

  useEffect(() => {
    if (!pdf || suspended || thumbnailCollapsed || focusView) return
    const frame = requestAnimationFrame(() => {
      if (thumbnailRailRef.current) thumbnailRailRef.current.scrollLeft = thumbnailScrollRef.current
    })
    return () => cancelAnimationFrame(frame)
  }, [pdf, suspended, thumbnailCollapsed, focusView])

  useEffect(() => () => {
    window.clearTimeout(thumbnailScrollTimerRef.current)
    setThumbnailRenderingPaused(false)
  }, [])

  useEffect(() => {
    const element = areaRef.current
    if (!element) return
    const measure = () => setAreaSize({ width: element.clientWidth, height: element.clientHeight })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize', measure)
    requestAnimationFrame(measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [pdf, loading])

  const orientation = areaSize.width >= areaSize.height ? 'wide' : 'tall'
  const ratio = snapshot ? (orientation === 'wide' ? snapshot.wideRatio : snapshot.tallRatio) : 0.5
  const activePage = snapshot ? snapshot[snapshot.activePane].page : 1
  const pageState = pages.find((page) => page.pageNumber === activePage)
  const isBookmarked = Boolean(pageState?.bookmarked)
  const visiblePageNumbers = pdf ? Array.from({ length: pdf.numPages }, (_, index) => index + 1) : []
  const activeVisiblePageIndex = visiblePageNumbers.indexOf(activePage)
  const selectedThumbnailPages = thumbnailSelection?.pages ?? []
  const selectedThumbnailSet = new Set(selectedThumbnailPages)
  const thumbnailGroups = snapshot?.thumbnailGroups ?? EMPTY_THUMBNAIL_GROUPS
  const progressSettings = snapshot?.progressSettings ?? defaultProgressSettings
  const annotationSettings = snapshot?.annotationSettings ?? defaultAnnotationSettings
  const activeAnnotationStyle = tool === 'pen' || tool === 'line' || tool === 'highlight' || tool === 'text' ? annotationSettings[tool] : null
  const activeHistory = histories[activePage] ?? { actions: [], cursor: 0, byteCosts: [] }
  const activeWork = pageWorks[activePage] ?? blankWork(id, activePage)
  const activeHasPrimaryGuide = activeWork.horizontalGuides?.some((guide) => guide.role === 'primary') ?? false
  const activeZoom = snapshot ? snapshot[snapshot.activePane].zoom : 1
  const activeRotation = snapshot ? snapshot[snapshot.activePane].rotations?.[activePage] ?? activeWork.rotation ?? 0 : 0
  const activeColorworkGrid = colorworkEnabled ? activeWork.colorworkGrid ?? null : null
  const canUndo = activeHistory.cursor > 0
  const canRedo = activeHistory.cursor < activeHistory.actions.length
  const primaryPage = snapshot?.primary.page
  const secondaryPage = snapshot?.secondary.page
  const isSplit = snapshot?.split
  const activePaneId = snapshot?.activePane
  const focusViewBlocked = timerSaving || viewerExitSaving || counterActionSaving || thumbnailGroupSaving || thumbnailGroupSavingRef.current || Boolean(thumbnailGroupSavePromiseRef.current) || renameDialog || thumbnailGroupDialog || colorworkDialog || counterTimerPromptOpen || counterTimerPromptSaving || exitPromptOpen || counterRowEditing || workTimePanelBlocking || thumbnailGroupPopover?.mode === 'rename' || thumbnailGroupPopover?.mode === 'order' || thumbnailGroupPopover?.mode === 'rail-order'
  const activePageWorkLoad = pageWorkLoadEntries[activePage]
  const activePageWorkReady = Boolean(pageWorks[activePage]) && !activePageWorkLoad
  const tutorialReady = Boolean(pdf && snapshot && loadedId === id && !loading && !suspended && activePageWorkReady)
  const tutorialBlocked = reportMode || !tutorialReady || Boolean(loadError?.id === id || suspendError || viewerExitSaving || viewerExitError || (timerErrorUi.documentId === id && timerErrorUi.hasError) || counterActionSaving || counterSettingsSaving || thumbnailGroupSaving || thumbnailGroupSavingRef.current || thumbnailGroupSavePromiseRef.current || renameDialog || renameError || thumbnailGroupDialog || thumbnailGroupError || colorworkDialog || counterTimerPromptOpen || counterTimerPromptSaving || exitPromptOpen || counterRowEditing || workTimePanelBlocking || thumbnailGroupPopover)
  const tutorialAutoBlocked = tutorialBlocked || counterPanelVisible || workTimeRecordOpen || headerMoreOpen || footerMoreOpen || zoomMenuOpen || miniBarSettingsOpen

  const startViewerTutorial = useCallback(() => {
    if (tutorialBlocked || viewerTutorialStateRef.current?.mode === 'steps') return
    viewerTutorialPreferenceCheckedRef.current = true
    const shell = viewerShellRef.current
    const scrollElements = shell ? [shell, ...shell.querySelectorAll<HTMLElement>('*')] : []
    viewerTutorialRestoreRef.current = {
      focusView,
      thumbnailCollapsed,
      counterPanelVisible,
      workTimeRecordOpen,
      miniBarOpen,
      miniBarSettingsOpen,
      headerMoreOpen,
      footerMoreOpen,
      zoomMenuOpen,
      thumbnailScrollLeft: thumbnailRailRef.current?.scrollLeft ?? thumbnailScrollRef.current,
      scrollPositions: scrollElements.filter((element) => element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth).map((element) => ({ element, top: element.scrollTop, left: element.scrollLeft })),
    }
    setFocusViewUi({ documentId: id, enabled: false })
    setThumbnailCollapsed(false)
    setSavedCounterSession({ documentId: id, visible: false })
    onWorkTimeRecordOpenChange(false)
    setMiniBarState({ documentId: id, open: false })
    setMiniBarSettingsOpen(false)
    setHeaderMoreOpen(false)
    setFooterMoreOpen(false)
    setZoomMenuOpen(false)
    const nextTutorial = { mode: 'steps' as const, step: 0 }
    viewerTutorialStateRef.current = nextTutorial
    setViewerTutorial(nextTutorial)
  }, [id, tutorialBlocked, focusView, thumbnailCollapsed, counterPanelVisible, workTimeRecordOpen, miniBarOpen, miniBarSettingsOpen, headerMoreOpen, footerMoreOpen, zoomMenuOpen, onWorkTimeRecordOpenChange, setMiniBarSettingsOpen])

  const closeViewerTutorial = useCallback((status: 'dismissed' | 'completed', restore = true) => {
    if (!viewerTutorialStateRef.current) return
    viewerTutorialStateRef.current = null
    viewerTutorialPreferenceCheckedRef.current = true
    setViewerTutorial(null)
    void savePreference('viewer.tutorial.v1', status).catch(() => {})
    const saved = restore ? viewerTutorialRestoreRef.current : null
    viewerTutorialRestoreRef.current = null
    if (!saved) return
    setFocusViewUi({ documentId: id, enabled: saved.focusView })
    setThumbnailCollapsed(saved.thumbnailCollapsed)
    setSavedCounterSession({ documentId: id, visible: saved.counterPanelVisible })
    onWorkTimeRecordOpenChange(saved.workTimeRecordOpen)
    setMiniBarState({ documentId: id, open: saved.miniBarOpen })
    setMiniBarSettingsOpen(saved.miniBarSettingsOpen)
    setHeaderMoreOpen(saved.headerMoreOpen)
    setFooterMoreOpen(saved.footerMoreOpen)
    setZoomMenuOpen(saved.zoomMenuOpen)
    thumbnailScrollRef.current = saved.thumbnailScrollLeft
    window.requestAnimationFrame(() => {
      saved.scrollPositions.forEach(({ element, top, left }) => {
        if (!element.isConnected) return
        element.scrollTop = top
        element.scrollLeft = left
      })
      if (thumbnailRailRef.current) thumbnailRailRef.current.scrollLeft = saved.thumbnailScrollLeft
      const focusTarget = saved.focusView ? focusRestoreButtonRef.current : viewerTutorialHelpRef.current
      focusTarget?.focus()
    })
  }, [id, onWorkTimeRecordOpenChange, setMiniBarSettingsOpen])

  const skipViewerTutorial = useCallback(() => closeViewerTutorial('dismissed'), [closeViewerTutorial])
  const finishViewerTutorial = useCallback(() => closeViewerTutorial('completed'), [closeViewerTutorial])
  const moveViewerTutorial = useCallback((offset: -1 | 1) => {
    const current = viewerTutorialStateRef.current
    if (current?.mode !== 'steps') return
    const nextStep = Math.min(viewerTutorialSteps.length - 1, Math.max(0, current.step + offset))
    const nextTutorial = { mode: 'steps' as const, step: nextStep }
    const narrow = window.matchMedia('(max-width: 600px)').matches
    viewerTutorialStateRef.current = nextTutorial
    setViewerTutorial(nextTutorial)
    setHeaderMoreOpen(false)
    setFooterMoreOpen(narrow && nextStep === 7)
    setMiniBarState({ documentId: id, open: nextStep >= 2 && nextStep <= 4 })
  }, [id])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)')
    const updateTutorialMenus = () => {
      const current = viewerTutorialStateRef.current
      if (current?.mode !== 'steps') return
      setFooterMoreOpen(media.matches && current.step === 7)
    }
    media.addEventListener('change', updateTutorialMenus)
    return () => media.removeEventListener('change', updateTutorialMenus)
  }, [])

  useEffect(() => {
    if (!tutorialReady || tutorialAutoBlocked || viewerTutorial || viewerTutorialPreferenceCheckedRef.current || viewerTutorialPreferencePendingRef.current) return
    let active = true
    viewerTutorialPreferencePendingRef.current = true
    const showWelcome = () => {
      if (!active) return
      viewerTutorialPreferencePendingRef.current = false
      viewerTutorialPreferenceCheckedRef.current = true
      setViewerTutorial({ mode: 'welcome', step: 0 })
    }
    void getPreference('viewer.tutorial.v1').then((saved) => {
      if (!active) return
      viewerTutorialPreferencePendingRef.current = false
      viewerTutorialPreferenceCheckedRef.current = true
      if (saved !== 'dismissed' && saved !== 'completed') setViewerTutorial({ mode: 'welcome', step: 0 })
    }).catch(showWelcome)
    return () => {
      active = false
      viewerTutorialPreferencePendingRef.current = false
    }
  }, [tutorialReady, tutorialAutoBlocked, viewerTutorial])

  useEffect(() => {
    if (!viewerTutorial) return
    if (tutorialBlocked) closeViewerTutorial('dismissed')
  }, [viewerTutorial, tutorialBlocked, closeViewerTutorial])

  const tutorialDocumentIdRef = useRef(id)
  useEffect(() => {
    if (tutorialDocumentIdRef.current === id) return
    tutorialDocumentIdRef.current = id
    if (viewerTutorialStateRef.current) closeViewerTutorial('dismissed', false)
  }, [id, closeViewerTutorial])

  useEffect(() => () => {
    if (viewerTutorialStateRef.current) void savePreference('viewer.tutorial.v1', 'dismissed').catch(() => {})
  }, [])
  useEffect(() => {
    const currentViewKey = [id, reportMode, snapshot?.primary.page, snapshot?.primary.zoom, snapshot?.secondary.page, snapshot?.secondary.zoom, snapshot?.activePane, snapshot?.split].join(':')
    if (recognitionRequestTimerRef.current !== undefined && recognitionRequestViewKeyRef.current !== currentViewKey) {
      window.clearTimeout(recognitionRequestTimerRef.current)
      recognitionRequestTimerRef.current = undefined
    }
    const current = snapshotRef.current
    const activePage = current?.[current.activePane].page
    const otherPane = current?.activePane === 'primary' ? 'secondary' : 'primary'
    const visiblePages = !reportMode && current && activePage !== undefined
      ? orderVisibleRecognitionPages(activePage, current.split ? [current[otherPane].page] : [])
      : []
    cancelPdfRecognitionExceptPages(id, visiblePages)
  }, [id, loadedId, reportMode, primaryPage, secondaryPage, isSplit, activePaneId, snapshot?.primary.page, snapshot?.primary.zoom, snapshot?.secondary.page, snapshot?.secondary.zoom, snapshot?.activePane, snapshot?.split])

  useEffect(() => {
    if (!recognitionVisible || !pdf || loadedId !== id || reportMode) return
    scheduleVisibleRecognition()
  }, [recognitionVisible, pdf, loadedId, id, reportMode, scheduleVisibleRecognition])

  const retryPageRecognition = useCallback((pageNumber: number) => {
    const record = recognitionRecordRef.current
    const viewerPdf = pdfSessionRef.current?.pdf
    const current = snapshotRef.current
    if (!record || record.id !== id || !viewerPdf || !current) return
    setRecognitionErrorPages((errors) => {
      const next = { ...errors }
      delete next[pageNumber]
      return next
    })
    setRecognitionRescanPages((pending) => ({ ...pending, [pageNumber]: true }))
    const accepted = requestPdfPageRecognition(record, pageNumber, viewerPdf, current[current.activePane].page === pageNumber, true)
    if (!accepted) setRecognitionRescanPages((pending) => { const next = { ...pending }; delete next[pageNumber]; return next })
  }, [id])
  useEffect(() => {
    if (!miniBarOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (focusView) return
      if (event.target instanceof Element && event.target.closest('.counter-modal-backdrop')) return
      event.preventDefault()
      event.stopPropagation()
      closeMiniBarOnPdfActionRef.current = false
      setMiniBarState((current) => current.documentId === id ? { ...current, open: false } : current)
      setMiniBarSettingsOpen(false)
      miniBarAccordionButtonRef.current?.focus()
    }
    document.addEventListener('keydown', closeOnEscape, true)
    return () => document.removeEventListener('keydown', closeOnEscape, true)
  }, [focusView, miniBarOpen, id, setMiniBarSettingsOpen])
  const miniBarDrag = useViewerMiniBarDrag(textStylePortalTarget, miniBarOpen, () => {
    closeMiniBarOnPdfActionRef.current = false
    if (miniBarOpen) setMiniBarState({ documentId: id, open: false })
    if (miniBarSettingsOpen) setMiniBarSettingsOpen(false)
  })
  const toggleEraserRef = useRef(() => {})
  useEffect(() => { toggleEraserRef.current = toggleEraser })
  useEffect(() => {
    if (reportMode) return
    const onKeyDown = (event: KeyboardEvent) => {
      // event.code keeps the shortcut working while a Korean or Japanese input method is active.
      if (event.code !== 'KeyE' || event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      if (isTypingTarget(event.target) || document.querySelector('[aria-modal="true"], .modal-backdrop')) return
      event.preventDefault()
      toggleEraserRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [reportMode])
  useDismissiblePopover(miniBarSettingsOpen, miniBarSettingsPanelRef, miniBarSettingsTriggerRef, () => setMiniBarSettingsOpen(false))
  useDismissiblePopover(headerMoreOpen, headerMorePanelRef, headerMoreTriggerRef, () => setHeaderMoreOpen(false))
  useDismissiblePopover(footerMoreOpen, footerMorePanelRef, footerMoreTriggerRef, () => setFooterMoreOpen(false))
  useDismissiblePopover(zoomMenuOpen, zoomMenuPanelRef, zoomMenuTriggerRef, () => setZoomMenuOpen(false))

  useEffect(() => {
    if (!focusView) return
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setFocusViewUi({ documentId: id, enabled: false })
      window.requestAnimationFrame(() => desktopFocusTriggerRef.current?.focus())
    }
    window.addEventListener('keydown', exitOnEscape)
    return () => window.removeEventListener('keydown', exitOnEscape)
  }, [focusView, id])

  useEffect(() => {
    const root = document.documentElement
    const previousHeight = root.style.getPropertyValue('--viewer-viewport-height')
    const hadLock = root.classList.contains('viewer-viewport-locked')
    const updateViewport = () => {
      const height = window.visualViewport?.height ?? window.innerHeight
      root.style.setProperty('--viewer-viewport-height', Math.max(1, height) + 'px')
    }
    root.classList.add('viewer-viewport-locked')
    updateViewport()
    window.addEventListener('resize', updateViewport)
    window.addEventListener('orientationchange', updateViewport)
    window.visualViewport?.addEventListener('resize', updateViewport)
    window.visualViewport?.addEventListener('scroll', updateViewport)
    return () => {
      window.removeEventListener('resize', updateViewport)
      window.removeEventListener('orientationchange', updateViewport)
      window.visualViewport?.removeEventListener('resize', updateViewport)
      window.visualViewport?.removeEventListener('scroll', updateViewport)
      if (!hadLock) root.classList.remove('viewer-viewport-locked')
      if (previousHeight) root.style.setProperty('--viewer-viewport-height', previousHeight)
      else root.style.removeProperty('--viewer-viewport-height')
    }
  }, [])

  useEffect(() => {
    if (!thumbnailGroupPopover || thumbnailGroupPopover.documentId !== id) return
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element) || thumbnailGroupPopoverRef.current?.contains(target)) return
      const trigger = target.closest<HTMLElement>('[data-thumbnail-group-settings]')
      if (trigger?.dataset.thumbnailGroupSettings === thumbnailGroupPopover.groupId) return
      setThumbnailGroupPopover(null)
    }
    const dismissEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setThumbnailGroupPopover(null)
      document.querySelector<HTMLButtonElement>('[data-thumbnail-group-settings="' + CSS.escape(thumbnailGroupPopover.groupId) + '"]')?.focus()
    }
    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('keydown', dismissEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      document.removeEventListener('keydown', dismissEscape)
    }
  }, [id, thumbnailGroupPopover])

  useEffect(() => {
    draggedThumbnailPageRef.current = null
    thumbnailDropTargetRef.current = null
  }, [id])

  useEffect(() => {
    if (!pdf || suspended) return
    let cancelled = false
    const timer = window.setTimeout(() => void (async () => {
      await Promise.allSettled([pdfPageRenderQueue.whenIdle(), waitForThumbnailQueueIdle(), ...linkTasksRef.current])
      if (cancelled || document.visibilityState !== 'visible' || viewerLifecycleRef.current !== 'active' || pdfSessionRef.current?.released || linkTasksRef.current.size) return
      const cleanup = Promise.resolve().then(() => pdf.cleanup(true)).then(() => {}).catch(() => {})
      pdfCleanupTasksRef.current.add(cleanup)
      try {
        await cleanup
      } finally {
        pdfCleanupTasksRef.current.delete(cleanup)
      }
    })(), tabletResourcePolicy && thumbnailCollapsed ? 200 : 1200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [pdf, suspended, primaryPage, secondaryPage, isSplit, tabletResourcePolicy, thumbnailCollapsed])

  const trimPageWorkCache = useCallback(() => {
    if (pageWorkCacheTrimRef.current) return pageWorkCacheTrimRef.current
    let pending: Promise<void>
    pending = (async () => {
      while (pageWorkOrderRef.current.length > MAX_CACHED_PAGE_WORKS && workDocumentIdRef.current === id) {
        const current = snapshotRef.current
        const needed = new Set(current
          ? current.split ? [current.primary.page, current.secondary.page] : [current[current.activePane].page]
          : [])
        const victim = pageWorkOrderRef.current.find((page) => !needed.has(page))
        if (victim === undefined) return
        await pageWorkPersistence.flushAll()
        if (workDocumentIdRef.current !== id) return
        const latest = snapshotRef.current
        const stillNeeded = latest
          ? latest.split ? [latest.primary.page, latest.secondary.page].includes(victim) : latest[latest.activePane].page === victim
          : false
        if (stillNeeded) {
          pageWorkOrderRef.current = [...pageWorkOrderRef.current.filter((page) => page !== victim), victim]
          continue
        }
        const nextWorks = { ...workRef.current }
        delete nextWorks[victim]
        workRef.current = nextWorks
        historyRef.current.delete(victim)
        pageWorkOrderRef.current = pageWorkOrderRef.current.filter((page) => page !== victim)
        setPageWorks((currentWorks) => {
          const next = { ...currentWorks }
          delete next[victim]
          return next
        })
        setHistories((currentHistories) => {
          const next = { ...currentHistories }
          delete next[victim]
          return next
        })
      }
    })().finally(() => {
      if (pageWorkCacheTrimRef.current === pending) pageWorkCacheTrimRef.current = null
    })
    pageWorkCacheTrimRef.current = pending
    return pending
  }, [id, pageWorkPersistence])

  const touchPageWork = useCallback((page: number) => {
    pageWorkOrderRef.current = [...pageWorkOrderRef.current.filter((item) => item !== page), page]
    void trimPageWorkCache().catch((error: unknown) => {
      console.warn('[PDF] Cached page work could not be trimmed.', error)
    })
  }, [trimPageWorkCache])

  const ensurePageWork = useCallback(async (page: number) => {
    const existing = workRef.current[page]
    if (existing) {
      touchPageWork(page)
      return existing
    }
    const pending = pageWorkLoadRef.current.get(page)
    if (pending) return pending.promise

    const requestId = ++pageWorkLoadRequestIdRef.current
    updatePageWorkLoadUi(page, requestId, { requestId, status: 'loading' })
    let request: PageWorkLoadRequest
    const loadingWork = loadPageWorkWithTimeout(() => getPageWork(id, page)).then((savedWork) => {
      if (workDocumentIdRef.current !== id || pageWorkLoadRef.current.get(page) !== request) return null
      const current = workRef.current[page]
      if (current) {
        touchPageWork(page)
        updatePageWorkLoadUi(page, requestId, null)
        return current
      }
      const loaded = ensurePrimaryProgressGuide(prepareProgressGuidesForDirectInteraction(savedWork))
      workRef.current = { ...workRef.current, [page]: loaded }
      touchPageWork(page)
      setPageWorks(workRef.current)
      updatePageWorkLoadUi(page, requestId, null)
      if (loaded !== savedWork) {
        void pageWorkPersistence.schedule(loaded, true).catch((error: unknown) => {
          console.warn('[PDF] Legacy progress guides could not be migrated.', error)
          setSuspendError(pageWorkSaveErrorMessage)
        })
      }
      return loaded
    }).catch((error: unknown) => {
      if (workDocumentIdRef.current === id && pageWorkLoadRef.current.get(page) === request) {
        const message = error instanceof PageWorkLoadTimeoutError
          ? t('페이지 작업 데이터를 불러오는 데 20초 이상 걸렸습니다. 다시 시도해 주세요.')
          : t('페이지 작업 데이터를 불러오지 못했습니다. 다시 시도해 주세요.')
        updatePageWorkLoadUi(page, requestId, { requestId, status: 'error', message })
      }
      return null
    }).finally(() => {
      if (pageWorkLoadRef.current.get(page) === request) pageWorkLoadRef.current.delete(page)
    })
    request = { requestId, promise: loadingWork }
    pageWorkLoadRef.current.set(page, request)
    return loadingWork
  }, [id, pageWorkPersistence, touchPageWork, updatePageWorkLoadUi])

  useEffect(() => {
    if (activePaneId === undefined || !id || loadedId !== id || primaryPage === undefined || secondaryPage === undefined) return
    const needed = getRequiredPageWorkPages({ split: Boolean(isSplit), activePage, primaryPage, secondaryPage })
    void Promise.all(needed.map((page) => ensurePageWork(page)))
  }, [id, loadedId, activePaneId, activePage, primaryPage, secondaryPage, isSplit, ensurePageWork])

  function mutateSnapshot(change: (current: ViewerSnapshot) => ViewerSnapshot, immediate = false) {
    const current = snapshotRef.current
    if (!current) return
    const next = change(current)
    pushSnapshot(next, immediate)
  }

  async function saveDocumentName(event: ReactFormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const renamed = await renameDocument(id, renameDraft)
      setDocumentName(renamed.fileName)
      setRenameDialog(false)
    } catch (error) {
      setRenameError(error instanceof Error ? translateMessage(error.message) : t('PDF 이름을 변경하지 못했습니다.'))
    }
  }

  function changePane(paneId: PaneId, change: (pane: PaneSnapshot) => PaneSnapshot, immediate = false) {
    mutateSnapshot((current) => ({ ...current, [paneId]: change(current[paneId]) }), immediate)
  }

  function commitCounterTransaction(nextCounters: CounterSnapshot[], label: string, actualRow = 0, restoreGuides?: CounterHistoryEntry['guides'], historyMode: 'push' | 'pop' | 'keep' = 'push', autoPanY?: number, baseCounterId?: string, snapshotChanges?: Partial<ViewerSnapshot>, guideAction?: CounterGuideAction, counterOnly = false) {
    const retryAction = () => commitCounterTransaction(nextCounters, label, actualRow, restoreGuides, historyMode, autoPanY, baseCounterId, snapshotChanges, guideAction, counterOnly)
    const operation = counterActionQueueRef.current.then(async () => {
      const current = snapshotRef.current
      if (!current) return true
      if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current)
      saveTimer.current = undefined
      const linkedPatternGuide = relinkPatternGuide(snapshotChanges?.patternGuide ?? current.patternGuide, nextCounters, snapshotChanges?.counterMainId ?? current.counterMainId)
      const provisional = { ...current, ...snapshotChanges, counters: nextCounters, ...(linkedPatternGuide ? { patternGuide: linkedPatternGuide } : {}), ...(autoPanY === undefined ? {} : { [current.activePane]: { ...current[current.activePane], centerY: autoPanY } }) }
      snapshotRef.current = provisional
      setSnapshot(provisional)
      try {
        if (!counterOnly) await pageWorkPersistence.flushAll()
        const works = counterOnly ? [] : await getPageWorks(id)
        const counterById = new Map(nextCounters.map((counter) => [counter.id, counter]))
        const previousCounterById = new Map(normalizeCounterSnapshots(current.counters).map((counter) => [counter.id, counter]))
        const restoreByPage = new Map((restoreGuides ?? []).map((item) => [item.pageNumber, item]))
        const beforeGuides: CounterHistoryEntry['guides'] = []
        const updatedWorks: PageWorkRecord[] = []
        for (const work of works) {
          const horizontalGuides = work.horizontalGuides ?? []
          const verticalGuides = work.verticalGuides ?? []
          const restore = restoreByPage.get(work.pageNumber)
          let nextHorizontal = horizontalGuides
          let nextVertical = verticalGuides
          if (restore) {
            const savedById = new Map([...restore.horizontalGuides, ...restore.verticalGuides].map((guide) => [guide.id, guide]))
            nextHorizontal = horizontalGuides.map((guide) => savedById.has(guide.id) ? { ...guide, ...savedById.get(guide.id) } : guide)
            nextVertical = verticalGuides.map((guide) => savedById.has(guide.id) ? { ...guide, ...savedById.get(guide.id) } : guide)
          } else {
          const updateGuides = (guides: ProgressGuide[], pageNumber: number) => guides.map((guide) => {
              if (guide.linkedCounterId && !counterById.has(guide.linkedCounterId)) {
                return {
                  ...guide,
                  linkedCounterId: undefined,
                  name: undefined,
                  color: undefined,
                  chartRegion: undefined,
                  focus: guide.focus ? { ...guide.focus, scope: 'page' as const } : undefined,
                }
              }
              const counter = guide.linkedCounterId ? counterById.get(guide.linkedCounterId) : undefined
              if (!counter || !guideAction || guideAction.pageNumber !== pageNumber || guideAction.guideId !== guide.id || guide.role !== 'primary') return guide
              const previousCounter = previousCounterById.get(counter.id)
              const rowOf = (item: CounterSnapshot | undefined) => item ? item.kind === 'simple' ? item.value : item.currentRow ?? 1 : 1
              const updated = guideAction.kind === 'advance'
                ? progressGuideForCounter(guide, counter, rowOf(previousCounter))
                : reanchorProgressGuideForCounter(guide, rowOf(previousCounter), rowOf(counter))
              const changed = updated.position !== guide.position || updated.name !== guide.name || updated.color !== guide.color ||
                updated.markerProgress !== guide.markerProgress || updated.rowSpacingStartRow !== guide.rowSpacingStartRow ||
                updated.counterRowOffset !== guide.counterRowOffset || JSON.stringify(updated.rotationPositions) !== JSON.stringify(guide.rotationPositions)
              return changed ? updated : guide
            })
            nextHorizontal = updateGuides(horizontalGuides, work.pageNumber)
            nextVertical = updateGuides(verticalGuides, work.pageNumber)
          }
          const changed = nextHorizontal.some((guide, index) => guide !== horizontalGuides[index]) || nextVertical.some((guide, index) => guide !== verticalGuides[index])
          if (!changed) continue
          beforeGuides.push({ pageNumber: work.pageNumber, horizontalGuides: horizontalGuides.map((guide) => ({ ...guide })), verticalGuides: verticalGuides.map((guide) => ({ ...guide })) })
          updatedWorks.push({ ...work, horizontalGuides: nextHorizontal, verticalGuides: nextVertical })
        }
        let counterHistory = current.counterHistory ?? []
        if (historyMode === 'push') {
          const historyEntryId = crypto.randomUUID()
          const entry: CounterHistoryEntry = { id: historyEntryId, label, counters: normalizeCounterSnapshots(current.counters), guides: beforeGuides, actualRow, ...(baseCounterId ? { baseCounterId } : {}), ...(counterOnly ? { counterOnly: true } : {}), ...(snapshotChanges?.patternGuide && current.patternGuide ? { patternPart: patternPartState(current.patternGuide) } : {}), savedAt: Date.now() }
          counterHistory = [...counterHistory, entry].slice(-MAX_COUNTER_HISTORY)
        } else if (historyMode === 'pop') {
          counterHistory = counterHistory.slice(0, -1)
        }
        const autoPanGuideStillLinked = current.counterGuideAutoPanId
          ? works.some((work) => [...(work.horizontalGuides ?? []), ...(work.verticalGuides ?? [])].some((guide) => guide.id === current.counterGuideAutoPanId && Boolean(guide.linkedCounterId && counterById.has(guide.linkedCounterId))))
          : false
        const nextSnapshot = { ...provisional, counterHistory, ...(!counterOnly && current.counterGuideAutoPanId && !autoPanGuideStillLinked ? { counterGuideAutoPanId: null } : {}) }
        snapshotRef.current = nextSnapshot
        setSnapshot(nextSnapshot)
        await saveViewerAndPageWorks(nextSnapshot, updatedWorks)
        if (updatedWorks.length) {
          const nextWorkRef = { ...workRef.current }
          updatedWorks.forEach((work) => { if (Object.hasOwn(nextWorkRef, work.pageNumber)) nextWorkRef[work.pageNumber] = work })
          workRef.current = nextWorkRef
          setPageWorks((currentWorks) => {
            const next = { ...currentWorks }
            updatedWorks.forEach((work) => { if (Object.hasOwn(next, work.pageNumber)) next[work.pageNumber] = work })
            return next
          })
        }
        setSuspendError((error) => error.startsWith('카운터') ? '' : error)
        if (counterActionRetryRef.current === retryAction) counterActionRetryRef.current = null
        return true
      } catch (error) {
        console.warn('[PDF] Counter state could not be saved.', error)
        snapshotRef.current = current
        setSnapshot(current)
        setSuspendError('카운터와 진행선을 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.')
        return false
      }
    })
    counterActionRetryRef.current = retryAction
    counterActionQueueRef.current = operation.then(() => undefined, () => undefined)
    return operation
  }

  function handleCounterTimerInteraction() {
    const clock = timerClockRef.current
    if (clock?.isRunning()) return
    const action = resolveCounterTimerAction(counterTimerModeRef.current, counterTimerChoiceRef.current)
    if (action === 'start') {
      clock?.startIfNotStartedToday()
      return
    }
    if (action === 'prompt' && !counterTimerPromptLockRef.current) {
      counterTimerPromptLockRef.current = true
      setCounterTimerPromptError('')
      setCounterTimerPromptOpen(true)
    }
  }

  async function changeCounterTimerLinkMode(mode: CounterTimerLinkMode) {
    if (mode === 'ask-once') await savePreference('counterTimerAskOnceChoice', '')
    await savePreference('counterTimerLinkMode', mode)
    counterTimerModeRef.current = mode
    if (mode === 'ask-once') counterTimerChoiceRef.current = null
    setCounterTimerMode(mode)
  }

  async function chooseCounterTimerPrompt(choice: Exclude<CounterTimerChoice, null>) {
    if (counterTimerPromptSaving) return
    setCounterTimerPromptSaving(true)
    setCounterTimerPromptError('')
    try {
      await savePreference('counterTimerAskOnceChoice', choice)
      counterTimerChoiceRef.current = choice
      counterTimerPromptLockRef.current = false
      setCounterTimerPromptOpen(false)
      if (choice === 'start') timerClockRef.current?.startIfNotStartedToday()
    } catch {
      setCounterTimerPromptError(t('타이머 연동 설정을 저장하지 못했습니다. 다시 시도해 주세요.'))
    } finally {
      setCounterTimerPromptSaving(false)
    }
  }

  function updateCounterPanel(nextCounters: CounterSnapshot[], label: string): Promise<boolean> | boolean {
    const current = snapshotRef.current
    if (!current) return false
    if (label.startsWith('panel:')) {
      pushSnapshot({ ...current, counterPanelCollapsed: label.slice(6) === 'true' }, true)
      return true
    }
    return commitCounterTransaction(nextCounters, label, 0, undefined, 'push', undefined, undefined, undefined, counterGuideCorrection(current, nextCounters))
  }

  function requestCounterPanelAction(action: 'add' | 'edit', counterId?: string) {
    setCounterPanelRequest((current) => ({ id: current.id + 1, action, ...(counterId ? { counterId } : {}) }))
    updateCounterSnapshot({ counterPanelCollapsed: false })
    setSavedCounterSession({ documentId: id, visible: true })
  }

  function revealFooterCounter(counterId: string) {
    requestAnimationFrame(() => {
      const list = document.querySelector<HTMLElement>('.viewer-footer-work-aux-list')
      const item = list?.querySelector<HTMLElement>('[data-counter-id="' + CSS.escape(counterId) + '"]')
      if (!list || !item) return
      const listRect = list.getBoundingClientRect()
      const itemRect = item.getBoundingClientRect()
      if (itemRect.left < listRect.left) list.scrollLeft -= listRect.left - itemRect.left
      else if (itemRect.right > listRect.right) list.scrollLeft += itemRect.right - listRect.right
    })
  }

  function counterGuideCorrection(current: ViewerSnapshot, nextCounters: CounterSnapshot[]): CounterGuideAction | undefined {
    const rowOf = (counter: CounterSnapshot) => counter.kind === 'simple' ? counter.value : counter.currentRow ?? 1
    const previous = new Map(normalizeCounterSnapshots(current.counters).map((counter) => [counter.id, counter]))
    const changedIds = new Set(nextCounters.flatMap((counter) => {
      const before = previous.get(counter.id)
      return before && rowOf(before) !== rowOf(counter) ? [counter.id] : []
    }))
    if (!changedIds.size) return undefined
    const pageNumber = current[current.activePane].page
    const guide = (workRef.current[pageNumber]?.horizontalGuides ?? []).find((item) => item.role === 'primary' && item.linkedCounterId && changedIds.has(item.linkedCounterId))
    return guide ? { kind: 'correct', pageNumber, guideId: guide.id } : undefined
  }

  function toggleProgressLines() {
    const current = snapshotRef.current
    if (!current) return
    const pageNumber = current[current.activePane].page
    const before = workRef.current[pageNumber]
    if (!before) return
    const settings = current.progressSettings ?? defaultProgressSettings
    const primary = before.horizontalGuides?.find((guide) => guide.role === 'primary')
    if (primary) {
      mutateSnapshot((snapshot) => ({ ...snapshot, progressSettings: { ...settings, horizontal: { ...settings.horizontal, visible: !settings.horizontal.visible } } }), true)
      return
    }

    const visibleRect = (() => {
      const overlay = document.querySelector<SVGSVGElement>('.pdf-pane.is-active .progress-line-overlay > svg')
      const scrollArea = overlay?.closest('.pdf-scroll-area')
      if (!overlay || !scrollArea) return null
      const pageRect = overlay.getBoundingClientRect()
      const scrollRect = scrollArea.getBoundingClientRect()
      const left = Math.max(pageRect.left, scrollRect.left)
      const right = Math.min(pageRect.right, scrollRect.right)
      const top = Math.max(pageRect.top, scrollRect.top)
      const bottom = Math.min(pageRect.bottom, scrollRect.bottom)
      if (right <= left || bottom <= top) return null
      return { x: ((left + right) / 2 - pageRect.left) / Math.max(1, pageRect.width), y: ((top + bottom) / 2 - pageRect.top) / Math.max(1, pageRect.height) }
    })()
    const next = ensurePrimaryProgressGuide(prepareProgressGuidesForDirectInteraction({
      ...before,
      horizontalPosition: clamp(visibleRect?.y ?? before.horizontalPosition ?? 0.5, 0, 1),
    }))
    setPageWork(next, true, true, before)
    if (!settings.horizontal.visible) mutateSnapshot((snapshot) => ({ ...snapshot, progressSettings: { ...settings, horizontal: { ...settings.horizontal, visible: true } } }), true)
  }

  function saveCounterSettings(nextCounters: CounterSnapshot[], changes: Partial<ViewerSnapshot>, label: string): Promise<boolean> {
    const current = snapshotRef.current
    if (!current) return Promise.resolve(false)
    // 소리·진동처럼 카운터가 그대로인 설정은 실행 취소 기록을 건드리지 않는다.
    const countersChanged = JSON.stringify(normalizeCounterSnapshots(current.counters)) !== JSON.stringify(normalizeCounterSnapshots(nextCounters))
    return commitCounterTransaction(nextCounters, label, 0, undefined, countersChanged ? 'push' : 'keep', undefined, current.counterMainId, changes, counterGuideCorrection(current, nextCounters))
  }

  function updateCounterSnapshot(changes: Partial<ViewerSnapshot>) {
    const current = snapshotRef.current
    if (!current) return
    pushSnapshot({ ...current, ...changes }, true)
  }

  function changeCounterSettingsSaving(saving: boolean) {
    counterSettingsSavingRef.current = saving
    setCounterSettingsSaving(saving)
  }

  /** 설정이나 단 번호를 입력하다가 바로 +/−를 누르면 저장이 끝난 값에서 이어 간다. */
  function afterCounterSave(action: () => void) {
    if (counterSettingsSavingRef.current || counterActionLockRef.current) void counterActionQueueRef.current.then(() => afterCounterSave(action))
    else action()
  }

  function stepMainCounterBack(counterId: string) {
    const current = snapshotRef.current
    const currentCounters = normalizeCounterSnapshots(current?.counters)
    const base = currentCounters.find((counter) => counter.id === counterId)
    if (!current || !base) return
    // 목표 단까지 끝낸 뒤의 −는 그 단을 아직 뜨는 중인 상태로 되돌린다.
    const row = base.goalCompleted ? base.value : base.value - 1
    if (row < 1) return
    if (findCounterRewindCheckpoint(current.counterHistory ?? [], currentCounters, counterId, row)) rewindCounter(counterId, row)
    else setCounterValue(counterId, row, { moveGuide: true })
  }

  function acquireCounterActionLock() {
    if (counterActionLockRef.current) return false
    counterActionLockRef.current = true
    setCounterActionSaving(true)
    return true
  }

  function releaseCounterActionLock() {
    counterActionLockRef.current = false
    setCounterActionSaving(false)
  }

  function beginCounterRowEdit() {
    if (!mainCounter) return
    setCounterRowDraft(String(mainCounter.value))
    setCounterRowEditing(true)
  }

  function finishCounterRowEdit() {
    const current = snapshotRef.current
    const currentCounters = normalizeCounterSnapshots(current?.counters)
    const activeBase = currentCounters.filter((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
      .find((counter) => counter.id === current?.counterMainId) ?? currentCounters.find((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
    setCounterRowEditing(false)
    if (!activeBase) return
    const value = Number(counterRowDraft)
    if (!Number.isSafeInteger(value) || value < 1 || value > MAX_COUNTER_ROW) {
      setCounterRowDraft(String(activeBase.value))
      setSuspendError(t('1에서 9999 사이의 정수를 입력하세요.'))
      return
    }
    setCounterRowDraft(String(value))
    setCounterValue(activeBase.id, value)
  }

  function advanceCounterGroup(counterId: string) {
    const current = snapshotRef.current
    if (!current) return
    const currentCounters = normalizeCounterSnapshots(current.counters)
    const base = currentCounters.find((counter) => counter.id === counterId)
    if (!base || base.kind !== 'simple' || base.unit !== 'row' || base.linkedToId || base.goalCompleted || base.value >= MAX_COUNTER_ROW && base.goalRow !== base.value) return
    if (!acquireCounterActionLock()) return
    handleCounterTimerInteraction()
    const alertToAcknowledge = counterAlertState(currentCounters, counterId, current.counterPreviewEnabled === true).key
    const completingGoal = Boolean(base.goalRow && base.value === base.goalRow)
    const advanced = advanceLinkedCounters(currentCounters, counterId, base.value)
    const nextCounters = completingGoal
      ? advanced.map((counter) => counter.id === base.id ? { ...counter, value: base.value, goalCompleted: true } : counter)
      : advanced
    const activePage = current[current.activePane].page
    const activeWork = workRef.current[activePage]
    const activeRotation = current[current.activePane].rotations?.[activePage] ?? activeWork?.rotation ?? 0
    const linkedGuide = [...(activeWork?.horizontalGuides ?? []), ...(activeWork?.verticalGuides ?? [])].find((guide) => guide.id === current.counterGuideAutoPanId && guide.linkedCounterId)
    const linkedCounter = linkedGuide ? nextCounters.find((counter) => counter.id === linkedGuide.linkedCounterId) : undefined
    const linkedRow = linkedCounter?.kind === 'simple' ? linkedCounter.value : linkedCounter?.currentRow ?? 1
    const autoPanY = linkedGuide && linkedCounter && (!linkedGuide.chartRegion?.rowRanges?.length || isChartAutoFollowRotationCompatible(linkedGuide, activeRotation))
      ? guidePositionForRotation(linkedGuide, linkedRow, activeRotation)
      : undefined
    const primaryGuide = (activeWork?.horizontalGuides ?? []).find((guide) => guide.role === 'primary' && guide.linkedCounterId === base.id)
    const label = base.name + ' · ' + base.value + (completingGoal ? '단 목표 완료' : '단 완료')
    void commitCounterTransaction(nextCounters, label, base.value, undefined, 'push', autoPanY, base.id, { counterAlertAcknowledged: alertToAcknowledge }, primaryGuide ? { kind: 'advance', pageNumber: activePage, guideId: primaryGuide.id } : undefined).finally(releaseCounterActionLock)
  }

  function setCounterValue(counterId: string, value: number, options: { snapshotChanges?: Partial<ViewerSnapshot>; label?: string; moveGuide?: boolean } = {}) {
    const current = snapshotRef.current
    if (!current) return
    const currentCounters = normalizeCounterSnapshots(current.counters)
    const selected = currentCounters.find((counter) => counter.id === counterId)
    const bounded = Math.max(0, Math.min(MAX_COUNTER_ROW, Math.trunc(value)))
    const mainBase = currentCounters.filter((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
      .find((counter) => counter.id === current.counterMainId) ?? currentCounters.find((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
    const isMainRow = Boolean(selected && selected.id === mainBase?.id)
    const next = selected?.kind === 'simple' && selected.unit === 'row' && !selected.linkedToId && isMainRow
      ? setCounterGroupRow(currentCounters, counterId, Math.max(1, bounded))
      : selected?.kind === 'simple' && selected.unit === 'row' && !selected.linkedToId
        ? setCounterGroupRow(currentCounters, counterId, Math.max(1, bounded))
      : currentCounters.map((counter) => counter.id !== counterId ? counter : counter.kind === 'simple'
        ? { ...counter, value: Math.max(1, bounded) }
        : counter.kind === 'pattern' ? { ...counter, currentRow: Math.max(1, bounded) }
        : { ...counter, value: bounded, completedCount: bounded })
    const editedRow = next.find((counter) => counter.id === counterId)
    const beforeRow = selected?.kind === 'simple' ? selected.value : selected?.currentRow
    const nextRow = editedRow?.kind === 'simple' ? editedRow.value : editedRow?.currentRow
    if (beforeRow === nextRow && !options.snapshotChanges && !selected?.goalCompleted) return
    const edited = next.find((counter) => counter.id === counterId)
    // −는 +와 똑같이 진행선을 한 단 옮긴다. 단 번호를 직접 고칠 때는 선을 그대로 둔다.
    const correction = counterGuideCorrection(current, next)
    const guideAction = correction && options.moveGuide ? { ...correction, kind: 'advance' as const } : correction
    if (!acquireCounterActionLock()) return
    handleCounterTimerInteraction()
    void commitCounterTransaction(next, options.label ?? (edited?.name ?? '카운터') + ' 숫자 보정', edited?.kind === 'simple' ? edited.value : edited?.currentRow ?? 0, undefined, 'push', undefined, isMainRow ? counterId : undefined, { counterAlertAcknowledged: '', ...options.snapshotChanges }, beforeRow === nextRow ? undefined : guideAction).finally(releaseCounterActionLock)
  }

  function switchPatternGuidePart(partId: string) {
    const current = snapshotRef.current
    const guide = current?.patternGuide
    if (!current || !guide) return
    const linked = normalizeCounterSnapshots(current.counters).find((counter) => counter.id === guide.counterId)
    const switched = switchPatternPart(guide, partId, patternCounterRow(linked))
    if (!switched || !linked) return
    const title = switched.guide.parts.find((part) => part.id === partId)?.title ?? ''
    setCounterValue(linked.id, switched.row, { snapshotChanges: { patternGuide: switched.guide }, label: t('파트 전환: {title}', { title }) })
  }

  function movePatternGuideRow(row: number) {
    const guide = snapshotRef.current?.patternGuide
    if (guide) setCounterValue(guide.counterId, row)
  }

  async function savePatternGuide(next: PatternGuide | null) {
    const current = snapshotRef.current
    if (!current || counterActionLockRef.current) return false
    if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current)
    saveTimer.current = undefined
    const updated: ViewerSnapshot = { ...current }
    if (next) updated.patternGuide = next
    else delete updated.patternGuide
    snapshotRef.current = updated
    setSnapshot(updated)
    try {
      await saveViewerWithNotice(updated)
      return true
    } catch {
      if (snapshotRef.current === updated) {
        snapshotRef.current = current
        setSnapshot(current)
      }
      return false
    }
  }

  function openPatternGuideSheet(trigger?: HTMLElement | null) {
    patternSheetReturnFocusRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    setPatternSheetOpen(true)
  }

  function closePatternGuideSheet() {
    setPatternSheetOpen(false)
    const target = patternSheetReturnFocusRef.current
    patternSheetReturnFocusRef.current = null
    window.requestAnimationFrame(() => { if (target?.isConnected) target.focus() })
  }

  function undoCounterAction() {
    const current = snapshotRef.current
    const history = current?.counterHistory ?? []
    const latest = history.at(-1)
    if (!current || !latest || !acquireCounterActionLock()) return
    if (!latest.counterOnly) handleCounterTimerInteraction()
    const patternChanges = latest.patternPart && current.patternGuide ? { patternGuide: restorePatternPartState(current.patternGuide, latest.patternPart) } : undefined
    // 메인 카운터를 삭제하거나 바꾼 설정을 취소하면 메인 선택도 함께 되돌린다.
    const mainChange = (latest.label === '카운터 삭제' || latest.label === '카운터 설정 변경') && latest.baseCounterId && latest.counters.some((counter) => counter.id === latest.baseCounterId) ? { counterMainId: latest.baseCounterId } : undefined
    void commitCounterTransaction(latest.counters, latest.label + ' 되돌리기', latest.actualRow, latest.counterOnly ? undefined : latest.guides, 'pop', undefined, undefined, { counterAlertAcknowledged: '', ...patternChanges, ...mainChange }, undefined, latest.counterOnly === true).finally(releaseCounterActionLock)
  }

  function stepRepeatCounterAction(counterId: string, direction: -1 | 1) {
    const current = snapshotRef.current
    if (!current) return
    const currentCounters = normalizeCounterSnapshots(current.counters)
    const selected = currentCounters.find((counter) => counter.id === counterId && counter.kind === 'repeat')
    if (!selected || selected.kind !== 'repeat') return
    const result = stepRepeatCounter(currentCounters, counterId, direction)
    if (result.blocked) {
      const blockedLabel = repeatCounterBlockLabel(result.blocked)
      if (blockedLabel) setSuspendError(blockedLabel)
      else if (result.blocked === 'complete') setSuspendError(t('목표 반복 완료'))
      return
    }
    if (!acquireCounterActionLock()) return
    const label = selected.name + ' · ' + t(direction > 0 ? '반복 단 완료' : '반복 단 되돌리기')
    void commitCounterTransaction(result.counters, label, 0, undefined, 'push', undefined, undefined, undefined, undefined, true).finally(releaseCounterActionLock)
  }

  function stepAuxiliaryCounterAction(counterId: string, direction: -1 | 1) {
    const current = snapshotRef.current
    if (!current || !acquireCounterActionLock()) return
    const result = stepAuxiliaryCounter(normalizeCounterSnapshots(current.counters), counterId, direction)
    if (result.blocked) {
      releaseCounterActionLock()
      return
    }
    const selected = normalizeCounterSnapshots(current.counters).find((counter) => counter.id === counterId)
    handleCounterTimerInteraction()
    const label = (selected?.name ?? t('카운터')) + ' · ' + t(direction > 0 ? '보조 카운터 늘리기' : '보조 카운터 줄이기')
    void commitCounterTransaction(result.counters, label, 0, undefined, 'push', undefined, undefined, undefined, undefined, true).finally(releaseCounterActionLock)
  }

  function rewindCounter(baseId: string, targetRow: number) {
    const current = snapshotRef.current
    const counters = normalizeCounterSnapshots(current?.counters)
    const base = counters.find((counter) => counter.id === baseId)
    if (!current || !base || base.kind !== 'simple' || targetRow < 1 || targetRow > base.value) return
    const checkpoint = findCounterRewindCheckpoint(current.counterHistory ?? [], counters, baseId, targetRow)
    if (!checkpoint) return
    const next = normalizeCounterSnapshots(setCounterGroupRow(counters, baseId, targetRow))
    const groupIds = new Set(checkpoint.counters.filter((counter) => counter.id === baseId || counter.linkedToId === baseId || counter.repeatLinkedToId === baseId).map((counter) => counter.id))
    const restoreGuides = checkpoint.guides.map((item) => ({
      ...item,
      horizontalGuides: item.horizontalGuides.filter((guide) => guide.linkedCounterId && groupIds.has(guide.linkedCounterId)),
      verticalGuides: item.verticalGuides.filter((guide) => guide.linkedCounterId && groupIds.has(guide.linkedCounterId)),
    })).filter((item) => item.horizontalGuides.length || item.verticalGuides.length)
    if (!acquireCounterActionLock()) return
    handleCounterTimerInteraction()
    const operation = commitCounterTransaction(next, '단 되돌아가기', targetRow, restoreGuides, 'push', undefined, baseId, { counterAlertAcknowledged: '' })
    void operation.finally(releaseCounterActionLock)
  }

  function rotatePage(paneId: PaneId, pageNumber: number) {
    const legacyRotation = workRef.current[pageNumber]?.rotation ?? 0
    changePane(paneId, (current) => {
      const currentRotation = current.rotations?.[pageNumber] ?? legacyRotation
      const rotation = ((currentRotation + 90) % 360) as PageRotation
      return {
        ...current,
        rotations: { ...current.rotations, [pageNumber]: rotation },
        centerX: 0.5,
        centerY: 0.5,
      }
    }, true)
  }

  function schedulePageWorksRender() {
    if (pageWorksFrameRef.current !== undefined) return
    pageWorksFrameRef.current = requestAnimationFrame(() => {
      pageWorksFrameRef.current = undefined
      setPageWorks(workRef.current)
    })
  }

  function notifyAnnotationLimit(kind: LimitedAnnotationKind) {
    setAnnotationLimitNotice(t('페이지당 {tool} 최대 {count}개까지 추가할 수 있습니다.', {
      tool: t(annotationToolLabelKeys[kind]),
      count: formatNumber(PAGE_ANNOTATION_LIMITS[kind]),
    }))
    if (annotationLimitNoticeTimerRef.current !== undefined) window.clearTimeout(annotationLimitNoticeTimerRef.current)
    annotationLimitNoticeTimerRef.current = window.setTimeout(() => {
      annotationLimitNoticeTimerRef.current = undefined
      setAnnotationLimitNotice('')
    }, 5000)
  }

  function canCreateLimitedAnnotation(pageNumber: number, kind: LimitedAnnotationKind) {
    const current = workRef.current[pageNumber]
    if (!current || !isAnnotationLimitReached(current, kind)) return Boolean(current)
    notifyAnnotationLimit(kind)
    return false
  }

  function recordPageWorkHistory(pageNumber: number, before: PageWorkRecord, after: PageWorkRecord, cellChanges?: ColorworkCellChange[]) {
    const action: WorkAction = cellChanges?.length ? { cellChanges } : { before, after }
    const state = historyRef.current.get(pageNumber) ?? { actions: [], cursor: 0, byteCosts: [] }
    const actions = state.actions.slice(0, state.cursor)
    const byteCosts = state.byteCosts.slice(0, state.cursor)
    actions.push(action)
    byteCosts.push(estimateHistoryActionBytes(action))
    while (actions.length > MAX_PAGE_HISTORY_ACTIONS) {
      actions.shift()
      byteCosts.shift()
    }
    updateHistory(pageNumber, { actions, cursor: actions.length, byteCosts })
  }

  function setPageWork(work: PageWorkRecord, immediate: boolean, recordHistory = false, historyBefore?: PageWorkRecord, cellChanges?: ColorworkCellChange[]): boolean {
    const current = workRef.current[work.pageNumber]
    if (!current) return false
    const additions = addedLimitedAnnotations(current, work)
    const hasLimitedChanges = additions.addedAnnotations.length > 0 || additions.updatedTextAnnotations.length > 0 || additions.addedRegions.length > 0
    const nextWork = hasLimitedChanges ? applyLimitedAnnotationAdditions(current, additions) : work
    const exceededKind = exceededAnnotationLimit(nextWork, additions.kinds)
    if (exceededKind) {
      notifyAnnotationLimit(exceededKind)
      return false
    }
    const newlyCreatedTextIds = additions.updatedTextAnnotations
      .filter((annotation) => !historyBefore?.annotations.some((before) => before.id === annotation.id))
      .map((annotation) => annotation.id)
    let before = historyBefore ?? current
    if (additions.addedAnnotations.some((annotation) => annotation.type === 'pen' || annotation.type === 'highlight') || additions.addedRegions.length) {
      before = current
    } else if (newlyCreatedTextIds.length) {
      const createdTextIds = new Set(newlyCreatedTextIds)
      before = { ...current, annotations: current.annotations.filter((annotation) => !createdTextIds.has(annotation.id)) }
    }
    touchPageWork(work.pageNumber)
    if (recordHistory) recordPageWorkHistory(work.pageNumber, before, nextWork, cellChanges)
    workRef.current = { ...workRef.current, [work.pageNumber]: nextWork }
    schedulePageWorksRender()
    void pageWorkPersistence.schedule(nextWork, immediate).catch((error: unknown) => {
      console.warn('[PDF] Page work could not be saved.', error)
      setSuspendError(pageWorkSaveErrorMessage)
    })
    return true
  }

  async function applyChartRowsWork(work: PageWorkRecord, before: PageWorkRecord) {
    if (!setPageWork(work, false, false)) return false
    const latest = workRef.current[work.pageNumber]
    if (!latest) return false
    try {
      await pageWorkPersistence.flush(latest)
      recordPageWorkHistory(work.pageNumber, before, latest)
      setSuspendError((error) => error === pageWorkSaveErrorMessage ? '' : error)
      return true
    } catch (error) {
      console.warn('[PDF] Chart row guide could not be saved.', error)
      setPageWork(before, false, false)
      const restored = workRef.current[before.pageNumber]
      if (restored) await pageWorkPersistence.flush(restored).catch(() => {})
      setSuspendError(pageWorkSaveErrorMessage)
      return false
    }
  }

  async function applyAnnotationSelectionMove(work: PageWorkRecord, before: PageWorkRecord) {
    if (!setPageWork(work, false, false)) return false
    const latest = workRef.current[work.pageNumber]
    if (!latest) return false
    try {
      await pageWorkPersistence.flush(latest)
      recordPageWorkHistory(work.pageNumber, before, latest)
      setSuspendError((error) => error === pageWorkSaveErrorMessage ? '' : error)
      return true
    } catch (error) {
      console.warn('[PDF] Annotation selection could not be saved.', error)
      setPageWork(before, false, false)
      const restored = workRef.current[before.pageNumber]
      if (restored) await pageWorkPersistence.flush(restored).catch(() => {})
      setSuspendError(pageWorkSaveErrorMessage)
      return false
    }
  }

  function undoRedo(direction: 'undo' | 'redo') {
    const state = historyRef.current.get(activePage)
    if (!state) return
    const nextCursor = direction === 'undo' ? state.cursor - 1 : state.cursor + 1
    const action = state.actions[direction === 'undo' ? state.cursor - 1 : state.cursor]
    if (!action) return
    let nextWork: PageWorkRecord | undefined
    if (action.cellChanges) {
      const current = workRef.current[activePage]
      const grid = current?.colorworkGrid
      if (!current || !grid) return
      nextWork = {
        ...current,
        colorworkGrid: { ...grid, cells: applyColorworkCellChanges(grid.cells, action.cellChanges, direction) },
      }
    } else {
      nextWork = direction === 'undo' ? action.before : action.after
    }
    if (!nextWork) return
    updateHistory(activePage, { ...state, cursor: nextCursor })
    setPageWork(nextWork, true, false)
  }

  function selectThumbnail(page: number, paneId?: PaneId) {
    if (!snapshot) return
    if (reportMode) setSearchParams({})
    mutateSnapshot((current) => {
      const targetPane = paneId ?? current.activePane
      return { ...current, activePane: targetPane, [targetPane]: { ...current[targetPane], page } }
    }, true)
  }

  function navigateVisiblePage(direction: -1 | 1, paneId = snapshot?.activePane) {
    if (!snapshot || !paneId) return
    const pageIndex = visiblePageNumbers.indexOf(snapshot[paneId].page)
    const nextPage = visiblePageNumbers[pageIndex + direction]
    if (nextPage !== undefined) selectThumbnail(nextPage, paneId)
  }

  function updateThumbnailRange(gesture: ThumbnailTouchGesture) {
    const target = document.elementFromPoint(gesture.clientX, gesture.clientY)?.closest<HTMLElement>('.page-thumbnail[data-page-number]')
    const pageNumber = Number(target?.dataset.pageNumber)
    if (!Number.isInteger(pageNumber) || !pdf) return
    const selectedPages = visiblePageRange(visiblePageNumbers, gesture.pageNumber, pageNumber)
    if (selectedPages.length) setThumbnailSelection({ pages: selectedPages, anchor: gesture.pageNumber, lastPage: pageNumber })
  }

  function findThumbnailTouchDropTarget(gesture: ThumbnailTouchGesture) {
    const target = document.elementFromPoint(gesture.clientX, gesture.clientY)
    const labelGroup = target?.closest<HTMLElement>('[data-thumbnail-label-drop]')
    if (labelGroup) {
      const groupId = labelGroup.dataset.thumbnailLabelDrop ?? ''
      return canDropPagesIntoThumbnailGroup(gesture.draggedPages, groupId) ? { kind: 'label' as const, groupId, key: 'label-group:' + groupId } : undefined
    }
    const pageTarget = target?.closest<HTMLElement>('.page-thumbnail[data-page-number]')
    const targetPage = Number(pageTarget?.dataset.pageNumber)
    if (target && thumbnailRailRef.current?.contains(target) && canDropPagesOutsideGroups(gesture.draggedPages)) {
      return { kind: 'outside' as const, key: Number.isInteger(targetPage) ? 'outside-page:' + targetPage : 'outside-rail' }
    }
    return undefined
  }

  function updateThumbnailReorderFeedback(nextTarget: ThumbnailReorderTarget | undefined) {
    const next = nextTarget ?? null
    const current = thumbnailReorderFeedbackRef.current
    if (current?.kind === next?.kind && current?.itemKey === next?.itemKey && current?.position === next?.position) return
    thumbnailReorderFeedbackRef.current = next
    setThumbnailReorderFeedbackUi({ documentId: id, target: next })
  }

  function thumbnailReorderTargetAt(gesture: ThumbnailReorderGesture): ThumbnailReorderTarget | undefined {
    const root = gesture.scrollElement
    const bounds = root.getBoundingClientRect()
    if (gesture.clientX < bounds.left || gesture.clientX > bounds.right || gesture.clientY < bounds.top || gesture.clientY > bounds.bottom) return undefined
    const selector = gesture.kind === 'labels' ? '[data-thumbnail-order-label]' : '[data-thumbnail-rail-item]'
    const targetElement = document.elementFromPoint(gesture.clientX, gesture.clientY)?.closest<HTMLElement>(selector)
    const readTarget = (element: HTMLElement): ThumbnailReorderTarget | undefined => {
      const itemKey = gesture.kind === 'labels' ? 'group:' + (element.dataset.thumbnailOrderLabel ?? '') : element.dataset.thumbnailRailItem
      if (!itemKey || itemKey === gesture.sourceKey) return undefined
      const rect = element.getBoundingClientRect()
      return { kind: gesture.kind, itemKey, position: gesture.clientX < rect.left + rect.width / 2 ? 'before' : 'after' }
    }
    if (targetElement) return readTarget(targetElement)
    const candidates = [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => {
      const itemKey = gesture.kind === 'labels' ? 'group:' + (element.dataset.thumbnailOrderLabel ?? '') : element.dataset.thumbnailRailItem
      return itemKey && itemKey !== gesture.sourceKey
    })
    if (!candidates.length) return undefined
    let closest = candidates[0]
    let closestDistance = Number.POSITIVE_INFINITY
    for (const candidate of candidates) {
      const rect = candidate.getBoundingClientRect()
      const distance = Math.abs(gesture.clientX - (rect.left + rect.width / 2))
      if (distance < closestDistance) {
        closest = candidate
        closestDistance = distance
      }
    }
    return readTarget(closest)
  }

  function createThumbnailReorderPreview(gesture: ThumbnailReorderGesture) {
    const bounds = gesture.sourceElement.getBoundingClientRect()
    const preview = document.createElement('div')
    preview.className = 'thumbnail-reorder-preview'
    preview.setAttribute('aria-hidden', 'true')
    preview.style.width = bounds.width + 'px'
    preview.style.height = bounds.height + 'px'
    const clone = gesture.sourceElement.cloneNode(true) as HTMLElement
    clone.classList.remove('thumbnail-reordering-source', 'thumbnail-order-before', 'thumbnail-order-after', 'drop-target')
    clone.classList.add('thumbnail-reorder-preview-content')
    clone.removeAttribute('data-thumbnail-rail-item')
    clone.removeAttribute('data-thumbnail-order-label')
    clone.removeAttribute('data-thumbnail-label-drop')
    clone.removeAttribute('aria-current')
    clone.removeAttribute('aria-pressed')
    clone.removeAttribute('aria-expanded')
    clone.removeAttribute('aria-haspopup')
    clone.tabIndex = -1
    const sourceCanvases = gesture.sourceElement.querySelectorAll('canvas')
    clone.querySelectorAll('canvas').forEach((canvas, index) => {
      const sourceCanvas = sourceCanvases[index]
      if (!sourceCanvas?.width || !sourceCanvas.height) return
      canvas.width = sourceCanvas.width
      canvas.height = sourceCanvas.height
      canvas.getContext('2d')?.drawImage(sourceCanvas, 0, 0)
    })
    if (clone instanceof HTMLButtonElement) clone.disabled = false
    preview.append(clone)
    document.body.append(preview)
    gesture.preview = preview
    positionThumbnailReorderPreview(gesture)
  }

  function positionThumbnailReorderPreview(gesture: ThumbnailReorderGesture) {
    if (!gesture.preview) return
    const left = clamp(gesture.clientX + 14, 8, Math.max(8, window.innerWidth - gesture.preview.offsetWidth - 8))
    const top = clamp(gesture.clientY + 14, 8, Math.max(8, window.innerHeight - gesture.preview.offsetHeight - 8))
    gesture.preview.style.transform = 'translate3d(' + left + 'px, ' + top + 'px, 0)'
  }

  function processThumbnailReorderFrame(gesture: ThumbnailReorderGesture) {
    gesture.frameId = undefined
    if (thumbnailReorderGestureRef.current !== gesture) return
    if (gesture.mode === 'scroll') {
      gesture.scrollElement.scrollLeft = gesture.startScrollLeft - (gesture.clientX - gesture.startX)
      return
    }
    if (gesture.mode !== 'drag') return
    positionThumbnailReorderPreview(gesture)
    gesture.target = thumbnailReorderTargetAt(gesture)
    updateThumbnailReorderFeedback(gesture.target)
    const bounds = gesture.scrollElement.getBoundingClientRect()
    const edge = 32
    const direction = gesture.clientX < bounds.left + edge ? -1 : gesture.clientX > bounds.right - edge ? 1 : 0
    if (direction) {
      gesture.scrollElement.scrollLeft += direction * 14
      gesture.frameId = window.requestAnimationFrame(() => processThumbnailReorderFrame(gesture))
    }
  }

  function scheduleThumbnailReorderFrame(gesture: ThumbnailReorderGesture) {
    if (gesture.frameId === undefined) gesture.frameId = window.requestAnimationFrame(() => processThumbnailReorderFrame(gesture))
  }

  function beginThumbnailReorder(kind: ThumbnailReorderGesture['kind'], sourceKey: string, event: ReactPointerEvent<HTMLButtonElement>, scrollElement: HTMLDivElement, sourceElement: HTMLElement) {
    if ((event.pointerType !== 'touch' && event.pointerType !== 'mouse') || event.button !== 0 || thumbnailGroupSavingRef.current || !scrollElement || thumbnailReorderGestureRef.current) return
    const gesture: ThumbnailReorderGesture = {
      kind,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      sourceKey,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: scrollElement.scrollLeft,
      clientX: event.clientX,
      clientY: event.clientY,
      button: event.currentTarget,
      sourceElement,
      scrollElement,
      mode: 'pending',
      timer: 0,
    }
    thumbnailReorderGestureRef.current = gesture
    try { gesture.button.setPointerCapture(event.pointerId) } catch { /* The browser may already have canceled this pointer. */ }
    gesture.timer = window.setTimeout(() => {
      if (thumbnailReorderGestureRef.current !== gesture || gesture.mode !== 'pending') return
      gesture.mode = 'drag'
      gesture.sourceElement.classList.add('thumbnail-reordering-source')
      createThumbnailReorderPreview(gesture)
      scheduleThumbnailReorderFrame(gesture)
    }, 450)
  }

  function moveThumbnailReorder(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = thumbnailReorderGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    gesture.clientX = event.clientX
    gesture.clientY = event.clientY
    if (gesture.mode === 'pending' && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 8) {
      window.clearTimeout(gesture.timer)
      gesture.mode = Math.abs(event.clientX - gesture.startX) >= Math.abs(event.clientY - gesture.startY) ? 'scroll' : 'cancel'
    }
    if (gesture.mode === 'scroll' || gesture.mode === 'drag') event.preventDefault()
    scheduleThumbnailReorderFrame(gesture)
  }

  function persistThumbnailReorder(gesture: ThumbnailReorderGesture, target: ThumbnailReorderTarget) {
    if (gesture.kind === 'labels') {
      const sourceId = gesture.sourceKey.slice('group:'.length)
      const targetId = target.itemKey.slice('group:'.length)
      const nextGroups = [...thumbnailGroups]
      const sourceIndex = nextGroups.findIndex((group) => group.id === sourceId)
      if (sourceIndex < 0 || sourceId === targetId) return
      const [source] = nextGroups.splice(sourceIndex, 1)
      const targetIndex = nextGroups.findIndex((group) => group.id === targetId)
      if (targetIndex < 0) return
      nextGroups.splice(targetIndex + (target.position === 'after' ? 1 : 0), 0, source)
      if (nextGroups.every((group, index) => group.id === thumbnailGroups[index]?.id)) return
      void saveThumbnailGroups(nextGroups)
      return
    }
    if (!snapshot || !pdf) return
    const order = normalizeThumbnailRailOrder(snapshot.thumbnailRailOrder, pdf.numPages, thumbnailGroups)
    const nextOrder = moveThumbnailRailItem(order, gesture.sourceKey, target.itemKey, target.position)
    if (nextOrder.length !== order.length || nextOrder.some((item, index) => thumbnailRailOrderKey(item) !== thumbnailRailOrderKey(order[index]))) void saveThumbnailGroups(thumbnailGroups, nextOrder)
  }

  function finishThumbnailReorder(event: ReactPointerEvent<HTMLButtonElement>, canceled = false) {
    const gesture = thumbnailReorderGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    window.clearTimeout(gesture.timer)
    if (gesture.frameId !== undefined) window.cancelAnimationFrame(gesture.frameId)
    if (!canceled && gesture.mode === 'drag') gesture.target = thumbnailReorderTargetAt(gesture)
    const shouldSuppressClick = canceled || gesture.mode !== 'pending'
    gesture.sourceElement.classList.remove('thumbnail-reordering-source')
    gesture.preview?.remove()
    thumbnailReorderGestureRef.current = null
    updateThumbnailReorderFeedback(undefined)
    if (shouldSuppressClick) {
      suppressThumbnailClickRef.current = true
      window.setTimeout(() => { suppressThumbnailClickRef.current = false }, 0)
    }
    if (!canceled && gesture.mode === 'drag' && gesture.target) persistThumbnailReorder(gesture, gesture.target)
    try {
      if (gesture.button.hasPointerCapture(event.pointerId)) gesture.button.releasePointerCapture(event.pointerId)
    } catch { /* The browser may already have released the pointer. */ }
  }

  function beginThumbnailMouseDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.ctrlKey || event.shiftKey) return
    if ((event.target as HTMLElement).closest('.page-thumbnail, .thumbnail-label-group-card')) return
    suppressThumbnailClickRef.current = false
    thumbnailMouseDragRef.current = { pointerId: event.pointerId, startX: event.clientX, scrollLeft: event.currentTarget.scrollLeft, dragging: false }
  }

  function moveThumbnailMouseDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = thumbnailMouseDragRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    const delta = event.clientX - gesture.startX
    if (!gesture.dragging && Math.abs(delta) <= 8) return
    if (!gesture.dragging) {
      gesture.dragging = true
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.classList.add('dragging')
    }
    event.preventDefault()
    event.currentTarget.scrollLeft = gesture.scrollLeft - delta
  }

  function finishThumbnailMouseDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = thumbnailMouseDragRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    thumbnailMouseDragRef.current = null
    event.currentTarget.classList.remove('dragging')
    if (gesture.dragging) suppressThumbnailClickRef.current = true
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  function setThumbnailDraggingVisuals(pageNumbers: number[], dragging: boolean) {
    const rail = thumbnailRailRef.current
    if (!rail) return
    for (const pageNumber of pageNumbers) {
      rail.querySelector<HTMLElement>('.page-thumbnail[data-page-number="' + pageNumber + '"]')?.classList.toggle('dragging-source', dragging)
    }
  }

  function positionThumbnailDragPreview(gesture: ThumbnailTouchGesture) {
    const preview = gesture.dragPreview
    if (!preview) return
    const left = clamp(gesture.clientX + 14, 8, Math.max(8, window.innerWidth - preview.offsetWidth - 8))
    const top = clamp(gesture.clientY + 14, 8, Math.max(8, window.innerHeight - preview.offsetHeight - 8))
    preview.style.transform = 'translate3d(' + left + 'px, ' + top + 'px, 0)'
  }

  function createThumbnailDragPreview(gesture: ThumbnailTouchGesture) {
    const rail = thumbnailRailRef.current
    const source = rail?.querySelector<HTMLButtonElement>('.page-thumbnail[data-page-number="' + gesture.pageNumber + '"]')
    if (!source) return
    const bounds = source.getBoundingClientRect()
    const preview = document.createElement('div')
    preview.className = 'thumbnail-drag-preview' + (gesture.draggedPages.length > 1 ? ' multiple' : '')
    preview.setAttribute('aria-hidden', 'true')
    preview.style.width = bounds.width + 'px'
    preview.style.height = bounds.height + 'px'

    const clone = source.cloneNode(true) as HTMLButtonElement
    clone.classList.remove('dragging-source', 'drop-target-group', 'drop-target-outside')
    clone.classList.add('thumbnail-drag-preview-card')
    clone.removeAttribute('data-page-number')
    clone.removeAttribute('aria-current')
    clone.removeAttribute('aria-pressed')
    clone.tabIndex = -1
    clone.querySelector('.thumbnail-observer')?.remove()
    const sourceCanvases = source.querySelectorAll('canvas')
    clone.querySelectorAll('canvas').forEach((canvas, index) => {
      const sourceCanvas = sourceCanvases[index]
      if (!sourceCanvas?.width || !sourceCanvas.height) return
      canvas.width = sourceCanvas.width
      canvas.height = sourceCanvas.height
      canvas.getContext('2d')?.drawImage(sourceCanvas, 0, 0)
    })
    preview.append(clone)

    if (gesture.draggedPages.length > 1) {
      const count = document.createElement('span')
      count.className = 'thumbnail-drag-preview-count'
      count.textContent = '×' + gesture.draggedPages.length
      preview.append(count)
    }

    document.body.append(preview)
    gesture.dragPreview = preview
    positionThumbnailDragPreview(gesture)
  }

  function beginThumbnailTouch(pageNumber: number, event: ReactPointerEvent<HTMLButtonElement>) {
    if ((event.pointerType !== 'touch' && event.pointerType !== 'mouse') || event.button !== 0 || event.ctrlKey || event.shiftKey || thumbnailGroupSaving || !thumbnailRailRef.current) return
    const selectedPages = thumbnailPagesForDrag(selectedThumbnailPages, pageNumber)
    const gesture: ThumbnailTouchGesture = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      pageNumber,
      draggedPages: selectedPages,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: thumbnailRailRef.current.scrollLeft,
      clientX: event.clientX,
      clientY: event.clientY,
      button: event.currentTarget,
      mode: 'pending',
      timer: 0,
    }
    thumbnailTouchGestureRef.current = gesture
    try { gesture.button.setPointerCapture(event.pointerId) } catch { /* The browser may have already canceled this pointer. */ }
    if (event.pointerType === 'mouse') return
    gesture.timer = window.setTimeout(() => {
      if (thumbnailTouchGestureRef.current !== gesture || gesture.mode !== 'pending') return
      gesture.mode = 'select'
      setThumbnailSelection((current) => current?.pages.includes(pageNumber) ? current : { pages: [pageNumber], anchor: pageNumber, lastPage: pageNumber })
    }, 450)
  }

  function moveThumbnailTouch(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = thumbnailTouchGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    gesture.clientX = event.clientX
    gesture.clientY = event.clientY
    const deltaX = event.clientX - gesture.startX
    const deltaY = event.clientY - gesture.startY
    if (gesture.mode === 'pending' && Math.hypot(deltaX, deltaY) > 8) {
      window.clearTimeout(gesture.timer)
      gesture.mode = gesture.pointerType === 'mouse' || selectedThumbnailSet.has(gesture.pageNumber) ? 'drag' : 'scroll'
      if (gesture.mode === 'drag') {
        setThumbnailDraggingVisuals(gesture.draggedPages, true)
        createThumbnailDragPreview(gesture)
      }
    }
    if (gesture.mode === 'scroll' && Math.abs(deltaX) > Math.abs(deltaY)) event.preventDefault()
    if (gesture.mode === 'drag' || gesture.mode === 'select') event.preventDefault()
    if (gesture.frameId === undefined) gesture.frameId = window.requestAnimationFrame(() => processThumbnailTouchFrame(gesture))
  }

  function processThumbnailTouchFrame(gesture: ThumbnailTouchGesture) {
    gesture.frameId = undefined
    if (thumbnailTouchGestureRef.current !== gesture) return
    const rail = thumbnailRailRef.current
    if (!rail) return
    if (gesture.mode === 'drag') positionThumbnailDragPreview(gesture)
    if (gesture.mode === 'scroll') {
      const deltaX = gesture.clientX - gesture.startX
      const deltaY = gesture.clientY - gesture.startY
      if (Math.abs(deltaX) > Math.abs(deltaY)) rail.scrollLeft = gesture.startScrollLeft - deltaX
      return
    }
    if (gesture.mode === 'select') updateThumbnailRange(gesture)
    if (gesture.mode !== 'drag' && gesture.mode !== 'select') return
    let edgeDirection = 0
    if (gesture.mode === 'drag') {
      gesture.dropTarget = findThumbnailTouchDropTarget(gesture)
      updateThumbnailDropTarget(gesture.dropTarget?.key ?? null)
      if (gesture.dropTarget?.kind === 'label') {
        const list = thumbnailGroupListRef.current
        const bounds = list?.getBoundingClientRect()
        edgeDirection = bounds ? gesture.clientX < bounds.left + 30 ? -1 : gesture.clientX > bounds.right - 30 ? 1 : 0 : 0
        if (edgeDirection && list) list.scrollLeft += edgeDirection * 14
      }
    }
    if (!edgeDirection) {
      const bounds = rail.getBoundingClientRect()
      edgeDirection = gesture.clientX < bounds.left + 36 ? -1 : gesture.clientX > bounds.right - 36 ? 1 : 0
      if (edgeDirection) rail.scrollLeft += edgeDirection * 16
    }
    if (gesture.mode === 'select' && edgeDirection) updateThumbnailRange(gesture)
    if (edgeDirection) gesture.frameId = window.requestAnimationFrame(() => processThumbnailTouchFrame(gesture))
  }

  function finishThumbnailTouch(event: ReactPointerEvent<HTMLButtonElement>, canceled = false) {
    const gesture = thumbnailTouchGestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    window.clearTimeout(gesture.timer)
    if (gesture.frameId !== undefined) window.cancelAnimationFrame(gesture.frameId)
    if (!canceled && gesture.mode === 'drag') gesture.dropTarget = findThumbnailTouchDropTarget(gesture)
    setThumbnailDraggingVisuals(gesture.draggedPages, false)
    gesture.dragPreview?.remove()
    thumbnailTouchGestureRef.current = null
    if (canceled) updateThumbnailDropTarget(null)
    if (canceled && gesture.mode !== 'pending') {
      suppressThumbnailClickRef.current = true
      window.setTimeout(() => { suppressThumbnailClickRef.current = false }, 0)
    }
    if (!canceled && gesture.mode !== 'pending') {
      suppressThumbnailClickRef.current = true
      window.setTimeout(() => { suppressThumbnailClickRef.current = false }, 0)
      if (gesture.mode === 'drag' && gesture.dropTarget?.kind === 'label') {
        void movePagesToThumbnailGroupTarget(gesture.draggedPages, gesture.dropTarget.groupId)
      } else if (gesture.mode === 'drag' && gesture.dropTarget?.kind === 'outside') {
        void ungroupThumbnailPages(gesture.draggedPages)
      }
    }
    updateThumbnailDropTarget(null)
    if (gesture.button.hasPointerCapture(event.pointerId)) gesture.button.releasePointerCapture(event.pointerId)
  }

  function toggleThumbnailAccordion() {
    if (!thumbnailCollapsed) {
      collapseExpandedThumbnailGroup()
      thumbnailScrollRef.current = thumbnailRailRef.current?.scrollLeft ?? thumbnailScrollRef.current
      window.clearTimeout(thumbnailScrollTimerRef.current)
      thumbnailScrollTimerRef.current = undefined
      setThumbnailRenderingPaused(false)
      setThumbnailRailScrolling(false)
      const gesture = thumbnailTouchGestureRef.current
      if (gesture) {
        window.clearTimeout(gesture.timer)
        if (gesture.frameId !== undefined) window.cancelAnimationFrame(gesture.frameId)
        setThumbnailDraggingVisuals(gesture.draggedPages, false)
        gesture.dragPreview?.remove()
        thumbnailTouchGestureRef.current = null
        if (gesture.button.hasPointerCapture(gesture.pointerId)) gesture.button.releasePointerCapture(gesture.pointerId)
      }
    }
    setThumbnailCollapsed((current) => !current)
  }

  function handleThumbnailScroll(event: ReactUIEvent<HTMLDivElement>) {
    thumbnailScrollRef.current = event.currentTarget.scrollLeft
    setThumbnailRailScrolling(true)
    if (tabletResourcePolicy) setThumbnailRenderingPaused(true)
    window.clearTimeout(thumbnailScrollTimerRef.current)
    thumbnailScrollTimerRef.current = window.setTimeout(() => {
      thumbnailScrollTimerRef.current = undefined
      setThumbnailRailScrolling(false)
      if (tabletResourcePolicy) setThumbnailRenderingPaused(false)
    }, 200)
  }

  function handleThumbnailSelect(pageNumber: number, event: ReactMouseEvent<HTMLButtonElement>) {
    if (suppressThumbnailClickRef.current) {
      suppressThumbnailClickRef.current = false
      event.preventDefault()
      return
    }
    if (thumbnailGroupSaving) return
    if (event.shiftKey) {
      event.preventDefault()
      setThumbnailSelection((current) => {
        const anchor = current?.anchor ?? snapshot?.[snapshot.activePane].page ?? pageNumber
        const allPages = Array.from({ length: pdf?.numPages ?? 0 }, (_, index) => index + 1)
        const range = visiblePageRange(allPages, anchor, pageNumber)
        const pages = Array.from(new Set([...(current?.pages ?? []), ...range]))
        return { pages, anchor, lastPage: pageNumber }
      })
      return
    }
    if (event.ctrlKey) {
      event.preventDefault()
      setThumbnailSelection((current) => {
        const selected = current?.pages ?? []
        if (selected.includes(pageNumber)) {
          const pages = selected.filter((page) => page !== pageNumber)
          return pages.length ? { pages, anchor: current?.anchor ?? pages[0], lastPage: pages.at(-1)! } : null
        }
        return { pages: [...selected, pageNumber], anchor: current?.anchor ?? pageNumber, lastPage: pageNumber }
      })
      return
    }
    setThumbnailSelection({ pages: [pageNumber], anchor: pageNumber, lastPage: pageNumber })
    void selectThumbnail(pageNumber)
  }

  async function toggleBookmark() {
    if (!snapshot) return
    await setPageFlag(id, activePage, 'bookmarked', !isBookmarked)
    setPages(await getPages(id))
  }

  function toggleFocusView() {
    if (focusView) {
      setFocusViewUi({ documentId: id, enabled: false })
      window.requestAnimationFrame(() => desktopFocusTriggerRef.current?.focus())
      return
    }
    if (focusViewBlocked) return
    setHeaderMoreOpen(false)
    setFooterMoreOpen(false)
    setZoomMenuOpen(false)
    setMiniBarSettingsOpen(false)
    setThumbnailGroupPopover(null)
    onWorkTimeRecordOpenChange(false)
    onWorkTimePanelBlockingChange(false)
    setFocusViewUi({ documentId: id, enabled: true })
    window.requestAnimationFrame(() => focusRestoreButtonRef.current?.focus())
  }

  function toggleSplit() {
    if (!snapshot) return
    mutateSnapshot((current) => ({
      ...current,
      split: !current.split,
      splitInitialized: true,
      wideRatio: !current.split && !current.splitInitialized ? 0.5 : current.wideRatio,
      tallRatio: !current.split && !current.splitInitialized ? 0.5 : current.tallRatio,
      secondary: current.split || current.splitInitialized ? current.secondary : { ...current.secondary, page: current.primary.page, zoom: current.primary.zoom, centerX: current.primary.centerX, centerY: current.primary.centerY, rotations: { ...current.primary.rotations } },
    }), true)
  }

  function beginDivider(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!snapshot || !areaRef.current) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { pointerId: event.pointerId, orientation, rect: areaRef.current.getBoundingClientRect() }
    setSplitPreview(ratio)
  }

  function moveDivider(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const extent = drag.orientation === 'wide' ? drag.rect.width : drag.rect.height
    const position = drag.orientation === 'wide' ? event.clientX - drag.rect.left : event.clientY - drag.rect.top
    setSplitPreview(dividerRatio(position, 0, extent))
  }

  function finishDivider(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const extent = drag.orientation === 'wide' ? drag.rect.width : drag.rect.height
    const position = drag.orientation === 'wide' ? event.clientX - drag.rect.left : event.clientY - drag.rect.top
    const nextRatio = dividerRatio(position, 0, extent)
    dragRef.current = null
    setSplitPreview(null)
    mutateSnapshot((current) => drag.orientation === 'wide' ? { ...current, wideRatio: nextRatio } : { ...current, tallRatio: nextRatio }, true)
  }

  function saveCenter(pane: PaneId, centerX: number, centerY: number) {
    const current = snapshotRef.current
    if (!current) return
    const next = { ...current, [pane]: { ...current[pane], centerX, centerY } }
    snapshotRef.current = next
    if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => void saveViewerWithNotice(next).catch(() => {}), 350)
  }

  function changeAnnotationStyle(toolId: 'pen' | 'line' | 'highlight' | 'text', change: Partial<AnnotationStyle>) {
    mutateSnapshot((current) => {
      const existing = current.annotationSettings ?? defaultAnnotationSettings
      return { ...current, annotationSettings: { ...existing, [toolId]: { ...existing[toolId], ...change } } }
    }, true)
  }

  function selectViewerTool(nextTool: AnnotationTool) {
    if (nextTool === 'eraser' && tool !== 'eraser') toolBeforeEraserRef.current = tool
    setTool(nextTool)
  }

  // Pressing the eraser again (or E) returns to the tool that was in use before it.
  function toggleEraser() {
    closeMiniBarOnPdfActionRef.current = false
    setMiniBarSettingsOpen(false)
    selectViewerTool(tool === 'eraser' ? toolBeforeEraserRef.current : 'eraser')
  }

  function applyColorworkSettings(settings: ColorworkSettings) {
    if (!colorworkEnabled || !snapshot || colorworkRequest) return false
    const paneId = snapshot.activePane
    const pageNumber = snapshot[paneId].page
    const before = workRef.current[pageNumber]
    if (!before) return false
    if (before.colorworkGrid) {
      const resized = resizeColorworkGrid(before.colorworkGrid, settings)
      if (resized.droppedCells && !window.confirm('격자를 줄이면 색칠된 ' + resized.droppedCells + '칸이 사라집니다. 설정을 적용할까요?')) return false
      setPageWork({ ...before, colorworkGrid: resized.grid }, true, true, before)
    } else {
      setColorworkRequest({ id: crypto.randomUUID(), paneId, pageNumber, settings })
    }
    selectViewerTool('pan')
    return true
  }

  function finishColorworkRequest(requestId: string) {
    setColorworkRequest((current) => current?.id === requestId ? null : current)
  }

  function toggleColorworkVisibility() {
    if (!colorworkEnabled || !activeColorworkGrid) return
    const before = workRef.current[activePage] ?? activeWork
    setPageWork({ ...before, colorworkGrid: { ...activeColorworkGrid, visible: !activeColorworkGrid.visible } }, true, true, before)
  }

  function renderPane(paneId: PaneId, pane: PaneSnapshot, active: boolean) {
    const work = pageWorks[pane.page] ?? blankWork(id, pane.page)
    const loadState = pageWorkLoadEntries[pane.page]
    const rotation = pane.rotations?.[pane.page] ?? work.rotation ?? 0
    const style = tool === 'region-highlight' ? annotationSettings.highlight : tool === 'pen' || tool === 'line' || tool === 'highlight' || tool === 'text' ? annotationSettings[tool] : annotationSettings.pen
    return <PdfPage
      key={id + ':' + paneId + ':' + pane.page}
      pdf={pdf!}
      page={pane.page}
      paneId={paneId}
      pane={pane}
      paneGestureOwnerRef={paneGestureOwnerRef}
      pageSwipeDoubleClickSuppressionRef={pageSwipeDoubleClickSuppressionRef}
      splitView={Boolean(snapshot?.split)}
      rotation={rotation}
      active={active}
      tool={tool}
      lineSettings={progressSettings}
      counters={counters}
      mainCounterId={mainCounter?.id ?? ''}
      annotationStyle={style}
      work={work}
      colorworkEnabled={colorworkEnabled}
      workReady={Boolean(pageWorks[pane.page])}
      canCreateLimitedAnnotation={(kind) => canCreateLimitedAnnotation(pane.page, kind)}
      pageWorkLoadError={loadState?.status === 'error' ? loadState.message : undefined}
      onRetryPageWork={() => { void ensurePageWork(pane.page) }}
      recognitionError={Boolean(recognitionErrorPages[pane.page])}
      onRetryRecognition={() => retryPageRecognition(pane.page)}
      createColorworkRequest={colorworkEnabled && colorworkRequest?.paneId === paneId && colorworkRequest.pageNumber === pane.page ? colorworkRequest : null}
      colorworkBrushColor={colorworkBrushColor}
      colorworkBrushOpacity={colorworkBrushOpacity}
      colorworkEraser={colorworkEraser}
      onActivate={() => {
        if (miniBarSettingsOpen) setMiniBarSettingsOpen(false)
        if (closeMiniBarOnPdfActionRef.current) {
          closeMiniBarOnPdfActionRef.current = false
          setMiniBarState((current) => current.documentId === id ? { ...current, open: false } : current)
        }
        if (!active) mutateSnapshot((current) => ({ ...current, activePane: paneId }))
      }}
      onDismissAdBanner={canDismissAdBanner ? () => setDismissedAdBanner({ documentId: id, dismissed: true }) : undefined}
      onWorkChange={setPageWork}
      onAnnotationSelectionMove={applyAnnotationSelectionMove}
      onChartRowsApply={applyChartRowsWork}
      onCenter={(x, y) => saveCenter(paneId, x, y)}
      onZoom={(zoom) => changePane(paneId, (current) => ({ ...current, zoom }), true)}
      onColorworkRequestHandled={finishColorworkRequest}
      onTextToolConsumed={() => setTool('pan')}
      onRegionHighlightToolConsumed={() => setTool('pan')}
      pageLinks={pdfLinksByPage[pane.page]}
      qrLinks={qrLinksByPage[pane.page]}
      textStylePortalTarget={textStylePortalTarget}
      onPageRendered={onPageRendered}
      onNavigatePage={(direction) => navigateVisiblePage(direction, paneId)}
    />
  }

  const displayedRatio = splitPreview ?? ratio
  const pageRecords = useMemo(() => new Map(pages.map((page) => [page.pageNumber, page])), [pages])
  const thumbnailGroupByPage = useMemo(() => {
    const memberships = new Map<number, string>()
    thumbnailGroups.forEach((group) => group.pageNumbers.forEach((pageNumber) => memberships.set(pageNumber, group.id)))
    return memberships
  }, [thumbnailGroups])
  const thumbnailItems = useMemo(() => pdf ? compactPageThumbnails(pdf.numPages, thumbnailGroups, expandedThumbnailGroupId, snapshot?.thumbnailRailOrder) : [], [pdf, thumbnailGroups, expandedThumbnailGroupId, snapshot?.thumbnailRailOrder])

  function canDropPagesOutsideGroups(pageNumbers: number[]) {
    return pageNumbers.some((pageNumber) => thumbnailGroupByPage.has(pageNumber))
  }

  function canDropPagesIntoThumbnailGroup(pageNumbers: number[], targetGroupId: string) {
    return thumbnailGroups.some((group) => group.id === targetGroupId) && pageNumbers.some((pageNumber) => thumbnailGroupByPage.get(pageNumber) !== targetGroupId)
  }

  async function saveThumbnailGroups(nextGroups: ThumbnailGroup[], requestedRailOrder?: ThumbnailRailOrderItem[]) {
    if (thumbnailGroupSavingRef.current) return false
    const current = snapshotRef.current
    if (!current) return false
    const pageCount = pdf?.numPages ?? 0
    const currentGroups = current.thumbnailGroups ?? EMPTY_THUMBNAIL_GROUPS
    const nextRailOrder = requestedRailOrder
      ? normalizeThumbnailRailOrder(requestedRailOrder, pageCount, nextGroups)
      : reconcileThumbnailRailOrder(current.thumbnailRailOrder, currentGroups, nextGroups, pageCount)
    thumbnailGroupSavingRef.current = true
    setThumbnailGroupSaving(true)
    setThumbnailGroupError('')
    if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current)
    saveTimer.current = undefined
    const optimistic = { ...current, thumbnailGroups: nextGroups, thumbnailRailOrder: nextRailOrder }
    snapshotRef.current = optimistic
    setSnapshot(optimistic)
    const operation = (async () => {
      try {
        await saveViewer(optimistic)
        setSuspendError((message) => message === viewerSaveErrorMessage ? '' : message)
        return true
      } catch (error) {
        const latest = snapshotRef.current ?? optimistic
        const rollback = { ...latest, thumbnailGroups: current.thumbnailGroups, thumbnailRailOrder: current.thumbnailRailOrder }
        snapshotRef.current = rollback
        setSnapshot(rollback)
        try { await saveViewer(rollback) } catch { /* Keep the visible rollback and report the storage failure. */ }
        console.warn('[PDF] Thumbnail groups could not be saved.', error)
        setThumbnailGroupError(t('그룹을 저장하지 못했습니다. 저장 공간을 확인해 주세요.'))
        return false
      } finally {
        thumbnailGroupSavingRef.current = false
        setThumbnailGroupSaving(false)
      }
    })()
    thumbnailGroupSavePromiseRef.current = operation
    try {
      return await operation
    } finally {
      if (thumbnailGroupSavePromiseRef.current === operation) thumbnailGroupSavePromiseRef.current = null
    }
  }

  function openThumbnailGroupDialog(pageNumbers?: number[]) {
    setThumbnailGroupTarget(pageNumbers?.length ? { documentId: id, pages: [...pageNumbers] } : null)
    setThumbnailGroupDraft('')
    setThumbnailGroupError('')
    setThumbnailGroupDialog(true)
  }

  function closeThumbnailGroupDialog() {
    if (thumbnailGroupSavingRef.current) return
    setThumbnailGroupDialog(false)
    setThumbnailGroupTarget(null)
    setThumbnailGroupError('')
  }

  async function createThumbnailGroup(event?: ReactFormEvent<HTMLFormElement>) {
    event?.preventDefault()
    const name = thumbnailGroupDraft.trim()
    if (!name) {
      setThumbnailGroupError(t('그룹 이름은 비워 둘 수 없습니다.'))
      return
    }
    if (name.length > 100) return
    const current = snapshotRef.current
    if (!current || thumbnailGroupTarget && thumbnailGroupTarget.documentId !== id) return
    const selectedPages = thumbnailGroupTarget?.pages ?? []
    const group = { id: createThumbnailGroupId(), name, pageNumbers: [] as number[] }
    const currentGroups = current.thumbnailGroups ?? EMPTY_THUMBNAIL_GROUPS
    const created = selectedPages.length
      ? createThumbnailGroupFromPages(currentGroups, current.thumbnailRailOrder, selectedPages, group, pdf?.numPages ?? 0)
      : { groups: [...currentGroups, group], railOrder: undefined }
    if (selectedPages.length && !created.groups.some((item) => item.id === group.id)) return
    if (await saveThumbnailGroups(created.groups, created.railOrder)) {
      if (selectedPages.length) {
        if (pdf) setThumbnailPagesExcluded(pdf, selectedPages, true)
        if (expandedThumbnailGroupId && !created.groups.some((item) => item.id === expandedThumbnailGroupId)) {
          setThumbnailGroupState((state) => ({ ...state, expandedGroupId: null }))
        }
        setThumbnailSelection(null)
      }
      setThumbnailGroupDialog(false)
      setThumbnailGroupTarget(null)
      setThumbnailGroupDraft('')
      setThumbnailGroupError('')
    }
  }

  async function renameThumbnailGroup(groupId: string, name: string) {
    const trimmedName = name.trim()
    if (!trimmedName) {
      setThumbnailGroupError(t('그룹 이름은 비워 둘 수 없습니다.'))
      return false
    }
    if (trimmedName.length > 100) return false
    const nextGroups = thumbnailGroups.map((group) => group.id === groupId ? { ...group, name: trimmedName } : group)
    const saved = await saveThumbnailGroups(nextGroups)
    if (saved) setThumbnailGroupPopover(null)
    return saved
  }

  async function saveThumbnailGroupOrder() {
    if (thumbnailGroupSaving) return
    const groupsById = new Map(thumbnailGroups.map((group) => [group.id, group]))
    const orderedGroups = thumbnailGroupOrderDraft.flatMap((groupId) => {
      const group = groupsById.get(groupId)
      return group ? [group] : []
    })
    thumbnailGroups.forEach((group) => { if (!thumbnailGroupOrderDraft.includes(group.id)) orderedGroups.push(group) })
    if (await saveThumbnailGroups(orderedGroups)) setThumbnailGroupPopover(null)
  }

  function moveThumbnailGroupOrder(groupId: string, direction: -1 | 1) {
    const draftGroups = thumbnailGroupOrderDraft.flatMap((itemId) => {
      const group = thumbnailGroups.find((item) => item.id === itemId)
      return group ? [group] : []
    })
    setThumbnailGroupOrderDraft(reorderThumbnailGroups(draftGroups, groupId, direction).map((group) => group.id))
  }

  async function saveThumbnailRailOrder() {
    if (!thumbnailGroupPopover || thumbnailGroupSaving) return
    if (await saveThumbnailGroups(thumbnailGroups, thumbnailRailOrderDraft)) setThumbnailGroupPopover(null)
  }

  function moveThumbnailRailGroup(groupId: string, direction: -1 | 1) {
    const sourceKey = 'group:' + groupId
    const index = thumbnailRailOrderDraft.findIndex((item) => thumbnailRailOrderKey(item) === sourceKey)
    const target = thumbnailRailOrderDraft[index + direction]
    if (index < 0 || !target) return
    setThumbnailRailOrderDraft(moveThumbnailRailItem(thumbnailRailOrderDraft, sourceKey, thumbnailRailOrderKey(target), direction < 0 ? 'before' : 'after'))
  }

  async function ungroupThumbnailGroup(groupId: string) {
    const nextGroups = thumbnailGroups.filter((group) => group.id !== groupId)
    if (await saveThumbnailGroups(nextGroups)) {
      const group = thumbnailGroups.find((item) => item.id === groupId)
      if (group && pdf) setThumbnailPagesExcluded(pdf, group.pageNumbers, false)
      setThumbnailGroupPopover(null)
      setThumbnailGroupState((state) => ({ ...state, expandedGroupId: state.expandedGroupId === groupId ? null : state.expandedGroupId }))
    }
  }

  async function movePagesToThumbnailGroupTarget(pageNumbers: number[], targetGroupId: string) {
    const movablePages = [...new Set(pageNumbers)].filter((pageNumber) => pageNumber >= 1 && pageNumber <= (pdf?.numPages ?? 0))
    if (!movablePages.length || !canDropPagesIntoThumbnailGroup(movablePages, targetGroupId) || thumbnailGroupSavingRef.current) return
    const nextGroups = movePagesToThumbnailGroup(thumbnailGroups, movablePages, targetGroupId)
    suppressThumbnailClickRef.current = true
    window.setTimeout(() => { suppressThumbnailClickRef.current = false }, 0)
    if (await saveThumbnailGroups(nextGroups)) {
      if (expandedThumbnailGroupId && expandedThumbnailGroupId !== targetGroupId && pdf) {
        const collapsedGroup = thumbnailGroups.find((group) => group.id === expandedThumbnailGroupId)
        if (collapsedGroup) setThumbnailPagesExcluded(pdf, collapsedGroup.pageNumbers, true)
      }
      if (expandedThumbnailGroupId === targetGroupId && pdf) setThumbnailPagesExcluded(pdf, pageNumbers, false)
      setThumbnailSelection(null)
      setThumbnailGroupError('')
    }
  }

  function openThumbnailGroupPopover(groupId: string, event: ReactMouseEvent<HTMLButtonElement>) {
    if (suppressThumbnailClickRef.current) {
      suppressThumbnailClickRef.current = false
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const group = thumbnailGroups.find((item) => item.id === groupId)
    if (!group) return
    if (thumbnailGroupPopover?.groupId === groupId) {
      setThumbnailGroupPopover(null)
      return
    }
    const bounds = event.currentTarget.getBoundingClientRect()
    setThumbnailGroupDraft(group.name)
    setThumbnailGroupOrderDraft(thumbnailGroups.map((item) => item.id))
    setThumbnailRailOrderDraft(pdf ? normalizeThumbnailRailOrder(snapshotRef.current?.thumbnailRailOrder, pdf.numPages, thumbnailGroups) : [])
    setThumbnailGroupPopover({ documentId: id, groupId, left: clamp(bounds.left, 8, Math.max(8, window.innerWidth - 280)), top: clamp(bounds.bottom + 6, 8, Math.max(8, window.innerHeight - 360)), mode: 'menu' })
  }

  function changeThumbnailGroupPopoverMode(mode: 'menu' | 'rename' | 'order' | 'rail-order') {
    setThumbnailGroupError('')
    if (mode === 'rail-order' && pdf) setThumbnailRailOrderDraft(normalizeThumbnailRailOrder(snapshotRef.current?.thumbnailRailOrder, pdf.numPages, thumbnailGroups))
    setThumbnailGroupPopover((current) => current ? { ...current, mode } : current)
  }

  function toggleThumbnailLabelGroup(groupId: string) {
    if (thumbnailGroupSaving) return
    const nextExpandedGroupId = expandedThumbnailGroupId === groupId ? null : groupId
    const expandedGroup = thumbnailGroups.find((group) => group.id === nextExpandedGroupId)
    if (expandedGroup && pdf) setThumbnailPagesExcluded(pdf, expandedGroup.pageNumbers, false)
    if (expandedThumbnailGroupId && expandedThumbnailGroupId !== nextExpandedGroupId) {
      const collapsedGroup = thumbnailGroups.find((group) => group.id === expandedThumbnailGroupId)
      if (collapsedGroup && pdf) setThumbnailPagesExcluded(pdf, collapsedGroup.pageNumbers, true)
    }
    setThumbnailGroupState((state) => ({ ...state, expandedGroupId: nextExpandedGroupId }))
  }

  function collapseExpandedThumbnailGroup() {
    if (!expandedThumbnailGroupId) return
    const group = thumbnailGroups.find((item) => item.id === expandedThumbnailGroupId)
    if (group && pdf) setThumbnailPagesExcluded(pdf, group.pageNumbers, true)
    setThumbnailGroupState((state) => ({ ...state, expandedGroupId: null }))
  }

  function startThumbnailDrag(pageNumber: number, event: ReactDragEvent<HTMLButtonElement>) {
    if (thumbnailGroupSaving || !pageRecords.has(pageNumber)) {
      event.preventDefault()
      return
    }
    draggedThumbnailPageRef.current = pageNumber
    draggedThumbnailPagesRef.current = thumbnailPagesForDrag(selectedThumbnailPages, pageNumber)
    setThumbnailDraggingVisuals(draggedThumbnailPagesRef.current, true)
    event.dataTransfer.setData('application/x-doanbogo-page', String(pageNumber))
    event.dataTransfer.setData('application/x-doanbogo-pages', JSON.stringify(draggedThumbnailPagesRef.current))
    event.dataTransfer.setData('text/plain', String(pageNumber))
    event.dataTransfer.effectAllowed = 'move'
    updateThumbnailDropTarget(null)
  }

  function finishThumbnailDrag() {
    setThumbnailDraggingVisuals(draggedThumbnailPagesRef.current, false)
    draggedThumbnailPageRef.current = null
    draggedThumbnailPagesRef.current = []
    updateThumbnailDropTarget(null)
  }

  function thumbnailDragOverLabelGroup(groupId: string, event: ReactDragEvent<HTMLButtonElement>) {
    if (!canDropPagesIntoThumbnailGroup(draggedThumbnailPagesRef.current, groupId)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    updateThumbnailDropTarget('label-group:' + groupId)
    const list = thumbnailGroupListRef.current
    if (list) {
      const bounds = list.getBoundingClientRect()
      if (event.clientX < bounds.left + 28) list.scrollLeft -= 12
      else if (event.clientX > bounds.right - 28) list.scrollLeft += 12
    }
  }

  function dropThumbnailIntoLabelGroup(groupId: string, event: ReactDragEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    updateThumbnailDropTarget(null)
    void movePagesToThumbnailGroupTarget(draggedThumbnailPagesRef.current, groupId)
  }

  function thumbnailDragOverPage(pageNumber: number, event: ReactDragEvent<HTMLButtonElement>) {
    const labelGroupId = thumbnailGroupByPage.get(pageNumber)
    if (labelGroupId) {
      if (!canDropPagesIntoThumbnailGroup(draggedThumbnailPagesRef.current, labelGroupId)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      updateThumbnailDropTarget('label-group:' + labelGroupId)
      return
    }
    if (!canDropPagesOutsideGroups(draggedThumbnailPagesRef.current)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    updateThumbnailDropTarget('outside-page:' + pageNumber)
  }

  function thumbnailDragOverRail(event: ReactDragEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.page-thumbnail, .report-thumbnail, [data-thumbnail-label-drop]')) return
    if (!canDropPagesOutsideGroups(draggedThumbnailPagesRef.current)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    updateThumbnailDropTarget('outside-rail')
  }

  async function ungroupThumbnailPages(pageNumbers: number[]) {
    const movablePages = [...new Set(pageNumbers)].filter((pageNumber) => pageRecords.has(pageNumber) && thumbnailGroupByPage.has(pageNumber))
    if (!movablePages.length || thumbnailGroupSavingRef.current || !canDropPagesOutsideGroups(movablePages)) return
    const nextGroups = removePagesFromThumbnailGroups(thumbnailGroups, movablePages)
    suppressThumbnailClickRef.current = true
    window.setTimeout(() => { suppressThumbnailClickRef.current = false }, 0)
    if (await saveThumbnailGroups(nextGroups)) {
      if (pdf) setThumbnailPagesExcluded(pdf, movablePages, false)
      if (expandedThumbnailGroupId && !nextGroups.some((group) => group.id === expandedThumbnailGroupId) && pdf) {
        setThumbnailGroupState((state) => ({ ...state, expandedGroupId: state.expandedGroupId === expandedThumbnailGroupId ? null : state.expandedGroupId }))
      }
      setThumbnailSelection(null)
      setThumbnailGroupError('')
    }
  }

  function dropThumbnailOnPage(pageNumber: number, event: ReactDragEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    updateThumbnailDropTarget(null)
    const labelGroupId = thumbnailGroupByPage.get(pageNumber)
    if (labelGroupId) void movePagesToThumbnailGroupTarget(draggedThumbnailPagesRef.current, labelGroupId)
    else void ungroupThumbnailPages(draggedThumbnailPagesRef.current)
  }

  function dropThumbnailOutsideLabelGroup(event: ReactDragEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.page-thumbnail, .report-thumbnail, [data-thumbnail-label-drop]')) return
    event.preventDefault()
    event.stopPropagation()
    updateThumbnailDropTarget(null)
    void ungroupThumbnailPages(draggedThumbnailPagesRef.current)
  }

  function renderPageThumbnail(pageNumber: number, nested = false, labelGroupId?: string) {
    const state = pageRecords.get(pageNumber)
    const active = snapshot![snapshot!.activePane].page === pageNumber
    const selected = selectedThumbnailSet.has(pageNumber)
    const railKey = nested ? undefined : 'page:' + pageNumber
    const reorderFeedback = railKey && thumbnailReorderFeedback?.kind === 'rail' && thumbnailReorderFeedback.itemKey === railKey ? ' thumbnail-order-' + thumbnailReorderFeedback.position : ''
    return <div className={'page-thumbnail-entry' + (nested ? ' thumbnail-group-child-entry' : '') + reorderFeedback} key={pageNumber} data-thumbnail-label-drop={labelGroupId} data-thumbnail-rail-item={railKey}>
      {!reportMode && selected && thumbnailSelection?.lastPage === pageNumber && !thumbnailRailScrolling && <button
        type="button"
        className="thumbnail-selection-group-add"
        aria-label={t('그룹 추가')}
        title={t('그룹 추가')}
        disabled={thumbnailGroupSaving}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => { event.stopPropagation(); openThumbnailGroupDialog(selectedThumbnailPages) }}
      ><Plus size={17} /></button>}
      <PdfThumbnail
        pdf={pdf!} pageNumber={pageNumber} active={active} bookmarked={Boolean(state?.bookmarked)} selected={selected} draggable={false}
        dropTarget={thumbnailDropTarget === 'outside-page:' + pageNumber ? 'outside' : undefined}
        disabled={thumbnailGroupSaving} root={thumbnailRailRef}
        onSelect={(event) => handleThumbnailSelect(pageNumber, event)}
        onDragStart={(event) => startThumbnailDrag(pageNumber, event)}
        onDragEnd={finishThumbnailDrag}
        onDragOver={(event) => thumbnailDragOverPage(pageNumber, event)}
        onDrop={(event) => dropThumbnailOnPage(pageNumber, event)}
        onPointerDown={(event) => beginThumbnailTouch(pageNumber, event)}
        onPointerMove={moveThumbnailTouch}
        onPointerUp={finishThumbnailTouch}
        onPointerCancel={(event) => finishThumbnailTouch(event, true)}
        onLostPointerCapture={(event) => finishThumbnailTouch(event, true)}
      />
    </div>
  }

  function renderThumbnailItem(item: PageThumbnailItem, nested = false, labelGroupId?: string): ReactNode {
    if (item.type === 'page') return renderPageThumbnail(item.pageNumber, nested, labelGroupId)
    const railKey = 'group:' + item.groupId
    const reorderFeedback = thumbnailReorderFeedback?.kind === 'rail' && thumbnailReorderFeedback.itemKey === railKey ? ' thumbnail-order-' + thumbnailReorderFeedback.position : ''
    return <div className={'thumbnail-rail-group-block' + reorderFeedback} data-thumbnail-rail-item={railKey} key={'label-' + item.groupId}>
      <div className="page-thumbnail-entry thumbnail-label-group-entry">
        <button
          type="button"
          className="thumbnail-label-group-name"
          data-thumbnail-group-settings={item.groupId}
          aria-haspopup="dialog"
          aria-expanded={thumbnailGroupPopover?.groupId === item.groupId}
          aria-label={t('그룹 설정: {name}', { name: item.name })}
          title={item.name}
          onClick={(event) => openThumbnailGroupPopover(item.groupId, event)}
        >{thumbnailGroupLabel(item.name)}</button>
        <button
          type="button"
          className={'thumbnail-label-group-card' + (item.expanded ? ' expanded' : '') + (thumbnailDropTarget === 'label-group:' + item.groupId ? ' drop-target' : '')}
          data-thumbnail-label-drop={item.groupId}
          aria-label={t('그룹 {name}, 페이지 {count}개', { name: item.name, count: item.pageNumbers.length }) + '. ' + t('길게 눌러 순서 변경')}
          aria-expanded={item.expanded}
          title={t('그룹 {name}, 페이지 {count}개', { name: item.name, count: item.pageNumbers.length }) + ' · ' + t('길게 눌러 순서 변경')}
          disabled={thumbnailGroupSaving}
          onClick={() => toggleThumbnailLabelGroup(item.groupId)}
          onDragOver={(event) => thumbnailDragOverLabelGroup(item.groupId, event)}
          onDrop={(event) => dropThumbnailIntoLabelGroup(item.groupId, event)}
          onPointerDown={(event) => {
            const sourceElement = event.currentTarget.closest<HTMLElement>('[data-thumbnail-rail-item]') ?? event.currentTarget
            if (thumbnailRailRef.current) beginThumbnailReorder('rail', railKey, event, thumbnailRailRef.current, sourceElement)
          }}
          onPointerMove={moveThumbnailReorder}
          onPointerUp={finishThumbnailReorder}
          onPointerCancel={(event) => finishThumbnailReorder(event, true)}
          onLostPointerCapture={(event) => finishThumbnailReorder(event, true)}
        >
          <span className="thumbnail-label-group-image"><Files size={21} /><small>{t('{count}개 페이지', { count: item.pageNumbers.length })}</small></span>
        </button>
      </div>
      {item.expanded && <div className="thumbnail-group-children" role="group" aria-label={t('그룹 {name}의 페이지', { name: item.name })}>
        {item.children.map((child) => renderThumbnailItem(child, true, item.groupId))}
      </div>}
    </div>
  }

  const timerPortalTarget = loadError?.id === id || suspended || loading || loadedId !== id || !pdf || !snapshot ? null : timerPortalHost
  const timerElement = <DocumentWorkTimer key={id + ':' + timerSessionKey} documentId={id} initialTotalWorkTimeMs={documentWorkTimeMs} initialWorkTimeDays={documentWorkTimeDays} initialTodayWorkDate={todayWorkDate} initialTodayWorkTimeMs={todayWorkTimeMs} portalTarget={timerPortalTarget} counterMiniBarLayout={!reportMode} minimized={false} onErrorChange={onTimerErrorChange} onWorkTimeChange={onTimerWorkTimeChange} onTodayWorkTimeChange={onTimerTodayWorkTimeChange} onUnsavedChange={onTimerUnsavedChange} onSavingChange={onTimerSavingChange} onClockChange={onTimerClockChange} recordPanelOpen={workTimeRecordOpen} onRecordPanelOpenChange={onWorkTimeRecordOpenChange} onRecordPanelBlockingChange={onWorkTimePanelBlockingChange} />
  const requestReportExit = () => {
    if (timerSaving) return
    if (timerHasUnsaved) {
      setExitPromptTarget('report')
      setExitPromptOpen(true)
      return
    }
    setSearchParams({ report: '1' })
  }
  if (loadError?.id === id) return <>
    {timerElement}
    <main className="viewer-state"><div className="viewer-error-icon"><X size={22} /></div><h1>{documentKind === 'photos' ? t('사진 폴더를 열지 못했습니다') : t('PDF를 열지 못했습니다')}</h1><p>{loadError.message}</p><button className="primary-button" onClick={requestPdfResume}>{t('다시 시도')}</button><button className="secondary-button" disabled={timerSaving || viewerExitSaving} onClick={() => void requestViewerExit()}>{t('저장하고 나가기')}</button></main>
    {viewerExitSaving && <div className="modal-backdrop viewer-exit-modal" role="presentation"><section className="modal-card" role="alertdialog" aria-modal="true" aria-live="polite"><div className="modal-heading"><h2>{t('저장하는 중…')}</h2></div><p>{t('저장하고 나가기')}</p></section></div>}
    {viewerExitError && <div className="modal-backdrop viewer-exit-modal" role="presentation"><section className="modal-card" role="alertdialog" aria-modal="true"><div className="modal-heading"><h2>{t('저장 오류')}</h2></div><p role="alert">{viewerExitError}</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setViewerExitError('')}>{t('계속 작업')}</button><button type="button" className="primary-button" onClick={() => void requestViewerExit()}>{t('다시 시도')}</button></div></section></div>}
  </>
  if (suspended || loading || loadedId !== id) return <>{timerElement}<BrandLoading kind="pdf" requestId={'pdf:' + id + ':' + pdfOpenCycle} layout="screen" messageOverride={suspendError ? translateMessage(suspendError) : undefined} /></>
  if (!pdf || !snapshot) return timerElement

  return (
    <>
    {timerElement}
    <main ref={viewerShellRef} className={'viewer-shell' + (reportMode ? ' report-mode' : '') + (focusView && !reportMode ? ' focus-view' : '') + (thumbnailCollapsed ? ' thumbnail-collapsed' : '') + (selectedThumbnailPages.length > 0 || thumbnailGroupError ? ' thumbnail-feedback-visible' : '') + (counterPanelVisible && !reportMode ? ' counter-panel-visible' : '')} onContextMenu={reportMode ? undefined : preventViewerContextMenu}>
      {suspendError && <div className="viewer-save-warning" role="alert"><span>{translateMessage(suspendError)}</span><button type="button" aria-label={t("저장 알림 닫기")} onClick={() => setSuspendError('')}><X size={14} /></button></div>}
      {annotationLimitNotice && <div className="viewer-limit-notice" role="status" aria-live="polite">{annotationLimitNotice}</div>}
      {showZoomHint && !reportMode && <aside className="viewer-zoom-hint" role="status"><span>{t("마우스 휠로 확대 · 이동 도구에서 드래그로 이동")}</span><button type="button" aria-label={t("확대·이동 안내 닫기")} onClick={() => setShowZoomHint(false)}><X size={15} /></button></aside>}
      {focusView && !reportMode && <button ref={focusRestoreButtonRef} type="button" className="viewer-focus-restore" aria-label={t('집중 보기 끄기')} title={t('집중 보기 끄기')} onClick={toggleFocusView}><Maximize2 size={20} /><span>{t('집중 보기 끄기')}</span></button>}
      <header className="viewer-header">
        <div className="viewer-brand"><img src={yyLogo} alt={t("도안보고 로고")} /><BrandWordmark /></div>
        <button className="viewer-back" aria-label={t('저장하고 나가기')} disabled={timerSaving || viewerExitSaving} onClick={() => void requestViewerExit()}><ArrowLeft size={20} /><span>{t('저장하고 나가기')}</span></button>
        <div className="viewer-title"><div className="viewer-title-name"><button type="button" className="viewer-title-name-button" title={displayDocumentName} onClick={() => { setRenameDraft(displayDocumentName); setRenameError(''); setRenameDialog(true) }}><strong>{displayDocumentName}</strong></button><button type="button" className="viewer-title-edit" aria-label={t("이름 변경")} title={t("이름 변경")} onClick={() => { setRenameDraft(displayDocumentName); setRenameError(''); setRenameDialog(true) }}><Pencil size={14} /></button></div>{reportMode && <span>{t('뜨개보고서')}</span>}</div>
        <div className="viewer-header-actions">
          {!reportMode && <>
            <a className="viewer-header-support-link" href="https://buymeacoffee.com/knitpeek" target="_blank" rel="noopener noreferrer" aria-label={t('실 한 볼 선물하기')} title={t('실 한 볼 선물하기')}><img className="viewer-support-icon" src={yarnGiftIcon} alt="" aria-hidden="true" /><span>{t('실 한 볼 선물하기')}</span></a>
            <div className="viewer-header-history" role="group" aria-label={t('실행 취소') + ' / ' + t('다시 실행')}>
              <button type="button" className="viewer-action viewer-header-icon-action" aria-label={t('실행 취소')} title={t('실행 취소')} disabled={!canUndo} onClick={() => undoRedo('undo')}><Undo2 size={18} /></button>
              <button type="button" className="viewer-action viewer-header-icon-action" aria-label={t('다시 실행')} title={t('다시 실행')} disabled={!canRedo} onClick={() => undoRedo('redo')}><Redo2 size={18} /></button>
            </div>
            <button ref={viewerTutorialHelpRef} type="button" className="viewer-action viewer-tutorial-help" aria-label={t('뷰어 사용법')} title={t('뷰어 사용법')} disabled={tutorialBlocked} onClick={startViewerTutorial}><CircleHelp size={18} /><span>{t('뷰어 사용법')}</span></button>
            {patternGuideEnabled && <button ref={patternGuideButtonRef} type="button" className="viewer-action viewer-pattern-guide-toggle" aria-label={t('단별 안내')} title={t('단별 안내')} onClick={(event) => { openPatternGuideSheet(event.currentTarget) }}><ListChecks size={18} aria-hidden="true" /><span>{t('단별 안내')}</span></button>}
            <button data-viewer-tutorial-target="split" className={'viewer-action viewer-split-toggle ' + (snapshot.split ? 'selected' : '')} aria-label={snapshot.split ? t('한 영역 보기') : t('두 영역 보기')} title={snapshot.split ? t('한 영역 보기') : t('두 영역 보기')} aria-pressed={snapshot.split} onClick={toggleSplit}><Columns2 size={18} /><span>{snapshot.split ? t('한 영역 보기') : t('두 영역 보기')}</span></button>
            <button ref={desktopFocusTriggerRef} type="button" className={'viewer-action viewer-focus-toggle' + (focusView ? ' selected' : '')} data-focus-view-trigger data-viewer-tutorial-target="focus" aria-label={t('집중 보기 켜기')} title={t('집중 보기 켜기')} aria-pressed={focusView} disabled={focusViewBlocked} onClick={toggleFocusView}><Minimize2 size={19} /></button>
            <div className="viewer-header-more-anchor">
              <button ref={headerMoreTriggerRef} type="button" className="viewer-action viewer-header-more" aria-label={t('더보기')} title={t('더보기')} aria-haspopup="menu" aria-expanded={headerMoreOpen} onClick={() => setHeaderMoreOpen((open) => !open)}><MoreHorizontal size={20} /></button>
              {headerMoreOpen && <div ref={headerMorePanelRef} className="viewer-compact-menu viewer-header-menu" role="menu" aria-label={t('더보기')}>
                <button type="button" role="menuitem" disabled={!canRedo} onClick={() => { setHeaderMoreOpen(false); undoRedo('redo') }}><Redo2 size={18} /><span>{t('다시 실행')}</span></button>
                <button type="button" role="menuitem" data-viewer-tutorial-target="split" className={snapshot.split ? 'selected' : ''} aria-pressed={snapshot.split} onClick={() => { setHeaderMoreOpen(false); toggleSplit() }}><Columns2 size={18} /><span>{snapshot.split ? t('한 영역 보기') : t('두 영역 보기')}</span></button>
                <button type="button" role="menuitem" data-focus-view-trigger data-viewer-tutorial-target="focus" disabled={focusViewBlocked} onClick={toggleFocusView}><Minimize2 size={18} /><span>{t('집중 보기 켜기')}</span></button>
                <button type="button" role="menuitem" disabled={!pdf || Boolean(recognitionRescanPages[activePage])} onClick={() => { setHeaderMoreOpen(false); retryPageRecognition(activePage) }}><ScanLine size={18} /><span>{t('QR·링크 다시 검사')}</span></button>
                <a className="viewer-support-link" role="menuitem" href="https://buymeacoffee.com/knitpeek" target="_blank" rel="noopener noreferrer" onClick={() => setHeaderMoreOpen(false)}><img className="viewer-support-icon" src={yarnGiftIcon} alt="" aria-hidden="true" /><span>{t('실 한 볼 선물하기')}</span></a>
              </div>}
            </div>
          </>}
          {reportMode && <button className="viewer-action" onClick={() => setSearchParams({})}><ArrowLeft size={16} /><span>{t("도안으로 돌아가기")}</span></button>}
        </div>
      </header>
      {!reportMode && !focusView && viewerAdBannerVisible && <div className="viewer-ad-banner" style={{ backgroundImage: `url(${viewerAdBannerImage})` }}>
        <a className="viewer-ad-banner-link" href="mailto:knitpeek.cs@gmail.com" aria-label={t('브랜드 소개하기')} title={t('브랜드 소개하기')}>{t('브랜드 소개하기')}</a>
      </div>}
      <section className={'pdf-work-area' + (reportMode ? ' report-work-area' : '')}>
        <div className={'pdf-document-area ' + (reportMode ? '' : snapshot.split ? (orientation === 'wide' ? 'split-wide' : 'split-tall') : 'single-pane')} ref={areaRef}>
        {reportMode ? <KnittingReport documentId={id} fileName={documentName} pageCount={pdf.numPages} totalWorkTimeMs={documentWorkTimeMs} workTimeDays={documentWorkTimeDays} onAddWorkTime={addViewerWorkTime} onBack={() => setSearchParams({})} /> : snapshot.split ? <>
          <div className="split-section" style={orientation === 'wide' ? { flex: '0 0 ' + splitBasis(displayedRatio) } : { width: '100%', flex: '0 0 ' + splitBasis(displayedRatio) }}>{renderPane('primary', snapshot.primary, snapshot.activePane === 'primary')}</div>
          <button className={'split-divider ' + orientation} aria-label={t("영역 크기 조정")} onPointerDown={beginDivider} onPointerMove={moveDivider} onPointerUp={finishDivider} onPointerCancel={finishDivider} onLostPointerCapture={finishDivider}><span /></button>
          <div className="split-section split-section-secondary" style={orientation === 'wide' ? { flex: '0 0 ' + splitBasis(1 - displayedRatio) } : { width: '100%', flex: '0 0 ' + splitBasis(1 - displayedRatio) }}>{renderPane('secondary', snapshot.secondary, snapshot.activePane === 'secondary')}</div>
        </> : renderPane(snapshot.activePane, snapshot[snapshot.activePane], true)}
        {!reportMode && viewerTutorial?.mode === 'steps' && viewerTutorial.step === 2 && <div className="viewer-tutorial-progress-example" aria-hidden="true" />}
        </div>
        {!reportMode && counterPanelVisible && <CounterPanel snapshot={snapshot} counters={counters} timerLinkMode={counterTimerMode} counterPanelRequest={counterPanelRequest} onChange={updateCounterPanel} onUndo={undoCounterAction} onRepeatStep={stepRepeatCounterAction} onCounterStep={stepAuxiliaryCounterAction} counterActionSaving={counterActionSaving} onSettingsSave={saveCounterSettings} onTimerLinkModeChange={changeCounterTimerLinkMode} onSnapshotUpdate={updateCounterSnapshot} triggerRef={counterPanelFocusRef} onCounterAdded={revealFooterCounter} onSavingChange={changeCounterSettingsSaving} onOpenPatternGuide={patternGuideEnabled ? openPatternGuideSheet : undefined} patternGuide={snapshot.patternGuide} onClose={() => { setSavedCounterSession({ documentId: id, visible: false }); setCounterSettingsSaving(false) }} />}
      </section>
      {patternGuideEnabled && !reportMode && snapshot.patternGuide && patternView && <PatternGuideBar guide={snapshot.patternGuide} view={patternView} compact={focusView} disabled={counterActionSaving || counterSettingsSaving} onSwitchPart={switchPatternGuidePart} onMoveToRow={movePatternGuideRow} onEdit={() => openPatternGuideSheet()} />}
      {patternGuideEnabled && !reportMode && patternSheetOpen && <PatternGuideSheet documentId={id} guide={snapshot.patternGuide} counters={counters} mainCounterId={mainCounter?.id} onSave={savePatternGuide} onClose={closePatternGuideSheet} />}
      <section className={'viewer-footer' + (thumbnailCollapsed ? ' thumbnail-collapsed' : '')}>
        {!reportMode && counterAlertPending && <CounterAlertToast key={`${id}:${currentCounterAlerts.key}`} alerts={currentCounterAlerts.alerts} counters={counters} />}
        <div className="viewer-footer-control-row">
        {!reportMode && <div className="viewer-footer-work-tools" role="group" aria-label={t('카운터')}>
          <div className="viewer-footer-work-main">
            {mainCounter && <div className="viewer-footer-work-counter" style={{ '--counter-color': mainCounter.color } as CSSProperties}>
              <span className="viewer-footer-work-aux-color" style={{ background: mainCounter.color }} aria-hidden="true" />
              <button type="button" className="viewer-footer-work-counter-name" aria-label={`${mainCounter.name} · ${t('설정 수정')}`} title={mainCounter.name} disabled={counterSettingsSaving} onClick={(event) => { counterPanelFocusRef.current = event.currentTarget; requestCounterPanelAction('edit', mainCounter.id) }}>{counterFooterName(mainCounter.name)}</button>
              <div className="viewer-footer-work-stepper" role="group" aria-label={mainCounter.name}>
                <button type="button" className="viewer-mini-counter-step" aria-label={t('이전 단으로 되돌리기')} title={t('이전 단으로 되돌리기')} disabled={mainCounterBackRow < 1} onClick={() => {
                  afterCounterSave(() => stepMainCounterBack(mainCounter.id))
                }}><Minus size={18} /></button>
                {counterRowEditing
                  ? <input ref={counterRowInputRef} className="viewer-mini-counter-row-input" aria-label={t('단 번호 입력')} type="number" inputMode="numeric" min="1" max={MAX_COUNTER_ROW} step="1" autoFocus disabled={counterActionSaving} value={counterRowDraft} onChange={(event) => setCounterRowDraft(event.currentTarget.value)} onBlur={() => { if (skipCounterRowBlurRef.current) { skipCounterRowBlurRef.current = false; return } finishCounterRowEdit() }} onKeyDown={(event) => {
                    if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
                    if (event.key === 'Escape') { event.preventDefault(); skipCounterRowBlurRef.current = true; setCounterRowDraft(String(mainCounter.value)); setCounterRowEditing(false); event.currentTarget.blur() }
                  }} />
                  : <button type="button" className="viewer-mini-counter-row" aria-label={`${t('현재 단 입력')} ${formatNumber(mainCounter.value)} ${counterSideForRow(mainCounter, mainCounter.value).toUpperCase()}`} title={t('현재 단 입력')} disabled={counterActionSaving} onClick={beginCounterRowEdit}><strong><AnimatedNumber value={mainCounter.value} format={formatNumber} resetKey={id} aria-hidden="true" /></strong><small>{counterSideForRow(mainCounter, mainCounter.value).toUpperCase()}</small></button>}
                <button type="button" className="viewer-mini-counter-step" aria-label={t('현재 단 완료 후 다음 단으로 이동')} title={t('현재 단 완료 후 다음 단으로 이동')} disabled={mainCounter.goalCompleted === true || mainCounter.value >= MAX_COUNTER_ROW && mainCounter.goalRow !== mainCounter.value} onClick={() => afterCounterSave(() => advanceCounterGroup(mainCounter.id))}><Plus size={18} /></button>
              </div>
            </div>}
            <div className="viewer-footer-work-aux-list" role="group" aria-label={t('보조 카운터')} onWheel={(event) => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) event.currentTarget.scrollLeft += event.deltaY }}>
              {auxiliaryCounters.map((counter) => {
                const repeatProgress = counter.kind === 'repeat' ? repeatCounterProgress(counter) : null
                const repeatBlock = counter.kind === 'repeat' ? repeatCounterStepBlock(counters, counter.id, 1) : null
                const decreaseDisabled = counter.kind === 'simple' ? counter.value <= 1 : counter.kind === 'task' ? (counter.completedCount ?? 0) <= 0 : counter.kind === 'repeat' ? counter.value <= 0 : false
                const increaseDisabled = counter.kind === 'task' ? (counter.completedCount ?? 0) >= (counter.total ?? 0) : counter.kind === 'repeat' ? repeatProgress?.complete === true || Boolean(repeatBlock) : false
                const linkedRepeat = counter.kind === 'repeat' && Boolean(counter.repeatLinkedToId)
                const waiting = counterProgressState(counters, counter).kind === 'waiting'
                const step = (direction: -1 | 1) => afterCounterSave(() => counter.kind === 'repeat' ? stepRepeatCounterAction(counter.id, direction) : stepAuxiliaryCounterAction(counter.id, direction))
                return <div className="viewer-footer-work-aux-counter" data-counter-id={counter.id} style={{ '--counter-color': counter.color } as CSSProperties} key={counter.id}>
                  <span className="viewer-footer-work-aux-color" style={{ background: counter.color }} aria-hidden="true" />
                  <button type="button" className="viewer-footer-work-counter-name" aria-label={`${counter.name} · ${t('설정 수정')}`} title={counter.name} disabled={counterSettingsSaving} onClick={(event) => { counterPanelFocusRef.current = event.currentTarget; requestCounterPanelAction('edit', counter.id) }}>{counterFooterName(counter.name)}</button>
                  <div className="viewer-footer-work-stepper" role="group" aria-label={counter.name}>
                    {!linkedRepeat && <CounterStepButton className="viewer-mini-counter-step" label={`${counter.name} · ${t('보조 카운터 줄이기')}`} disabled={counterActionSaving || waiting || decreaseDisabled} onStep={() => step(-1)}><Minus size={18} /></CounterStepButton>}
                    <span className="viewer-footer-work-value"><span className="viewer-footer-work-value-content">
                      {counter.kind === 'simple' ? <AnimatedNumber value={counter.value} format={formatNumber} resetKey={`${id}-${counter.id}`} /> : <CounterProgress counters={counters} counter={counter} />}
                    </span></span>
                    {!linkedRepeat && <CounterStepButton className="viewer-mini-counter-step" label={`${counter.name} · ${t('보조 카운터 늘리기')}`} title={repeatBlock ? repeatCounterBlockLabel(repeatBlock) ?? undefined : undefined} disabled={counterActionSaving || waiting || increaseDisabled} onStep={() => step(1)}><Plus size={18} /></CounterStepButton>}
                  </div>
                </div>
              })}
            </div>
          </div>
          <div className="viewer-footer-work-secondary">
            <button ref={counterPanelFocusRef} type="button" data-viewer-tutorial-target="counter-manage" className="viewer-footer-work-manage" aria-label={t('카운터 관리')} title={t('카운터 관리')} aria-pressed={counterPanelVisible} disabled={counterSettingsSaving} onClick={(event) => { counterPanelFocusRef.current = event.currentTarget; setCounterPanelRequest({ id: 0, action: 'add' }); setSavedCounterSession({ documentId: id, visible: !counterPanelVisible }) }}><Settings2 size={18} />{counterAlertPending && <i className="counter-notification-dot" aria-hidden="true" />}</button>
            <div className="viewer-footer-work-timer" data-viewer-tutorial-target="timer" role="group" aria-label={t('작업 타이머')}><div className="viewer-timer-portal-host" ref={setTimerPortalHost} /></div>
            <div className="viewer-footer-page-navigation" role="group" aria-label={t('페이지')}>
              <button type="button" className="viewer-page-control-button" aria-label={t('이전')} title={t('이전')} disabled={activeVisiblePageIndex <= 0} onClick={() => navigateVisiblePage(-1)}><ChevronLeft size={18} /></button>
              <span className="viewer-footer-page-count" title={t('페이지') + ' ' + activePage + ' / ' + pdf.numPages}><AnimatedNumber value={activePage} format={formatNumber} resetKey={id} /> / {formatNumber(pdf.numPages)}</span>
              <button type="button" className="viewer-page-control-button" aria-label={t('다음')} title={t('다음')} disabled={activeVisiblePageIndex < 0 || activeVisiblePageIndex >= visiblePageNumbers.length - 1} onClick={() => navigateVisiblePage(1)}><ChevronRight size={18} /></button>
            </div>
          </div>
        </div>}
        </div>


        <div id={thumbnailContentId} className="thumbnail-content" hidden={focusView}>
        {!focusView && <>
        <div className="thumbnail-group-section">
          <div className="thumbnail-group-picker">
            <button type="button" className="thumbnail-group-add" data-viewer-tutorial-target="page-groups" disabled={thumbnailGroupSaving} aria-label={t('그룹 추가')} title={t('그룹 추가')} onClick={() => openThumbnailGroupDialog()}><Plus size={15} aria-hidden="true" /><span>{t('그룹 추가')}</span></button>
            <div className="thumbnail-group-list" ref={thumbnailGroupListRef} aria-label={t('썸네일 그룹')}>
            {thumbnailGroups.map((group) => <button
              type="button"
              key={group.id}
              className={'thumbnail-group-label' + (thumbnailDropTarget === 'label-group:' + group.id ? ' drop-target' : '') + (expandedThumbnailGroupId === group.id ? ' expanded' : '') + (thumbnailReorderFeedback?.kind === 'labels' && thumbnailReorderFeedback.itemKey === 'group:' + group.id ? ' thumbnail-order-' + thumbnailReorderFeedback.position : '')}
              data-thumbnail-group-settings={group.id}
              data-thumbnail-label-drop={group.id}
              data-thumbnail-order-label={group.id}
              aria-label={t('그룹 설정: {name}, 페이지 {count}개', { name: group.name, count: group.pageNumbers.length }) + '. ' + t('길게 눌러 순서 변경')}
              aria-haspopup="dialog"
              aria-expanded={thumbnailGroupPopover?.groupId === group.id}
              title={group.name + ' · ' + t('{count}개 페이지', { count: group.pageNumbers.length }) + ' · ' + t('길게 눌러 순서 변경')}
              disabled={thumbnailGroupSaving}
              onClick={(event) => openThumbnailGroupPopover(group.id, event)}
              onDragOver={(event) => thumbnailDragOverLabelGroup(group.id, event)}
              onDrop={(event) => dropThumbnailIntoLabelGroup(group.id, event)}
              onPointerDown={(event) => {
                if (thumbnailGroupListRef.current) beginThumbnailReorder('labels', 'group:' + group.id, event, thumbnailGroupListRef.current, event.currentTarget)
              }}
              onPointerMove={moveThumbnailReorder}
              onPointerUp={finishThumbnailReorder}
              onPointerCancel={(event) => finishThumbnailReorder(event, true)}
              onLostPointerCapture={(event) => finishThumbnailReorder(event, true)}
            ><span>{thumbnailGroupLabel(group.name)}</span><small>{group.pageNumbers.length}</small></button>)}
            </div>
          </div>
          {!reportMode && <div className="thumbnail-group-controls">
            <div className="viewer-footer-controls">
              <div className="viewer-footer-primary-controls">
                <div className="viewer-footer-zoom-controls" role="group" aria-label={t('축소') + ' / ' + t('확대')}>
                  <button type="button" className="viewer-page-control-button" aria-label={t("축소")} title={t("축소")} disabled={activeZoom <= ZOOM_LEVELS[0]} onClick={() => changePane(snapshot.activePane, (pane) => ({ ...pane, zoom: stepZoomLevel(pane.zoom, -1) }), true)}><Minus size={17} /></button>
                  <span className="viewer-footer-zoom" title={Math.round(activeZoom * 100) + '%'}><AnimatedNumber value={Math.round(activeZoom * 100)} format={(value) => `${formatNumber(value)}%`} resetKey={`${id}-${snapshot.activePane}`} /></span>
                  <button type="button" className="viewer-page-control-button" aria-label={t("확대")} title={t("확대")} disabled={activeZoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]} onClick={() => changePane(snapshot.activePane, (pane) => ({ ...pane, zoom: stepZoomLevel(pane.zoom, 1) }), true)}><Plus size={17} /></button>
                  <button type="button" className="viewer-page-control-button" aria-label={t("화면 맞춤")} title={t("100% 확대와 페이지 중앙으로 맞춤")} onClick={() => changePane(snapshot.activePane, (pane) => ({ ...pane, zoom: 1, centerX: 0.5, centerY: 0.5 }), true)}><Maximize2 size={16} /></button>
                </div>
                <button type="button" data-viewer-tutorial-target="rotate" className="viewer-page-control-button" aria-label={t('시계 방향 90도 회전')} title={t('90도 회전 · 현재 {angle}도', { angle: activeRotation })} disabled={!pageWorks[activePage]} onClick={() => rotatePage(snapshot.activePane, activePage)}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 16a8 8 0 1 1 14-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><path d="m16 8 3.2 2.3L20 6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><text x="11" y="20" fill="currentColor" fontSize="8" fontWeight="700" fontFamily="sans-serif">90°</text></svg></button>
                <button type="button" className={'viewer-page-control-button viewer-footer-bookmark' + (isBookmarked ? ' selected' : '')} aria-label={isBookmarked ? t('북마크 해제') : t('북마크')} title={isBookmarked ? t('북마크 해제') : t('북마크')} aria-pressed={isBookmarked} onClick={() => void toggleBookmark()}><Bookmark size={17} fill={isBookmarked ? 'currentColor' : 'none'} /></button>
              </div>
            </div>
            <div className="viewer-footer-mobile-controls">
              <div className="viewer-mobile-menu-anchor">
                <button ref={zoomMenuTriggerRef} type="button" className="viewer-mobile-zoom-trigger" aria-haspopup="menu" aria-expanded={zoomMenuOpen} aria-label={t('확대 배율 {zoom}%', { zoom: Math.round(activeZoom * 100) })} title={t('확대 배율 {zoom}%', { zoom: Math.round(activeZoom * 100) })} onClick={() => setZoomMenuOpen((open) => !open)}><ZoomIn className="viewer-mobile-zoom-icon" size={20} aria-hidden="true" /><AnimatedNumber value={Math.round(activeZoom * 100)} format={(value) => `${formatNumber(value)}%`} resetKey={`${id}-${snapshot.activePane}`} aria-hidden="true" /></button>
                {zoomMenuOpen && <div ref={zoomMenuPanelRef} className="viewer-compact-menu viewer-zoom-menu" role="menu" aria-label={t('확대 배율 {zoom}%', { zoom: Math.round(activeZoom * 100) })}>
                  <div className="viewer-zoom-presets" role="group" aria-label={t('확대 배율 {zoom}%', { zoom: Math.round(activeZoom * 100) })}>
                    {ZOOM_LEVELS.map((zoom) => <button key={zoom} type="button" role="menuitemradio" aria-checked={Math.abs(activeZoom - zoom) < 0.0001} aria-label={t('확대 배율 {zoom}%', { zoom: zoom * 100 })} className={Math.abs(activeZoom - zoom) < 0.0001 ? 'selected' : ''} onClick={() => { changePane(snapshot.activePane, (pane) => ({ ...pane, zoom }), true); setZoomMenuOpen(false) }}>{zoom * 100}%</button>)}
                  </div>
                  <button type="button" role="menuitem" aria-label={t('화면 맞춤')} title={t('100% 확대와 페이지 중앙으로 맞춤')} onClick={() => { changePane(snapshot.activePane, (pane) => ({ ...pane, zoom: 1, centerX: 0.5, centerY: 0.5 }), true); setZoomMenuOpen(false) }}><Maximize2 size={18} /><span>{t('화면 맞춤')}</span></button>
                </div>}
              </div>
              <div className="viewer-mobile-menu-anchor">
                <button ref={footerMoreTriggerRef} type="button" className="viewer-page-control-button" aria-label={t('더보기')} title={t('더보기')} aria-haspopup="menu" aria-expanded={footerMoreOpen} onClick={() => setFooterMoreOpen((open) => !open)}><MoreHorizontal size={20} /></button>
                {footerMoreOpen && <div ref={footerMorePanelRef} className="viewer-compact-menu viewer-footer-more-menu" role="menu" aria-label={t('더보기')}>
                  <button type="button" role="menuitem" data-viewer-tutorial-target="rotate" disabled={!pageWorks[activePage]} onClick={() => { setFooterMoreOpen(false); rotatePage(snapshot.activePane, activePage) }}><RefreshCw size={18} /><span>{t('시계 방향 90도 회전')}</span></button>
                  <button type="button" role="menuitem" className={isBookmarked ? 'selected' : ''} aria-pressed={isBookmarked} onClick={() => { setFooterMoreOpen(false); void toggleBookmark() }}><Bookmark size={18} fill={isBookmarked ? 'currentColor' : 'none'} /><span>{isBookmarked ? t('북마크 해제') : t('북마크')}</span></button>
                  <button type="button" role="menuitem" className={!thumbnailCollapsed ? 'selected' : ''} aria-pressed={!thumbnailCollapsed} onClick={() => { setFooterMoreOpen(false); toggleThumbnailAccordion() }}>{thumbnailCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}<span>{thumbnailCollapsed ? t('썸네일 펼치기') : t('썸네일 접기')}</span></button>
                  <button type="button" role="menuitem" disabled={!pdf || Boolean(recognitionRescanPages[activePage])} onClick={() => { setFooterMoreOpen(false); retryPageRecognition(activePage) }}><ScanLine size={18} /><span>{t('QR·링크 다시 검사')}</span></button>
                </div>}
              </div>
            </div>
          </div>}
          <button type="button" className="thumbnail-accordion-button" aria-expanded={!thumbnailCollapsed} aria-controls={thumbnailContentId} aria-label={thumbnailCollapsed ? t('썸네일 펼치기') : t('썸네일 접기')} title={thumbnailCollapsed ? t('썸네일 펼치기') : t('썸네일 접기')} onClick={toggleThumbnailAccordion}>
            {thumbnailCollapsed ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
          </button>
        </div>
        {!thumbnailCollapsed && <>
        <div className={'page-thumbnail-strip' + (thumbnailDropTarget === 'outside-rail' ? ' drop-target-outside' : '')} aria-label={t("모든 페이지 썸네일")} ref={thumbnailRailRef} onScroll={handleThumbnailScroll} onDragOver={thumbnailDragOverRail} onDrop={dropThumbnailOutsideLabelGroup} onDragLeave={(event) => { const nextTarget = event.relatedTarget; if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return; updateThumbnailDropTarget(null) }}
          onClick={(event) => {
            if (!expandedThumbnailGroupId) return
            if ((event.target as HTMLElement).closest('.page-thumbnail, .report-thumbnail, [data-thumbnail-label-drop], [data-thumbnail-group-settings]')) return
            collapseExpandedThumbnailGroup()
          }}
          onWheel={(event) => {
            if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
            const rail = event.currentTarget
            const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rail.clientWidth : 1)
            rail.scrollLeft += delta
          }}
          onPointerDown={beginThumbnailMouseDrag} onPointerMove={moveThumbnailMouseDrag}
          onPointerUp={finishThumbnailMouseDrag} onPointerCancel={finishThumbnailMouseDrag} onLostPointerCapture={finishThumbnailMouseDrag}
          onDragStart={(event) => { if (!(event.target as HTMLElement).closest('.page-thumbnail[draggable="true"]')) event.preventDefault() }}
          onClickCapture={(event) => {
            if (!suppressThumbnailClickRef.current) return
            suppressThumbnailClickRef.current = false
            event.preventDefault()
            event.stopPropagation()
          }}
        >
          {thumbnailItems.map((item) => renderThumbnailItem(item))}
          <ViewerPageAdd documentId={id} pageCount={pdf.numPages} disabled={timerSaving || reportMode} onAdded={reopenAfterPagesAdded} onPickerOpenChange={handlePagePickerOpenChange} {...(addedPageCount > 0 ? { removableLastPage: pdf.numPages, onRemoveLast: removeLastAddedPageAction } : {})} />
          <button data-viewer-tutorial-target="report" className={'report-thumbnail' + (reportMode ? ' active' : '')} aria-label={t("뜨개보고서 열기")} aria-current={reportMode ? 'page' : undefined} disabled={timerSaving} onClick={requestReportExit}>
            <span className="report-thumbnail-icon">+<i>7</i></span><strong>{t("뜨개보고서")}</strong><small>{t("보고서 보기")}</small>
          </button>
        </div>
        {(selectedThumbnailPages.length > 0 || thumbnailGroupError) && <div className="thumbnail-selection-feedback">
          {selectedThumbnailPages.length > 0 && <span>{selectedThumbnailPages.length}{t("개 페이지 선택")}</span>}
          {thumbnailGroupError && <span role="alert">{thumbnailGroupError}</span>}
        </div>}
        </>}
        </>}
        </div>
      </section>
      <div className="viewer-floating-layer">
        {reportMode && <div className="viewer-floating-bar viewer-timer-bar" style={{ display: 'none' }} aria-hidden="true"><div className="viewer-timer-portal-host" ref={setTimerPortalHost} /></div>}
        {!reportMode && <div ref={setTextStylePortalTarget} className={'viewer-floating-bar viewer-mini-bar' + (miniBarOpen ? ' expanded' : '')}>
          <button ref={miniBarAccordionButtonRef} type="button" className="viewer-mini-accordion-button" aria-label={t('뷰어 도구')} title={t('뷰어 도구') + ' · ' + t('길게 눌러 옮기기')} aria-expanded={miniBarOpen} aria-controls={miniBarControlsId} onPointerDown={miniBarDrag.onPointerDown} onClickCapture={miniBarDrag.onClickCapture} onClick={() => { const open = !miniBarOpen; if (!open) closeMiniBarOnPdfActionRef.current = false; setMiniBarState({ documentId: id, open }); if (!open) setMiniBarSettingsOpen(false) }}>
            <img className="viewer-mini-accordion-icon" src={viewerToolsIcon} alt="" aria-hidden="true" draggable={false} /><span aria-hidden="true">{miniBarOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</span>
          </button>
          <div id={miniBarControlsId} ref={miniBarControlsRef} className="viewer-mini-scroll" hidden={!miniBarOpen}>
        <section className="viewer-controlbar" role="toolbar" aria-orientation="vertical" aria-label={t('뷰어 도구')}>
          <div className="viewer-controlbar-main">
            <div className="viewer-tools" role="group" aria-label={t('필기 도구')}>
              <button type="button" className={'viewer-tool tool-toggle ' + (tool === 'pan' ? 'active' : '')} aria-label={t('이동 도구')} title={t('이동')} aria-pressed={tool === 'pan'} onClick={() => { closeMiniBarOnPdfActionRef.current = true; selectViewerTool('pan') }}><MousePointer2 size={17} /><span>{t('이동')}</span></button>
              <button type="button" data-analytics-feature="annotation" data-analytics-action="pen" className={'viewer-tool tool-toggle ' + (tool === 'pen' ? 'active' : '')} aria-label={t('펜')} title={t('펜')} aria-pressed={tool === 'pen'} onClick={() => { closeMiniBarOnPdfActionRef.current = false; selectViewerTool('pen'); setMiniBarSettingsOpen(true) }}><Pencil size={17} /><span>{t('펜')}</span></button>
              <button type="button" data-analytics-feature="annotation" data-analytics-action="highlight" className={'viewer-tool tool-toggle ' + (tool === 'highlight' ? 'active' : '')} aria-label={t('형광펜')} title={t('형광펜')} aria-pressed={tool === 'highlight'} onClick={() => { closeMiniBarOnPdfActionRef.current = false; selectViewerTool('highlight'); setMiniBarSettingsOpen(true) }}><Highlighter size={17} /><span>{t('형광펜')}</span></button>
              <button type="button" data-analytics-feature="annotation" data-analytics-action="erase" className={'viewer-tool tool-toggle ' + (tool === 'eraser' ? 'active' : '')} aria-label={t('지우개')} title={(tool === 'eraser' ? t('이전 도구로 돌아가기') : t('지우개')) + ' (E)'} aria-keyshortcuts="E" aria-pressed={tool === 'eraser'} onClick={toggleEraser}><Eraser size={17} /><span>{t('지우개')}</span></button>
              <button type="button" data-analytics-feature="annotation" data-analytics-action="text" className={'viewer-tool tool-toggle ' + (tool === 'text' ? 'active' : '')} aria-label={t('텍스트')} title={t('텍스트')} aria-pressed={tool === 'text'} onClick={() => { closeMiniBarOnPdfActionRef.current = false; selectViewerTool('text') }}><Type size={17} /><span>{t('텍스트')}</span></button>
              <button type="button" data-analytics-feature="annotation" data-analytics-action="select_region" className={'viewer-tool tool-toggle ' + (tool === 'selection' ? 'active' : '')} aria-label={t('구간 선택')} title={t('구간 선택 설명')} aria-pressed={tool === 'selection'} onClick={() => { closeMiniBarOnPdfActionRef.current = false; setMiniBarSettingsOpen(false); selectViewerTool('selection') }}><LassoSelect size={17} /><span>{t('구간 선택')}</span></button>
              <button type="button" data-analytics-feature="annotation" data-analytics-action="highlight_region" className={'viewer-tool tool-toggle region-highlight-tool ' + (tool === 'region-highlight' ? 'active' : '')} aria-label={t('구간 강조')} title={t('구간 강조')} aria-pressed={tool === 'region-highlight'} onClick={() => { closeMiniBarOnPdfActionRef.current = false; setMiniBarSettingsOpen(false); selectViewerTool('region-highlight') }}><Square size={17} /><span>{t('구간 강조')}</span></button>
              {colorworkEnabled && <button type="button" data-analytics-feature="chart" data-analytics-action="open" className="viewer-tool chart-tool" aria-label={t('컬러워크 설정')} title={t('차트 크기와 뜨개 게이지 설정')} disabled={!pageWorks[activePage] || Boolean(colorworkRequest)} onClick={() => setColorworkDialog(true)}><Grid3X3 size={17} /><span>{t('컬러워크')}</span>{activeColorworkGrid && <small>{activeColorworkGrid.columns}×{activeColorworkGrid.rows}</small>}</button>}
              {activeColorworkGrid && <>
                <button type="button" className="viewer-tool compact-tool" aria-label={activeColorworkGrid.visible ? t('컬러워크 숨기기') : t('컬러워크 보이기')} title={activeColorworkGrid.visible ? t('컬러워크 숨기기') : t('컬러워크 보이기')} aria-pressed={activeColorworkGrid.visible} onClick={toggleColorworkVisibility}>{activeColorworkGrid.visible ? <Eye size={16} /> : <EyeOff size={16} />}</button>
                <button type="button" className={'viewer-tool compact-tool ' + (colorworkEraser ? 'active' : '')} aria-label={colorworkEraser ? t('컬러워크 지우개 끄기') : t('컬러워크 지우개')} title={colorworkEraser ? t('지우개 끄기') : t('색칠한 칸 지우기')} aria-pressed={colorworkEraser} onClick={() => setColorworkEraser((current) => !current)}><Eraser size={16} /></button>
              </>}
              {!activeColorworkGrid?.visible && <>
                <span className="control-separator" aria-hidden="true" />
                <button type="button" data-analytics-feature="progress_line" data-analytics-action="toggle" data-viewer-tutorial-target="progress-tool" className="viewer-tool progress-toggle-tool" aria-label={!activeHasPrimaryGuide ? t('진행선 표시') : progressSettings.horizontal.visible ? t('진행선 숨기기') : t('진행선 표시')} title={!activeHasPrimaryGuide ? t('진행선 표시') : progressSettings.horizontal.visible ? t('진행선 숨기기') : t('진행선 표시')} aria-pressed={activeHasPrimaryGuide && progressSettings.horizontal.visible} disabled={!pageWorks[activePage]} onClick={toggleProgressLines}>{progressSettings.horizontal.visible ? <ScanLine size={17} /> : <EyeClosed size={17} />}<span>{t('진행선')}</span></button>
              </>}
              {(activeAnnotationStyle || activeColorworkGrid) && <button ref={miniBarSettingsTriggerRef} type="button" className={'viewer-tool compact-tool ' + (miniBarSettingsOpen ? 'active' : '')} aria-label={t('도구 설정')} title={t('도구 설정')} aria-expanded={miniBarSettingsOpen} onClick={() => setMiniBarSettingsOpen((open) => !open)}><Settings2 size={17} /></button>}
            </div>
          </div>
        </section>
          </div>
          {miniBarSettingsOpen && <div className="viewer-mini-settings-panel" ref={miniBarSettingsPanelRef} role="group" aria-label={t('도구 설정')}>
            {activeAnnotationStyle && <section className="viewer-mini-settings-section annotation-style-section">
              <strong>{t('필기 스타일')}</strong>
              <AnnotationColorPicker key={tool} label={t('필기 색상')} value={activeAnnotationStyle.color} onChange={(color) => changeAnnotationStyle(tool as 'pen' | 'line' | 'highlight' | 'text', { color })} />
              {tool !== 'text' && <label><span>{t('굵기')}</span><input aria-label={t('필기 굵기')} type="range" min="1" max="24" value={activeAnnotationStyle.thickness} style={{ '--range-progress': `${((activeAnnotationStyle.thickness - 1) / 23) * 100}%` } as CSSProperties} onChange={(event) => changeAnnotationStyle(tool as 'pen' | 'line' | 'highlight', { thickness: Number(event.currentTarget.value) })} /></label>}
              {tool !== 'text' && <label><span>{t('투명도')}</span><input aria-label={t('필기 투명도')} type="range" min="10" max="100" value={Math.round(activeAnnotationStyle.opacity * 100)} style={{ '--range-progress': `${((Math.round(activeAnnotationStyle.opacity * 100) - 10) / 90) * 100}%` } as CSSProperties} onChange={(event) => changeAnnotationStyle(tool as 'pen' | 'line' | 'highlight', { opacity: Number(event.currentTarget.value) / 100 })} /></label>}
              {tool === 'text' && <label><span>{t('글자 크기')}</span><input aria-label={t('글자 크기')} type="range" min="10" max="48" value={activeAnnotationStyle.fontSize} style={{ '--range-progress': `${((activeAnnotationStyle.fontSize - 10) / 38) * 100}%` } as CSSProperties} onChange={(event) => changeAnnotationStyle('text', { fontSize: Number(event.currentTarget.value) })} /></label>}
              {(tool === 'pen' || tool === 'highlight') && <p className="annotation-straighten-hint">{t('선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.')}</p>}
            </section>}
            {activeColorworkGrid && <section className="viewer-mini-settings-section">
              <strong>{t('컬러워크 색칠 도구')}</strong>
              <label><span>{t('색상')}</span><input aria-label={t('컬러워크 색상')} type="color" value={colorworkBrushColor} onClick={() => { if (colorworkEraser) setColorworkEraser(false) }} onChange={(event) => setColorworkBrushColor(event.currentTarget.value)} /></label>
              <label><span>{t('투명도')}</span><input aria-label={t('컬러워크 투명도')} type="range" min="0" max="100" value={Math.round(colorworkBrushOpacity * 100)} style={{ '--range-progress': `${Math.round(colorworkBrushOpacity * 100)}%` } as CSSProperties} disabled={colorworkEraser} onChange={(event) => setColorworkBrushOpacity(Number(event.currentTarget.value) / 100)} /></label>
            </section>}
          </div>}
        </div>}
      </div>
      {thumbnailGroupPopover?.documentId === id && createPortal(<form
        ref={thumbnailGroupPopoverRef}
        className="thumbnail-group-settings-popover"
        style={{ left: thumbnailGroupPopover.left + 'px', top: thumbnailGroupPopover.top + 'px', maxHeight: 'calc(var(--viewer-viewport-height, 100dvh) - 16px)', overflowY: 'auto' }}
        role="dialog"
        aria-label={t('그룹 설정')}
        onContextMenu={preventViewerContextMenu}
        onSubmit={(event) => {
          event.preventDefault()
          if (thumbnailGroupPopover.mode === 'rename') void renameThumbnailGroup(thumbnailGroupPopover.groupId, thumbnailGroupDraft)
          if (thumbnailGroupPopover.mode === 'order') void saveThumbnailGroupOrder()
          if (thumbnailGroupPopover.mode === 'rail-order') void saveThumbnailRailOrder()
        }}
      >
        <strong>{thumbnailGroups.find((group) => group.id === thumbnailGroupPopover.groupId)?.name}</strong>
        {thumbnailGroupPopover.mode === 'menu' && <div className="thumbnail-label-menu" role="group">
          <button type="button" onClick={() => changeThumbnailGroupPopoverMode('rename')}>{t('이름 바꾸기')}</button>
          <button type="button" onClick={() => changeThumbnailGroupPopoverMode('order')}>{t('순서 바꾸기')}</button>
          <button type="button" onClick={() => changeThumbnailGroupPopoverMode('rail-order')}>{t('썸네일 위치 이동')}</button>
          <button type="button" className="thumbnail-group-ungroup" disabled={thumbnailGroupSaving} onClick={() => void ungroupThumbnailGroup(thumbnailGroupPopover.groupId)}>{t('라벨 해지하기')}</button>
        </div>}
        {thumbnailGroupPopover.mode === 'rename' && <>
          <label>{t('그룹 이름')}<input autoFocus maxLength={100} value={thumbnailGroupDraft} onChange={(event) => setThumbnailGroupDraft(event.currentTarget.value)} /></label>
          <div className="thumbnail-group-popover-actions">
            <button type="button" className="secondary-button" disabled={thumbnailGroupSaving} onClick={() => changeThumbnailGroupPopoverMode('menu')}>{t('취소')}</button>
            <button type="submit" className="primary-button" disabled={thumbnailGroupSaving || !thumbnailGroupDraft.trim()}>{t('저장')}</button>
          </div>
        </>}
        {thumbnailGroupPopover.mode === 'order' && <>
          <div className="thumbnail-label-order-list" role="list" aria-label={t('라벨 순서')}>
            {thumbnailGroupOrderDraft.map((groupId, index) => {
              const group = thumbnailGroups.find((item) => item.id === groupId)
              if (!group) return null
              return <div role="listitem" className="thumbnail-label-order-row" key={groupId}>
                <span>{group.name}</span>
                <div>
                  <button type="button" className="icon-button" aria-label={t('위로 이동')} title={t('위로 이동')} disabled={thumbnailGroupSaving || index === 0} onClick={() => moveThumbnailGroupOrder(groupId, -1)}><ChevronUp size={17} /></button>
                  <button type="button" className="icon-button" aria-label={t('아래로 이동')} title={t('아래로 이동')} disabled={thumbnailGroupSaving || index === thumbnailGroupOrderDraft.length - 1} onClick={() => moveThumbnailGroupOrder(groupId, 1)}><ChevronDown size={17} /></button>
                </div>
              </div>
            })}
          </div>
          <div className="thumbnail-group-popover-actions">
            <button type="button" className="secondary-button" disabled={thumbnailGroupSaving} onClick={() => changeThumbnailGroupPopoverMode('menu')}>{t('취소')}</button>
            <button type="submit" className="primary-button" disabled={thumbnailGroupSaving}>{t('저장')}</button>
          </div>
        </>}
        {thumbnailGroupPopover.mode === 'rail-order' && (() => {
          const index = thumbnailRailOrderDraft.findIndex((item) => item.type === 'group' && item.groupId === thumbnailGroupPopover.groupId)
          return <>
            <div className="thumbnail-rail-position-controls" role="group" aria-label={t('썸네일 위치')}>
              <span>{t('폴더 위치')} {index < 0 ? '—' : formatNumber(index + 1) + ' / ' + formatNumber(thumbnailRailOrderDraft.length)}</span>
              <div>
                <button type="button" className="icon-button" aria-label={t('왼쪽으로 이동')} title={t('왼쪽으로 이동')} disabled={thumbnailGroupSaving || index <= 0} onClick={() => moveThumbnailRailGroup(thumbnailGroupPopover.groupId, -1)}><ChevronLeft size={17} /></button>
                <button type="button" className="icon-button" aria-label={t('오른쪽으로 이동')} title={t('오른쪽으로 이동')} disabled={thumbnailGroupSaving || index < 0 || index >= thumbnailRailOrderDraft.length - 1} onClick={() => moveThumbnailRailGroup(thumbnailGroupPopover.groupId, 1)}><ChevronRight size={17} /></button>
              </div>
            </div>
            <p className="thumbnail-rail-position-help">{t('페이지와 폴더 사이에서 위치를 조정할 수 있습니다.')}</p>
            <div className="thumbnail-group-popover-actions">
              <button type="button" className="secondary-button" disabled={thumbnailGroupSaving} onClick={() => changeThumbnailGroupPopoverMode('menu')}>{t('취소')}</button>
              <button type="button" className="primary-button" disabled={thumbnailGroupSaving || index < 0} onClick={() => void saveThumbnailRailOrder()}>{t('저장')}</button>
            </div>
          </>
        })()}
        {thumbnailGroupError && <span role="alert">{thumbnailGroupError}</span>}
      </form>, document.body)}
      {thumbnailGroupDialog && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeThumbnailGroupDialog() }}>
        <form className="modal-card thumbnail-group-dialog" role="dialog" aria-modal="true" aria-label={t('그룹 추가')} onSubmit={(event) => void createThumbnailGroup(event)}>
          <div className="modal-heading"><h2>{t('그룹 추가')}</h2><button type="button" className="icon-button" aria-label={t('닫기')} disabled={thumbnailGroupSaving} onClick={closeThumbnailGroupDialog}><X size={19} /></button></div>
          <div className="modal-form">
            <label htmlFor="thumbnail-group-name">{t('그룹 이름')}</label>
            <input id="thumbnail-group-name" autoFocus maxLength={100} value={thumbnailGroupDraft} onChange={(event) => setThumbnailGroupDraft(event.currentTarget.value)} placeholder={t('그룹 이름 입력')} />
            {thumbnailGroupError && <p className="thumbnail-group-error" role="alert">{thumbnailGroupError}</p>}
            <div className="modal-actions"><button type="button" className="secondary-button" disabled={thumbnailGroupSaving} onClick={closeThumbnailGroupDialog}>{t('취소')}</button><button type="submit" className="primary-button" disabled={thumbnailGroupSaving}>{t('확인')}</button></div>
          </div>
        </form>
      </div>}
      {counterTimerPromptOpen && <div className="modal-backdrop counter-modal-backdrop" role="presentation"><section className="modal-card counter-timer-link-prompt" role="alertdialog" aria-modal="true" aria-labelledby="counter-timer-prompt-title"><div className="modal-heading"><h2 id="counter-timer-prompt-title">{t('작업 시간도 함께 기록할까요?')}</h2></div><p>{t('카운터를 누르면 타이머가 함께 시작돼 작업 시간이 쌓여요. 이 선택은 기억되며, 카운터 설정에서 언제든 바꿀 수 있어요.')}</p>{counterTimerPromptError && <p className="counter-storage-error" role="alert">{counterTimerPromptError}</p>}<div className="modal-actions"><button type="button" className="secondary-button" disabled={counterTimerPromptSaving} onClick={() => void chooseCounterTimerPrompt('skip')}>{t('카운터만 쓰기')}</button><button type="button" className="primary-button" disabled={counterTimerPromptSaving} onClick={() => void chooseCounterTimerPrompt('start')}>{t('함께 기록하기')}</button></div></section></div>}
      {exitPromptOpen && <div className="modal-backdrop" role="presentation"><section className="modal-card" role="alertdialog" aria-modal="true" aria-labelledby="timer-exit-title" aria-describedby="timer-exit-message"><div className="modal-heading"><h2 id="timer-exit-title">{t('저장되지 않은 작업시간')}</h2></div><p id="timer-exit-message" className="timer-exit-message">{t('일시정지를 누르지 않아 마지막 저장 이후 측정한 시간은 누적 작업시간에 저장되지 않습니다.')}</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setExitPromptOpen(false)}>{t('계속 작업')}</button><button type="button" className="primary-button" onClick={() => { setExitPromptOpen(false); if (exitPromptTarget === 'report') { setTimerHasUnsaved(false); setTimerSessionKey((key) => key + 1); setSearchParams({ report: '1' }) } else navigate('/projects') }}>{t('나가기')}</button></div></section></div>}
      {viewerExitSaving && <div className="modal-backdrop viewer-exit-modal" role="presentation"><section className="modal-card" role="alertdialog" aria-modal="true" aria-live="polite"><div className="modal-heading"><h2>{t('저장하는 중…')}</h2></div><p>{t('저장하고 나가기')}</p></section></div>}
      {viewerExitError && <div className="modal-backdrop viewer-exit-modal" role="presentation"><section className="modal-card" role="alertdialog" aria-modal="true" aria-labelledby="viewer-exit-error-title"><div className="modal-heading"><h2 id="viewer-exit-error-title">{t('저장 오류')}</h2></div><p role="alert">{viewerExitError}</p><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setViewerExitError('')}>{t('계속 작업')}</button><button type="button" className="primary-button" onClick={() => void requestViewerExit()}>{t('다시 시도')}</button></div></section></div>}
      {renameDialog && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setRenameDialog(false) }}><section className="modal-card" role="dialog" aria-modal="true" aria-label={t("이름 변경")}><div className="modal-heading"><h2>{documentKind === 'photos' ? t('사진 폴더 이름 변경') : t('PDF 이름 변경')}</h2><button className="icon-button" aria-label={t("닫기")} onClick={() => setRenameDialog(false)}><X size={20} /></button></div><form className="modal-form" onSubmit={(event) => void saveDocumentName(event)}><label htmlFor="viewer-pdf-name">{documentKind === 'photos' ? t('폴더 이름') : t('PDF 이름')}</label><input id="viewer-pdf-name" autoFocus required maxLength={120} value={renameDraft} onChange={(event) => setRenameDraft(event.currentTarget.value)} />{renameError && <p className="rename-error" role="alert">{renameError}</p>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setRenameDialog(false)}>{t("취소")}</button><button className="primary-button" type="submit"><Check size={17} />{t("저장")}</button></div></form></section></div>}
      {colorworkEnabled && colorworkDialog && <ColorworkSettingsDialog
        key={snapshot.activePane + ':' + activePage}
        initial={activeColorworkGrid ?? defaultColorworkSettings}
        onClose={() => setColorworkDialog(false)}
        onApply={applyColorworkSettings}
      />}
      {viewerTutorial && <ViewerTutorial
        mode={viewerTutorial.mode}
        step={viewerTutorial.step}
        onStart={startViewerTutorial}
        onLater={skipViewerTutorial}
        onPrevious={() => moveViewerTutorial(-1)}
        onNext={() => moveViewerTutorial(1)}
        onSkip={skipViewerTutorial}
        onComplete={finishViewerTutorial}
      />}
    </main>
    </>
  )
}
