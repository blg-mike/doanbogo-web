export function mountGaugebook(root: HTMLElement): () => void
export function needleSize(value: string | undefined): string
export function washedMeasurement<T extends { stage: string; stitches: string; rows: string }>(previous: { stitches: string; rows: string }, blank: T): T
