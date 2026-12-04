export interface JudgeDemoNavigationState {
  judgeDemoMissingBaselineRunId: true
}

/** True when the demo ended without a usable template baseline run ID. */
export function isJudgeDemoMissingBaseline(state: unknown): boolean {
  if (typeof state !== 'object' || state === null) return false
  return (
    (state as Record<string, unknown>).judgeDemoMissingBaselineRunId === true
  )
}
