import { t } from './locales/index'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CircleDot, Grid3X3, Image as ImageIcon, MousePointer2, Rows3, Ruler, Scissors, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { createCrochetChart, createGridChart } from './charts'
import { saveChart } from './storage'
import type { ChartCraft, ChartUnit } from './types'
import { AnimatedNumber } from './AnimatedNumber'
import AppNavigation from './AppNavigation'
import { imageFileToGrid, type QuantizedGrid } from './chartImage'
import { parsePatternMakerChart } from './patternMakerImport'
import './Chart.css'

export default function ChartCreate() {
  const navigate = useNavigate()
  const [craft, setCraft] = useState<ChartCraft | null>(null)
  const [importCraft, setImportCraft] = useState<Exclude<ChartCraft, 'crochet'>>('knitting')
  const [photoMode, setPhotoMode] = useState(false)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoColors, setPhotoColors] = useState(12)
  const [photoPreview, setPhotoPreview] = useState<QuantizedGrid | null>(null)
  const [isConvertingPhoto, setIsConvertingPhoto] = useState(false)
  const photoCanvasRef = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(20)
  const [height, setHeight] = useState(20)
  const [gaugeStitches, setGaugeStitches] = useState(18)
  const [gaugeRows, setGaugeRows] = useState(24)
  const [unit, setUnit] = useState<ChartUnit>('in')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const basis = unit === 'in' ? 4 : 10
  const physicalWidth = width / gaugeStitches * basis
  const physicalHeight = height / gaugeRows * basis
  const unitLabel = unit === 'in' ? 'in' : 'cm'

  useEffect(() => {
    if (!photoMode || !photoFile) return
    let active = true
    void imageFileToGrid(photoFile, width, height, photoColors).then((result) => {
      if (active) {
        setPhotoPreview(result.palette.length ? result : null)
        if (!result.palette.length) setError(t('사진에서 색상 픽셀을 찾지 못했습니다.'))
      }
    }).catch(() => {
      if (active) { setPhotoPreview(null); setError(t('사진을 읽을 수 없습니다. 다른 이미지를 선택해 주세요.')) }
    }).finally(() => { if (active) setIsConvertingPhoto(false) })
    return () => { active = false }
  }, [photoMode, photoFile, width, height, photoColors])

  useEffect(() => {
    const canvas = photoCanvasRef.current
    if (!canvas || !photoPreview) return
    const scale = Math.max(1, Math.floor(600 / width))
    canvas.width = width * scale
    canvas.height = height * scale
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    photoPreview.cells.forEach((color, index) => {
      if (!color) return
      context.fillStyle = color
      context.fillRect(index % width * scale, Math.floor(index / width) * scale, scale, scale)
    })
    context.strokeStyle = 'rgba(100, 116, 139, .35)'
    context.lineWidth = 1
    for (let col = 0; col <= width; col++) {
      context.beginPath(); context.moveTo(col * scale, 0); context.lineTo(col * scale, canvas.height); context.stroke()
    }
    for (let row = 0; row <= height; row++) {
      context.beginPath(); context.moveTo(0, row * scale); context.lineTo(canvas.width, row * scale); context.stroke()
    }
  }, [photoPreview, width, height])

  function changeUnit(next: ChartUnit) {
    if (next === unit) return
    const factor = next === 'cm' ? 10 / 10.16 : 10.16 / 10
    setGaugeStitches(Math.max(1, Math.round(gaugeStitches * factor)))
    setGaugeRows(Math.max(1, Math.round(gaugeRows * factor)))
    setUnit(next)
  }

  async function importPattern(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      if (file.size > 12 * 1024 * 1024) throw new Error('file too large')
      const chart = parsePatternMakerChart(await file.text(), file.name.replace(/\.[^.]+$/, ''), importCraft)
      await saveChart(chart)
      navigate('/chart/' + chart.id)
    } catch {
      setError(t('JSON 파일 형식 또는 차트 데이터가 올바르지 않습니다.'))
      setBusy(false)
    }
  }

  async function makeChart() {
    if (!craft) return
    setBusy(true)
    setError('')
    try {
      const chart = craft === 'crochet'
        ? createCrochetChart()
        : createGridChart(craft, width, height, unit, gaugeStitches, gaugeRows)
      if (photoMode && photoPreview) {
        chart.cells = photoPreview.cells
        chart.palette = photoPreview.palette
        chart.title = photoFile?.name.replace(/\.[^.]+$/, '') || t('사진 도안')
      }
      await saveChart(chart)
      navigate('/chart/' + chart.id)
    } catch {
      setError(t('차트를 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'))
      setBusy(false)
    }
  }

  return (
    <div className="app-page-frame">
      <AppNavigation active="patterns" />
      <main className="app-page-main chart-create-shell">
      <header className="chart-create-header">
      <button className="chart-back" onClick={() => { if (craft) { setCraft(null); setPhotoMode(false); setPhotoFile(null); setPhotoPreview(null); setIsConvertingPhoto(false) } else navigate('/projects') }} aria-label={t("뒤로")}><ArrowLeft size={20} /></button>
        <strong>{t("차트 만들기")}</strong><span />
      </header>
      <section className="chart-create-content">
        {!craft ? <>
          <p className="chart-eyebrow">{t("새로운 도안")}</p><h1>{t("어떤 도안을 만들까요?")}</h1>
          <div className="craft-options">
            <button className="craft-card" onClick={() => { setCraft('crochet'); setPhotoMode(false); setIsConvertingPhoto(false) }}><span className="craft-icon crochet-icon"><Scissors size={31} /></span><span><strong>{t("코바늘 도안")}</strong><small>{t("기호를 자유롭게 놓아 나만의 도안을 만들어요.")}</small></span><b>›</b></button>
            <button className="craft-card" onClick={() => { setCraft('knitting'); setPhotoMode(false); setIsConvertingPhoto(false) }}><span className="craft-icon knitting-icon"><Grid3X3 size={31} /></span><span><strong>{t("대바늘 도안")}</strong><small>{t("색상 차트를 만들고 격자에 색을 채워요.")}</small></span><b>›</b></button>
            <button className="craft-card" onClick={() => { setCraft('knitting'); setPhotoMode(true); setPhotoPreview(null); setPhotoFile(null); setIsConvertingPhoto(false) }}><span className="craft-icon knitting-icon"><ImageIcon size={31} /></span><span><strong>{t('사진으로 시작하기')}</strong><small>{t('사진을 색상 모눈으로 바꿔 편집합니다.')}</small></span><b>›</b></button>
          </div>
          <label className="chart-craft-selector">{t('공예 유형')}<select value="knitting" onChange={(event) => setCraft(event.target.value as ChartCraft)}><option value="knitting">{t('대바늘 도안')}</option><option value="crossStitch">{t('십자수 도안')}</option><option value="diamondPainting">{t('보석십자수 도안')}</option><option value="fuseBeads">{t('비즈 공예 도안')}</option><option value="macramePixel">{t('픽셀 마크라메 도안')}</option><option value="latchHook">{t('래치훅 도안')}</option><option value="quilt">{t('퀼트 도안')}</option><option value="other">{t('기타 모눈 도안')}</option></select></label>
          <div className="chart-json-import"><label>{t('PatternMaker JSON 불러오기')}<input type="file" accept="application/json,.json" disabled={busy} onChange={(event) => { void importPattern(event.target.files?.[0]); event.currentTarget.value = '' }} /></label><select aria-label={t('공예 유형')} value={importCraft} onChange={(event) => setImportCraft(event.target.value as Exclude<ChartCraft, 'crochet'>)}><option value="knitting">{t('대바늘 도안')}</option><option value="crossStitch">{t('십자수 도안')}</option><option value="diamondPainting">{t('보석십자수 도안')}</option><option value="fuseBeads">{t('비즈 공예 도안')}</option><option value="macramePixel">{t('픽셀 마크라메 도안')}</option><option value="latchHook">{t('래치훅 도안')}</option><option value="quilt">{t('퀼트 도안')}</option><option value="other">{t('기타 모눈 도안')}</option></select></div>
          {error && <p className="chart-error" role="alert">{error}</p>}
        </> : craft === 'crochet' ? <>
          <p className="chart-eyebrow">{t("코바늘")}</p><h1>{t("Free Form 차트")}</h1>
          <div className="chart-choice selected"><span className="choice-symbol"><MousePointer2 size={20} aria-hidden="true" /></span><span><strong>{t("기호를 자유롭게 배치")}</strong><small>{t("캔버스 위에 코바늘 기호를 놓고 도안을 구성합니다.")}</small></span><CircleDot size={18} /></div>
          <p className="chart-hint"><Sparkles size={17} />{t(" 빈 캔버스에서 시작해요. 필요한 기호를 직접 배치할 수 있습니다.")}</p>
          {error && <p className="chart-error" role="alert">{error}</p>}
          <button className="primary-button chart-next" disabled={busy} onClick={() => void makeChart()}>{busy ? t('만드는 중…') : t('차트 만들기')}</button>
        </> : <>
          <p className="chart-eyebrow">{t(craft === 'knitting' ? '대바늘 · Colors' : craft === 'crossStitch' ? '십자수 도안' : craft === 'diamondPainting' ? '보석십자수 도안' : craft === 'fuseBeads' ? '비즈 공예 도안' : craft === 'macramePixel' ? '픽셀 마크라메 도안' : craft === 'latchHook' ? '래치훅 도안' : craft === 'quilt' ? '퀼트 도안' : '기타 모눈 도안')}</p><h1>{photoMode ? t('사진으로 시작하기') : t("차트 설정")}</h1>
          <div className="chart-choice selected"><span className="choice-symbol"><Rows3 size={20} /></span><span><strong>{photoMode ? t('사진으로 시작하기') : t("색상 차트")}</strong><small>{photoMode ? t('사진을 색상 모눈으로 바꿔 편집합니다.') : t("내 색상으로 빈 격자 도안을 만들어요.")}</small></span><CircleDot size={18} /></div>
          <div className="chart-fixed-choices"><span><b>{t("실 색상")}</b>{t("내 색상으로 시작")}</span><span><b>{t("작업 방식")}</b>{t("원형으로 뜨기")}</span><span><b>{t("시작 방식")}</b>{t("빈 차트로 시작")}</span></div>
          <div className="chart-settings-panel">
            <div className="chart-panel-heading"><Ruler size={17} /><strong>{t("격자와 게이지")}</strong></div>
            <div className="chart-number-grid">
              <label>{t("가로 ")}<span>{t("코")}</span><input type="number" min={1} max={200} value={width} onChange={(event) => { setError(''); if (photoMode && photoFile) setIsConvertingPhoto(true); setWidth(Math.min(200, Math.max(1, Number(event.target.value) || 1))) }} /></label>
              <label>{t("세로 ")}<span>{t("단")}</span><input type="number" min={1} max={200} value={height} onChange={(event) => { setError(''); if (photoMode && photoFile) setIsConvertingPhoto(true); setHeight(Math.min(200, Math.max(1, Number(event.target.value) || 1))) }} /></label>
            </div>
            {photoMode && <div className="chart-photo-import">
              <label>{t('사진 선택')}<input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0] ?? null; setError(''); setPhotoPreview(null); setPhotoFile(file); setIsConvertingPhoto(Boolean(file)); event.currentTarget.value = '' }} /></label>
              <label>{t('최대 색상 수')}<select value={photoColors} onChange={(event) => { setError(''); if (photoFile) setIsConvertingPhoto(true); setPhotoColors(Number(event.target.value)) }}>{[4, 8, 12, 16, 24, 32].map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
              {photoFile && <span>{photoFile.name}</span>}
              {isConvertingPhoto && <span role="status">{t('사진을 모눈으로 바꾸는 중…')}</span>}
              {photoPreview && <canvas ref={photoCanvasRef} className="chart-photo-preview" aria-label={t('사진 모눈 미리보기')} />}
            </div>}
            <div className="chart-number-grid">
              <label>{t("게이지 ")}<span>{t("코 / ")}{unit === 'in' ? '4 in' : '10 cm'}</span><input type="number" min={1} max={200} value={gaugeStitches} onChange={(event) => setGaugeStitches(Math.min(200, Math.max(1, Number(event.target.value) || 1)))} /></label>
              <label>{t("게이지 ")}<span>{t("단 / ")}{unit === 'in' ? '4 in' : '10 cm'}</span><input type="number" min={1} max={200} value={gaugeRows} onChange={(event) => setGaugeRows(Math.min(200, Math.max(1, Number(event.target.value) || 1)))} /></label>
            </div>
            <label className="chart-unit-field">{t("완성 크기 단위")}<select value={unit} onChange={(event) => changeUnit(event.target.value as ChartUnit)}><option value="in">inch (in)</option><option value="cm">{t("센티미터 (cm)")}</option></select></label>
            <div className="chart-size-result"><span>{t("예상 완성 크기")}</span><strong><AnimatedNumber value={Math.round(physicalWidth * 10)} format={(value) => (value / 10).toFixed(1)} resetKey={unit} /> × <AnimatedNumber value={Math.round(physicalHeight * 10)} format={(value) => (value / 10).toFixed(1)} resetKey={unit} /> {unitLabel}</strong></div>
            <small className="chart-size-note">{t("입력한 게이지와 코·단 수를 기준으로 계산합니다.")}</small>
          </div>
          {error && <p className="chart-error" role="alert">{error}</p>}
          <button className="primary-button chart-next" disabled={busy || photoMode && (!photoPreview || isConvertingPhoto)} onClick={() => void makeChart()}>{busy ? t('만드는 중…') : t('차트 만들기')}</button>
        </>}
      </section>
      </main>
    </div>
  )
}
