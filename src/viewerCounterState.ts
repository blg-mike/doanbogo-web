import { normalizeCounterSnapshots } from './smartCounter'
import { normalizePatternGuide, relinkPatternGuide } from './patternGuide'
import type { CounterHistoryEntry, ViewerSnapshot } from './types'

export function normalizeViewerCounterState(viewer: ViewerSnapshot): ViewerSnapshot {
  const previousBases = Array.isArray(viewer.counters) ? viewer.counters.filter((counter) => counter?.kind === 'simple' && counter.unit !== 'stitch' && counter.unit !== 'round' && !counter.linkedToId) : []
  const counterMainId = previousBases.find((counter) => counter.id === viewer.counterMainId)?.id ?? previousBases[0]?.id ?? viewer.counterMainId
  const cleaned: ViewerSnapshot & { counterTimeLaps?: unknown } = { ...viewer, counters: normalizeCounterSnapshots(viewer.counters), ...(counterMainId ? { counterMainId } : {}) }
  delete cleaned.counterTimeLaps
  cleaned.counterHistory = (viewer.counterHistory ?? []).map((item) => {
    const entry: CounterHistoryEntry & { timeLapId?: unknown } = { ...item, counters: normalizeCounterSnapshots(item.counters) }
    delete entry.timeLapId
    return entry
  })
  if (viewer.patternGuide !== undefined) {
    // 저장된 지시가 손상됐으면 Viewer를 열 수 있도록 지시만 제외한다. 백업 가져오기는 이 단계 전에 구조를 검증해 거부한다.
    const guide = normalizePatternGuide(viewer.patternGuide)
    if (guide) cleaned.patternGuide = relinkPatternGuide(guide, cleaned.counters ?? [], cleaned.counterMainId)
    else {
      console.warn('[Viewer] Ignoring an invalid pattern guide.')
      delete cleaned.patternGuide
    }
  }
  return cleaned
}
