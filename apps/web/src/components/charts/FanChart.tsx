import type { ChartData, ChartDataset, ChartOptions } from 'chart.js'
import type { ReactNode } from 'react'
import { Line } from 'react-chartjs-2'
import { CHART_PALETTE, chartSeriesColor } from '../../theme/palette'
import { ChartFrame } from './ChartFrame'
import {
  CHART_LAYOUT,
  CHART_TOOLTIP,
  categoryScale,
  linearScale,
} from './chart-options'
import './chart-setup'

export interface FanBand {
  percentile: number
  values: number[]
}

export interface FanChartProps {
  title: string
  xValues: number[]
  bands: FanBand[]
  xAxisTitle: string
  yAxisTitle: string
  signConvention: string
  badge?: ReactNode
}

export function FanChart({
  title,
  xValues,
  bands,
  xAxisTitle,
  yAxisTitle,
  signConvention,
  badge,
}: FanChartProps) {
  const sorted = [...bands].sort((a, b) => a.percentile - b.percentile)

  const datasets: ChartDataset<'line'>[] = sorted.map((band, index) => ({
    label: `P${band.percentile}`,
    data: band.values,
    borderColor: chartSeriesColor(index),
    backgroundColor:
      index === sorted.length - 1 && index > 0
        ? CHART_PALETTE.bandFill
        : undefined,
    borderWidth: band.percentile === 50 ? 2 : 1,
    pointRadius: 0,
    fill: index === sorted.length - 1 && index > 0 ? { target: 0 } : false,
  }))

  const data: ChartData<'line'> = {
    labels: xValues.map(String),
    datasets,
  }

  const options: ChartOptions<'line'> = {
    ...CHART_LAYOUT,
    plugins: {
      legend: {
        display: true,
        labels: { color: CHART_PALETTE.text },
      },
      tooltip: {
        ...CHART_TOOLTIP,
        callbacks: {
          label: (context) =>
            `${context.dataset.label ?? ''}: ${context.parsed.y}`,
        },
      },
    },
    scales: {
      x: categoryScale(xAxisTitle),
      y: linearScale(yAxisTitle),
    },
  }

  const columns = [
    xAxisTitle,
    ...sorted.map((band) => `P${band.percentile} (${yAxisTitle})`),
  ]

  const rows = xValues.map((x, index) => [
    x,
    ...sorted.map((band) => band.values[index] ?? ''),
  ])

  return (
    <ChartFrame
      title={title}
      signConvention={signConvention}
      badge={badge}
      columns={columns}
      rows={rows}
    >
      <Line data={data} options={options} />
    </ChartFrame>
  )
}
