import type { HomeProject } from './types'

export function mountGaugebook(root: HTMLElement, listProjects: () => Promise<HomeProject[]>): () => void
export function needleSize(value: string | undefined): string
export function washedMeasurement<T extends { stage: string; stitches: string; rows: string }>(previous: { stitches: string; rows: string }, blank: T): T
export interface YarnWeights { method?: string; before?: string; after?: string }
export interface SwatchTotals { stitches?: string; rows?: string; width?: string; height?: string; unwashed?: string; washed?: string }
export interface UsageRecord { yarns: { name?: string; usage?: YarnWeights }[]; usage?: SwatchTotals; plans?: SwatchPlan[] }
export interface SwatchPlan { id?: string; project?: string; title?: string; stitches?: string; margin?: string; have?: string[] }
export interface PlannedYarn { name: string; need: number | null; have: number | null; short: number | null }
export interface ProjectPlan { recordId: string; swatch: string; stitches: number | null; yarns: PlannedYarn[] }
export interface UsageAmount { used: number | null; per100: number | null; per1000: number | null }
export const yarnMethods: string[]
export function withUsage<T extends UsageRecord>(record: T): T & { yarns: { usage: Required<YarnWeights> }[]; usage: Required<SwatchTotals>; plans: SwatchPlan[] }
export function usageError(record: UsageRecord): string
export function yarnUsage(record: UsageRecord): { yarns: (UsageAmount & { share: number | null })[]; total: UsageAmount; area: number | null; cells: number | null; swatch: number | null; difference: number | null }
export function yarnPlan(record: UsageRecord, plan: SwatchPlan): PlannedYarn[]
export function listProjectPlans(project: string): Promise<ProjectPlan[]>
