export type AnalyticsEvent =
  | 'import_completed'
  | 'import_failed'
  | 'viewer_opened'
  | 'feature_used'
  | 'report_created'
  | 'gauge_calculation_applied'
  | 'report_export_completed'
  | 'share'
  | 'gaugebook_saved'
  | 'prompt_copied'
  | 'project_status_changed'
  | 'tutorial_begin'
  | 'tutorial_complete'
  | 'tutorial_skipped'

declare global {
  interface Window {
    KnitPeekAnalytics?: {
      track: (name: string, parameters?: Record<string, string | number | boolean>) => void
      settings: () => void
    }
  }
}

export function trackAnalytics(name: AnalyticsEvent, parameters: Record<string, string | number | boolean> = {}) {
  window.KnitPeekAnalytics?.track(name, parameters)
}

export function openAnalyticsSettings() {
  window.KnitPeekAnalytics?.settings()
}
