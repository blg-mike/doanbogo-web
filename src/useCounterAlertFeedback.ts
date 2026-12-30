import { useEffect, useRef } from 'react'
import type { ViewerSnapshot } from './types'

function playAlertSound() {
  try {
    const context = new window.AudioContext()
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
  } catch { /* 소리는 기기가 허용할 때만 난다. */ }
}

/** 메인 단을 완료해 새 알림에 닿았을 때 소리·진동을 낸다. 카운터 관리 창을 닫아도 동작하도록 Viewer에서 쓴다. */
export function useCounterAlertFeedback(snapshot: ViewerSnapshot | null, alertKey: string, baseId: string | undefined) {
  const lastHistoryId = useRef<string | null | undefined>(undefined)
  const seenHistoryIds = useRef(new Set<string>())
  const latest = snapshot?.counterHistory?.at(-1)
  const latestId = latest?.id ?? null
  const loaded = Boolean(snapshot)
  const sound = snapshot?.counterSoundEnabled === true
  const vibration = snapshot?.counterVibrationEnabled === true
  const completed = Boolean(latest && baseId && latest.baseCounterId === baseId && (latest.label.endsWith('단 완료') || latest.label.endsWith('목표 완료')))
  const savedAt = latest?.savedAt ?? 0
  useEffect(() => {
    if (!loaded) return
    const previous = lastHistoryId.current
    lastHistoryId.current = latestId
    const seen = latestId !== null && seenHistoryIds.current.has(latestId)
    if (latestId) seenHistoryIds.current.add(latestId)
    // 처음 열 때와 실행 취소로 이전 기록이 다시 드러날 때는 울리지 않는다.
    if (previous === undefined || previous === latestId || seen || !completed || !alertKey || Date.now() - savedAt > 3000) return
    if (sound) playAlertSound()
    if (vibration && typeof navigator.vibrate === 'function') navigator.vibrate(80)
  }, [alertKey, completed, latestId, loaded, savedAt, sound, vibration])
}
