import { formatNumber, t, type LocaleKey } from './locales/index'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent as ReactFocusEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownUp, Bell, Check, ChevronDown, ChevronLeft, ChevronUp, Copy, GripVertical, Hash, Minus, MoreHorizontal, MoveDiagonal, Pin, PinOff, Plus, Repeat, Repeat2, RotateCcw, Settings, Trash2, Vibrate, Volume2, X } from 'lucide-react'
import type { CounterKind, CounterSnapshot, CounterTimerLinkMode, PatternGuide, ViewerSnapshot } from './types'
import { MAX_COUNTER_ROW, MAX_COUNTERS_PER_TYPE, counterAlertState, createCounter, duplicateCounterSnapshot, maxCountersForType, repeatCounterProgress, repeatCounterStepBlock, setPatternCounterStartRow, taskSchedule } from './smartCounter'
import { repeatCounterBlockLabel } from './counterAlertText'
import { ColorPresetButtons } from './ColorPresetButtons'
import { ANNOTATION_COLOR_PRESETS } from './designTokens'
import { canStartCounterPopoverDrag, COUNTER_POPOVER_LONG_PRESS_MS, getCounterPopoverDragPosition, shouldCancelCounterPopoverLongPress } from './counterPopoverDrag'
import { getDefaultViewerPopupSize, getViewerPopupSize, getViewerPopupSizeClass, readViewerPopupAvailableBounds, type ViewerPopupRect } from './viewerPopupResize'
import { readViewerToolSize, saveViewerToolSize, type ViewerToolSize } from './viewerToolSizes'
import { useViewerPopupResize } from './useViewerPopupResize'
import { useTouchTablet } from './useTouchTablet'
import { useViewerPopupDrag } from './useViewerPopupDrag'
import { CounterStepButton } from './CounterStepButton'
import { AnimatedNumber } from './AnimatedNumber'
import { useListLayoutMotion } from './useListLayoutMotion'
import { moveFocusFromClosingMenu, useMenuExit } from './useMenuExit'

const kinds: CounterKind[] = ['simple', 'pattern', 'task', 'repeat']
const kindLabels: Record<CounterKind, LocaleKey> = { simple: '자유 카운터', pattern: '무늬 카운터', task: '줄임·늘림 카운터', repeat: '반복 카운터' }
function counterSummary(counter: CounterSnapshot) {
  if (counter.kind === 'simple') return formatNumber(counter.value) + t('단')
  if (counter.kind === 'task') return formatNumber(counter.completedCount ?? 0) + '/' + formatNumber(counter.total ?? 0) + t('회')
  if (counter.kind === 'repeat') return formatNumber(repeatCounterProgress(counter)?.completedRepeats ?? 0) + '/' + formatNumber(counter.repeatTarget ?? 1) + t('회')
  return formatNumber(counter.patternRow ?? 1) + '/' + formatNumber(counter.repeatLength ?? 1) + t('단')
}

function AnimatedCounterSummary({ counter }: { counter: CounterSnapshot }) {
  const number = (value: number) => <AnimatedNumber value={value} format={formatNumber} resetKey={counter.id} aria-hidden="true" />
  if (counter.kind === 'simple') return <>{number(counter.value)}{t('단')}</>
  if (counter.kind === 'task') return <>{number(counter.completedCount ?? 0)}/{formatNumber(counter.total ?? 0)}{t('회')}</>
  if (counter.kind === 'repeat') return <>{number(repeatCounterProgress(counter)?.completedRepeats ?? 0)}/{formatNumber(counter.repeatTarget ?? 1)}{t('회')}</>
  return <>{number(counter.patternRow ?? 1)}/{formatNumber(counter.repeatLength ?? 1)}{t('단')}</>
}

function AnimatedCounterMessage({ counterId, message, animatedKey, animatedValue, values = {} }: {
  counterId: string
  message: LocaleKey
  animatedKey: string
  animatedValue: number
  values?: Record<string, string | number>
}) {
  const marker = '\uE000'
  const translated = t(message, { ...values, [animatedKey]: marker })
  const markerIndex = translated.indexOf(marker)
  if (markerIndex < 0) return translated
  return <>{translated.slice(0, markerIndex)}<AnimatedNumber value={animatedValue} format={formatNumber} resetKey={counterId} aria-hidden="true" />{translated.slice(markerIndex + marker.length)}</>
}

function CounterEditor({ counter, counters, isNew = false, portal = true, inline = false, defaultLinkToId, onClose, onSave, onDelete, canDelete = true, onSavingChange }: {
  counter: CounterSnapshot
  counters: CounterSnapshot[]
  isNew?: boolean
  portal?: boolean
  defaultLinkToId?: string
  onClose: () => void
  onSave: (updated: CounterSnapshot[], label: string) => void | boolean | Promise<boolean>
  onDelete?: (counter: CounterSnapshot) => Promise<boolean>
  canDelete?: boolean
  inline?: boolean
  onSavingChange?: (saving: boolean) => void
}) {
  const [draft, setDraft] = useState<CounterSnapshot>({ ...counter, taskRecords: counter.taskRecords?.map((item) => ({ ...item })), instructions: counter.instructions?.map((item) => ({ ...item })) })
  const draftRef = useRef(draft)
  const dirtyRef = useRef(false)
  const savingRef = useRef(false)
  const retryCloseRef = useRef(false)
  const retryDeleteRef = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [selectedMembers, setSelectedMembers] = useState(() => new Set(counters.filter((item) => item.linkedToId === counter.id).map((item) => item.id)))
  const selectedMembersRef = useRef(selectedMembers)
  const [linkedToId, setLinkedToId] = useState(counter.linkedToId ?? '')
  const linkedToIdRef = useRef(linkedToId)
  const [repeatLinkedToId, setRepeatLinkedToId] = useState(counter.repeatLinkedToId ?? '')
  const repeatLinkedToIdRef = useRef(repeatLinkedToId)
  const [advanced, setAdvanced] = useState(false)
  const [previewGenerated, setPreviewGenerated] = useState(false)
  const rowBases = counters.filter((item) => item.id !== counter.id && item.kind === 'simple' && item.unit === 'row' && !item.linkedToId)
  const defaultBase = rowBases.find((item) => item.id === defaultLinkToId) ?? rowBases[0]

  function set<K extends keyof CounterSnapshot>(key: K, value: CounterSnapshot[K]) {
    const next = { ...draftRef.current, [key]: value }
    draftRef.current = next
    dirtyRef.current = true
    setDraft(next)
    retryDeleteRef.current = false
    setError('')
  }

  function setAndSave<K extends keyof CounterSnapshot>(key: K, value: CounterSnapshot[K]) {
    set(key, value)
    if (!isNew) void saveDraft(false)
  }

  function setPatternStartRow(startRow: number) {
    const next = setPatternCounterStartRow(draftRef.current, startRow)
    draftRef.current = next
    dirtyRef.current = true
    setDraft(next)
    retryDeleteRef.current = false
    setError('')
  }

  function buildNext(updatedDraft: CounterSnapshot) {
    let next = counters.some((item) => item.id === updatedDraft.id)
      ? counters.map((item) => item.id === updatedDraft.id ? updatedDraft : item)
      : [...counters, updatedDraft]
    const rowBase = updatedDraft.kind === 'simple' && updatedDraft.unit === 'row' && !updatedDraft.linkedToId
    if (rowBase) {
      next = next.map((item) => item.id !== updatedDraft.id && (item.linkedToId === updatedDraft.id || selectedMembersRef.current.has(item.id))
        ? selectedMembersRef.current.has(item.id) ? { ...item, linkedToId: updatedDraft.id } : { ...item, linkedToId: undefined }
        : item)
    } else if (updatedDraft.kind === 'repeat') {
      next = next.map((item) => item.id === updatedDraft.id ? { ...item, linkedToId: undefined, repeatLinkedToId: repeatLinkedToIdRef.current || undefined } : item)
    } else {
      next = next.map((item) => item.id === updatedDraft.id ? { ...item, linkedToId: linkedToIdRef.current || undefined } : item)
    }
    return next
  }

  async function saveDraft(closeAfter: boolean) {
    if (savingRef.current) return false
    if (!isNew && !dirtyRef.current) {
      if (closeAfter) onClose()
      return true
    }
    if (!formRef.current?.checkValidity()) {
      formRef.current?.reportValidity()
      return false
    }
    if (draftRef.current.kind === 'repeat') {
      const start = draftRef.current.repeatStartRow ?? 0
      const end = draftRef.current.repeatEndRow ?? 0
      const target = draftRef.current.repeatTarget ?? 0
      if ((end - start + 1) * target > MAX_COUNTER_ROW) {
        setError(t('반복 범위와 횟수의 총 단수는 9999 이하여야 합니다.'))
        return false
      }
      if (draftRef.current.value > (end - start + 1) * target) {
        setError(t('목표 반복 단수는 이미 완료한 단수보다 작을 수 없습니다.'))
        return false
      }
    }
    const updatedDraft = { ...draftRef.current, name: draftRef.current.name.trim() || t(kindLabels[draftRef.current.kind]) }
    const next = buildNext(updatedDraft)
    const action = () => onSave(next, isNew ? t(kindLabels[updatedDraft.kind]) + ' ' + t('추가') : '카운터 설정 변경')
    savingRef.current = true
    setSaving(true)
    onSavingChange?.(true)
    setError('')
    try {
      const result = await action()
      if (result === false) throw new Error('save failed')
      retryCloseRef.current = false
      draftRef.current = updatedDraft
      setDraft(updatedDraft)
      dirtyRef.current = false
      if (closeAfter) onClose()
    } catch {
      retryCloseRef.current = closeAfter
      setError(t('카운터와 진행선을 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.'))
    } finally {
      savingRef.current = false
      setSaving(false)
      onSavingChange?.(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void saveDraft(true)
  }

  function saveOnBlur(event: ReactFocusEvent<HTMLFormElement>) {
    const target = event.target
    if (!isNew && (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement && ['text', 'number'].includes(target.type))) void saveDraft(false)
  }

  function saveOnEnter(event: ReactKeyboardEvent<HTMLFormElement>) {
    if (isNew || event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || !['text', 'number'].includes(event.target.type)) return
    event.preventDefault()
    void saveDraft(false)
  }

  async function deleteCounter(confirm = true) {
    if (isNew || !onDelete || confirm && !window.confirm(t('카운터를 삭제할까요?')) || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    onSavingChange?.(true)
    setError('')
    try {
      if (!await onDelete(draftRef.current)) throw new Error('delete failed')
      retryDeleteRef.current = false
      onClose()
    } catch {
      retryDeleteRef.current = true
      setError(t('카운터와 진행선을 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.'))
    } finally {
      savingRef.current = false
      setSaving(false)
      onSavingChange?.(false)
    }
  }

  function chooseKind(kind: CounterKind) {
    if (maxCountersForType(counters, kind) >= MAX_COUNTERS_PER_TYPE) return
    const replacement = createCounter(kind, t(kindLabels[kind]))
    const next: CounterSnapshot = kind === 'simple'
      ? { ...replacement, id: draft.id, value: 0 }
      : kind === 'pattern'
        ? { ...replacement, id: draft.id, ...(defaultBase ? { linkedToId: defaultBase.id, currentRow: defaultBase.value, startRow: defaultBase.value } : {}), repeatLength: 8 }
        : kind === 'task'
          ? { ...replacement, id: draft.id, ...(defaultBase ? { linkedToId: defaultBase.id, currentRow: defaultBase.value } : {}), firstTaskRow: defaultBase?.value ?? 1, nextTaskRow: defaultBase?.value ?? 1, interval: 2, total: 8 }
          : { ...replacement, id: draft.id, ...(defaultBase ? { repeatLinkedToId: defaultBase.id } : {}) }
    draftRef.current = next
    dirtyRef.current = true
    setDraft(next)
    linkedToIdRef.current = next.linkedToId ?? ''
    setLinkedToId(linkedToIdRef.current)
    repeatLinkedToIdRef.current = next.repeatLinkedToId ?? ''
    setRepeatLinkedToId(repeatLinkedToIdRef.current)
    setAdvanced(false)
    setPreviewGenerated(false)
    if (!isNew) void saveDraft(false)
  }

  function updateInstruction(id: string, change: Partial<NonNullable<CounterSnapshot['instructions']>[number]>) {
    set('instructions', (draft.instructions ?? []).map((item) => item.id === id ? { ...item, ...change } : item))
  }

  function addInstruction() {
    setAndSave('instructions', [...(draft.instructions ?? []), { id: crypto.randomUUID(), row: 1, message: '' }])
  }

  const editorForm = <form ref={formRef} className={'modal-card counter-settings-modal counter-editor' + (inline ? ' counter-panel-editor' : '')} aria-busy={saving} role={inline ? undefined : 'dialog'} aria-modal={inline ? undefined : true} aria-label={isNew ? t('보조 카운터 추가') : t(kindLabels[counter.kind]) + t(" 설정")} onSubmit={save} onBlurCapture={saveOnBlur} onKeyDownCapture={saveOnEnter}>
      <div className="modal-heading"><div>{inline && <button type="button" className="counter-editor-back" aria-label={t('뒤로')} disabled={saving} onClick={onClose}><ChevronLeft size={20} /></button>}<div><p className="eyebrow">{t('카운터 설정')}</p><h2>{isNew ? t('보조 카운터 추가') : t(kindLabels[counter.kind]) + t(" 설정")}</h2></div></div>{!inline && <button type="button" className="icon-button" aria-label={t("닫기")} disabled={saving} onClick={onClose}><X size={20} /></button>}</div>
      <div className="counter-settings-body" inert={saving}>
        {isNew && <section className="counter-kind-picker" aria-label={t('어떤 작업을 셀까요?')}>
          <strong>{t('어떤 작업을 셀까요?')}</strong>
          {kinds.map((kind) => {
            const Icon = kind === 'simple' ? Hash : kind === 'pattern' ? Repeat2 : kind === 'task' ? ArrowDownUp : Repeat
            const description: Record<CounterKind, LocaleKey> = { simple: '필요한 횟수를 자유롭게 세기', pattern: '4단, 8단 등의 무늬 반복하기', task: '몇 단마다 코를 늘리거나 줄이기', repeat: '지정한 단 구간을 목표 횟수만큼 반복하기' }
            return <button type="button" key={kind} className={'counter-kind-choice' + (draft.kind === kind ? ' selected' : '')} disabled={maxCountersForType(counters, kind) >= MAX_COUNTERS_PER_TYPE} aria-pressed={draft.kind === kind} onClick={() => chooseKind(kind)}><Icon size={19} /><span><b>{t(kindLabels[kind])}</b><small>{t(description[kind])}</small></span><i aria-hidden="true">{draft.kind === kind ? '✓' : ''}</i></button>
          })}
        </section>}
        <label className="counter-settings-field">{t("이름")}<input required maxLength={100} autoFocus value={draft.name} onChange={(event) => set('name', event.currentTarget.value)} /></label>
        <label className="counter-settings-field">{t("표시 색상")}<ColorPresetButtons label={t("카운터 색상")} className="counter-color-presets" presets={ANNOTATION_COLOR_PRESETS} includeCurrentColor={false} value={draft.color} onChange={(color) => setAndSave('color', color)} /></label>
        {draft.kind === 'simple' && <>
          <label className="counter-settings-field">{t("현재 숫자")}<input type="number" min="0" max={MAX_COUNTER_ROW} value={draft.value} onChange={(event) => set('value', Number(event.currentTarget.value))} /></label>
        </>}
        {draft.kind === 'pattern' && <>
          <label className="counter-settings-field">{t("반복 단수")}<input required type="number" min="1" max={MAX_COUNTER_ROW} value={draft.repeatLength ?? 1} onChange={(event) => set('repeatLength', Number(event.currentTarget.value))} /></label>
          <label className="counter-settings-field">{t("첫 무늬단")}<input required type="number" min="1" max={MAX_COUNTER_ROW} value={draft.startRow ?? 1} onChange={(event) => setPatternStartRow(Number(event.currentTarget.value))} /></label>
          <div className="counter-settings-checks"><label><input type="checkbox" checked={draft.patternAlertEnabled !== false} onChange={(event) => setAndSave('patternAlertEnabled', event.currentTarget.checked)} />{t("무늬단에서 알려주기")}</label><label><input type="checkbox" checked={draft.patternPreviewEnabled === true} onChange={(event) => setAndSave('patternPreviewEnabled', event.currentTarget.checked)} />{t("1단 전에 미리 알리기")}</label></div>
          <button type="button" className="secondary-button counter-advanced-toggle" aria-expanded={advanced} onClick={() => setAdvanced((open) => !open)}>{advanced ? t('추가 설정 접기') : t('추가 설정 펼치기')}{advanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</button>
          {advanced && <>
            <div className="counter-settings-grid">
              <label className="counter-settings-field">{t("현재 단")}<input type="number" min="1" max={MAX_COUNTER_ROW} value={draft.currentRow ?? 1} onChange={(event) => set('currentRow', Number(event.currentTarget.value))} /></label>
              <label className="counter-settings-field">{t("현재 무늬 단")}<input type="number" min="1" max={draft.repeatLength ?? 1} value={draft.patternRow ?? 1} onChange={(event) => set('patternRow', Number(event.currentTarget.value))} /></label>
            </div>
            <div className="counter-settings-grid">
              <label className="counter-settings-field">{t("반복 번호 시작")}<input type="number" min="1" max={MAX_COUNTER_ROW} placeholder={t("입력 시 표시")} value={draft.repeatStartNumber ?? ''} onChange={(event) => set('repeatStartNumber', event.currentTarget.value ? Number(event.currentTarget.value) : undefined)} /></label>
            </div>
            <label className="counter-settings-field">{t("총 반복 횟수")}<input type="number" min="1" max={MAX_COUNTER_ROW} placeholder={t("계속 반복")} value={draft.repeatCount ?? ''} onChange={(event) => set('repeatCount', event.currentTarget.value ? Number(event.currentTarget.value) : null)} /></label>
            <section className="counter-task-settings" aria-label={t("무늬 교차 안내")}>
              <div className="counter-task-settings-heading"><strong>{t("교차·무늬 안내")}</strong></div>
              {(draft.instructions ?? []).map((item) => <div className="counter-instruction-row" key={item.id}>
                <label>{t("무늬 단")}<input type="number" min="1" max={draft.repeatLength ?? MAX_COUNTER_ROW} value={item.row} onChange={(event) => updateInstruction(item.id, { row: Number(event.currentTarget.value) })} /></label>
                <label>{t("안내 문구")}<input maxLength={2000} value={item.message} onChange={(event) => updateInstruction(item.id, { message: event.currentTarget.value })} placeholder={t("예: 왼쪽으로 교차")} /></label>
                <button type="button" className="icon-button" aria-label={t("안내 삭제")} onClick={() => setAndSave('instructions', (draft.instructions ?? []).filter((candidate) => candidate.id !== item.id))}><Trash2 size={15} /></button>
              </div>)}
              <button type="button" className="secondary-button counter-task-add" onClick={addInstruction}><Plus size={15} />{t("교차 안내 추가")}</button>
            </section>
          </>}
        </>}
        {draft.kind === 'task' && <>
          <fieldset className="counter-task-kind-field"><legend>{t('어떤 작업인가요?')}</legend><div role="group" aria-label={t('어떤 작업인가요?')} style={{ '--active-task-index': draft.taskKind === 'increase' ? 1 : 0 } as CSSProperties}><button type="button" className={(draft.taskKind ?? 'decrease') === 'decrease' ? 'selected' : ''} aria-pressed={(draft.taskKind ?? 'decrease') === 'decrease'} onClick={() => setAndSave('taskKind', 'decrease')}>{t('줄임')}</button><button type="button" className={draft.taskKind === 'increase' ? 'selected' : ''} aria-pressed={draft.taskKind === 'increase'} onClick={() => setAndSave('taskKind', 'increase')}>{t('늘림')}</button></div></fieldset>
          <div className="counter-settings-grid">
            <label className="counter-settings-field">{t("몇 단부터 시작하나요?")}<input type="number" min="1" max={MAX_COUNTER_ROW} value={draft.firstTaskRow ?? 1} onChange={(event) => { const firstTaskRow = Number(event.currentTarget.value); set('firstTaskRow', firstTaskRow); set('nextTaskRow', firstTaskRow) }} /></label>
            <label className="counter-settings-field">{t("이후 간격")}<input type="number" min="1" max={MAX_COUNTER_ROW} value={draft.interval ?? 6} onChange={(event) => set('interval', Number(event.currentTarget.value))} /></label>
          </div>
          <label className="counter-settings-field">{t("몇 번 하나요?")}<input type="number" min="1" max={MAX_COUNTER_ROW} value={draft.total ?? 8} onChange={(event) => set('total', Number(event.currentTarget.value))} /></label>
          {isNew && <button type="button" className="counter-preview-generate" onClick={() => setPreviewGenerated(true)}><Check size={16} />{t('미리보기 생성')}</button>}
          {(!isNew || previewGenerated) && <div className="counter-schedule-preview"><strong>{t(draft.taskKind === 'increase' ? '늘림 미리보기' : '줄임 미리보기')}</strong><span><AnimatedNumber value={draft.completedCount ?? 0} format={formatNumber} resetKey={draft.id} /> / <AnimatedNumber value={draft.total ?? 8} format={formatNumber} resetKey={draft.id} />{t('회')}</span><small>{taskSchedule(draft, 8).join(' · ') || t('일정 완료')}</small></div>}
        </>}
        {draft.kind === 'repeat' && <>
          <div className="counter-settings-grid">
            <label className="counter-settings-field">{t('시작 단')}<input required type="number" inputMode="numeric" min="1" max={MAX_COUNTER_ROW} step="1" value={draft.repeatStartRow ?? 1} onChange={(event) => set('repeatStartRow', Number(event.currentTarget.value))} /></label>
            <label className="counter-settings-field">{t('종료 단')}<input required type="number" inputMode="numeric" min={draft.repeatStartRow ?? 1} max={MAX_COUNTER_ROW} step="1" value={draft.repeatEndRow ?? 2} onChange={(event) => set('repeatEndRow', Number(event.currentTarget.value))} /></label>
          </div>
          <label className="counter-settings-field">{t('목표 반복 횟수')}<input required type="number" inputMode="numeric" min="1" max={MAX_COUNTER_ROW} step="1" value={draft.repeatTarget ?? 5} onChange={(event) => set('repeatTarget', Number(event.currentTarget.value))} /></label>
          {(() => {
            const progress = repeatCounterProgress(draft)
            return progress && <div className="counter-repeat-preview" aria-live="polite">
              <strong>{t('반복 {start}~{end}단 × {target}회', { start: formatNumber(progress.startRow), end: formatNumber(progress.endRow), target: formatNumber(progress.target) })}</strong>
              <span>{t('완료 반복 {completed} / {target}회', { completed: formatNumber(progress.completedRepeats), target: formatNumber(progress.target) })}</span>
              <span>{progress.complete ? t('목표 반복 완료') : t('현재 {row}단 진행 예정', { row: formatNumber(progress.nextRow ?? progress.startRow) })}</span>
              <span>{t('총 {completed} / {total}단 완료', { completed: formatNumber(progress.completedRows), total: formatNumber(progress.totalRows) })}</span>
            </div>
          })()}
          <label className="counter-settings-field">{t('일반 카운터 연동')}<select value={repeatLinkedToId} onChange={(event) => { repeatLinkedToIdRef.current = event.currentTarget.value; setRepeatLinkedToId(repeatLinkedToIdRef.current); set('repeatLinkedToId', repeatLinkedToIdRef.current || undefined); if (!isNew) void saveDraft(false) }}><option value="">{t('연동 안 함')}</option>{rowBases.map((base) => <option key={base.id} value={base.id}>{base.name}{t(' · 현재 ')}{base.value}{t('단')}</option>)}</select></label>
          <p className="counter-link-note">{t('선택한 일반 카운터 숫자만 올립니다. 반복에서 −를 눌러도 일반 단수는 줄지 않습니다.')}</p>
        </>}
        {draft.kind === 'simple' && draft.unit === 'row' && !draft.linkedToId && <section className="counter-link-editor"><strong>{t("이 단 완료와 함께 진행")}</strong><span>{t("현재 숫자는 유지되고 다음 완료부터 적용됩니다.")}</span>{counters.filter((item) => item.id !== draft.id && item.kind !== 'repeat' && (!item.linkedToId || item.linkedToId === draft.id) && (!counters.some((child) => child.linkedToId === item.id) || item.linkedToId === draft.id)).map((item) => <label key={item.id}><input type="checkbox" checked={selectedMembers.has(item.id)} onChange={(event) => { const next = new Set(selectedMembersRef.current); if (event.currentTarget.checked) next.add(item.id); else next.delete(item.id); selectedMembersRef.current = next; setSelectedMembers(next); dirtyRef.current = true; setError(''); if (!isNew) void saveDraft(false) }} />{item.name} · {t(kindLabels[item.kind])}</label>)}</section>}
        {draft.kind !== 'repeat' && !(draft.kind === 'simple' && draft.unit === 'row' && !draft.linkedToId) && <label className="counter-settings-field">{t("함께 진행할 기준 단")}<select value={linkedToId} onChange={(event) => { linkedToIdRef.current = event.currentTarget.value; setLinkedToId(linkedToIdRef.current); set('linkedToId', linkedToIdRef.current || undefined); if (!isNew) void saveDraft(false) }}><option value="">{t("연동 안 함")}</option>{rowBases.map((base) => <option key={base.id} value={base.id}>{base.name}{t(" · 현재 ")}{base.value}{t("단")}</option>)}</select></label>}
        {draft.linkedToId && <p className="counter-link-note">{t("현재 단 ")}{draft.currentRow ?? 1}{t(" · 기준 카운터와 함께 진행합니다.")}</p>}
        {!isNew && <div className="counter-editor-management">
          <button type="button" aria-label={draft.pinned ? t('고정 해제') : t('상단 고정')} title={draft.pinned ? t('고정 해제') : t('상단 고정')} disabled={saving} onClick={() => setAndSave('pinned', !draft.pinned)}>{draft.pinned ? <PinOff size={16} /> : <Pin size={16} />}{draft.pinned ? t('고정 해제') : t('상단 고정')}</button>
          <button type="button" aria-label={t('삭제')} title={!canDelete ? t('메인 카운터는 하나 이상 필요합니다') : t('삭제')} disabled={saving || !canDelete} onClick={() => void deleteCounter()}><Trash2 size={16} />{t('삭제')}</button>
        </div>}
        {error && <div className="counter-storage-error" role="alert"><span>{error}</span><button type="button" disabled={saving} onClick={() => retryDeleteRef.current ? void deleteCounter(false) : void saveDraft(retryCloseRef.current)}>{saving ? t('저장하는 중…') : t('다시 시도')}</button></div>}
        <div className="modal-actions"><button type="button" className="secondary-button" disabled={saving} onClick={onClose}>{inline ? t('뒤로') : t("취소")}</button><button type="submit" className="primary-button" disabled={saving}><Check size={17} />{saving ? t('저장하는 중…') : isNew ? t('추가') : t("저장")}</button></div>
      </div>
    </form>
  const dialog = <div className="modal-backdrop counter-modal-backdrop counter-editor-backdrop" role="presentation" onKeyDownCapture={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose() } }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>{editorForm}</div>
  return inline ? editorForm : portal ? createPortal(dialog, document.body) : dialog
}

function sideForGoal(goalRow: number, finalSide: 'rs' | 'ws', row: number) {
  return Math.abs(goalRow - row) % 2 === 0 ? finalSide : finalSide === 'rs' ? 'ws' : 'rs'
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function CounterSettings({ view, snapshot, counters, timerLinkMode, onSave, onTimerLinkModeChange, onEdit, onAdd, onRepeatStep, onCounterStep, onDuplicate, onDeleteCounters, onCounterChange, counterActionSaving, addButtonRef, onSavingChange }: {
  view: 'main' | 'settings'
  snapshot: ViewerSnapshot
  counters: CounterSnapshot[]
  timerLinkMode: CounterTimerLinkMode
  onSave: (next: CounterSnapshot[], changes: Partial<ViewerSnapshot>, label: string) => Promise<boolean>
  onTimerLinkModeChange: (mode: CounterTimerLinkMode) => Promise<void>
  onEdit: (counter: CounterSnapshot, trigger: HTMLButtonElement) => void
  onAdd: () => void
  onRepeatStep: (counterId: string, direction: -1 | 1) => void
  onCounterStep: (counterId: string, direction: -1 | 1) => void
  onDuplicate: (counter: CounterSnapshot) => Promise<boolean>
  onDeleteCounters: (counterIds: string[]) => Promise<boolean>
  onCounterChange: (nextCounters: CounterSnapshot[], label: string) => Promise<boolean> | boolean | void
  counterActionSaving: boolean
  addButtonRef: RefObject<HTMLButtonElement | null>
  onSavingChange: (saving: boolean) => void
}) {
  const baseCounters = counters.filter((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
  const initialBase = baseCounters.find((counter) => counter.id === snapshot.counterMainId) ?? baseCounters[0]
  const [draft, setDraft] = useState(() => ({
    mainId: initialBase?.id ?? '',
    goalRow: initialBase?.goalRow ? String(initialBase.goalRow) : '',
    knittingMode: initialBase?.knittingMode ?? 'flat' as 'flat' | 'round',
    firstSide: initialBase?.firstSide ?? 'rs' as 'rs' | 'ws',
    goalFinalSide: initialBase?.goalFinalSide ?? 'rs' as 'rs' | 'ws',
    goalAlert: initialBase?.goalAlertEnabled !== false,
    sound: snapshot.counterSoundEnabled === true,
    vibration: snapshot.counterVibrationEnabled === true,
    preview: snapshot.counterPreviewEnabled === true,
    timerLinkMode,
  }))
  const draftRef = useRef(draft)
  const savingRef = useRef(false)
  const retryRef = useRef<(() => Promise<boolean>) | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [managementMode, setManagementMode] = useState<'normal' | 'select' | 'edit'>('normal')
  const [selectedCounterIds, setSelectedCounterIds] = useState<string[]>([])
  const [swipedCounterId, setSwipedCounterId] = useState<string | null>(null)
  const [menuCounterId, setMenuCounterId] = useState<string | null>(null)
  const [draggedCounterId, setDraggedCounterId] = useState<string | null>(null)
  const [managementError, setManagementError] = useState('')
  const { exitingKey: exitingMenuCounterId, beginExit: beginMenuExit, finishExit: finishMenuExit, cancelExit: cancelMenuExit } = useMenuExit()
  const swipeStartRef = useRef<{ id: string; x: number; y: number } | null>(null)
  const swipeClickSuppressUntilRef = useRef(0)
  const skipNextCounterMotionRef = useRef(new Set<string>())
  const reorderGestureRef = useRef<{ pointerId: number; id: string; x: number; y: number; active: boolean; cancelled: boolean; lastTargetId: string; timer: number; cleanup: () => void } | null>(null)
  useEffect(() => () => reorderGestureRef.current?.cleanup(), [])
  const closeCounterMenu = useCallback((restoreTrigger = false, outsideTarget?: EventTarget | null) => {
    if (!menuCounterId) return
    const menu = document.querySelector<HTMLElement>('.counter-item-menu:not(.is-exiting)')
    const trigger = menu?.parentElement?.querySelector<HTMLButtonElement>('.counter-item-menu-trigger')
    moveFocusFromClosingMenu(menu, trigger ?? null, outsideTarget, restoreTrigger)
    setMenuCounterId(null)
    beginMenuExit(menuCounterId)
  }, [beginMenuExit, menuCounterId])
  const openCounterMenu = useCallback((counterId: string) => {
    cancelMenuExit()
    setMenuCounterId(counterId)
  }, [cancelMenuExit])
  useEffect(() => {
    if (!menuCounterId) return
    const closeOnOutside = (event: PointerEvent) => {
      const target = event.target
      const menu = document.querySelector('.counter-item-menu')
      if (!(target instanceof Node) || menu?.parentElement?.contains(target)) return
      closeCounterMenu(false, target)
    }
    document.addEventListener('pointerdown', closeOnOutside, true)
    return () => document.removeEventListener('pointerdown', closeOnOutside, true)
  }, [closeCounterMenu, menuCounterId])

  async function runSave(action: () => Promise<boolean>) {
    if (savingRef.current) return false
    savingRef.current = true
    setSaving(true)
    onSavingChange(true)
    try {
      if (!await action()) throw new Error('save failed')
      retryRef.current = null
      setError('')
      return true
    } catch {
      retryRef.current = action
      setError(t('카운터와 진행선을 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.'))
      return false
    } finally {
      savingRef.current = false
      setSaving(false)
      onSavingChange(false)
    }
  }

  function persist(nextDraft = draftRef.current, nextCounters = counters) {
    draftRef.current = nextDraft
    setDraft(nextDraft)
    retryRef.current = null
    setError('')
    const selected = nextCounters.find((counter) => counter.id === nextDraft.mainId)
    if (!selected || selected.kind !== 'simple' || selected.unit !== 'row') {
      setError(t('메인 단 카운터를 선택해 주세요.'))
      return
    }
    const parsedGoal = nextDraft.goalRow.trim() ? Number(nextDraft.goalRow) : null
    if (parsedGoal !== null && (!Number.isSafeInteger(parsedGoal) || parsedGoal < 1 || parsedGoal > MAX_COUNTER_ROW)) {
      setError(t('목표 단은 1~{max} 사이의 정수로 입력해 주세요.', { max: formatNumber(MAX_COUNTER_ROW) }))
      return
    }
    if (parsedGoal !== null && parsedGoal < selected.value) {
      setError(t('목표 단은 현재 단({current}단) 이상으로 설정해 주세요.', { current: formatNumber(selected.value) }))
      return
    }
    const next = nextCounters.map((counter) => counter.id !== nextDraft.mainId || counter.kind !== 'simple' ? counter : {
      ...counter,
      goalRow: parsedGoal,
      knittingMode: nextDraft.knittingMode,
      goalFinalSide: parsedGoal === null ? undefined : nextDraft.goalFinalSide,
      firstSide: nextDraft.firstSide,
      goalAlertEnabled: nextDraft.goalAlert,
      goalCompleted: parsedGoal !== null && parsedGoal === counter.goalRow ? counter.goalCompleted === true : false,
    })
    const action = async () => {
      const timerLinkChanged = nextDraft.timerLinkMode !== timerLinkMode
      if (timerLinkChanged) await onTimerLinkModeChange(nextDraft.timerLinkMode)
      const saved = await onSave(next, {
        counterMainId: nextDraft.mainId,
        counterSoundEnabled: nextDraft.sound,
        counterVibrationEnabled: nextDraft.vibration,
        counterPreviewEnabled: nextDraft.preview,
        counterAlertAcknowledged: '',
      }, '카운터 설정 변경')
      if (saved || !timerLinkChanged) return saved
      await onTimerLinkModeChange(timerLinkMode)
      return false
    }
    void runSave(action)
  }

  function changeDraft(change: Partial<typeof draft>) {
    const next = { ...draftRef.current, ...change }
    persist(next)
  }

  function selectMain(id: string) {
    const selected = baseCounters.find((counter) => counter.id === id)
    if (!selected) return
    const next = { ...draftRef.current, mainId: id, goalRow: selected.goalRow ? String(selected.goalRow) : '', knittingMode: selected.knittingMode ?? 'flat' as const, firstSide: selected.firstSide ?? 'rs' as const, goalFinalSide: selected.goalFinalSide ?? 'rs' as const, goalAlert: selected.goalAlertEnabled !== false }
    persist(next)
  }

  function changeKnittingMode(knittingMode: 'flat' | 'round') {
    if (knittingMode === draftRef.current.knittingMode) return
    persist({ ...draftRef.current, knittingMode })
  }

  function changeFirstSide(side: 'rs' | 'ws') {
    const target = Number(draftRef.current.goalRow)
    const next = { ...draftRef.current, firstSide: side, ...(Number.isSafeInteger(target) && target > 0 ? { goalFinalSide: sideForGoal(target, side, 1) } : {}) }
    persist(next)
  }

  function changeGoalSide(side: 'rs' | 'ws') {
    const target = Number(draftRef.current.goalRow)
    const next = { ...draftRef.current, goalFinalSide: side, ...(Number.isSafeInteger(target) && target > 0 ? { firstSide: sideForGoal(target, side, 1) } : {}) }
    persist(next)
  }

  const selectedMain = baseCounters.find((counter) => counter.id === draft.mainId) ?? baseCounters[0]
  const auxiliaryCounters = counters.filter((counter) => counter.id !== selectedMain?.id)
  const auxiliaryListMotionRef = useListLayoutMotion<HTMLDivElement>(
    auxiliaryCounters.map((counter) => counter.id),
    `${view}:${selectedMain?.id ?? ''}`,
    view === 'main',
    skipNextCounterMotionRef,
  )
  function reorderCounter(fromId: string, toId: string, dragged = false) {
    if (fromId === toId || !auxiliaryCounters.some((counter) => counter.id === fromId) || !auxiliaryCounters.some((counter) => counter.id === toId)) return
    if (dragged) skipNextCounterMotionRef.current.add(fromId)
    const next = [...counters]
    const from = next.findIndex((counter) => counter.id === fromId)
    const to = next.findIndex((counter) => counter.id === toId)
    const [counter] = next.splice(from, 1)
    next.splice(to, 0, counter)
    void Promise.resolve(onCounterChange(next, '카운터 순서 변경')).then((saved) => {
      if (saved === false) skipNextCounterMotionRef.current.delete(fromId)
      setManagementError(saved === false ? t('카운터 순서를 저장하지 못했습니다.') : '')
    })
  }
  function beginTouchReorder(event: ReactPointerEvent<HTMLButtonElement>, counterId: string) {
    if (event.pointerType === 'mouse' || event.button !== 0) return
    reorderGestureRef.current?.cleanup()
    const gesture = { pointerId: event.pointerId, id: counterId, x: event.clientX, y: event.clientY, active: false, cancelled: false, lastTargetId: counterId, timer: 0, cleanup: () => {} }
    const cleanup = () => {
      window.clearTimeout(gesture.timer)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('pointercancel', finish, true)
      if (reorderGestureRef.current === gesture) reorderGestureRef.current = null
    }
    const move = (pointer: PointerEvent) => {
      if (pointer.pointerId !== gesture.pointerId) return
      if (!gesture.active && Math.hypot(pointer.clientX - gesture.x, pointer.clientY - gesture.y) > 8) {
        gesture.cancelled = true
        cleanup()
        return
      }
      if (!gesture.active) return
      const target = document.elementFromPoint(pointer.clientX, pointer.clientY)?.closest<HTMLElement>('[data-counter-order-id]')
      const targetId = target?.dataset.counterOrderId
      if (targetId) gesture.lastTargetId = targetId
    }
    const finish = (pointer: PointerEvent) => {
      if (pointer.pointerId !== gesture.pointerId) return
      if (pointer.type === 'pointerup' && gesture.active) reorderCounter(gesture.id, gesture.lastTargetId, true)
      setDraggedCounterId(null)
      cleanup()
    }
    gesture.cleanup = cleanup
    reorderGestureRef.current = gesture
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', finish, true)
    gesture.timer = window.setTimeout(() => { if (reorderGestureRef.current === gesture && !gesture.cancelled) { gesture.active = true; setDraggedCounterId(counterId) } }, 450)
  }
  function handleCounterSwipeStart(event: ReactPointerEvent<HTMLElement>, counterId: string) {
    if (event.pointerType !== 'touch' || managementMode !== 'normal' || (event.target as HTMLElement).closest('button:not(.counter-main-aux-copy)')) return
    setSwipedCounterId(null)
    swipeStartRef.current = { id: counterId, x: event.clientX, y: event.clientY }
  }
  function handleCounterSwipeEnd(event: ReactPointerEvent<HTMLElement>) {
    const start = swipeStartRef.current
    swipeStartRef.current = null
    if (!start) return
    const deltaX = event.clientX - start.x
    const deltaY = event.clientY - start.y
    if (deltaX < -48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4) {
      event.preventDefault()
      swipeClickSuppressUntilRef.current = Date.now() + 500
      setSwipedCounterId(start.id)
    }
    else if (deltaX > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4) setSwipedCounterId(null)
  }
  function toggleCounterSelection(counterId: string) {
    setSelectedCounterIds((current) => current.includes(counterId) ? current.filter((id) => id !== counterId) : [...current, counterId])
  }
  async function deleteSelectedCounters(counterIds: string[]) {
    const targets = auxiliaryCounters.filter((counter) => counterIds.includes(counter.id))
    if (!targets.length || !window.confirm(t('카운터를 삭제할까요?') + ' (' + formatNumber(targets.length) + ')\n' + targets.map((counter) => counter.name).join(', '))) return
    const saved = await onDeleteCounters(targets.map((counter) => counter.id))
    setManagementError(saved ? '' : t('카운터와 진행선을 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.'))
    if (saved) {
      setSelectedCounterIds([])
      setSwipedCounterId(null)
      setMenuCounterId(null)
      cancelMenuExit()
    }
  }

  function handleAuxiliaryCard(counter: CounterSnapshot, trigger: HTMLButtonElement) {
    if (managementMode === 'select') toggleCounterSelection(counter.id)
    else if (managementMode !== 'edit') onEdit(counter, trigger)
  }
  function closeCounterMenuOnEscape(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    closeCounterMenu(true)
  }

  function renderAuxiliaryCounter(counter: CounterSnapshot) {
    const repeat = counter.kind === 'repeat' ? repeatCounterProgress(counter)! : null
    const blocked = counter.kind === 'repeat' ? repeatCounterStepBlock(counters, counter.id, 1) : null
    const blockedLabel = repeatCounterBlockLabel(blocked)
    const base = counter.kind === 'repeat' ? counters.find((item) => item.id === counter.repeatLinkedToId) : undefined
    return <article className={'counter-main-aux-card' + (counter.kind === 'repeat' ? ' counter-main-repeat-card' : '') + (selectedCounterIds.includes(counter.id) ? ' selected' : '') + (draggedCounterId === counter.id ? ' is-reordering' : '') + (swipedCounterId === counter.id ? ' is-swiped' : '')} style={{ '--counter-color': counter.color } as CSSProperties} data-layout-motion-key={counter.id} data-counter-order-id={counter.id} key={counter.id}
      onPointerDown={(event) => handleCounterSwipeStart(event, counter.id)} onPointerUp={handleCounterSwipeEnd} onPointerCancel={() => { swipeStartRef.current = null }}>
      {managementMode === 'edit' && <button type="button" className="counter-order-handle" aria-label={t('카운터 순서 변경: {name}', { name: counter.name })} draggable onPointerDown={(event) => beginTouchReorder(event, counter.id)} onDragStart={(event) => { setDraggedCounterId(counter.id); event.dataTransfer.setData('text/plain', counter.id) }} onDragEnd={() => setDraggedCounterId(null)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); reorderCounter(event.dataTransfer.getData('text/plain') || draggedCounterId || '', counter.id, true); setDraggedCounterId(null) }} onKeyDown={(event) => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); const index = auxiliaryCounters.findIndex((item) => item.id === counter.id); const target = auxiliaryCounters[index + (event.key === 'ArrowUp' ? -1 : 1)]; if (target) reorderCounter(counter.id, target.id) } }}><GripVertical size={17} /></button>}
      {managementMode === 'select' && <span className={'counter-select-indicator' + (selectedCounterIds.includes(counter.id) ? ' selected' : '')} aria-hidden="true">{selectedCounterIds.includes(counter.id) ? '✓' : ''}</span>}
      <span className="counter-main-aux-color" style={{ background: counter.color }} />
      <button type="button" className="counter-main-aux-copy" disabled={saving || managementMode === 'edit'} aria-label={`${counter.name}: ${t(kindLabels[counter.kind])}, ${counterSummary(counter)}, ${t('설정')}`} onClick={(event) => { if (Date.now() < swipeClickSuppressUntilRef.current) { swipeClickSuppressUntilRef.current = 0; event.preventDefault(); return }; if (swipedCounterId === counter.id) { setSwipedCounterId(null); event.preventDefault(); return }; handleAuxiliaryCard(counter, event.currentTarget) }}>
        <strong>{counter.name}</strong>
        {repeat ? <>
          <small>{t('반복 {start}~{end}단 × {target}회', { start: formatNumber(repeat.startRow), end: formatNumber(repeat.endRow), target: formatNumber(repeat.target) })}</small>
          <small><AnimatedCounterMessage counterId={counter.id} message="완료 반복 {completed} / {target}회" animatedKey="completed" animatedValue={repeat.completedRepeats} values={{ target: formatNumber(repeat.target) }} /> · {repeat.complete ? t('목표 반복 완료') : <AnimatedCounterMessage counterId={counter.id} message="현재 {row}단 진행 예정" animatedKey="row" animatedValue={repeat.nextRow ?? repeat.startRow} />}</small>
          <small><AnimatedCounterMessage counterId={counter.id} message="총 {completed} / {total}단 완료" animatedKey="completed" animatedValue={repeat.completedRows} values={{ total: formatNumber(repeat.totalRows) }} /></small>
          <small>{base?.kind === 'simple' ? base.name : t('연동 안 함')}</small>
          {blockedLabel && <small role="status">{blockedLabel}</small>}
        </> : <small>{t(kindLabels[counter.kind])} · <AnimatedCounterSummary counter={counter} /></small>}
      </button>
      {counter.kind === 'repeat' && managementMode === 'normal' && <div className="counter-main-repeat-actions"><CounterStepButton className="counter-repeat-step" label={t('반복 단 줄이기')} disabled={saving || counterActionSaving || counter.value <= 0} onStep={() => onRepeatStep(counter.id, -1)}><Minus size={20} /></CounterStepButton><CounterStepButton className="counter-repeat-step" label={t('반복 단 늘리기')} title={blockedLabel} disabled={saving || counterActionSaving || repeat?.complete === true} onStep={() => onRepeatStep(counter.id, 1)}><Plus size={20} /></CounterStepButton></div>}
      {counter.kind !== 'repeat' && managementMode === 'normal' && <div className="counter-main-repeat-actions"><CounterStepButton className="counter-repeat-step" label={t('보조 카운터 줄이기')} disabled={saving || counterActionSaving || (counter.kind === 'simple' ? counter.value <= 0 : counter.kind === 'task' ? (counter.completedCount ?? 0) <= 0 : false)} onStep={() => onCounterStep(counter.id, -1)}><Minus size={20} /></CounterStepButton><CounterStepButton className="counter-repeat-step" label={t('보조 카운터 늘리기')} disabled={saving || counterActionSaving || counter.kind === 'task' && (counter.completedCount ?? 0) >= (counter.total ?? 0)} onStep={() => onCounterStep(counter.id, 1)}><Plus size={20} /></CounterStepButton></div>}
      {managementMode === 'edit' && <button type="button" className="counter-item-delete" aria-label={t('카운터 삭제: {name}', { name: counter.name })} onClick={() => void deleteSelectedCounters([counter.id])}><Trash2 size={17} /></button>}
      {managementMode === 'normal' && <div className="counter-item-menu-anchor"><button type="button" className="counter-item-menu-trigger" aria-label={`${counter.name} · ${t('더보기')}`} aria-expanded={menuCounterId === counter.id} onClick={() => menuCounterId === counter.id ? closeCounterMenu(true) : openCounterMenu(counter.id)} onKeyDown={closeCounterMenuOnEscape}><MoreHorizontal size={19} /></button>{(menuCounterId === counter.id || exitingMenuCounterId === counter.id) && <div className={'counter-item-menu' + (exitingMenuCounterId === counter.id && menuCounterId !== counter.id ? ' is-exiting' : '')} aria-hidden={exitingMenuCounterId === counter.id && menuCounterId !== counter.id ? true : undefined} inert={exitingMenuCounterId === counter.id && menuCounterId !== counter.id ? true : undefined} role="menu" onKeyDown={closeCounterMenuOnEscape} onAnimationEnd={(event) => { if (event.target === event.currentTarget && event.animationName === 'ui-surface-exit') finishMenuExit(counter.id) }}><button type="button" role="menuitem" onClick={(event) => { closeCounterMenu(true); const trigger = event.currentTarget.closest('.counter-item-menu-anchor')?.querySelector<HTMLButtonElement>('.counter-item-menu-trigger'); onEdit(counter, trigger ?? event.currentTarget) }}><Settings size={15} />{t('설정 수정')}</button><button type="button" role="menuitem" disabled={maxCountersForType(counters, counter.kind) >= MAX_COUNTERS_PER_TYPE} onClick={() => { closeCounterMenu(true); void onDuplicate(counter).then((saved) => setManagementError(saved ? '' : t('카운터 복제에 실패했습니다.'))) }}><Copy size={15} />{t('복제')}</button><button type="button" role="menuitem" onClick={() => { closeCounterMenu(true); void deleteSelectedCounters([counter.id]) }}><Trash2 size={15} />{t('삭제')}</button></div>}</div>}
      {swipedCounterId === counter.id && managementMode === 'normal' && <button type="button" className="counter-swipe-delete" onClick={() => void deleteSelectedCounters([counter.id])}>{t('삭제')}</button>}
    </article>
  }
  const knittingModes = [['flat', '평면'], ['round', '원통']] as const
  return <div className={'counter-settings-modal counter-global-settings counter-panel-settings counter-panel-settings-' + view} aria-label={t(view === 'main' ? '카운터 설정' : '설정')}>
      <div className="counter-settings-body">
        {view === 'main' ? <>
          <section className="counter-main-design-section">
            <header><h3>{t('메인 카운터')}</h3><strong>{selectedMain?.name ?? t('카운터')}</strong></header>
            <label className="counter-settings-field">{t('현재 작업')}<select disabled={saving} value={draft.mainId} onChange={(event) => selectMain(event.currentTarget.value)}>{baseCounters.map((counter) => <option key={counter.id} value={counter.id}>{counter.name}{t(' · 현재 ')}{formatNumber(counter.value)}{t('단')}</option>)}</select></label>
            <div className="counter-main-setting-row"><span>{t('뜨기 방식')}</span><div className="counter-knitting-mode" role="group" aria-label={t('뜨기 방식')} style={{ '--active-mode-index': draft.knittingMode === 'round' ? 1 : 0 } as CSSProperties}>
              {knittingModes.map(([mode, label]) => <button type="button" key={mode} disabled={saving} aria-pressed={draft.knittingMode === mode} className={draft.knittingMode === mode ? 'selected' : ''} onClick={() => changeKnittingMode(mode)}>{t(label)}</button>)}
            </div></div>
            <div className="counter-main-setting-row counter-goal-setting-row"><label htmlFor="counter-goal-row">{t('목표단')} <small id="counter-goal-optional">{t('선택 항목')}</small></label><div className="counter-goal-input-wrap"><input id="counter-goal-row" disabled={saving} type="number" min="1" max={MAX_COUNTER_ROW} step="1" value={draft.goalRow} aria-describedby="counter-goal-optional" placeholder="00" onChange={(event) => { const goalRow = event.currentTarget.value; const target = Number(goalRow); const next = { ...draftRef.current, goalRow, ...(Number.isSafeInteger(target) && target > 0 ? { goalFinalSide: sideForGoal(target, draftRef.current.firstSide, 1) } : {}) }; draftRef.current = next; setDraft(next); retryRef.current = null; setError('') }} onBlur={() => persist()} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } }} /><span>{t('단')}</span></div></div>
            {draft.knittingMode !== 'round' && <>
              {draft.goalRow && <div className="counter-settings-choice"><span>{t('목표 마지막 면')}</span>{(['rs', 'ws'] as const).map((side) => <button type="button" disabled={saving} key={side} className={draft.goalFinalSide === side ? 'selected' : ''} onClick={() => changeGoalSide(side)}>{side.toUpperCase()}</button>)}</div>}
              <div className="counter-settings-choice"><span>{t('첫 단 면')}</span>{(['rs', 'ws'] as const).map((side) => <button type="button" disabled={saving} key={side} className={draft.firstSide === side ? 'selected' : ''} onClick={() => changeFirstSide(side)}>{side.toUpperCase()}</button>)}</div>
            </>}
            {draft.goalRow && <label className="counter-settings-toggle"><input disabled={saving} type="checkbox" checked={draft.goalAlert} onChange={(event) => changeDraft({ goalAlert: event.currentTarget.checked })} /><Bell size={16} />{t('목표 단 완료 시 알려주기')}</label>}
          </section>
          <section className="counter-main-aux-section"><header><h3>{t('보조 카운터')} · <AnimatedNumber value={auxiliaryCounters.length} format={formatNumber} resetKey={selectedMain?.id} /></h3><div className="counter-management-actions"><button ref={addButtonRef} type="button" className="counter-main-add-button" disabled={saving || kinds.every((kind) => maxCountersForType(counters, kind) >= MAX_COUNTERS_PER_TYPE)} onClick={onAdd}><Plus size={16} />{t('추가')}</button><button type="button" className="counter-management-mode-button" aria-pressed={managementMode === 'select'} onClick={() => { setManagementMode((mode) => mode === 'select' ? 'normal' : 'select'); setSelectedCounterIds([]); setSwipedCounterId(null); setMenuCounterId(null); cancelMenuExit() }}>{managementMode === 'select' ? t('취소') : t('선택')}</button><button type="button" className="counter-management-mode-button" aria-pressed={managementMode === 'edit'} onClick={() => { setManagementMode((mode) => mode === 'edit' ? 'normal' : 'edit'); setSelectedCounterIds([]); setSwipedCounterId(null); setMenuCounterId(null); cancelMenuExit(); setDraggedCounterId(null) }}>{managementMode === 'edit' ? t('완료') : t('편집')}</button></div></header>
            {managementMode === 'select' && <div className="counter-selection-toolbar"><span>{t('선택한 카운터 {count}개', { count: formatNumber(selectedCounterIds.length) })}</span><button type="button" disabled={!selectedCounterIds.length} onClick={() => void deleteSelectedCounters(selectedCounterIds)}><Trash2 size={15} />{t('삭제')}</button></div>}
            <div ref={auxiliaryListMotionRef} className="counter-main-aux-list">{auxiliaryCounters.map(renderAuxiliaryCounter)}{!auxiliaryCounters.length && <p className="counter-settings-note">{t('아직 추가한 카운터가 없습니다.')}</p>}</div>
            {managementError && <p className="counter-management-error" role="alert">{managementError}</p>}
          </section>
        </> : <>
          <h2 className="counter-panel-view-title">{t('카운터·타이머 설정')}</h2>
          <section className="counter-global-section"><h3>{t('알림')}</h3>
            <label className="counter-settings-toggle"><input disabled={saving} type="checkbox" checked={draft.sound} onChange={(event) => changeDraft({ sound: event.currentTarget.checked })} /><Volume2 size={16} />{t('단 완료·작업 알림 소리')}</label>
            <label className="counter-settings-toggle"><input disabled={saving} type="checkbox" checked={draft.vibration} onChange={(event) => changeDraft({ vibration: event.currentTarget.checked })} /><Vibrate size={16} />{t('진동 알림')}</label>
            <label className="counter-settings-toggle"><input disabled={saving} type="checkbox" checked={draft.preview} onChange={(event) => changeDraft({ preview: event.currentTarget.checked })} /><Bell size={16} />{t('1단 전 미리 알리기')}</label>
          </section>
          <section className="counter-global-section"><h3>{t('카운터와 타이머')}</h3>
            <div className="counter-timer-link-options" role="radiogroup" aria-label={t('카운터와 타이머')}>
              <label className="counter-timer-link-option"><input disabled={saving} type="radio" name="counter-timer-link" value="auto" checked={draft.timerLinkMode === 'auto'} onChange={() => changeDraft({ timerLinkMode: 'auto' })} /><span><strong>{t('자동 시작')}</strong><small>{t('오늘 처음 카운터를 조작하면 타이머를 자동으로 시작합니다.')}</small></span></label>
              <label className="counter-timer-link-option"><input disabled={saving} type="radio" name="counter-timer-link" value="ask-once" checked={draft.timerLinkMode === 'ask-once'} onChange={() => changeDraft({ timerLinkMode: 'ask-once' })} /><span><strong>{t('처음 한 번 확인 (추천)')}</strong><small>{t('처음 카운터를 조작할 때 타이머 시작 여부를 묻고 선택을 기억합니다.')}</small></span></label>
              <label className="counter-timer-link-option"><input disabled={saving} type="radio" name="counter-timer-link" value="independent" checked={draft.timerLinkMode === 'independent'} onChange={() => changeDraft({ timerLinkMode: 'independent' })} /><span><strong>{t('연동하지 않음')}</strong><small>{t('카운터와 타이머를 따로 사용합니다.')}</small></span></label>
            </div>
          </section>
          <p className="counter-settings-note">{t('변경사항은 자동 저장됩니다.')}</p>
        </>}
        {error && <div className="counter-storage-error" role="alert"><span>{error}</span><button type="button" disabled={saving} onClick={() => { const retry = retryRef.current; if (retry) void runSave(retry) }}>{saving ? t('저장하는 중…') : t('다시 시도')}</button></div>}
      </div>
    </div>
}

export default function CounterPanel({
  snapshot, counters, timerLinkMode, counterPanelRequest, onChange, onUndo, onRepeatStep, onCounterStep, counterActionSaving, onSettingsSave, onTimerLinkModeChange, onSnapshotUpdate, onClose, triggerRef, onCounterAdded, onSavingChange, onOpenPatternGuide, patternGuide,
}: {
  snapshot: ViewerSnapshot
  counters: CounterSnapshot[]
  timerLinkMode: CounterTimerLinkMode
  counterPanelRequest: { id: number; action: 'add' | 'edit'; counterId?: string }
  onChange: (counters: CounterSnapshot[], label: string) => void | boolean | Promise<boolean>
  onUndo: () => void
  onRepeatStep: (counterId: string, direction: -1 | 1) => void
  onCounterStep: (counterId: string, direction: -1 | 1) => void
  counterActionSaving: boolean
  onSettingsSave: (counters: CounterSnapshot[], changes: Partial<ViewerSnapshot>, label: string) => Promise<boolean>
  onTimerLinkModeChange: (mode: CounterTimerLinkMode) => Promise<void>
  onSnapshotUpdate: (changes: Partial<ViewerSnapshot>) => void
  onClose: () => void
  triggerRef: RefObject<HTMLButtonElement | null>
  onCounterAdded: (counterId: string) => void
  onSavingChange: (saving: boolean) => void
  onOpenPatternGuide?: (trigger: HTMLElement) => void
  patternGuide?: PatternGuide
}) {
  const panelRef = useRef<HTMLElement>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const dragRef = useRef<{ pointerId: number; pointerType: string; startedAt: number; x: number; y: number; left: number; top: number; viewport: boolean; dragging: boolean; moved: boolean; cancelled: boolean; timerId: number; cleanup: () => void } | null>(null)
  const [position, setPosition] = useState<{ left: number; top: number; viewport: boolean } | null>(null)
  const positionRef = useRef<{ left: number; top: number; viewport: boolean } | null>(null)
  const manuallyPositionedRef = useRef(false)
  const resizingRef = useRef(false)
  const coarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const touchTablet = useTouchTablet()
  const [preferredSize, setPreferredSize] = useState<ViewerToolSize | null>(() => readViewerToolSize('counterPanel'))
  const [displayedSize, setDisplayedSize] = useState<ViewerToolSize | null>(null)
  const collapsed = snapshot.counterPanelCollapsed === true
  const [activeTab, setActiveTab] = useState<'counter' | 'settings'>('counter')
  const [panelSaving, setPanelSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const editorTriggerRef = useRef<HTMLButtonElement | null>(null)
  const restoreEditorFocusRef = useRef(false)
  const restoreNewCounterFocusRef = useRef(false)
  const [newCounterDraft, setNewCounterDraft] = useState<CounterSnapshot | null>(null)
  const [deleteNotice, setDeleteNotice] = useState(false)
  const [deleteNoticeHistoryId, setDeleteNoticeHistoryId] = useState<string | null>(null)
  const handledPanelRequestRef = useRef(0)
  useEffect(() => () => dragRef.current?.cleanup(), [])
  useEffect(() => {
    if (!deleteNotice) return
    const timer = window.setTimeout(() => setDeleteNotice(false), 5000)
    return () => window.clearTimeout(timer)
  }, [deleteNotice])
  useEffect(() => {
    const latest = snapshot.counterHistory?.at(-1)
    if (deleteNotice && latest?.label === '카운터 삭제' && latest.id !== deleteNoticeHistoryId) setDeleteNoticeHistoryId(latest.id)
  }, [deleteNotice, deleteNoticeHistoryId, snapshot.counterHistory])
  function closePanel() {
    if (panelSaving) return
    onClose()
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }))
  }
  function applyPopupResize(rect: ViewerPopupRect) {
    const panel = panelRef.current
    if (!panel) return
    panel.style.position = 'fixed'
    panel.style.left = rect.left + 'px'
    panel.style.top = rect.top + 'px'
    panel.style.right = 'auto'
    panel.style.bottom = 'auto'
    panel.style.width = rect.width + 'px'
    panel.style.height = rect.height + 'px'
    panel.style.maxWidth = 'none'
    panel.style.maxHeight = 'none'
    panel.dataset.popupSize = getViewerPopupSizeClass(rect.width)
  }
  function getPopupMinimumHeight() {
    const panel = panelRef.current
    const header = panel?.querySelector('.number-counter-header')?.getBoundingClientRect().height ?? 60
    const footer = panel?.querySelector('.counter-popover-footer')?.getBoundingClientRect().height ?? 60
    return Math.ceil(header + footer + 96 + 44 + 2)
  }
  function applyTabletPopupDrag(rect: ViewerPopupRect) {
    const panel = panelRef.current
    if (!panel) return
    panel.style.position = 'fixed'
    panel.style.left = rect.left + 'px'
    panel.style.top = rect.top + 'px'
    panel.style.right = 'auto'
    panel.style.bottom = 'auto'
  }
  const tabletDrag = useViewerPopupDrag({
    enabled: touchTablet && !collapsed,
    elementRef: panelRef,
    getBounds: () => {
      const shell = panelRef.current?.closest<HTMLElement>('.viewer-shell')
      return shell ? readViewerPopupAvailableBounds(shell) : null
    },
    onStart: (rect) => {
      manuallyPositionedRef.current = true
      const next = { left: rect.left, top: rect.top, viewport: true }
      positionRef.current = next
      setPosition(next)
      applyTabletPopupDrag(rect)
    },
    onApply: (rect) => {
      positionRef.current = { left: rect.left, top: rect.top, viewport: true }
      applyTabletPopupDrag(rect)
    },
    onCommit: (rect) => {
      const next = { left: rect.left, top: rect.top, viewport: true }
      positionRef.current = next
      setPosition(next)
    },
    onCancel: (rect) => {
      const next = { left: rect.left, top: rect.top, viewport: true }
      positionRef.current = next
      setPosition(next)
      applyTabletPopupDrag(rect)
    },
  })
  function beginPopupResize(rect: ViewerPopupRect) {
    tabletDrag.cancel()
    dragRef.current?.cleanup()
    resizingRef.current = true
    manuallyPositionedRef.current = true
    const next = { left: rect.left, top: rect.top, viewport: true }
    positionRef.current = next
    setPosition(next)
  }
  const resizeHandleProps = useViewerPopupResize({
    enabled: coarsePointer && !collapsed,
    elementRef: panelRef,
    getBounds: () => {
      const shell = panelRef.current?.closest<HTMLElement>('.viewer-shell')
      return shell ? readViewerPopupAvailableBounds(shell) : null
    },
    getMinWidth: () => touchTablet ? 360 : 260,
    getMinHeight: getPopupMinimumHeight,
    onStart: beginPopupResize,
    onApply: applyPopupResize,
    onCommit: (rect) => {
      resizingRef.current = false
      const size = { width: rect.width, height: rect.height }
      setDisplayedSize(size)
      saveViewerToolSize('counterPanel', size)
      setPreferredSize(size)
      const next = { left: rect.left, top: rect.top, viewport: true }
      positionRef.current = next
      setPosition(next)
    },
    onCancel: (rect) => {
      resizingRef.current = false
      applyPopupResize(rect)
    },
  })
  useEffect(() => {
    if (panelSaving) return
    const outside = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node) || panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      onClose()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || panelRef.current?.closest('.viewer-shell.focus-view')) return
      event.preventDefault()
      onClose()
      requestAnimationFrame(() => triggerRef.current?.focus())
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape)
    }
  }, [onClose, panelSaving, triggerRef])
  const baseCounters = counters.filter((counter) => counter.kind === 'simple' && counter.unit === 'row' && !counter.linkedToId)
  const activeBase = baseCounters.find((counter) => counter.id === snapshot.counterMainId) ?? baseCounters[0]
  const activeBaseId = activeBase?.id
  const currentRow = activeBase?.value ?? 1
  const goalCompleted = activeBase?.goalCompleted === true
  const alertState = activeBase ? counterAlertState(counters, activeBase.id, snapshot.counterPreviewEnabled === true) : { key: '', messages: [] as string[] }
  const lastAlertKey = useRef(alertState.key)
  const pendingAlert = Boolean(alertState.key && snapshot.counterAlertAcknowledged !== alertState.key)
  const activeEditor = counters.find((counter) => counter.id === editingId)
  function closeDirectEditor() {
    restoreEditorFocusRef.current = true
    restoreNewCounterFocusRef.current = Boolean(newCounterDraft)
    setEditingId(null)
    setNewCounterDraft(null)
    setActiveTab('counter')
  }

  function editCounter(counter: CounterSnapshot, trigger?: HTMLButtonElement | null) {
    editorTriggerRef.current = trigger ?? null
    restoreEditorFocusRef.current = Boolean(trigger)
    setNewCounterDraft(null)
    setEditingId(counter.id)
    setActiveTab('settings')
  }

  async function deleteCounters(counterIds: string[]) {
    const ids = new Set(counterIds)
    const next = counters.filter((item) => !ids.has(item.id)).map((item) => ({
      ...item,
      ...(item.linkedToId && ids.has(item.linkedToId) ? { linkedToId: undefined } : {}),
      ...(item.repeatLinkedToId && ids.has(item.repeatLinkedToId) ? { repeatLinkedToId: undefined } : {}),
    }))
    let saved = true
    if (activeBase && ids.has(activeBase.id)) {
      const replacement = next.find((item) => item.kind === 'simple' && item.unit === 'row' && !item.linkedToId)
      if (!replacement) return false
      saved = await onSettingsSave(next, {
      counterMainId: replacement.id,
      counterSoundEnabled: snapshot.counterSoundEnabled === true,
      counterVibrationEnabled: snapshot.counterVibrationEnabled === true,
      counterPreviewEnabled: snapshot.counterPreviewEnabled === true,
      counterAlertAcknowledged: '',
      }, '카운터 삭제')
    } else saved = (await onChange(next, '카운터 삭제')) !== false
    if (saved) {
      setDeleteNoticeHistoryId(null)
      setDeleteNotice(true)
    }
    return saved
  }

  async function deleteCounter(counter: CounterSnapshot) {
    return deleteCounters([counter.id])
  }

  async function duplicateCounter(counter: CounterSnapshot) {
    if (maxCountersForType(counters, counter.kind) >= MAX_COUNTERS_PER_TYPE) return false
    const copy = duplicateCounterSnapshot(counter, `${counter.name} (${t('복사본')})`)
    const next = [...counters, copy]
    const saved = (await onChange(next, '카운터 복제')) !== false
    if (saved) onCounterAdded(copy.id)
    return saved
  }

  async function saveCounterDraft(next: CounterSnapshot[], label: string) {
    const added = next.find((counter) => !counters.some((item) => item.id === counter.id))
    const saved = (await onChange(next, label)) !== false
    if (saved && added) onCounterAdded(added.id)
    return saved
  }

  useLayoutEffect(() => {
    if (editingId !== null || newCounterDraft || !restoreEditorFocusRef.current) return
    restoreEditorFocusRef.current = false
    if (restoreNewCounterFocusRef.current) {
      restoreNewCounterFocusRef.current = false
      addButtonRef.current?.focus()
    } else editorTriggerRef.current?.focus()
  }, [editingId, newCounterDraft])

  useEffect(() => {
    if (activeBaseId && snapshot.counterMainId !== activeBaseId) onSnapshotUpdate({ counterMainId: activeBaseId })
  }, [activeBaseId, snapshot.counterMainId, onSnapshotUpdate])

  useEffect(() => {
    if (lastAlertKey.current === alertState.key) return
    if (!pendingAlert) {
      lastAlertKey.current = alertState.key
      return
    }
    const latest = snapshot.counterHistory?.at(-1)
    const expectedCompletedRow = goalCompleted ? currentRow : currentRow - 1
    const wasJustReached = latest && latest.baseCounterId === activeBase?.id && latest.actualRow === expectedCompletedRow && (latest.label.endsWith('단 완료') || latest.label.endsWith('목표 완료'))
    if (!wasJustReached) return
    if (snapshot.counterSoundEnabled === true) {
      try {
        const Context = window.AudioContext
        if (Context) {
          const context = new Context()
          const oscillator = context.createOscillator()
          const gain = context.createGain()
          oscillator.frequency.value = 660
          gain.gain.setValueAtTime(0.06, context.currentTime)
          gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.12)
          oscillator.connect(gain)
          gain.connect(context.destination)
          oscillator.start()
          oscillator.stop(context.currentTime + 0.12)
          oscillator.onended = () => { void context.close() }
        }
      } catch { /* Sound is a best-effort local alert. */ }
    }
    if (snapshot.counterVibrationEnabled === true && typeof navigator.vibrate === 'function') navigator.vibrate(80)
    lastAlertKey.current = alertState.key
  }, [alertState.key, pendingAlert, activeBase?.id, currentRow, goalCompleted, snapshot.counterHistory, snapshot.counterSoundEnabled, snapshot.counterVibrationEnabled])

  useLayoutEffect(() => {
    const panel = panelRef.current
    const container = panel?.parentElement
    const viewer = panel?.closest<HTMLElement>('.viewer-shell')
    const trigger = triggerRef.current
    if (!panel || !container || !viewer || !trigger) return
    const place = () => {
      const triggerRect = trigger.getBoundingClientRect()
      const auxiliaryRail = trigger.closest<HTMLElement>('.viewer-footer-work-aux-list')
      const railRect = auxiliaryRail?.getBoundingClientRect()
      const viewport = window.visualViewport
      const viewportLeft = viewport?.offsetLeft ?? 0
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportRight = viewportLeft + (viewport?.width ?? window.innerWidth)
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight)
      const isInViewport = triggerRect.right > viewportLeft && triggerRect.left < viewportRight && triggerRect.bottom > viewportTop && triggerRect.top < viewportBottom
      const isInRail = !railRect || triggerRect.right > railRect.left && triggerRect.left < railRect.right && triggerRect.bottom > railRect.top && triggerRect.top < railRect.bottom
      const inlineEditorOpen = Boolean(editingId || newCounterDraft)
      // Focusing the editor can open the tablet keyboard and shrink visualViewport,
      // temporarily hiding the footer trigger while the counter panel is still in use.
      if (!trigger.isConnected || !isInRail || (!isInViewport && !inlineEditorOpen)) {
        onClose()
        return
      }
      if (resizingRef.current) return
      if (coarsePointer) {
        const bounds = readViewerPopupAvailableBounds(viewer)
        if (!bounds) return
        const minHeight = getPopupMinimumHeight()
        const minWidth = touchTablet ? 360 : 260
        const preferred = preferredSize ?? getDefaultViewerPopupSize('counterPanel', bounds, minHeight, minWidth)
        const size = preferred ? getViewerPopupSize(preferred, bounds, minHeight, minWidth) : null
        if (!size) return
        setDisplayedSize((current) => current?.width === size.width && current.height === size.height ? current : size)
        const panelRect = panel.getBoundingClientRect()
        const height = collapsed ? panelRect.height : size.height
        let left: number
        let top: number
        if (manuallyPositionedRef.current && positionRef.current) {
          left = clamp(positionRef.current.left, bounds.left, Math.max(bounds.left, bounds.left + bounds.width - size.width))
          top = clamp(positionRef.current.top, bounds.top, Math.max(bounds.top, bounds.top + bounds.height - height))
        } else {
          left = clamp(triggerRect.left + triggerRect.width / 2 - size.width / 2, bounds.left, Math.max(bounds.left, bounds.left + bounds.width - size.width))
          top = clamp(triggerRect.top - height - 8, bounds.top, Math.max(bounds.top, bounds.top + bounds.height - height))
        }
        const next = { left, top, viewport: true }
        const current = positionRef.current
        if (current?.viewport && Math.abs(current.left - left) < 1 && Math.abs(current.top - top) < 1) return
        positionRef.current = next
        setPosition(next)
        return
      }
      if (window.matchMedia('(max-width: 600px)').matches) {
        if (manuallyPositionedRef.current && positionRef.current) {
          const panelRect = panel.getBoundingClientRect()
          const base = positionRef.current.viewport ? positionRef.current : { left: panelRect.left, top: panelRect.top }
          const next = { ...getCounterPopoverDragPosition({ ...base, deltaX: 0, deltaY: 0, panelWidth: panel.getBoundingClientRect().width, panelHeight: panel.getBoundingClientRect().height, boundsWidth: window.innerWidth, boundsHeight: window.innerHeight }), viewport: true }
          if (positionRef.current.viewport && Math.abs(positionRef.current.left - next.left) < 1 && Math.abs(positionRef.current.top - next.top) < 1) return
          positionRef.current = next
          setPosition(next)
          return
        }
        const bounds = readViewerPopupAvailableBounds(viewer)
        if (!bounds) return
        const viewportWidth = window.visualViewport?.width ?? window.innerWidth
        const width = Math.min(440, Math.max(0, viewportWidth - 24))
        const height = panel.getBoundingClientRect().height
        const next = {
          left: clamp(triggerRect.left + triggerRect.width / 2 - width / 2, bounds.left, Math.max(bounds.left, bounds.left + bounds.width - width)),
          top: clamp(triggerRect.top - height - 8, bounds.top, Math.max(bounds.top, bounds.top + bounds.height - height)),
          viewport: true,
        }
        const current = positionRef.current
        if (current?.viewport && Math.abs(current.left - next.left) < 1 && Math.abs(current.top - next.top) < 1) return
        positionRef.current = next
        setPosition(next)
        return
      }
      const shellRect = container.getBoundingClientRect()
      const panelWidth = panel.getBoundingClientRect().width
      const panelHeight = panel.getBoundingClientRect().height
      const min = 12
      const manualBase = positionRef.current?.viewport ? { left: panel.getBoundingClientRect().left - shellRect.left, top: panel.getBoundingClientRect().top - shellRect.top } : positionRef.current
      const left = manuallyPositionedRef.current && manualBase
        ? clamp(manualBase.left, min, Math.max(min, shellRect.width - panelWidth - min))
        : clamp(triggerRect.left + triggerRect.width / 2 - shellRect.left - panelWidth / 2, min, Math.max(min, shellRect.width - panelWidth - min))
      const top = manuallyPositionedRef.current && manualBase
        ? clamp(manualBase.top, min, Math.max(min, shellRect.height - panelHeight - min))
        : clamp(triggerRect.top - shellRect.top - panelHeight - 8, min, Math.max(min, shellRect.height - panelHeight - min))
      const current = positionRef.current
      if (current && !current.viewport && Math.abs(current.left - left) < 1 && Math.abs(current.top - top) < 1) return
      const next = { left, top, viewport: false }
      positionRef.current = next
      setPosition(next)
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(panel)
    observer.observe(container)
    observer.observe(viewer)
    observer.observe(trigger)
    window.addEventListener('resize', place)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    viewer.addEventListener('scroll', place, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('scroll', place)
      viewer.removeEventListener('scroll', place, true)
    }
  }, [activeTab, collapsed, editingId, newCounterDraft, counters.length, coarsePointer, preferredSize, touchTablet, triggerRef, onClose])

  function beginHeaderGesture(event: ReactPointerEvent<HTMLElement>) {
    const target = event.target instanceof Element ? event.target : null
    const isDragHandle = Boolean(target?.closest('.counter-drag-handle'))
    if (touchTablet || event.pointerType === 'mouse' && event.button !== 0 || target?.closest('button') && !isDragHandle) return
    if (event.pointerType !== 'mouse' && !isDragHandle) return
    dragRef.current?.cleanup()
    const rect = panelRef.current?.getBoundingClientRect()
    const parent = panelRef.current?.parentElement?.getBoundingClientRect()
    if (!rect || !parent) return
    const viewport = window.matchMedia('(max-width: 600px)').matches
    const startedAt = Date.now()
    const drag = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startedAt,
      x: event.clientX,
      y: event.clientY,
      left: viewport ? rect.left : rect.left - parent.left,
      top: viewport ? rect.top : rect.top - parent.top,
      viewport,
      dragging: canStartCounterPopoverDrag(event.pointerType, 0),
      moved: false,
      cancelled: false,
      timerId: 0,
      cleanup: () => {},
    }
    const cleanup = () => {
      window.clearTimeout(drag.timerId)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', finish, true)
      window.removeEventListener('pointercancel', finish, true)
      window.removeEventListener('resize', cancel, true)
      if (dragRef.current === drag) dragRef.current = null
    }
    const move = (pointer: PointerEvent) => {
      if (pointer.pointerId !== drag.pointerId) return
      const deltaX = pointer.clientX - drag.x
      const deltaY = pointer.clientY - drag.y
      if (!drag.dragging && shouldCancelCounterPopoverLongPress(deltaX, deltaY)) {
        window.clearTimeout(drag.timerId)
        drag.cancelled = true
        return
      }
      if (drag.cancelled) return
      if (!drag.dragging || !panelRef.current || !drag.moved && Math.hypot(deltaX, deltaY) < 4) return
      drag.moved = true
      const currentParent = panelRef.current.parentElement?.getBoundingClientRect()
      const boundsWidth = drag.viewport ? window.innerWidth : currentParent?.width ?? 0
      const boundsHeight = drag.viewport ? window.innerHeight : currentParent?.height ?? 0
      const next = { ...getCounterPopoverDragPosition({ left: drag.left, top: drag.top, deltaX, deltaY, panelWidth: panelRef.current.getBoundingClientRect().width, panelHeight: panelRef.current.getBoundingClientRect().height, boundsWidth, boundsHeight }), viewport: drag.viewport }
      manuallyPositionedRef.current = true
      positionRef.current = next
      setPosition(next)
    }
    const finish = (pointer: PointerEvent) => {
      if (pointer.pointerId !== drag.pointerId) return
      if (drag.cancelled && drag.viewport && Math.abs(pointer.clientY - drag.y) > 32) onChange(counters, 'panel:' + String(pointer.clientY > drag.y))
      cleanup()
    }
    const cancel = () => cleanup()
    drag.cleanup = cleanup
    dragRef.current = drag
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', finish, true)
    window.addEventListener('pointercancel', finish, true)
    window.addEventListener('resize', cancel, true)
    if (!drag.dragging) {
      drag.timerId = window.setTimeout(() => {
        if (dragRef.current === drag && canStartCounterPopoverDrag(drag.pointerType, Date.now() - drag.startedAt)) drag.dragging = true
      }, COUNTER_POPOVER_LONG_PRESS_MS)
    }
  }

  const add = useCallback(() => {
    const kind = kinds.find((candidate) => maxCountersForType(counters, candidate) < MAX_COUNTERS_PER_TYPE)
    if (!kind) return
    const counter = createCounter(kind, t(kindLabels[kind]))
    const initialized = kind === 'simple'
      ? { ...counter, value: 0 }
      : kind === 'pattern'
        ? { ...counter, linkedToId: activeBase?.id, currentRow, startRow: currentRow, patternRow: 1, repeatLength: 8 }
        : kind === 'task'
          ? { ...counter, linkedToId: activeBase?.id, currentRow, firstTaskRow: currentRow, nextTaskRow: currentRow, interval: 2, total: 8 }
          : { ...counter, repeatLinkedToId: activeBase?.id }
    restoreEditorFocusRef.current = false
    setEditingId(null)
    setActiveTab('settings')
    setNewCounterDraft(initialized)
  }, [counters, activeBase?.id, currentRow])

  useEffect(() => {
    if (!counterPanelRequest.id || handledPanelRequestRef.current === counterPanelRequest.id) return
    handledPanelRequestRef.current = counterPanelRequest.id
    if (counterPanelRequest.action === 'add') add()
    else {
      const counter = counters.find((item) => item.id === counterPanelRequest.counterId)
      if (counter) editCounter(counter)
    }
  }, [counterPanelRequest, counters, add])

  return <aside ref={panelRef} className={'number-counter-panel' + (collapsed ? ' mobile-collapsed' : '') + (position?.viewport ? ' positioned-mobile' : '')} data-popup-size={coarsePointer && displayedSize ? getViewerPopupSizeClass(displayedSize.width) : undefined} aria-label={t("카운터")} style={{
    ...(position ? { position: position.viewport ? 'fixed' as const : 'absolute' as const, left: position.left, top: position.top, right: 'auto', bottom: 'auto' } : {}),
    ...(coarsePointer && displayedSize ? { width: displayedSize.width, height: collapsed ? 'auto' : displayedSize.height, maxWidth: 'none', maxHeight: 'none' } : {}),
  }}>
    <header className="number-counter-header" onPointerDown={beginHeaderGesture}>
      <button type="button" className="counter-drag-handle" aria-label={t('카운터 이동')} title={t('카운터 이동')} onPointerDown={tabletDrag.onPointerDown}><GripVertical size={17} aria-hidden="true" /></button>
      <strong className="counter-panel-title">{t('카운터 관리')}</strong>
      <nav className="counter-panel-tabs" role="tablist" aria-label={t('카운터')}>
        <button type="button" role="tab" aria-selected={activeTab === 'counter'} aria-label={t('카운터')} title={t('카운터')} disabled={panelSaving} className={activeTab === 'counter' ? 'selected' : ''} onClick={() => setActiveTab('counter')}><Hash size={19} /></button>
        <button type="button" role="tab" aria-selected={activeTab === 'settings'} aria-label={t('카운터 설정')} title={t('카운터 설정')} disabled={panelSaving} className={activeTab === 'settings' ? 'selected' : ''} onClick={() => { setActiveTab('settings'); setEditingId(null); setNewCounterDraft(null) }}><Settings size={19} /></button>
        <button type="button" className="counter-panel-close" aria-label={t("카운터 닫기")} title={t('닫기')} disabled={panelSaving} onClick={closePanel}><X size={19} /></button>
        <button type="button" className="icon-button counter-collapse-mobile" aria-label={collapsed ? t('카운터 펼치기') : t('카운터 접기')} aria-expanded={!collapsed} disabled={panelSaving} onClick={() => onChange(counters, 'panel:' + String(!collapsed))}>{collapsed ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</button>
      </nav>
    </header>
    {!collapsed && <div className={'counter-popover-body' + (activeTab === 'settings' && (newCounterDraft || activeEditor) ? ' counter-popover-body-editor' : '')}>
      {deleteNotice && activeTab === 'counter' && <div className="counter-delete-undo-toast" role="status"><span>{t('카운터를 삭제했습니다.')}</span><button type="button" disabled={!deleteNoticeHistoryId || snapshot.counterHistory?.at(-1)?.id !== deleteNoticeHistoryId} onClick={() => { if (snapshot.counterHistory?.at(-1)?.id === deleteNoticeHistoryId) onUndo(); setDeleteNotice(false) }}>{t('실행 취소')}</button></div>}
      {activeTab === 'counter' && onOpenPatternGuide && <section className="counter-pattern-guide-entry"><div><h3>{t('단별 안내')}</h3><p>{patternGuide ? t('{count}개 파트 · 현재 단 지시를 보여줘요', { count: patternGuide.parts.length }) : t('도안 글을 단별 지시로 나눠 카운터와 함께 보여줘요')}</p></div><button type="button" disabled={panelSaving || counterActionSaving} onClick={(event) => onOpenPatternGuide(event.currentTarget)}>{patternGuide ? t('고치기') : t('시작')}</button></section>}
      {activeTab === 'counter' && <CounterSettings view="main" snapshot={snapshot} counters={counters} timerLinkMode={timerLinkMode} onSave={onSettingsSave} onTimerLinkModeChange={onTimerLinkModeChange} onEdit={editCounter} onAdd={add} onRepeatStep={onRepeatStep} onCounterStep={onCounterStep} onDuplicate={duplicateCounter} onDeleteCounters={deleteCounters} onCounterChange={onChange} counterActionSaving={counterActionSaving} addButtonRef={addButtonRef} onSavingChange={(saving) => { setPanelSaving(saving); onSavingChange(saving) }} />}
      {activeTab === 'settings' && (newCounterDraft
        ? <CounterEditor inline portal={false} counter={newCounterDraft} counters={counters} defaultLinkToId={activeBase?.id} isNew onClose={closeDirectEditor} onSavingChange={(saving) => { setPanelSaving(saving); onSavingChange(saving) }} onSave={saveCounterDraft} />
        : activeEditor
          ? <CounterEditor inline portal={false} counter={activeEditor} counters={counters} defaultLinkToId={activeBase?.id} canDelete={activeEditor.id !== activeBase?.id || baseCounters.length > 1} onDelete={deleteCounter} onClose={closeDirectEditor} onSavingChange={(saving) => { setPanelSaving(saving); onSavingChange(saving) }} onSave={saveCounterDraft} />
          : <CounterSettings view="settings" snapshot={snapshot} counters={counters} timerLinkMode={timerLinkMode} onSave={onSettingsSave} onTimerLinkModeChange={onTimerLinkModeChange} onEdit={editCounter} onAdd={add} onRepeatStep={onRepeatStep} onCounterStep={onCounterStep} onDuplicate={duplicateCounter} onDeleteCounters={deleteCounters} onCounterChange={onChange} counterActionSaving={counterActionSaving} addButtonRef={addButtonRef} onSavingChange={(saving) => { setPanelSaving(saving); onSavingChange(saving) }} />)}
    </div>}
    {!collapsed && activeTab === 'counter' && <footer className="counter-popover-footer"><button type="button" className="counter-undo-button" aria-label={t("최근 카운터·진행선 작업 되돌리기")} title={t("최근 카운터·진행선 작업 되돌리기")} disabled={!snapshot.counterHistory?.length} onClick={onUndo}><RotateCcw size={16} /></button><span>{goalCompleted ? t('목표 완료') : <AnimatedCounterMessage counterId={activeBase?.id ?? 'main'} message="현재 {row}단" animatedKey="row" animatedValue={currentRow} />}</span></footer>}
    {coarsePointer && !collapsed && <div className="number-counter-resize-handle-row">
      {!touchTablet && <button type="button" aria-label={`${t('카운터 관리')} · ${t('크기 조절')}`} title={t('크기 조절')} className="number-counter-resize-handle bottom-left" {...resizeHandleProps('bottom-left')}><MoveDiagonal size={16} aria-hidden="true" /></button>}
      <button type="button" aria-label={`${t('카운터 관리')} · ${t('크기 조절')}`} title={t('크기 조절')} className="number-counter-resize-handle bottom-right" {...resizeHandleProps('bottom-right')}><MoveDiagonal size={16} aria-hidden="true" /></button>
    </div>}
  </aside>
}
