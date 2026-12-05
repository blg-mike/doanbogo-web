import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, ChevronUp, ListOrdered, Pencil, X } from 'lucide-react'
import { t } from './locales'
import type { PatternGuideView } from './patternGuide'
import type { PatternGuide, PatternSide } from './types'
import './PatternGuide.css'

const sideLabel = (side?: PatternSide) => side === 'rs' ? t('겉면(RS)') : side === 'ws' ? t('안면(WS)') : ''

interface Props {
  guide: PatternGuide
  view: PatternGuideView
  compact: boolean
  disabled: boolean
  onSwitchPart: (partId: string) => void
  onMoveToRow: (row: number) => void
  onEdit: () => void
}

export default function PatternGuideBar({ guide, view, compact, disabled, onSwitchPart, onMoveToRow, onEdit }: Props) {
  const [expanded, setExpanded] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const listButtonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // 목록 팝업은 바깥 클릭·Escape로 닫고, Escape 뒤에는 목록 버튼으로 포커스를 돌린다.
  useEffect(() => {
    if (!listOpen) return
    const handlePointer = (event: PointerEvent) => {
      const target = event.target as Node
      if (!listRef.current?.contains(target) && !listButtonRef.current?.contains(target)) setListOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setListOpen(false)
      listButtonRef.current?.focus()
    }
    document.addEventListener('pointerdown', handlePointer, true)
    window.addEventListener('keydown', handleKey, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointer, true)
      window.removeEventListener('keydown', handleKey, true)
    }
  }, [listOpen])
  const unit = view.part.unit === 'step' ? t('단계') : t('단')
  const nextText = view.next.map((step) => step.text).join(' · ')
  return <section className={'pattern-guide-bar' + (compact ? ' compact' : '') + (expanded ? ' expanded' : '')} aria-label={t('단별 안내')}>
    {!compact && <div className="pattern-guide-head">
      <select className="pattern-guide-part" aria-label={t('파트 선택')} value={view.part.id} disabled={disabled} onChange={(event) => onSwitchPart(event.currentTarget.value)}>
        {guide.parts.map((part) => <option key={part.id} value={part.id}>{(part.lastRow !== undefined && part.lastRow > part.end ? '✓ ' : '') + part.title}</option>)}
      </select>
      <span className="pattern-guide-position">{t('{current}/{total}번째 {unit}', { current: view.position, total: view.total, unit })}</span>
      <button ref={listButtonRef} type="button" className="pattern-guide-icon" aria-label={t('파트 지시 목록')} title={t('파트 지시 목록')} aria-expanded={listOpen} onClick={() => setListOpen((open) => !open)}><ListOrdered size={20} /></button>
      <button type="button" className="pattern-guide-icon" aria-label={t('단별 안내 고치기')} title={t('단별 안내 고치기')} onClick={onEdit}><Pencil size={20} aria-hidden="true" /></button>
    </div>}
    <div className={'pattern-guide-now' + (view.hasExactStep ? ' exact' : '')} aria-live="polite">
      {view.finished ? <p>{t('이 파트를 다 떴어요.')}{view.nextPart && <button type="button" className="pattern-guide-next-part" disabled={disabled} onClick={() => onSwitchPart(view.nextPart!.id)}>{t('다음 파트: {title}', { title: view.nextPart.title })}</button>}</p>
        : view.current.length ? view.current.map((step) => <p key={step.id}>
          {step.from === step.to && step.from === view.row && <Bell size={14} aria-label={t('이번 단에 할 일')} />}
          {step.side && <span className="pattern-guide-side">{sideLabel(step.side)}</span>}
          <span className={expanded ? '' : 'clamp'}>{step.text}</span>
        </p>)
        : <p className="muted">{t('특별한 지시 없음 (앞의 방법대로 계속)')}</p>}
    </div>
    {!compact && !view.finished && <button type="button" className="pattern-guide-next" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
      <span>{view.nextRow === null
        ? view.nextPart ? t('다음 파트: {title}', { title: view.nextPart.title }) : t('마지막 파트예요.')
        : t('다음 {row}{unit}: {text}', { row: view.nextRow, unit, text: nextText || t('앞의 방법대로') })}</span>
      {expanded ? <ChevronUp size={20} aria-hidden="true" /> : <ChevronDown size={20} aria-hidden="true" />}
    </button>}
    {listOpen && !compact && <div ref={listRef} className="pattern-guide-list" role="dialog" aria-label={view.part.title}>
      <header><h3>{view.part.title}</h3><button type="button" className="pattern-guide-icon" aria-label={t('닫기')} onClick={() => { setListOpen(false); listButtonRef.current?.focus() }}><X size={20} /></button></header>
      {view.part.note && <p className="pattern-guide-note">{view.part.note}</p>}
      <ol>{view.part.steps.map((step) => {
        const active = view.row >= step.from && view.row <= step.to
        const done = view.row > step.to
        return <li key={step.id} className={(active ? 'active' : '') + (done ? ' done' : '')}>
          <button type="button" disabled={disabled} onClick={() => { if (window.confirm(t('{row}{unit}로 이동할까요?', { row: step.from, unit }))) { onMoveToRow(step.from); setListOpen(false) } }}>
            <b>{step.from === step.to ? `${step.from}${unit}` : `${step.from}~${step.to}${unit}`}</b>
            {step.side && <span className="pattern-guide-side">{sideLabel(step.side)}</span>}
            <span>{step.text}</span>
          </button>
        </li>
      })}</ol>
    </div>}
  </section>
}
