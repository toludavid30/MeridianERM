import type { ContributionBarProps } from './ContributionBar'
import type { ConvergenceLineProps } from './ConvergenceLine'
import type { FanChartProps } from './FanChart'
import type { HistogramChartProps } from './HistogramChart'

// Compile-time guards: every chart must keep both axis titles required. If one
// becomes optional the matching @ts-expect-error turns unused and `tsc` fails,
// which is the "missing axis title fails typecheck" requirement.

// @ts-expect-error: xAxisTitle is required
export const histogramWithoutXAxisTitle: HistogramChartProps = {
  title: 'Loss distribution',
  edges: [0, 1, 2],
  counts: [3, 5],
  var95: 1,
  var99: 1.5,
  yAxisTitle: 'Orders (count)',
  signConvention: 'Loss is positive.',
}

// @ts-expect-error: yAxisTitle is required
export const fanWithoutYAxisTitle: FanChartProps = {
  title: 'Percentile fan',
  xValues: [1000, 2000],
  bands: [{ percentile: 50, values: [1, 2] }],
  xAxisTitle: 'Iterations (count)',
  signConvention: 'Loss is positive.',
}

// @ts-expect-error: xAxisTitle is required
export const contributionWithoutXAxisTitle: ContributionBarProps = {
  title: 'Risk contribution',
  items: [{ label: 'Supply', value: 10 }],
  yAxisTitle: 'Component',
  signConvention: 'Loss is positive.',
}

// @ts-expect-error: yAxisTitle is required
export const convergenceWithoutYAxisTitle: ConvergenceLineProps = {
  title: 'Convergence',
  points: [{ batch: 1000, var99: 10 }],
  xAxisTitle: 'Iterations (count)',
  signConvention: 'Loss is positive.',
}
