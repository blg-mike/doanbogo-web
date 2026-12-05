import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { t } from './locales'
import { getDocument } from './storage'
import { parsePattern, parsePatternText, patternToText, type PatternLine, type PatternParseResult } from './patternParser'
import { extractPatternLines, hasReadableText, PatternExtractCancelled } from './patternTextExtract'
import type { CounterSnapshot, PatternGuide, PatternPart } from './types'
import './PatternGuide.css'

type Stage =
  | { kind: 'start' }
  | { kind: 'reading'; page: number; total: number }
  | { kind: 'size'; lines: PatternLine[]; sizes: string[] }
  | { kind: 'review'; result: PatternParseResult }
  | { kind: 'edit' }

interface Props {
  documentId: string
  guide: PatternGuide | undefined
  counters: CounterSnapshot[]
  mainCounterId?: string
  /** 저장 실패 시 false. 시트는 입력을 유지한다. */
  onSave: (guide: PatternGuide | null) => Promise<boolean>
  onClose: () => void
  /** 업로드 후 자동으로 읽어 둔 도안 글. 사이즈가 여럿이면 사이즈 고르기부터 시작한다. */
  initialOffer?: { lines: PatternLine[]; sizes: string[] }
  /** 바로 켜기에 실패해 시트로 넘어왔을 때 보여줄 안내 */
  initialMessage?: string
}

const counterLabel = (counter: CounterSnapshot) => counter.name

export default function PatternGuideSheet({ documentId, guide, counters, mainCounterId, onSave, onClose, initialOffer, initialMessage }: Props) {
  // 사이즈가 하나인 제안은 검토 화면에서 시작한다(바로 켜기에 실패했거나 연결할 카운터가 없을 때).
  const [initialResult] = useState(() => {
    if (!initialOffer || initialOffer.sizes.length > 1) return null
    const result = parsePattern(initialOffer.lines, { sizeIndex: 0 })
    return result.parts.length ? result : null
  })
  const [stage, setStage] = useState<Stage>(() => initialOffer && initialOffer.sizes.length > 1 ? { kind: 'size', lines: initialOffer.lines, sizes: initialOffer.sizes } : initialResult ? { kind: 'review', result: initialResult } : guide ? { kind: 'edit' } : { kind: 'start' })
  const [text, setText] = useState(() => initialResult ? patternToText(initialResult.parts) : guide ? patternToText(guide.parts) : '')
  const [message, setMessage] = useState(initialMessage ?? '')
  const [saving, setSaving] = useState(false)
  const [counterId, setCounterId] = useState(() => guide?.counterId ?? mainCounterId ?? counters[0]?.id ?? '')
  const [size, setSize] = useState(initialResult?.size ?? guide?.size ?? '')
  const [sizes, setSizes] = useState<string[]>(initialResult?.sizes ?? guide?.sizes ?? [])
  const abortRef = useRef<AbortController | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  const savingRef = useRef(false)
  savingRef.current = saving
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    dialogRef.current?.focus()
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || savingRef.current) return
      event.stopPropagation()
      abortRef.current?.abort()
      onCloseRef.current()
    }
    window.addEventListener('keydown', handleKey, true)
    return () => {
      window.removeEventListener('keydown', handleKey, true)
      abortRef.current?.abort()
    }
  }, [])

  function close() {
    abortRef.current?.abort()
    onClose()
  }

  async function readPdf() {
    setMessage('')
    const controller = new AbortController()
    abortRef.current = controller
    setStage({ kind: 'reading', page: 0, total: 0 })
    try {
      const record = await getDocument(documentId)
      if (!record?.pdf || record.kind === 'photos') {
        setStage({ kind: 'start' })
        setMessage(t('사진 도안은 글자를 읽을 수 없어요. 직접 입력해 주세요.'))
        return
      }
      const extracted = await extractPatternLines(record.pdf, { signal: controller.signal, onProgress: (page, total) => setStage({ kind: 'reading', page, total }) })
      if (!hasReadableText(extracted)) {
        setStage({ kind: 'start' })
        setMessage(t('이 PDF는 글자가 거의 없어요(사진으로 된 도안 같아요). 직접 입력해 주세요.'))
        return
      }
      const detected = parsePattern(extracted.lines, { detectOnly: true })
      if (detected.sizes.length > 1) setStage({ kind: 'size', lines: extracted.lines, sizes: detected.sizes })
      else review(extracted.lines, 0)
    } catch (error) {
      if (error instanceof PatternExtractCancelled) { setStage(guide ? { kind: 'edit' } : { kind: 'start' }); return }
      console.warn('[Pattern] Text extraction failed.', error)
      setStage({ kind: 'start' })
      setMessage(t('도안 글자를 읽지 못했어요. 다시 시도하거나 직접 입력해 주세요.'))
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  /** 새로 켤 때는 바로 적용하고, 이미 있는 안내를 바꿀 때만 검토 화면을 보여준다. */
  function review(lines: PatternLine[], sizeIndex: number) {
    const result = parsePattern(lines, { sizeIndex })
    if (!result.parts.length) {
      setStage({ kind: 'start' })
      setMessage(t("파트·단을 찾지 못했어요. '1단: …'처럼 단 번호가 글로 적힌 도안인지 확인하거나 직접 입력해 주세요."))
      return
    }
    setSize(result.size)
    setSizes(result.sizes)
    setText(patternToText(result.parts))
    setStage({ kind: 'review', result })
    if (!guide) void save(result.parts, result)
  }

  async function save(parts: PatternPart[], meta: { size: string; sizes: string[] } = { size, sizes }) {
    if (!counterId) { setMessage(t('연결할 카운터가 없어요. 카운터를 먼저 추가해 주세요.')); return }
    setSaving(true)
    setMessage('')
    const activePartId = parts.some((part) => part.id === guide?.activePartId) ? guide!.activePartId : parts[0]?.id ?? null
    const ok = await onSave({ version: 1, counterId, activePartId, parts, updatedAt: Date.now(), ...(meta.size ? { size: meta.size } : {}), ...(meta.sizes.length ? { sizes: meta.sizes } : {}) })
    setSaving(false)
    if (ok) onClose()
    else setMessage(t('단별 안내를 저장하지 못했어요. 입력은 그대로 두었으니 다시 시도해 주세요.'))
  }

  function saveText() {
    const result = parsePatternText(text, guide?.parts ?? (stage.kind === 'review' ? stage.result.parts : []))
    if (result.errorLine !== null || !result.parts.length) {
      setMessage(result.errorLine !== null
        ? t("{line}번째 줄을 읽지 못했어요. '## 제목' 다음 줄부터 '1단: 설명'처럼 적어 주세요.", { line: result.errorLine })
        : t("파트를 찾지 못했어요. '## 제목' 다음 줄부터 '1단: 설명'처럼 적어 주세요."))
      return
    }
    void save(result.parts)
  }

  async function remove() {
    if (!window.confirm(t('단별 안내를 삭제할까요? 카운터 숫자는 그대로 남아요.'))) return
    setSaving(true)
    const ok = await onSave(null)
    setSaving(false)
    if (ok) onClose()
    else setMessage(t('단별 안내를 저장하지 못했어요. 입력은 그대로 두었으니 다시 시도해 주세요.'))
  }

  const counterSelect = counters.length > 1 && <label className="pattern-sheet-field">{t('연결할 카운터')}
    <select value={counterId} disabled={saving} onChange={(event) => setCounterId(event.currentTarget.value)}>{counters.map((counter) => <option key={counter.id} value={counter.id}>{counterLabel(counter)}</option>)}</select>
  </label>

  return createPortal(<div className="pattern-sheet-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget && !saving) close() }}>
    <div ref={dialogRef} className="pattern-sheet" role="dialog" aria-modal="true" aria-labelledby="pattern-sheet-title" tabIndex={-1}>
      <header><h2 id="pattern-sheet-title">{t('단별 안내')}</h2><button type="button" className="pattern-guide-icon" aria-label={t('닫기')} disabled={saving} onClick={close}><X size={20} /></button></header>
      <div className="pattern-sheet-body">
        {stage.kind === 'start' && <>
          <p className="pattern-sheet-description">{t('도안 글을 파트·단별 지시로 나눠 카운터와 함께 보여줘요. 모든 처리는 이 기기 안에서 해요.')}</p>
          <div className="pattern-sheet-actions vertical">
            <button type="button" className="primary" onClick={() => void readPdf()}>{t('단별 안내 켜기')}</button>
            <button type="button" onClick={() => { setText(text || '## 파트 1\n1단: '); setStage({ kind: 'edit' }) }}>{t('직접 입력')}</button>
          </div>
        </>}
        {stage.kind === 'reading' && <div className="pattern-sheet-progress" role="status">
          <p>{stage.total ? t('도안 글자 읽는 중… ({page}/{total})', { page: stage.page, total: stage.total }) : t('도안 여는 중…')}</p>
          <progress max={stage.total || 1} value={stage.page} />
          <button type="button" onClick={() => abortRef.current?.abort()}>{t('취소')}</button>
        </div>}
        {stage.kind === 'size' && <>
          <p className="pattern-sheet-description">{t('이 도안은 {count}가지 사이즈가 있어요. 뜨려는 사이즈를 고르면 바로 켜져요.', { count: stage.sizes.length })}</p>
          <div className="pattern-sheet-sizes" role="group" aria-label={t('사이즈')}>
            {stage.sizes.map((name, index) => <button type="button" key={name + index} disabled={saving} onClick={() => review(stage.lines, index)}>{name}</button>)}
          </div>
          <div className="pattern-sheet-actions"><button type="button" onClick={() => setStage(guide ? { kind: 'edit' } : { kind: 'start' })}>{t('취소')}</button></div>
        </>}
        {stage.kind === 'review' && <>
          <p className="pattern-sheet-description">{t('자동으로 나눈 결과는 틀릴 수 있어요. 훑어보고 이상한 곳은 글로 고쳐 주세요.')}</p>
          {size && <p className="pattern-sheet-meta">{t('사이즈')}: {size}</p>}
          <ul className="pattern-sheet-summary">{stage.result.parts.map((part) => <li key={part.id}><b>{part.title}</b><span>{t('{start}~{end}{unit} · 지시 {count}개', { start: part.start, end: part.end, unit: part.unit === 'step' ? t('단계') : t('단'), count: part.steps.length })}</span></li>)}</ul>
          {(stage.result.warnings.removedLines > 0 || stage.result.warnings.movedToNote > 0 || stage.result.warnings.duplicateRows > 0) && <ul className="pattern-sheet-warnings">
            {stage.result.warnings.removedLines > 0 && <li>{t('머리글·바닥글·쪽번호 {count}줄을 뺐어요.', { count: stage.result.warnings.removedLines })}</li>}
            {stage.result.warnings.movedToNote > 0 && <li>{t('단 번호가 없는 {count}줄을 파트 메모로 옮겼어요.', { count: stage.result.warnings.movedToNote })}</li>}
            {stage.result.warnings.duplicateRows > 0 && <li>{t('같은 단 지시가 {count}곳에서 겹쳐요.', { count: stage.result.warnings.duplicateRows })}</li>}
          </ul>}
          {counterSelect}
          <div className="pattern-sheet-actions">
            <button type="button" onClick={() => { if (guide) setText(patternToText(guide.parts)); setStage(guide ? { kind: 'edit' } : { kind: 'start' }) }} disabled={saving}>{t('취소')}</button>
            <button type="button" onClick={() => setStage({ kind: 'edit' })} disabled={saving}>{t('글로 고치기')}</button>
            <button type="button" className="primary" disabled={saving} onClick={() => void save(stage.result.parts)}>{t('적용')}</button>
          </div>
        </>}
        {stage.kind === 'edit' && <>
          <p className="pattern-sheet-description">{t("'## 제목', '※ 메모', '3단(RS): 지시', '2~33단: 지시' 형식으로 적어요.")}</p>
          <textarea className="pattern-sheet-text" aria-label={t('단별 안내 글')} value={text} disabled={saving} spellCheck={false} onChange={(event) => { setText(event.currentTarget.value); setMessage('') }} />
          {counterSelect}
          <div className="pattern-sheet-actions">
            {guide ? <button type="button" className="danger" disabled={saving} onClick={() => void remove()}>{t('삭제')}</button>
              : <button type="button" disabled={saving} onClick={() => setStage({ kind: 'start' })}>{t('뒤로')}</button>}
            {guide && <button type="button" disabled={saving} onClick={() => void readPdf()}>{t('PDF에서 다시 읽기')}</button>}
            <button type="button" className="primary" disabled={saving} onClick={saveText}>{t('저장')}</button>
          </div>
        </>}
        {message && <p className="pattern-sheet-message" role="alert">{message}</p>}
      </div>
    </div>
  </div>, document.body)
}
