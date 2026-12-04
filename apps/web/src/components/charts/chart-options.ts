import type { ChartOptions } from 'chart.js'
import { CHART_PALETTE } from '../../theme/palette'

export const CHART_TOOLTIP = {
  backgroundColor: CHART_PALETTE.series[0],
  titleColor: CHART_PALETTE.surface,
  bodyColor: CHART_PALETTE.surface,
  borderColor: CHART_PALETTE.var95,
  borderWidth: 1,
} as const

export const CHART_LAYOUT = {
  responsive: true,
  maintainAspectRatio: false,
} satisfies Pick<
  ChartOptions<'bar'>,
  'responsive' | 'maintainAspectRatio'
>

export function categoryScale(title: string) {
  return {
    title: { display: true, text: title },
    grid: { display: false },
    ticks: { color: CHART_PALETTE.text },
  }
}

export function linearScale(
  title: string,
  beginAtZero = true,
  formatTick?: (value: number) => string,
) {
  return {
    title: { display: true, text: title },
    beginAtZero,
    grid: { color: CHART_PALETTE.grid },
    ticks: formatTick
      ? {
          color: CHART_PALETTE.text,
          callback: (value: string | number) => formatTick(Number(value)),
        }
      : { color: CHART_PALETTE.text },
  }
}
