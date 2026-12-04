// Chart colors are defined here and nowhere else. The series palette follows
// Okabe-Ito (colorblind-safe); the first series is the Meridian brand slate so
// single-series charts still match the product theme.
export const CHART_SERIES_COLORS = [
  '#315762',
  '#e69f00',
  '#56b4e9',
  '#009e73',
  '#f0e442',
  '#0072b2',
  '#d55e00',
  '#cc79a7',
] as const

export const CHART_PALETTE = {
  series: CHART_SERIES_COLORS,
  loss: '#0072b2',
  var95: '#e69f00',
  var99: '#d55e00',
  positive: '#009e73',
  negative: '#d55e00',
  grid: 'rgba(49, 87, 98, 0.10)',
  axis: '#315762',
  text: '#315762',
  surface: '#ffffff',
  bandFill: 'rgba(49, 87, 98, 0.16)',
} as const

export function chartSeriesColor(index: number): string {
  const color = CHART_SERIES_COLORS[index % CHART_SERIES_COLORS.length]
  return color ?? CHART_SERIES_COLORS[0]
}
