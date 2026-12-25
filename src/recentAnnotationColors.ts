import { ANNOTATION_COLOR_PRESETS } from './designTokens'

const STORAGE_KEY = 'doanbogo:recent-annotation-colors:v1'
export const MAX_RECENT_ANNOTATION_COLORS = 4

type ColorStorage = Pick<Storage, 'getItem' | 'setItem'>

function browserStorage(storage?: ColorStorage) {
  try {
    return storage ?? window.localStorage
  } catch {
    return null
  }
}

function isPreset(color: string) {
  return ANNOTATION_COLOR_PRESETS.some((preset) => preset.color.toLowerCase() === color)
}

function normalizeColors(values: unknown[]) {
  const colors = values
    .filter((value): value is string => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value))
    .map((value) => value.toLowerCase())
    .filter((value) => !isPreset(value))
  return [...new Set(colors)].slice(0, MAX_RECENT_ANNOTATION_COLORS)
}

export function readRecentAnnotationColors(storage?: ColorStorage): string[] {
  try {
    const saved: unknown = JSON.parse(browserStorage(storage)?.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(saved) ? normalizeColors(saved) : []
  } catch {
    return []
  }
}

/** Remembers a color chosen outside the ten approved presets. Only a UI convenience, so a storage failure is ignored. */
export function rememberAnnotationColor(color: string, storage?: ColorStorage): string[] {
  const next = normalizeColors([color, ...readRecentAnnotationColors(storage)])
  try {
    browserStorage(storage)?.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch { /* The color itself is still applied. */ }
  return next
}
