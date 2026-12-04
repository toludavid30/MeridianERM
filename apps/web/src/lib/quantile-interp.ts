// shortcut: linear between stored quantiles, upgrade if the engine stores more levels.
export function interpolateLeadTimeQuantile(
  quantiles: Record<string, number>,
  targetConfidence: number,
): number {
  if (!Number.isFinite(targetConfidence) || targetConfidence < 0 || targetConfidence > 1) {
    throw new RangeError('Target confidence must be a finite probability.')
  }

  const points = Object.entries(quantiles)
    .map(([level, value]) => {
      const percentile = Number(level)
      if (
        !Number.isFinite(percentile) ||
        percentile < 0 ||
        percentile > 100 ||
        !Number.isFinite(value)
      ) {
        throw new RangeError('Quantiles must have finite percentile levels and values.')
      }
      return { percentile, value }
    })
    .sort((left, right) => left.percentile - right.percentile)

  if (points.length === 0) {
    throw new RangeError('At least one lead-time quantile is required.')
  }
  for (let index = 1; index < points.length; index += 1) {
    if (points[index - 1]?.percentile === points[index]?.percentile) {
      throw new RangeError('Quantile percentile levels must be unique.')
    }
  }

  const targetPercentile = targetConfidence * 100
  const first = points[0]
  const last = points[points.length - 1]
  if (!first || !last) {
    throw new RangeError('At least one lead-time quantile is required.')
  }
  if (targetPercentile <= first.percentile) return first.value
  if (targetPercentile >= last.percentile) return last.value

  for (let index = 0; index < points.length - 1; index += 1) {
    const lower = points[index]
    const upper = points[index + 1]
    if (!lower || !upper) continue
    if (targetPercentile === lower.percentile) return lower.value
    if (targetPercentile <= upper.percentile) {
      const proportion =
        (targetPercentile - lower.percentile) /
        (upper.percentile - lower.percentile)
      return lower.value + proportion * (upper.value - lower.value)
    }
  }

  return last.value
}
