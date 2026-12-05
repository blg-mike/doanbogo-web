/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** 'off'이면 단별 안내 화면을 숨긴다. */
  readonly VITE_PATTERN_GUIDE?: string
}
