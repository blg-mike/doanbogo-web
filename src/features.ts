/** 빌드별 기능 스위치. Cloudflare 빌드(--mode site)는 `.env.site`에서 단별 안내를 끈다. */
export const patternGuideEnabled = import.meta.env.VITE_PATTERN_GUIDE !== 'off'
