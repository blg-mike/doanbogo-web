import type { LocaleId } from './locales'
import type { HomeProject } from './types'

export function mountGaugebook(root: HTMLElement, listProjects: () => Promise<HomeProject[]>): () => void
export function needleSize(value: string | undefined): string
export function washedMeasurement<T extends { stage: string; stitches: string; rows: string }>(previous: { stitches: string; rows: string }, blank: T): T
export interface YarnWeights { before?: string; after?: string }
export interface SwatchTotals { measured?: boolean; stitches?: string; rows?: string; width?: string; height?: string; unwashed?: string; washed?: string }
export interface SwatchSize { stage?: string; stitches: string; rows: string; width: string; height: string }
export interface Fiber { name: string; percent: string }
export interface SwatchYarn { name?: string; strands?: number | string; labelGrams?: string; labelMeters?: string; price?: string; fiber?: string; fibers?: Fiber[]; usage?: YarnWeights }
export interface UsageRecord { mode?: string; currency?: string; yarns: SwatchYarn[]; usage?: SwatchTotals; measurements?: SwatchSize[]; plans?: SwatchPlan[] }
export interface SwatchPlan { id?: string; project?: string; title?: string; stitches?: string; margin?: string; have?: string[] }
export interface PlannedYarn { name: string; need: number | null; have: number | null; short: number | null }
export interface ProjectPlan { recordId: string; swatch: string; stitches: number | null; yarns: PlannedYarn[] }
export interface UsageAmount { used: number | null; per100: number | null; per1000: number | null }
export function withUsage<T extends UsageRecord>(record: T): T & { yarns: { fibers: Fiber[]; usage: Required<YarnWeights> }[]; usage: Required<SwatchTotals>; plans: SwatchPlan[] }
export function swatchSize(record: { usage?: SwatchTotals; measurements?: SwatchSize[] }): SwatchSize
export function usageError(record: UsageRecord): string
export function yarnUsage(record: UsageRecord): { yarns: (UsageAmount & { share: number | null })[]; total: UsageAmount; area: number | null; cells: number | null; swatch: number | null; difference: number | null }
export function yarnLength(yarn: SwatchYarn, grams: number | null): number | null
export function yarnCost(yarn: SwatchYarn, grams: number | null): number | null
export const currencies: string[]
export function localeCurrency(locale: LocaleId): string
export function money(value: number, currency?: string, locale?: LocaleId): string
export function fiberBlend(record: UsageRecord): { missing?: string; parts?: { name: string; percent: number }[]; basis?: string } | null
export function pickUpText(stitches: number | null, rows: number | null): string
export function labelDoubt(yarn: SwatchYarn): number | null
export function roughWeights(record: UsageRecord): { index: number; low: number; high: number }[]
export function weighingDoubts(record: UsageRecord): { lengths: number[] | null; heavier: { swatch: number; total: number } | null }
export function yarnPrompt(record: UsageRecord, wanted?: { size?: string; change?: string; stitch?: string; margin?: string; have?: string[]; locale?: LocaleId }): string
export function yarnPlan(record: UsageRecord, plan: SwatchPlan): PlannedYarn[]
export function listProjectPlans(project: string): Promise<ProjectPlan[]>
