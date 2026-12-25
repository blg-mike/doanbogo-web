import { useEffect, useRef, useState } from 'react'
import { ColorPresetButtons } from './ColorPresetButtons'
import { ANNOTATION_COLOR_PRESETS } from './designTokens'
import { t } from './locales'
import { readRecentAnnotationColors, rememberAnnotationColor } from './recentAnnotationColors'

/** The ten approved annotation colors, plus a custom color and the most recent custom colors. */
export function AnnotationColorPicker({ value, onChange, label, className = '' }: {
  value: string
  onChange: (color: string) => void
  label: string
  className?: string
}) {
  const [recentColors, setRecentColors] = useState(() => readRecentAnnotationColors())
  const [draftColor, setDraftColor] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingRef = useRef<string | null>(null)
  const commitRef = useRef(() => {})

  useEffect(() => {
    commitRef.current = () => {
      const color = pendingRef.current
      if (!color) return
      pendingRef.current = null
      setDraftColor(null)
      setRecentColors(rememberAnnotationColor(color))
      onChange(color)
    }
  })

  // The native picker reports every color passed over while dragging. Applying only the final one keeps a single undo step.
  useEffect(() => {
    const input = inputRef.current
    const commit = () => commitRef.current()
    input?.addEventListener('change', commit)
    input?.addEventListener('blur', commit)
    return () => {
      input?.removeEventListener('change', commit)
      input?.removeEventListener('blur', commit)
      commit()
    }
  }, [])

  const current = value.toLowerCase()
  const isPreset = ANNOTATION_COLOR_PRESETS.some((preset) => preset.color.toLowerCase() === current)
  const shownColor = draftColor ?? (isPreset ? null : value)
  return <div className="annotation-color-picker">
    <ColorPresetButtons label={label} className={('annotation-color-presets ' + className).trim()} presets={ANNOTATION_COLOR_PRESETS} includeCurrentColor={false} value={value} onChange={onChange} />
    <div className="annotation-custom-colors" role="group" aria-label={t('색상 직접 선택')}>
      <label className={'annotation-custom-color' + (isPreset || recentColors.includes(current) ? '' : ' is-selected')} title={t('색상 직접 선택')}>
        <input
          ref={inputRef}
          type="color"
          aria-label={t('색상 직접 선택')}
          value={draftColor ?? (/^#[\da-f]{6}$/i.test(value) ? current : '#000000')}
          onChange={(event) => {
            pendingRef.current = event.currentTarget.value
            setDraftColor(event.currentTarget.value)
          }}
        />
        <span aria-hidden="true" style={shownColor ? { backgroundColor: shownColor } : undefined} />
      </label>
      {recentColors.map((color) => <button
        key={color}
        type="button"
        aria-label={t('최근 색상 {color}', { color: color.toUpperCase() })}
        aria-pressed={color === current}
        title={color.toUpperCase()}
        style={{ backgroundColor: color }}
        onClick={() => onChange(color)}
      />)}
    </div>
  </div>
}
