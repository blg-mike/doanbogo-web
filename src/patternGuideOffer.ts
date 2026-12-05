import { useCallback, useEffect, useState } from 'react'
import { getDocument } from './storage'
import { parsePattern, type PatternLine, type PatternParseResult } from './patternParser'
import { extractPatternLines, hasReadableText } from './patternTextExtract'
import type { PatternGuide } from './types'

/** 업로드 후 자동으로 읽은 도안 글. 사이즈가 여럿이면 sizes에 이름이 있다. */
export interface PatternGuideOffer {
  documentId: string
  lines: PatternLine[]
  sizes: string[]
}

/** 문서별 제안 상태. 저장 데이터가 아닌 이 기기의 화면 선호라서 localStorage에 둔다. */
type OfferState = 'none' | 'dismissed' | 'accepted'

const OFFER_DELAY_MS = 1500
const offerKey = (documentId: string) => 'doanbogo:pattern-guide-offer:v1:' + documentId

export function readOfferState(documentId: string, storage?: Storage): OfferState | null {
  try {
    const value = (storage ?? window.localStorage).getItem(offerKey(documentId))
    return value === 'none' || value === 'dismissed' || value === 'accepted' ? value : null
  } catch {
    return null
  }
}

export function writeOfferState(documentId: string, state: OfferState, storage?: Storage) {
  try {
    (storage ?? window.localStorage).setItem(offerKey(documentId), state)
  } catch {
    // 저장소를 못 쓰면 다음에 다시 제안할 뿐이다.
  }
}

/** 자동 분석 결과로 새 단별 안내를 만든다. 파트가 없으면 null. */
export function createPatternGuide(result: PatternParseResult, counterId: string, now = Date.now()): PatternGuide | null {
  if (!result.parts.length || !counterId) return null
  return { version: 1, counterId, activePartId: result.parts[0].id, parts: result.parts, updatedAt: now, ...(result.size ? { size: result.size } : {}), ...(result.sizes.length ? { sizes: result.sizes } : {}) }
}

/** 읽은 줄에서 단별 안내를 만들 수 있는지 판단한다. */
export function patternOfferFromLines(documentId: string, lines: PatternLine[]): PatternGuideOffer | null {
  const detected = parsePattern(lines, { detectOnly: true })
  if (detected.sizes.length > 1) return { documentId, lines, sizes: detected.sizes }
  return parsePattern(lines, { sizeIndex: 0 }).parts.length ? { documentId, lines, sizes: [] } : null
}

/**
 * PDF 문서를 연 뒤 한 번 조용히 글자를 읽어 단별 안내를 제안한다.
 * 사진·글 없는 PDF·파트를 못 찾은 문서는 다시 읽지 않고, 닫거나 켠 문서는 다시 묻지 않는다.
 */
export function usePatternGuideOffer(documentId: string, enabled: boolean) {
  const [offer, setOffer] = useState<PatternGuideOffer | null>(null)
  useEffect(() => {
    if (!enabled || readOfferState(documentId)) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void (async () => {
        const record = await getDocument(documentId)
        if (controller.signal.aborted) return
        if (!record?.pdf || record.kind === 'photos') { writeOfferState(documentId, 'none'); return }
        const extracted = await extractPatternLines(record.pdf, { signal: controller.signal })
        if (controller.signal.aborted) return
        const next = hasReadableText(extracted) ? patternOfferFromLines(documentId, extracted.lines) : null
        if (next) setOffer(next)
        else writeOfferState(documentId, 'none')
      })().catch((error: unknown) => {
        // 취소·일시적 읽기 실패는 조용히 넘기고 다음에 연 때 다시 시도한다.
        if (!controller.signal.aborted) console.warn('[Pattern] Offer check failed.', error)
      })
    }, OFFER_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [documentId, enabled])

  const current = enabled && offer?.documentId === documentId && !readOfferState(documentId) ? offer : null
  const settle = useCallback((state: 'dismissed' | 'accepted') => {
    writeOfferState(documentId, state)
    setOffer(null)
  }, [documentId])
  return { offer: current, settle }
}
