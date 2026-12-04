import type { ChartData, ChartOptions } from 'chart.js'
import type { ReactNode } from 'react'
import { Bar } from 'react-chartjs-2'
import { chartSeriesColor } from '../../theme/palette'
import { ChartFrame } from './ChartFrame'
import {
  CHART_LAYOUT,
  CHART_TOOLTIP,
  categoryScale,
  linearScale,
} from './chart-options'
import './chart-setup'

export interface ContributionItem {
  label: string
  value: number
}

export interface ContributionBarProps {
  title: string
  items: ContributionItem[]
  xAxisTitle: string
  yAxisTitle: string
  signConvention: string
  badge?: ReactNode
  /** Formats contribution values for the axis, tooltip and data table. */
  formatValue?: (value: number) => string
}

export function ContributionBar({
  title,
  items,
  xAxisTitle,
  yAxisTitle,
  signConvention,
  badge,
  formatValue,
}: ContributionBarProps) {
  const displayValue = (value: number): string | number =>
    formatValue ? formatValue(value) : value

  const data: ChartData<'bar'> = {
    labels: items.map((item) => item.label),
    datasets: [
      {
        label: xAxisTitle,
        data: items.map((item) => item.value),
        backgroundColor: items.map((_, index) => chartSeriesColor(index)),
        borderWidth: 0,
      },
    ],
  }

  const options: ChartOptions<'bar'> = {
    ...CHART_LAYOUT,
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      tooltip: {
        ...CHART_TOOLTIP,
        callbacks: {
          label: (context) => {
            const value = context.parsed.x
            return `${context.label}: ${value === null ? '—' : displayValue(value)}`
          },
        },
      },
    },
    scales: {
      x: linearScale(xAxisTitle, true, formatValue),
      y: categoryScale(yAxisTitle),
    },
  }

  return (
    <ChartFrame
      title={title}
      signConvention={signConvention}
      badge={badge}
      columns={[yAxisTitle, xAxisTitle]}
      rows={items.map((item) => [item.label, displayValue(item.value)])}
    >
      <Bar data={data} options={options} />
    </ChartFrame>
  )
}
