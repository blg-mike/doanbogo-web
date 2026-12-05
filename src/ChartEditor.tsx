import { formatNumber, t, type LocaleKey } from './locales/index'
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import BrandLoading from './BrandLoading'
import { ArrowLeft, Check, ChevronDown, ChevronUp, Copy, Download, Eraser, FlipHorizontal2, FlipVertical2, Hand, Layers, LockKeyhole, LockKeyholeOpen, Minus, MousePointer2, PaintBucket, Paintbrush, Pipette, Plus, Redo2, RotateCcw, RotateCw, Save, Trash2, Undo2 } from 'lucide-react'
import { crochetSymbols, exportChart } from './charts'
import { getChart, markProjectWorked, saveChart } from './storage'
import { DESIGN_SYSTEM_COLORS } from './designTokens'
import type { ChartDocument, ChartGridLine, ChartGridSubStitch, ChartLayer, CrochetSymbolId, CrochetSymbolObject } from './types'
import { AnimatedNumber } from './AnimatedNumber'
import { useDismissiblePopover } from './useDismissiblePopover'
import { trackAnalytics } from './analytics'
import { resizeChartGrid } from './chartGrid'
import { generateChartInstructions, textToChartCells } from './chartInstructions'
import { canExportPatternMakerChart, serializePatternMakerChart } from './patternMakerImport'
import { DMC_COLORS } from './dmcColors'
import './Chart.css'

type GridTool = 'paint' | 'erase' | 'fill' | 'select' | 'pan' | 'half' | 'quarter' | 'line'
type CellRect = { left: number; top: number; right: number; bottom: number }

function SymbolGlyph({ symbol }: { symbol: CrochetSymbolId }) {
  if (symbol === 'chain') return <ellipse cx="20" cy="25" rx="8" ry="13" fill="#fff" />
  if (symbol === 'slip') return <circle cx="20" cy="25" r="5" fill="currentColor" />
  if (symbol === 'single') return <path d="M11 16L29 34M29 16L11 34" />
  if (symbol === 'half-double') return <path d="M8 40H32M20 12V40M9 20H31" />
  if (symbol === 'double') return <path d="M8 40H32M20 12V40M9 20H31M16 27L23 24" />
  return <path d="M8 40H32M20 12V40M9 20H31M16 26L23 23M16 34L23 31" />
}

function cloneChart(chart: ChartDocument): ChartDocument {
  return {
    ...chart,
    palette: [...chart.palette], cells: [...chart.cells], objects: chart.objects.map((item) => ({ ...item })), layers: chart.layers.map((item) => ({ ...item })),
    grid: chart.grid ? { ...chart.grid, highlightLines: chart.grid.highlightLines.map((item) => ({ ...item })) } : undefined,
    paletteSymbols: chart.paletteSymbols ? [...chart.paletteSymbols] : undefined,
    paletteNames: chart.paletteNames ? [...chart.paletteNames] : undefined,
    cellPaletteIndexes: chart.cellPaletteIndexes ? [...chart.cellPaletteIndexes] : undefined,
    halfStitches: chart.halfStitches?.map((item) => ({ ...item })), quarterStitches: chart.quarterStitches?.map((item) => ({ ...item })), customLines: chart.customLines?.map((item) => ({ ...item })),
  }
}

function cellIndex(chart: ChartDocument, col: number, row: number) {
  return row * chart.width + col
}

function normalizedRect(a: { col: number; row: number }, b: { col: number; row: number }): CellRect {
  return { left: Math.min(a.col, b.col), right: Math.max(a.col, b.col), top: Math.min(a.row, b.row), bottom: Math.max(a.row, b.row) }
}

export default function ChartEditor() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [chart, setChart] = useState<ChartDocument | null>(null)
  const [gridWidthInput, setGridWidthInput] = useState('20')
  const [gridHeightInput, setGridHeightInput] = useState('20')
  const [missing, setMissing] = useState(false)
  const chartRef = useRef<ChartDocument | null>(null)
  const chartFeatureTrackedRef = useRef('')
  const [past, setPast] = useState<ChartDocument[]>([])
  const [future, setFuture] = useState<ChartDocument[]>([])
  const pastRef = useRef<ChartDocument[]>([])
  const futureRef = useRef<ChartDocument[]>([])
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error'>('saved')
  const [selectedColor, setSelectedColor] = useState('#e34b4b')
  const [selectedPaletteIndex, setSelectedPaletteIndex] = useState(0)
  const [tool, setTool] = useState<GridTool>('paint')
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const exportMenuRef = useRef<HTMLDetailsElement>(null)
  const exportMenuTriggerRef = useRef<HTMLElement>(null)
  useDismissiblePopover(exportMenuOpen, exportMenuRef, exportMenuTriggerRef, () => setExportMenuOpen(false))
  const [selectedSymbol, setSelectedSymbol] = useState<CrochetSymbolId>('single')
  const [selectedObjects, setSelectedObjects] = useState<string[]>([])
  const selectedObjectsRef = useRef<string[]>([])
  selectedObjectsRef.current = selectedObjects
  const [activeLayer, setActiveLayer] = useState('')
  const [zoom, setZoom] = useState(1)
  const [cellSelection, setCellSelection] = useState<CellRect | null>(null)
  const [freeformSelection, setFreeformSelection] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [instructionOpen, setInstructionOpen] = useState(false)
  const [instructionMode, setInstructionMode] = useState<'flat' | 'circular'>('flat')
  const [progressMode, setProgressMode] = useState<'row' | 'stitch'>('row')
  const [progressPosition, setProgressPosition] = useState(0)
  const [progressActive, setProgressActive] = useState(false)
  const [stampOpen, setStampOpen] = useState(false)
  const [stampText, setStampText] = useState('')
  const [dmcQuery, setDmcQuery] = useState('')
  const [dmcNotice, setDmcNotice] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef<{ col: number; row: number } | null>(null)
  const strokeBeforeRef = useRef<ChartDocument | null>(null)
  const strokeDraftRef = useRef<ChartDocument | null>(null)
  const selectionStartRef = useRef<{ col: number; row: number } | null>(null)
  const panStartRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const objectDragRef = useRef<{ before: ChartDocument; x: number; y: number; ids: string[] } | null>(null)
  const freeSelectionStartRef = useRef<{ x: number; y: number } | null>(null)
  const freeformSvgRef = useRef<SVGSVGElement>(null)
  const clipboardRef = useRef<{ width: number; height: number; cells: (string | null)[]; paletteIndexes?: (number | null)[]; halfStitches: ChartGridSubStitch[]; quarterStitches: ChartGridSubStitch[]; customLines: ChartGridLine[] } | null>(null)
  const lineStartRef = useRef<{ col: number; row: number } | null>(null)

  useEffect(() => {
    let active = true
    void getChart(id).then(async (saved) => {
      if (!active) return
      if (!saved) { setMissing(true); return }
      setMissing(false)
      const opened = { ...saved, lastOpenedAt: Date.now() }
      const persisted = await saveChart(opened)
      await markProjectWorked('chart', id)
      if (!active) return
      chartRef.current = persisted
      setChart(persisted)
      setSelectedColor(persisted.palette[0] ?? '#e34b4b')
      setSelectedPaletteIndex(0)
      setActiveLayer(persisted.layers[0]?.id ?? '')
      setSaveStatus('saved')
    }).catch(() => { if (active) setMissing(true) })
    return () => { active = false }
  }, [id])

  useEffect(() => {
    if (!chart || chart.craft === 'crochet') return
    setGridWidthInput(String(chart.width)); setGridHeightInput(String(chart.height))
  }, [chart])

  useEffect(() => {
    if (!chart || chart.id !== id) return
    if (chartFeatureTrackedRef.current !== id) {
      chartFeatureTrackedRef.current = id
      trackAnalytics('feature_used', { feature_name: 'chart', action: 'open' })
    }
    setSaveStatus('saving')
    const timeout = window.setTimeout(() => {
      void saveChart(chart).then((saved) => {
        void markProjectWorked('chart', saved.id)
        if (chartRef.current?.id === saved.id) setSaveStatus('saved')
      }).catch(() => setSaveStatus('error'))
    }, 450)
    return () => window.clearTimeout(timeout)
  }, [chart, id])

  const transition = useCallback((next: ChartDocument) => {
    const previous = chartRef.current
    if (!previous || JSON.stringify(previous) === JSON.stringify(next)) return
    pastRef.current = [...pastRef.current.slice(-39), previous]
    futureRef.current = []
    setPast(pastRef.current)
    setFuture([])
    chartRef.current = next
    setChart(next)
  }, [])

  const finishGesture = useCallback((before: ChartDocument | null, after: ChartDocument | null) => {
    if (!before || !after || JSON.stringify(before) === JSON.stringify(after)) return
    pastRef.current = [...pastRef.current.slice(-39), before]
    futureRef.current = []
    setPast(pastRef.current)
    setFuture([])
  }, [])

  const undo = useCallback(() => {
    const current = chartRef.current
    const previous = pastRef.current.at(-1)
    if (!current || !previous) return
    pastRef.current = pastRef.current.slice(0, -1)
    futureRef.current = [...futureRef.current, current]
    setPast(pastRef.current)
    setFuture(futureRef.current)
    chartRef.current = previous
    setChart(previous)
  }, [])

  const redo = useCallback(() => {
    const current = chartRef.current
    const next = futureRef.current.at(-1)
    if (!current || !next) return
    futureRef.current = futureRef.current.slice(0, -1)
    pastRef.current = [...pastRef.current, current]
    setPast(pastRef.current)
    setFuture(futureRef.current)
    chartRef.current = next
    setChart(next)
  }, [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && exportMenuOpen) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault(); redo()
      } else if (event.key === 'Escape') {
        setCellSelection(null); setFreeformSelection(null); setSelectedObjects([])
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        if (document.activeElement instanceof HTMLInputElement) return
        removeSelectedObjects()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  // The handlers read current refs, and these actions do not depend on the render's chart closure.
  // oxlint-disable-next-line react/exhaustive-deps
  }, [exportMenuOpen, undo, redo])

  const gridMetrics = chart && chart.craft !== 'crochet' ? (() => {
    const maxDimension = Math.max(chart.width, chart.height)
    const baseCell = Math.min(28, 2200 / maxDimension)
    const widthRatio = (chart.grid?.cellWidth ?? 20) / 20
    const heightRatio = (chart.grid?.cellHeight ?? 20) / 20
    const maxZoom = Math.min(2.6, 3300 / (baseCell * maxDimension * Math.max(widthRatio, heightRatio)))
    const cellWidth = baseCell * Math.min(zoom, maxZoom) * widthRatio
    const cellHeight = baseCell * Math.min(zoom, maxZoom) * heightRatio
    const margin = 28
    return { cellWidth, cellHeight, margin, width: chart.width * cellWidth + margin, height: chart.height * cellHeight + margin, maxZoom }
  })() : null

  useEffect(() => {
    if (!chart || chart.craft === 'crochet' || !canvasRef.current || !gridMetrics) return
    const canvas = canvasRef.current
    const { cellWidth, cellHeight, margin, width, height } = gridMetrics
    canvas.width = Math.ceil(width)
    canvas.height = Math.ceil(height)
    canvas.style.width = width + 'px'
    canvas.style.height = height + 'px'
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let active = true
    const draw = (background?: HTMLImageElement) => {
      if (!active) return
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, width, height)
      if (background) {
        ctx.globalAlpha = .3
        ctx.drawImage(background, margin, margin, chart.width * cellWidth, chart.height * cellHeight)
        ctx.globalAlpha = 1
      }
      ctx.font = `${Math.max(6, Math.min(10, Math.min(cellWidth, cellHeight) * .4))}px sans-serif`
      ctx.fillStyle = '#7d8797'
      if (chart.grid?.showRuler !== false) {
        ctx.textAlign = 'center'
        for (let col = 0; col < chart.width; col++) {
          const number = chart.grid?.horizontal === 'leftToRight' ? col + 1 : chart.width - col
          if ((number - 1) % (chart.grid?.interval ?? 5) === 0 || col === chart.width - 1) ctx.fillText(String(number), margin + (col + .5) * cellWidth, 11)
        }
        ctx.textAlign = 'right'
        for (let row = 0; row < chart.height; row++) {
          const number = chart.grid?.vertical === 'topToBottom' ? row + 1 : chart.height - row
          if ((number - 1) % (chart.grid?.interval ?? 5) === 0 || row === chart.height - 1) ctx.fillText(String(number), margin - 5, margin + (row + .63) * cellHeight)
        }
      }
      for (let index = 0; index < chart.cells.length; index++) {
        const color = chart.cells[index]
        const col = index % chart.width
        const row = Math.floor(index / chart.width)
        if (color) {
          ctx.fillStyle = color
          ctx.fillRect(margin + col * cellWidth, margin + row * cellHeight, cellWidth, cellHeight)
          const paletteIndex = chart.cellPaletteIndexes?.[index] ?? chart.palette.indexOf(color)
          const symbol = paletteIndex >= 0 ? chart.paletteSymbols?.[paletteIndex] : null
          if (symbol) {
            const luminance = color.length === 7 ? (parseInt(color.slice(1, 3), 16) * 299 + parseInt(color.slice(3, 5), 16) * 587 + parseInt(color.slice(5, 7), 16) * 114) / 1000 : 255
            ctx.fillStyle = luminance > 145 ? '#18212b' : '#fff'
            ctx.textAlign = 'center'
            ctx.fillText(symbol.slice(0, 3), margin + (col + .5) * cellWidth, margin + (row + .63) * cellHeight)
          }
        }
      }
      for (const stitch of chart.halfStitches ?? []) {
        const x = margin + stitch.col * cellWidth; const y = margin + stitch.row * cellHeight
        ctx.beginPath()
        const points = stitch.left ? stitch.top ? [[x, y], [x + cellWidth, y], [x, y + cellHeight]] : [[x, y], [x, y + cellHeight], [x + cellWidth, y + cellHeight]] : stitch.top ? [[x, y], [x + cellWidth, y], [x + cellWidth, y + cellHeight]] : [[x + cellWidth, y], [x + cellWidth, y + cellHeight], [x, y + cellHeight]]
        ctx.moveTo(points[0][0], points[0][1]); ctx.lineTo(points[1][0], points[1][1]); ctx.lineTo(points[2][0], points[2][1]); ctx.closePath(); ctx.fillStyle = stitch.color; ctx.fill()
      }
      for (const stitch of chart.quarterStitches ?? []) {
        ctx.fillStyle = stitch.color
        ctx.fillRect(margin + stitch.col * cellWidth + (stitch.left ? 0 : cellWidth / 2), margin + stitch.row * cellHeight + (stitch.top ? 0 : cellHeight / 2), cellWidth / 2, cellHeight / 2)
      }
      ctx.beginPath()
      for (let col = 0; col <= chart.width; col++) { ctx.moveTo(margin + col * cellWidth, margin); ctx.lineTo(margin + col * cellWidth, margin + chart.height * cellHeight) }
      for (let row = 0; row <= chart.height; row++) { ctx.moveTo(margin, margin + row * cellHeight); ctx.lineTo(margin + chart.width * cellWidth, margin + row * cellHeight) }
      ctx.strokeStyle = '#cfd5dd'; ctx.lineWidth = .7; ctx.stroke()
      for (const highlight of chart.grid?.highlightLines ?? []) {
        if (!highlight.interval) continue
        ctx.beginPath(); ctx.strokeStyle = highlight.color; ctx.lineWidth = highlight.thickness
        for (let offset = highlight.interval; offset < chart.width; offset += highlight.interval) { const col = chart.grid?.horizontal === 'leftToRight' ? offset : chart.width - offset; ctx.moveTo(margin + col * cellWidth, margin); ctx.lineTo(margin + col * cellWidth, margin + chart.height * cellHeight) }
        for (let offset = highlight.interval; offset < chart.height; offset += highlight.interval) { const row = chart.grid?.vertical === 'topToBottom' ? offset : chart.height - offset; ctx.moveTo(margin, margin + row * cellHeight); ctx.lineTo(margin + chart.width * cellWidth, margin + row * cellHeight) }
        ctx.stroke()
      }
      ctx.strokeStyle = '#293646'; ctx.lineWidth = 1.5
      for (const line of chart.customLines ?? []) { ctx.beginPath(); ctx.moveTo(margin + line.x1 * cellWidth, margin + line.y1 * cellHeight); ctx.lineTo(margin + line.x2 * cellWidth, margin + line.y2 * cellHeight); ctx.strokeStyle = line.color; ctx.lineWidth = line.thickness; ctx.stroke() }
      if (cellSelection) {
        const left = margin + cellSelection.left * cellWidth; const top = margin + cellSelection.top * cellHeight
        const selectedWidth = (cellSelection.right - cellSelection.left + 1) * cellWidth; const selectedHeight = (cellSelection.bottom - cellSelection.top + 1) * cellHeight
        ctx.fillStyle = DESIGN_SYSTEM_COLORS.primarySoft; ctx.fillRect(left, top, selectedWidth, selectedHeight); ctx.strokeStyle = DESIGN_SYSTEM_COLORS.primary; ctx.lineWidth = 2; ctx.strokeRect(left, top, selectedWidth, selectedHeight)
      }
      if (progressActive && progressMode === 'row') {
        ctx.fillStyle = 'rgba(0, 150, 101, .2)'; ctx.fillRect(margin, margin + progressPosition * cellHeight, chart.width * cellWidth, cellHeight)
      } else if (progressActive && progressMode === 'stitch') {
        const row = Math.floor(progressPosition / chart.width); const col = progressPosition % chart.width
        ctx.strokeStyle = DESIGN_SYSTEM_COLORS.primary; ctx.lineWidth = 2; ctx.strokeRect(margin + col * cellWidth, margin + row * cellHeight, cellWidth, cellHeight)
      }
    }
    if (chart.backgroundImage) {
      const image = new Image()
      image.onload = () => draw(image)
      image.onerror = () => draw()
      image.src = chart.backgroundImage
    } else draw()
    return () => { active = false }
  }, [chart, gridMetrics, cellSelection, progressActive, progressMode, progressPosition])

  const setGridCell = useCallback((draft: ChartDocument, col: number, row: number, color: string | null) => {
    if (col < 0 || row < 0 || col >= draft.width || row >= draft.height) return draft
    const index = cellIndex(draft, col, row)
    const paletteIndex = color ? selectedPaletteIndex : null
    if (draft.cells[index] === color && draft.cellPaletteIndexes?.[index] === paletteIndex) return draft
    draft.cells[index] = color
    if (draft.cellPaletteIndexes) draft.cellPaletteIndexes[index] = paletteIndex
    return draft
  }, [selectedPaletteIndex])

  function gridPoint(event: PointerEvent<HTMLCanvasElement>) {
    if (!gridMetrics || !chart) return null
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      col: Math.floor((event.clientX - bounds.left - gridMetrics.margin) / gridMetrics.cellWidth),
      row: Math.floor((event.clientY - bounds.top - gridMetrics.margin) / gridMetrics.cellHeight),
    }
  }

  function fillFrom(col: number, row: number) {
    if (!chart) return
    const draft = cloneChart(chart)
    const start = cellIndex(draft, col, row)
    const target = draft.cells[start]
    if (target === selectedColor) return
    const queue = [start]
    const seen = new Set<number>()
    while (queue.length) {
      const index = queue.pop()!
      if (seen.has(index) || draft.cells[index] !== target) continue
      seen.add(index)
      draft.cells[index] = selectedColor
      if (draft.cellPaletteIndexes) draft.cellPaletteIndexes[index] = selectedPaletteIndex
      const x = index % draft.width
      const y = Math.floor(index / draft.width)
      if (x > 0) queue.push(index - 1)
      if (x + 1 < draft.width) queue.push(index + 1)
      if (y > 0) queue.push(index - draft.width)
      if (y + 1 < draft.height) queue.push(index + draft.width)
    }
    transition(draft)
  }

  function setPartialStitch(draft: ChartDocument, point: { col: number; row: number }, event: PointerEvent<HTMLCanvasElement>) {
    if (!gridMetrics || tool !== 'half' && tool !== 'quarter') return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left - gridMetrics.margin) / gridMetrics.cellWidth - point.col
    const y = (event.clientY - bounds.top - gridMetrics.margin) / gridMetrics.cellHeight - point.row
    const stitch = { row: point.row, col: point.col, left: x < .5, top: y < .5, color: selectedColor, paletteIndex: selectedPaletteIndex }
    const key = tool === 'half' ? 'halfStitches' : 'quarterStitches'
    const entries = [...(draft[key] ?? []).filter((item) => item.row !== point.row || item.col !== point.col), stitch]
    draft[key] = entries
  }

  function paintGridTool(draft: ChartDocument, point: { col: number; row: number }, event: PointerEvent<HTMLCanvasElement>) {
    if (tool === 'half' || tool === 'quarter') setPartialStitch(draft, point, event)
    else {
      setGridCell(draft, point.col, point.row, tool === 'erase' ? null : selectedColor)
      if (tool === 'erase') {
        draft.halfStitches = draft.halfStitches?.filter((item) => item.col !== point.col || item.row !== point.row)
        draft.quarterStitches = draft.quarterStitches?.filter((item) => item.col !== point.col || item.row !== point.row)
        draft.customLines = draft.customLines?.filter((line) => {
          const x = (line.x1 + line.x2) / 2; const y = (line.y1 + line.y2) / 2
          return x < point.col || x > point.col + 1 || y < point.row || y > point.row + 1
        })
      }
    }
  }

  function onGridPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!chart || chart.craft === 'crochet' || event.button !== 0) return
    const point = gridPoint(event)
    if (!point) return
    if (tool === 'pan') {
      const viewport = viewportRef.current
      if (viewport) panStartRef.current = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop }
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    if (point.col < 0 || point.row < 0 || point.col >= chart.width || point.row >= chart.height) return
    if (tool === 'fill') { fillFrom(point.col, point.row); return }
    if (tool === 'select') {
      selectionStartRef.current = point
      setCellSelection(normalizedRect(point, point))
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    if (tool === 'line') {
      lineStartRef.current = point
      pointerRef.current = point
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    strokeBeforeRef.current = cloneChart(chart)
    strokeDraftRef.current = cloneChart(chart)
    pointerRef.current = point
    const draft = strokeDraftRef.current
    if (draft) {
      paintGridTool(draft, point, event)
      chartRef.current = draft
      setChart(draft)
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onGridPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (panStartRef.current && viewportRef.current) {
      viewportRef.current.scrollLeft = panStartRef.current.left - (event.clientX - panStartRef.current.x)
      viewportRef.current.scrollTop = panStartRef.current.top - (event.clientY - panStartRef.current.y)
      return
    }
    const point = gridPoint(event)
    if (!point || !chart) return
    const currentChart = chartRef.current
    if (!currentChart || currentChart.craft === 'crochet') return
    const bounded = { col: Math.min(currentChart.width - 1, Math.max(0, point.col)), row: Math.min(currentChart.height - 1, Math.max(0, point.row)) }
    if (selectionStartRef.current && tool === 'select') {
      setCellSelection(normalizedRect(selectionStartRef.current, bounded))
      return
    }
    if (lineStartRef.current && tool === 'line') { pointerRef.current = bounded; return }
    const draft = strokeDraftRef.current
    if (!draft || !pointerRef.current) return
    const start = pointerRef.current
    const dx = Math.abs(bounded.col - start.col)
    const dy = Math.abs(bounded.row - start.row)
    const sx = start.col < bounded.col ? 1 : -1
    const sy = start.row < bounded.row ? 1 : -1
    let error = dx - dy
    let x = start.col
    let y = start.row
    while (true) {
      paintGridTool(draft, { col: x, row: y }, event)
      if (x === bounded.col && y === bounded.row) break
      const twice = error * 2
      if (twice > -dy) { error -= dy; x += sx }
      if (twice < dx) { error += dx; y += sy }
    }
    pointerRef.current = bounded
    chartRef.current = draft
    setChart(cloneChart(draft))
  }

  function onGridPointerUp() {
    if (panStartRef.current) { panStartRef.current = null; return }
    if (selectionStartRef.current) { selectionStartRef.current = null; return }
    if (lineStartRef.current && pointerRef.current && chartRef.current) {
      const draft = cloneChart(chartRef.current)
      const start = lineStartRef.current; const end = pointerRef.current
      draft.customLines = [...(draft.customLines ?? []), { id: crypto.randomUUID(), x1: start.col + .5, y1: start.row + .5, x2: end.col + .5, y2: end.row + .5, color: selectedColor, thickness: 2, paletteIndex: selectedPaletteIndex }]
      lineStartRef.current = null; pointerRef.current = null
      transition(draft)
      return
    }
    finishGesture(strokeBeforeRef.current, strokeDraftRef.current)
    strokeBeforeRef.current = null
    strokeDraftRef.current = null
    pointerRef.current = null
  }

  function updateTitle(title: string) {
    if (!chart) return
    transition({ ...chart, title: title.trim() || t('제목 없음') })
  }

  function updatePaletteColor(index: number, color: string) {
    if (!chart) return
    const next = cloneChart(chart)
    const original = next.palette[index]
    next.palette[index] = color
    if (next.craft !== 'crochet') {
      next.cells = next.cells.map((cell, cellIndex) => next.cellPaletteIndexes ? (next.cellPaletteIndexes[cellIndex] === index ? color : cell) : cell === original ? color : cell)
      next.halfStitches = next.halfStitches?.map((item) => item.paletteIndex === index || item.paletteIndex === undefined && item.color === original ? { ...item, color } : item)
      next.quarterStitches = next.quarterStitches?.map((item) => item.paletteIndex === index || item.paletteIndex === undefined && item.color === original ? { ...item, color } : item)
      next.customLines = next.customLines?.map((item) => item.paletteIndex === index || item.paletteIndex === undefined && item.color === original ? { ...item, color } : item)
    }
    if (next.craft === 'crochet') next.objects = next.objects.map((object) => object.color === original ? { ...object, color } : object)
    setSelectedColor(color)
    transition(next)
  }

  function chooseColor(color: string) {
    setSelectedColor(color)
    setSelectedPaletteIndex(Math.max(0, chart?.palette.indexOf(color) ?? 0))
    if (!chart || chart.craft !== 'crochet' || !selectedObjects.length) return
    const ids = new Set(selectedObjects)
    transition({ ...chart, objects: chart.objects.map((item) => ids.has(item.id) ? { ...item, color } : item) })
  }

  function addPaletteColor(color: string) {
    if (!chart || chart.palette.length >= 12) return
    transition({ ...chart, palette: [...chart.palette, color] })
    setSelectedColor(color)
    setSelectedPaletteIndex(chart.palette.length)
  }

  function updateGrid(patch: Partial<NonNullable<ChartDocument['grid']>>) {
    if (!chart || chart.craft === 'crochet') return
    transition({ ...chart, grid: { version: 1, cellWidth: 20, cellHeight: 20, horizontal: 'rightToLeft', vertical: 'bottomToTop', showRuler: true, interval: 5, highlightLines: [], ...chart.grid, ...patch } })
  }

  function chooseDmcColor(color: typeof DMC_COLORS[number]) {
    if (!chart || chart.craft === 'crochet') return
    let index = chart.palette.indexOf(color.hex)
    const next = cloneChart(chart)
    if (index < 0 && chart.palette.length >= 12) { setDmcNotice(t('색상 팔레트가 가득 찼습니다. 기존 색을 선택하거나 사용하지 않는 색을 바꿔 주세요.')); return }
    if (index < 0) { index = next.palette.length; next.palette.push(color.hex) }
    const names = [...(next.paletteNames ?? next.palette.map(() => null))]
    names[index] = `DMC ${color.code} ${color.name}`
    next.paletteNames = names
    if (next.paletteSymbols) next.paletteSymbols = [...next.paletteSymbols, ...(next.paletteSymbols.length < next.palette.length ? [null] : [])]
    transition(next)
    setSelectedColor(color.hex); setSelectedPaletteIndex(index); setTool('paint'); setDmcNotice('')
  }

  function addTracingImage(file: File | undefined) {
    if (!chart || !file) return
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) { setSaveStatus('error'); return }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') transition({ ...chart, backgroundImage: reader.result })
    }
    reader.readAsDataURL(file)
  }

  function stampTextOnChart() {
    if (!chart || chart.craft === 'crochet') return
    try {
      const stamp = textToChartCells(stampText, selectedColor)
      const next = resizeChartGrid(chart, Math.max(chart.width, stamp.width), Math.max(chart.height, stamp.height))
      const draft = cloneChart(next)
      const left = Math.floor((draft.width - stamp.width) / 2)
      const top = Math.floor((draft.height - stamp.height) / 2)
      const paletteIndex = draft.palette.indexOf(selectedColor)
      if (paletteIndex < 0 && draft.palette.length >= 12) { setSaveStatus('error'); return }
      if (paletteIndex < 0) {
        draft.palette.push(selectedColor)
        if (draft.paletteSymbols) draft.paletteSymbols = [...draft.paletteSymbols, null]
        if (draft.paletteNames) draft.paletteNames = [...draft.paletteNames, null]
        setSelectedPaletteIndex(draft.palette.length - 1)
      }
      const colorIndex = draft.palette.indexOf(selectedColor)
      draft.cellPaletteIndexes ??= Array.from({ length: draft.cells.length }, (_, index) => { const color = draft.cells[index]; return color ? draft.palette.indexOf(color) : null })
      stamp.cells.forEach((color, index) => {
        if (!color) return
        const target = (top + Math.floor(index / stamp.width)) * draft.width + left + index % stamp.width
        draft.cells[target] = color
        draft.cellPaletteIndexes![target] = colorIndex
      })
      transition(draft)
      setStampOpen(false)
      setStampText('')
    } catch { setSaveStatus('error') }
  }

  function downloadPatternJson() {
    if (!chart || chart.craft === 'crochet') return
    const blob = new Blob([serializePatternMakerChart(chart)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = window.document.createElement('a')
    anchor.href = url; anchor.download = (chart.title.trim() || 'pattern') + '.json'; anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function doExport(format: 'png' | 'pdf') {
    if (!chart) return
    setExporting(true)
    try { await exportChart(chart, format) } catch { setSaveStatus('error') }
    finally { setExporting(false) }
  }

  function copySelection() {
    if (!chart || chart.craft === 'crochet' || !cellSelection) return
    const width = cellSelection.right - cellSelection.left + 1
    const height = cellSelection.bottom - cellSelection.top + 1
    const cells: (string | null)[] = []
    const paletteIndexes: (number | null)[] = []
    for (let row = cellSelection.top; row <= cellSelection.bottom; row++) for (let col = cellSelection.left; col <= cellSelection.right; col++) {
      const index = cellIndex(chart, col, row)
      cells.push(chart.cells[index]); paletteIndexes.push(chart.cellPaletteIndexes?.[index] ?? null)
    }
    const halfStitches = (chart.halfStitches ?? []).filter((item) => item.col >= cellSelection.left && item.col <= cellSelection.right && item.row >= cellSelection.top && item.row <= cellSelection.bottom).map((item) => ({ ...item, col: item.col - cellSelection.left, row: item.row - cellSelection.top }))
    const quarterStitches = (chart.quarterStitches ?? []).filter((item) => item.col >= cellSelection.left && item.col <= cellSelection.right && item.row >= cellSelection.top && item.row <= cellSelection.bottom).map((item) => ({ ...item, col: item.col - cellSelection.left, row: item.row - cellSelection.top }))
    const customLines = (chart.customLines ?? []).filter((line) => [line.x1, line.x2].every((x) => x >= cellSelection.left && x <= cellSelection.right + 1) && [line.y1, line.y2].every((y) => y >= cellSelection.top && y <= cellSelection.bottom + 1)).map((line) => ({ ...line, x1: line.x1 - cellSelection.left, x2: line.x2 - cellSelection.left, y1: line.y1 - cellSelection.top, y2: line.y2 - cellSelection.top }))
    clipboardRef.current = { width, height, cells, paletteIndexes, halfStitches, quarterStitches, customLines }
  }

  function pasteSelection() {
    if (!chart || chart.craft === 'crochet' || !clipboardRef.current) return
    const draft = cloneChart(chart)
    const clip = clipboardRef.current
    const left = cellSelection ? Math.min(draft.width - clip.width, cellSelection.left + 1) : 0
    const top = cellSelection ? Math.min(draft.height - clip.height, cellSelection.top + 1) : 0
    const right = Math.min(draft.width - 1, left + clip.width - 1); const bottom = Math.min(draft.height - 1, top + clip.height - 1)
    for (let row = 0; row < clip.height; row++) for (let col = 0; col < clip.width; col++) {
      const x = left + col; const y = top + row
      if (x < draft.width && y < draft.height) {
        const index = cellIndex(draft, x, y); const clipIndex = row * clip.width + col
        draft.cells[index] = clip.cells[clipIndex]
        if (draft.cellPaletteIndexes) draft.cellPaletteIndexes[index] = clip.paletteIndexes?.[clipIndex] ?? null
      }
    }
    draft.halfStitches = [...(draft.halfStitches ?? []).filter((item) => item.col < left || item.col > right || item.row < top || item.row > bottom), ...clip.halfStitches.map((item) => ({ ...item, col: left + item.col, row: top + item.row }))]
    draft.quarterStitches = [...(draft.quarterStitches ?? []).filter((item) => item.col < left || item.col > right || item.row < top || item.row > bottom), ...clip.quarterStitches.map((item) => ({ ...item, col: left + item.col, row: top + item.row }))]
    draft.customLines = [...(draft.customLines ?? []), ...clip.customLines.map((line) => ({ ...line, id: crypto.randomUUID(), x1: left + line.x1, x2: left + line.x2, y1: top + line.y1, y2: top + line.y2 }))]
    setCellSelection({ left, top, right, bottom })
    transition(draft)
  }

  function mirrorSelection(horizontal: boolean) {
    if (!chart || chart.craft === 'crochet' || !cellSelection) return
    const draft = cloneChart(chart)
    const source: (string | null)[] = []
    const sourceIndexes: (number | null)[] = []
    const w = cellSelection.right - cellSelection.left + 1
    const h = cellSelection.bottom - cellSelection.top + 1
    for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
      const index = cellIndex(chart, cellSelection.left + col, cellSelection.top + row)
      source.push(chart.cells[index]); sourceIndexes.push(chart.cellPaletteIndexes?.[index] ?? null)
    }
    for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
      const fromCol = horizontal ? w - col - 1 : col
      const fromRow = horizontal ? row : h - row - 1
      const target = cellIndex(draft, cellSelection.left + col, cellSelection.top + row); const sourceIndex = fromRow * w + fromCol
      draft.cells[target] = source[sourceIndex]
      if (draft.cellPaletteIndexes) draft.cellPaletteIndexes[target] = sourceIndexes[sourceIndex]
    }
    const selected = (stitch: ChartGridSubStitch) => stitch.col >= cellSelection.left && stitch.col <= cellSelection.right && stitch.row >= cellSelection.top && stitch.row <= cellSelection.bottom
    const mirrorStitches = (list: ChartGridSubStitch[] | undefined) => (list ?? []).filter(selected).map((item) => {
      const localCol = item.col - cellSelection.left; const localRow = item.row - cellSelection.top
      return { ...item, col: cellSelection.left + (horizontal ? w - localCol - 1 : localCol), row: cellSelection.top + (horizontal ? localRow : h - localRow - 1), left: horizontal ? !item.left : item.left, top: horizontal ? item.top : !item.top }
    })
    draft.halfStitches = [...(draft.halfStitches ?? []).filter((item) => !selected(item)), ...mirrorStitches(chart.halfStitches)]
    draft.quarterStitches = [...(draft.quarterStitches ?? []).filter((item) => !selected(item)), ...mirrorStitches(chart.quarterStitches)]
    const lineInside = (line: ChartGridLine) => [line.x1, line.x2].every((x) => x >= cellSelection.left && x <= cellSelection.right + 1) && [line.y1, line.y2].every((y) => y >= cellSelection.top && y <= cellSelection.bottom + 1)
    const transformedLines = (chart.customLines ?? []).filter(lineInside).map((line) => ({ ...line, x1: horizontal ? cellSelection.left + cellSelection.right + 1 - line.x1 : line.x1, x2: horizontal ? cellSelection.left + cellSelection.right + 1 - line.x2 : line.x2, y1: horizontal ? line.y1 : cellSelection.top + cellSelection.bottom + 1 - line.y1, y2: horizontal ? line.y2 : cellSelection.top + cellSelection.bottom + 1 - line.y2 }))
    draft.customLines = [...(draft.customLines ?? []).filter((line) => !lineInside(line)), ...transformedLines]
    transition(draft)
  }

  function svgPointFromClient(clientX: number, clientY: number) {
    const bounds = freeformSvgRef.current?.getBoundingClientRect()
    if (!bounds) return { x: 0, y: 0 }
    const side = Math.min(bounds.width / 1000, bounds.height / 800)
    return { x: (clientX - bounds.left - (bounds.width - 1000 * side) / 2) / side, y: (clientY - bounds.top - (bounds.height - 800 * side) / 2) / side }
  }

  function symbolPoint(event: PointerEvent<SVGSVGElement>) {
    return svgPointFromClient(event.clientX, event.clientY)
  }

  function onFreeformPointerDown(event: PointerEvent<SVGSVGElement>) {
    if (!chart || chart.craft !== 'crochet' || event.button !== 0) return
    const point = symbolPoint(event)
    if (selectedSymbol && tool === 'paint') {
      const layer = chart.layers.find((item) => item.id === activeLayer && item.visible && !item.locked)
      if (!layer) return
      const object: CrochetSymbolObject = { id: crypto.randomUUID(), symbol: selectedSymbol, x: Math.min(980, Math.max(20, point.x)), y: Math.min(775, Math.max(25, point.y)), scale: 1, rotation: 0, color: selectedColor, layerId: layer.id }
      transition({ ...chart, objects: [...chart.objects, object] })
      setSelectedObjects([object.id])
      return
    }
    freeSelectionStartRef.current = point
    setFreeformSelection({ x: point.x, y: point.y, width: 0, height: 0 })
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onFreeformPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (!freeSelectionStartRef.current) return
    const point = symbolPoint(event)
    const start = freeSelectionStartRef.current
    setFreeformSelection({ x: Math.min(start.x, point.x), y: Math.min(start.y, point.y), width: Math.abs(start.x - point.x), height: Math.abs(start.y - point.y) })
  }

  function onFreeformPointerUp() {
    if (!chart || !freeSelectionStartRef.current) return
    const rect = freeformSelection
    if (!rect || (rect.width < 3 && rect.height < 3)) setSelectedObjects([])
    else setSelectedObjects(chart.objects.filter((object) => Math.abs(object.x - rect.x - rect.width / 2) <= rect.width / 2 + 20 * object.scale && Math.abs(object.y - rect.y - rect.height / 2) <= rect.height / 2 + 25 * object.scale &&
      chart.layers.some((layer) => layer.id === object.layerId && layer.visible && !layer.locked)).map((object) => object.id))
    setFreeformSelection(null)
    freeSelectionStartRef.current = null
  }

  function startObjectDrag(event: PointerEvent<SVGGElement>, object: CrochetSymbolObject) {
    if (!chart || chart.craft !== 'crochet') return
    event.stopPropagation()
    const layer = chart.layers.find((item) => item.id === object.layerId)
    if (!layer || layer.locked || !layer.visible) return
    const point = svgPointFromClient(event.clientX, event.clientY)
    const ids = selectedObjects.includes(object.id) ? selectedObjects : [object.id]
    setSelectedObjects(ids)
    objectDragRef.current = { before: cloneChart(chart), x: point.x, y: point.y, ids }
    ;(event.currentTarget.ownerSVGElement ?? event.currentTarget).setPointerCapture(event.pointerId)
  }

  function moveObjects(event: React.PointerEvent<SVGSVGElement>) {
    if (!objectDragRef.current || !chart) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const side = Math.min(bounds.width / 1000, bounds.height / 800)
    const point = { x: (event.clientX - bounds.left - (bounds.width - 1000 * side) / 2) / side, y: (event.clientY - bounds.top - (bounds.height - 800 * side) / 2) / side }
    const deltaX = point.x - objectDragRef.current.x
    const deltaY = point.y - objectDragRef.current.y
    const selected = new Set(objectDragRef.current.ids)
    const draft = { ...chart, objects: chart.objects.map((item) => selected.has(item.id) ? { ...item, x: item.x + deltaX, y: item.y + deltaY } : item) }
    objectDragRef.current.x = point.x
    objectDragRef.current.y = point.y
    chartRef.current = draft
    setChart(draft)
  }

  function stopObjectDrag() {
    if (!objectDragRef.current || !chartRef.current) return
    finishGesture(objectDragRef.current.before, chartRef.current)
    objectDragRef.current = null
  }

  function removeSelectedObjects() {
    const current = chartRef.current
    const selection = selectedObjectsRef.current
    if (!current || current.craft !== 'crochet' || !selection.length) return
    const ids = new Set(selection)
    transition({ ...current, objects: current.objects.filter((item) => !ids.has(item.id)) })
    setSelectedObjects([])
  }

  function transformSelected(transform: (object: CrochetSymbolObject) => CrochetSymbolObject) {
    if (!chart || chart.craft !== 'crochet' || !selectedObjects.length) return
    const ids = new Set(selectedObjects)
    transition({ ...chart, objects: chart.objects.map((item) => ids.has(item.id) ? transform(item) : item) })
  }

  function addLayer() {
    if (!chart || chart.craft !== 'crochet') return
    const layer: ChartLayer = { id: crypto.randomUUID(), name: `레이어 ${chart.layers.length + 1}`, visible: true, locked: false }
    transition({ ...chart, layers: [layer, ...chart.layers] })
    setActiveLayer(layer.id)
  }

  function moveLayer(id: string, offset: -1 | 1) {
    if (!chart || chart.craft !== 'crochet') return
    const layers = [...chart.layers]
    const index = layers.findIndex((layer) => layer.id === id)
    const target = index + offset
    if (index < 0 || target < 0 || target >= layers.length) return
    ;[layers[index], layers[target]] = [layers[target], layers[index]]
    transition({ ...chart, layers })
  }

  function updateLayer(id: string, change: Partial<ChartLayer>) {
    if (!chart || chart.craft !== 'crochet') return
    transition({ ...chart, layers: chart.layers.map((layer) => layer.id === id ? { ...layer, ...change } : layer) })
    if (change.locked || change.visible === false) {
      const layer = chart.layers.find((item) => item.id === id)
      if (layer && (change.locked || !change.visible)) setSelectedObjects((items) => items.filter((objectId) => !chart.objects.some((object) => object.id === objectId && object.layerId === id)))
    }
  }

  if (!chart || chart.id !== id) return missing
    ? <main className="chart-not-found"><h1>{t("차트를 찾을 수 없습니다")}</h1><button className="secondary-button" onClick={() => navigate('/projects')}>{t("프로젝트")}</button></main>
    : <BrandLoading kind="chart" requestId={'chart-data:' + id} layout="screen" />

  return (
    <main className="chart-editor-shell">
      <header className="chart-editor-header">
        <button className="chart-back" onClick={() => { const current = chartRef.current; if (current) void saveChart(current).then(() => navigate('/projects'), () => navigate('/projects')); else navigate('/projects') }} aria-label={t("프로젝트")}><ArrowLeft size={20} /><span>{t("프로젝트")}</span></button>
        <input className="chart-title-input" aria-label={t("차트 이름")} maxLength={120} value={chart.title} onChange={(event) => { chartRef.current = { ...chart, title: event.target.value }; setChart(chartRef.current) }} onBlur={(event) => updateTitle(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
        <button className="chart-icon-button" disabled={!past.length} onClick={undo} title={t("실행 취소")} aria-label={t("실행 취소")}><Undo2 size={17} /></button>
        <button className="chart-icon-button" disabled={!future.length} onClick={redo} title={t("다시 실행")} aria-label={t("다시 실행")}><Redo2 size={17} /></button>
        <span className={'chart-save-state ' + saveStatus} role="status" aria-live="polite" aria-atomic="true">{saveStatus === 'saved' ? <><Check size={14} />{t(" 저장됨")}</> : saveStatus === 'saving' ? <><Save size={14} />{t(" 저장 중")}</> : t('저장 오류')}</span>
        <details ref={exportMenuRef} open={exportMenuOpen} className="chart-export-menu"><summary ref={exportMenuTriggerRef} aria-label={t("내보내기")} onClick={(event) => { event.preventDefault(); setExportMenuOpen((open) => !open) }}><Download size={17} /><ChevronDown size={13} /></summary><div><button disabled={exporting} onClick={() => { setExportMenuOpen(false); void doExport('png') }}>{t("PNG 이미지 저장")}</button><button disabled={exporting} onClick={() => { setExportMenuOpen(false); void doExport('pdf') }}>{t("PDF 저장")}</button>{chart.craft !== 'crochet' && <button disabled={!canExportPatternMakerChart(chart)} title={!canExportPatternMakerChart(chart) ? t('호환되지 않는 기호는 PatternMaker JSON으로 내보낼 수 없습니다.') : undefined} onClick={() => { setExportMenuOpen(false); downloadPatternJson() }}>{t('호환 JSON 저장')}</button>}</div></details>
      </header>
      {chart.craft !== 'crochet' ? <div className="chart-editor-main knitting-editor">
        <aside className="chart-tool-panel">
          <p className="chart-tool-heading">{t("색상")}</p>
          <div className="chart-palette">{chart.palette.map((color, index) => <div className="chart-swatch-wrap" key={index}><button aria-label={t('색상 {count}', { count: formatNumber(index + 1) })} className={'chart-swatch ' + (selectedPaletteIndex === index ? 'chosen' : '')} style={{ backgroundColor: color }} onClick={() => { setSelectedColor(color); setSelectedPaletteIndex(index); setTool('paint') }} /><label className="chart-swatch-edit"><Pipette size={12} aria-hidden="true" /><input type="color" aria-label={t("색상 변경")} value={color} onChange={(event) => updatePaletteColor(index, event.target.value)} /></label></div>)}
            {chart.palette.length < 12 && <label className="chart-add-swatch"><Plus size={15} /><input type="color" aria-label={t("색상 추가")} value={selectedColor} onChange={(event) => addPaletteColor(event.target.value)} /></label>}</div>
          <p className="chart-tool-heading">{t("도구")}</p>
          <div className="chart-grid-tools">
            <ToolButton active={tool === 'paint'} title={t("색칠")} onClick={() => setTool('paint')}><Paintbrush size={18} /></ToolButton>
            <ToolButton active={tool === 'erase'} title={t("지우개")} onClick={() => setTool('erase')}><Eraser size={18} /></ToolButton>
            <ToolButton active={tool === 'fill'} title={t("영역 채우기")} onClick={() => setTool('fill')}><PaintBucket size={18} /></ToolButton>
            <ToolButton active={tool === 'select'} title={t("영역 선택")} onClick={() => setTool('select')}><MousePointer2 size={18} /></ToolButton>
            <ToolButton active={tool === 'pan'} title={t("화면 이동")} onClick={() => setTool('pan')}><Hand size={18} /></ToolButton>
            <ToolButton active={tool === 'half'} title={t('1/2 스티치')} onClick={() => setTool('half')}>½</ToolButton>
            <ToolButton active={tool === 'quarter'} title={t('1/4 스티치')} onClick={() => setTool('quarter')}>¼</ToolButton>
            <ToolButton active={tool === 'line'} title={t('백스티치')} onClick={() => setTool('line')}>╱</ToolButton>
          </div>
          {cellSelection && <div className="chart-selection-tools"><button onClick={copySelection}><Copy size={14} />{t(" 복사")}</button><button onClick={pasteSelection}>{t("붙여넣기")}</button><button aria-label={t("좌우 반전")} onClick={() => mirrorSelection(true)}><FlipHorizontal2 size={15} /></button><button aria-label={t("상하 반전")} onClick={() => mirrorSelection(false)}><FlipVertical2 size={15} /></button></div>}
          <div className="chart-grid-size"><label>{t('가로 코 수')}<input type="number" min={1} max={200} value={gridWidthInput} onChange={(event) => setGridWidthInput(event.target.value)} onBlur={() => { const width = Math.max(1, Math.min(200, Number(gridWidthInput) || 1)); setGridWidthInput(String(width)); transition(resizeChartGrid(chart, width, chart.height)) }} /></label><label>{t('세로 단 수')}<input type="number" min={1} max={200} value={gridHeightInput} onChange={(event) => setGridHeightInput(event.target.value)} onBlur={() => { const height = Math.max(1, Math.min(200, Number(gridHeightInput) || 1)); setGridHeightInput(String(height)); transition(resizeChartGrid(chart, chart.width, height)) }} /></label></div>
          <details className="chart-grid-settings"><summary>{t('모눈 설정')}</summary>
            <label>{t('가로 칸 비율')}<input type="number" min={4} max={80} value={chart.grid?.cellWidth ?? 20} onChange={(event) => updateGrid({ cellWidth: Math.max(4, Math.min(80, Number(event.target.value) || 20)) })} /></label>
            <label>{t('세로 칸 비율')}<input type="number" min={4} max={80} value={chart.grid?.cellHeight ?? 20} onChange={(event) => updateGrid({ cellHeight: Math.max(4, Math.min(80, Number(event.target.value) || 20)) })} /></label>
            <label>{t('가로 눈금 방향')}<select value={chart.grid?.horizontal ?? 'rightToLeft'} onChange={(event) => updateGrid({ horizontal: event.target.value as 'leftToRight' | 'rightToLeft' })}><option value="leftToRight">{t('왼쪽에서 오른쪽')}</option><option value="rightToLeft">{t('오른쪽에서 왼쪽')}</option></select></label>
            <label>{t('세로 눈금 방향')}<select value={chart.grid?.vertical ?? 'bottomToTop'} onChange={(event) => updateGrid({ vertical: event.target.value as 'topToBottom' | 'bottomToTop' })}><option value="topToBottom">{t('위에서 아래')}</option><option value="bottomToTop">{t('아래에서 위')}</option></select></label>
            <label><input type="checkbox" checked={chart.grid?.showRuler ?? true} onChange={(event) => updateGrid({ showRuler: event.target.checked })} />{t('눈금 표시')}</label>
            <label>{t('눈금 간격')}<input type="number" min={1} max={100} value={chart.grid?.interval ?? 5} onChange={(event) => updateGrid({ interval: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} /></label>
            <label>{t('강조선 간격')}<input type="number" min={0} max={100} value={chart.grid?.highlightLines?.[0]?.interval ?? 0} onChange={(event) => { const current = chart.grid?.highlightLines?.[0] ?? { interval: 0, color: '#52616b', thickness: 2 }; updateGrid({ highlightLines: [{ ...current, interval: Math.max(0, Math.min(100, Number(event.target.value) || 0)) }] }) }} /></label>
            <label>{t('배경 사진')}<input type="file" accept="image/*" onChange={(event) => { addTracingImage(event.target.files?.[0]); event.currentTarget.value = '' }} /></label>
            {chart.backgroundImage && <button onClick={() => transition({ ...chart, backgroundImage: null })}>{t('배경 사진 제거')}</button>}
          </details>
          <details className="chart-grid-settings"><summary>{t('색상 기호 사전')}</summary>{chart.palette.map((color, index) => <div className="chart-symbol-key-row" key={index}><span style={{ backgroundColor: color }} /><label><span>{t('기호')}</span><input maxLength={5} value={chart.paletteSymbols?.[index] ?? ''} placeholder={t('기호 없음')} onChange={(event) => { const symbols = [...(chart.paletteSymbols ?? chart.palette.map(() => null))]; symbols[index] = event.target.value || null; transition({ ...chart, paletteSymbols: symbols }) }} /></label><label><span>{t('색상표')}</span><input value={chart.paletteNames?.[index] ?? ''} onChange={(event) => { const names = [...(chart.paletteNames ?? chart.palette.map(() => null))]; names[index] = event.target.value || null; transition({ ...chart, paletteNames: names }) }} /></label></div>)}</details>
          <details className="chart-grid-settings"><summary>{t('DMC 색상표')}</summary><p>{t('화면 색은 참고용입니다. 실제 실 색상과 다를 수 있습니다.')}</p><label>{t('DMC 번호')}<input type="search" value={dmcQuery} placeholder={t('DMC 번호를 입력하세요.')} onChange={(event) => setDmcQuery(event.target.value)} /></label>{dmcNotice && <p role="status">{dmcNotice}</p>}<div className="chart-dmc-swatches">{DMC_COLORS.filter((color) => !dmcQuery || (color.code + ' ' + color.name).toLocaleLowerCase().includes(dmcQuery.toLocaleLowerCase())).map((color) => <button key={color.code} aria-label={`DMC ${color.code} ${color.name}`} onClick={() => chooseDmcColor(color)}><span style={{ backgroundColor: color.hex }} />DMC {color.code} · {color.name}</button>)}</div></details>
        </aside>
        <section className="chart-canvas-area">
          <div className="chart-canvas-viewport" ref={viewportRef}>
            <canvas ref={canvasRef} className={'knit-canvas tool-' + tool} onPointerDown={onGridPointerDown} onPointerMove={onGridPointerMove} onPointerUp={onGridPointerUp} onPointerCancel={onGridPointerUp} aria-label={t("대바늘 색상 차트 편집 캔버스")} />
          </div>
          <ZoomControls zoom={zoom} setZoom={setZoom} maxZoom={gridMetrics?.maxZoom} />
          <div className="chart-pattern-controls">
            <button onClick={() => { setProgressActive((active) => !active); setProgressPosition(0) }}>{progressActive ? t('진행 중지') : t('뜨기 진행 시작')}</button>
            <select aria-label={t('뜨기 진행 시작')} value={progressMode} onChange={(event) => { setProgressMode(event.target.value as 'row' | 'stitch'); setProgressPosition(0) }}><option value="row">{t('행 진행')}</option><option value="stitch">{t('코 진행')}</option></select>
            <button aria-label={t('이전 단')} onClick={() => setProgressPosition((position) => Math.max(0, position - 1))}>{t('이전 단')}</button>
            <button aria-label={t('다음 단')} onClick={() => setProgressPosition((position) => Math.min((progressMode === 'row' ? chart.height : chart.cells.length) - 1, position + 1))}>{t('다음 단')}</button>
            <button onClick={() => setInstructionOpen((open) => !open)}>{t('서술형 도안')}</button>
            <button onClick={() => setStampOpen((open) => !open)}>{t('글자 도장')}</button>
          </div>
          {instructionOpen && <section className="chart-instructions-panel"><div><strong>{t('서술형 패턴')}</strong><select aria-label={t('서술형 도안')} value={instructionMode} onChange={(event) => setInstructionMode(event.target.value as 'flat' | 'circular')}><option value="flat">{t('왕복뜨기')}</option><option value="circular">{t('원형뜨기')}</option></select><button onClick={() => setInstructionOpen(false)} aria-label={t('닫기')}>×</button></div><ol>{generateChartInstructions(chart, instructionMode).map((row) => <li key={row.chartRow}>{t('단 {row}', { row: row.rowNumber })} · {row.side} · {row.text}</li>)}</ol><button onClick={() => { const content = generateChartInstructions(chart, instructionMode).map((row) => `단 ${row.rowNumber} · ${row.side} · ${row.text}`).join('\n'); const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' })); const anchor = window.document.createElement('a'); anchor.href = url; anchor.download = (chart.title || 'pattern') + '.txt'; anchor.click(); URL.revokeObjectURL(url) }}>{t('TXT 저장')}</button></section>}
          {stampOpen && <section className="chart-stamp-panel"><label>{t('도장 문구')}<input maxLength={20} value={stampText} onChange={(event) => setStampText(event.target.value)} placeholder="ABC 123" /></label><button onClick={stampTextOnChart}>{t('모눈에 넣기')}</button><small>{t('영문 대문자와 숫자만 20자까지 입력할 수 있습니다.')}</small></section>}
        </section>
      </div> : <div className="chart-editor-main crochet-editor">
        <aside className="chart-tool-panel crochet-tool-panel">
          <p className="chart-tool-heading">{t("뜨개 기호")}</p>
          <div className="chart-symbol-list">{crochetSymbols.map((item) => <button key={item.id} className={'chart-symbol-option ' + (selectedSymbol === item.id && tool === 'paint' ? 'active' : '')} onClick={() => { setSelectedSymbol(item.id); setTool('paint') }}><svg viewBox="0 0 40 50" aria-hidden="true"><g color={selectedColor} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><SymbolGlyph symbol={item.id} /></g></svg><span>{t(item.name as LocaleKey)}</span></button>)}</div>
          <div className="chart-crochet-palette" aria-label={t("실 색상")}>{chart.palette.map((color, index) => <div className="chart-swatch-wrap" key={index}><button aria-label={t('실 색상 {count}', { count: formatNumber(index + 1) })} className={'chart-swatch ' + (selectedColor === color ? 'chosen' : '')} style={{ backgroundColor: color }} onClick={() => chooseColor(color)} /><label className="chart-swatch-edit"><Pipette size={12} aria-hidden="true" /><input type="color" aria-label={t("실 색상 변경")} value={color} onChange={(event) => updatePaletteColor(index, event.target.value)} /></label></div>)}{chart.palette.length < 12 && <label className="chart-add-swatch"><Plus size={15} /><input type="color" aria-label={t("실 색상 추가")} value={selectedColor} onChange={(event) => addPaletteColor(event.target.value)} /></label>}</div>
          <ToolButton active={tool !== 'paint'} title={t("기호 선택")} onClick={() => setTool('select')}><MousePointer2 size={18} /></ToolButton>
          <div className="chart-layer-panel"><div className="chart-layer-heading"><strong><Layers size={15} />{t(" 레이어")}</strong><button aria-label={t("레이어 추가")} onClick={addLayer}><Plus size={16} /></button></div>
            {chart.layers.map((layer, index) => <div key={layer.id} className={'chart-layer-row ' + (activeLayer === layer.id ? 'active' : '')} onClick={() => setActiveLayer(layer.id)}><input aria-label={layer.name + ' ' + t('표시')} type="checkbox" checked={layer.visible} onChange={(event) => updateLayer(layer.id, { visible: event.target.checked })} /><input aria-label={t("레이어 이름")} value={layer.name} onClick={(event) => event.stopPropagation()} onChange={(event) => updateLayer(layer.id, { name: event.target.value })} /><button aria-label={layer.locked ? t('레이어 잠금 해제') : t('레이어 잠금')} onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { locked: !layer.locked }) }}>{layer.locked ? <LockKeyhole size={15} aria-hidden="true" /> : <LockKeyholeOpen size={15} aria-hidden="true" />}</button><button disabled={index === 0} aria-label={t("레이어 위로")} onClick={(event) => { event.stopPropagation(); moveLayer(layer.id, -1) }}><ChevronUp size={15} aria-hidden="true" /></button><button disabled={index === chart.layers.length - 1} aria-label={t("레이어 아래로")} onClick={(event) => { event.stopPropagation(); moveLayer(layer.id, 1) }}><ChevronDown size={15} aria-hidden="true" /></button></div>)}
          </div>
        </aside>
        <section className="chart-canvas-area crochet-canvas-area">
          <div className="chart-freeform-toolbar" aria-label={t("선택한 기호 편집")}>
            <span>{selectedObjects.length ? t('{count}개 선택', { count: formatNumber(selectedObjects.length) }) : t('기호를 선택해 이동')}</span>
            <button aria-label={t('선택한 기호 크게')} disabled={!selectedObjects.length} onClick={() => transformSelected((item) => ({ ...item, scale: Math.min(4, item.scale + .15) }))}><Plus size={15} />{t(" 크게")}</button>
            <button aria-label={t('선택한 기호 작게')} disabled={!selectedObjects.length} onClick={() => transformSelected((item) => ({ ...item, scale: Math.max(.25, item.scale - .15) }))}><Minus size={15} />{t(" 작게")}</button>
            <button aria-label={t('선택한 기호를 시계 반대 방향으로 회전')} disabled={!selectedObjects.length} onClick={() => transformSelected((item) => ({ ...item, rotation: item.rotation - 15 }))}><RotateCcw size={15} /></button>
            <button aria-label={t('선택한 기호를 시계 방향으로 회전')} disabled={!selectedObjects.length} onClick={() => transformSelected((item) => ({ ...item, rotation: item.rotation + 15 }))}><RotateCw size={15} /></button>
            <button aria-label={t('선택한 기호 복제')} disabled={!selectedObjects.length} onClick={() => { if (!chart || chart.craft !== 'crochet') return; const ids = new Set(selectedObjects); const copies = chart.objects.filter((item) => ids.has(item.id)).map((item) => ({ ...item, id: crypto.randomUUID(), x: item.x + 45, y: item.y + 45 })); transition({ ...chart, objects: [...chart.objects, ...copies] }); setSelectedObjects(copies.map((item) => item.id)) }}><Copy size={15} /></button>
            <button aria-label={t('선택한 기호 삭제')} disabled={!selectedObjects.length} onClick={removeSelectedObjects}><Trash2 size={15} /></button>
          </div>
          <div className="chart-freeform-viewport">
            <svg ref={freeformSvgRef} className="chart-freeform-canvas" style={{ width: `${zoom * 100}%`, minWidth: zoom > 1 ? `${zoom * 600}px` : undefined }} viewBox="0 0 1000 800" onPointerDown={onFreeformPointerDown} onPointerMove={(event) => { onFreeformPointerMove(event); moveObjects(event) }} onPointerUp={() => { onFreeformPointerUp(); stopObjectDrag() }} onPointerCancel={() => { stopObjectDrag(); freeSelectionStartRef.current = null; setFreeformSelection(null) }} aria-label={t("코바늘 기호 차트 편집 캔버스")}>
              <defs><pattern id="chart-dot-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#e7ebf1" /></pattern></defs>
              <rect width="1000" height="800" fill="#fff" /><rect width="1000" height="800" fill="url(#chart-dot-grid)" />
              {[...chart.objects].filter((item) => chart.layers.some((layer) => layer.id === item.layerId && layer.visible)).sort((a, b) => chart.layers.findIndex((layer) => b.layerId === layer.id) - chart.layers.findIndex((layer) => a.layerId === layer.id)).map((item) => <g key={item.id} transform={`translate(${item.x} ${item.y}) rotate(${item.rotation}) scale(${item.scale})`} color={item.color} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" onPointerDown={(event) => startObjectDrag(event, item)}>
                <g transform="translate(-20 -25)"><SymbolGlyph symbol={item.symbol} />{selectedObjects.includes(item.id) && <rect x="1" y="1" width="38" height="48" fill="none" stroke={DESIGN_SYSTEM_COLORS.primary} strokeWidth="1.5" strokeDasharray="3 2" />}</g>
              </g>)}
              {freeformSelection && <rect x={freeformSelection.x} y={freeformSelection.y} width={freeformSelection.width} height={freeformSelection.height} fill={DESIGN_SYSTEM_COLORS.primarySoft} stroke={DESIGN_SYSTEM_COLORS.primary} strokeDasharray="5 4" pointerEvents="none" />}
            </svg>
          </div>
          <ZoomControls zoom={zoom} setZoom={setZoom} />
        </section>
      </div>}
    </main>
  )
}

function ToolButton({ active, title, onClick, children }: { active: boolean; title: string; onClick: () => void; children: ReactNode }) {
  return <button className={'chart-tool-button ' + (active ? 'active' : '')} aria-label={title} title={title} onClick={onClick}>{children}</button>
}

function ZoomControls({ zoom, setZoom, maxZoom = 2.6 }: { zoom: number; setZoom: (value: number) => void; maxZoom?: number }) {
  const percent = Math.round(Math.min(zoom, maxZoom) * 100)
  return <div className="chart-zoom-controls"><button aria-label={t("축소")} onClick={() => setZoom(Math.max(.4, +(zoom - .2).toFixed(1)))}><Minus size={15} /></button><span><AnimatedNumber value={percent} format={(value) => `${value}%`} /></span><button aria-label={t("확대")} onClick={() => setZoom(Math.min(maxZoom, +(zoom + .2).toFixed(1)))}><Plus size={15} /></button></div>
}
