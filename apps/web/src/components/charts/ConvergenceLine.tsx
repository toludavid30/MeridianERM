import type { ChartData, ChartOptions } from 'chart.js'
import type { ReactNode } from 'react'
import { Line } from 'react-chartjs-2'
import { CHART_PALETTE } from '../../theme/palette'
import { ChartFrame } from './ChartFrame'
import {
  CHART_LAYOUT,
  CHART_TOOLTIP,
  categoryScale,
  linearScale,
} from './chart-options'
import './chart-setup'

export interface ConvergencePoint {
  batch: number
  var99: number
}

export interface ConvergenceLineProps {
  title: string
  points: ConvergencePoint[]
  xAxisTitle: string
  yAxisTitle: string
  signConvention: string
  badge?: ReactNode
}

export function ConvergenceLine({
  title,
  points,
  xAxisTitle,
  yAxisTitle,
  signConvention,
  badge,
}: ConvergenceLineProps) {
  const data: ChartData<'line'> = {
    labels: points.map((point) => String(point.batch)),
    datasets: [
      {
        label: yAxisTitle,
        data: points.map((point) => point.var99),
        borderColor: CHART_PALETTE.series[0],
        backgroundColor: CHART_PALETTE.series[0],
        borderWidth: 2,
        pointRadius: 2,
        tension: 0.2,
      },
    ],
  }

  const options: ChartOptions<'line'> = {
    ...CHART_LAYOUT,
    plugins: {
      legend: { display: false },
      tooltip: {
        ...CHART_TOOLTIP,
        callbacks: {
          label: (context) => `${context.label}: ${context.parsed.y}`,
        },
      },
    },
    scales: {
      x: categoryScale(xAxisTitle),
      y: linearScale(yAxisTitle, false),
    },
  }

  return (
    <ChartFrame
      title={title}
      signConvention={signConvention}
      badge={badge}
      columns={[xAxisTitle, yAxisTitle]}
      rows={points.map((point) => [point.batch, point.var99])}
    >
      <Line data={data} options={options} />
    </ChartFrame>
  )
}
