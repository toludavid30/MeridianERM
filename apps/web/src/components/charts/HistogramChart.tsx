import type {
  ChartData,
  ChartOptions,
  Plugin,
  Scale,
} from 'chart.js'
import type { ReactNode } from 'react'
import { Bar } from 'react-chartjs-2'
import { CHART_PALETTE, chartSeriesColor } from '../../theme/palette'
import { ChartFrame } from './ChartFrame'
import {
  CHART_LAYOUT,
  CHART_TOOLTIP,
  categoryScale,
  linearScale,
} from './chart-options'
import './chart-setup'

export interface HistogramChartProps {
  title: string
  edges: number[]
  counts: number[]
  series?: Array<{ label: string; counts: number[] }>
  var95?: number
  var99?: number
  xAxisTitle: string
  yAxisTitle: string
  signConvention: string
  badge?: ReactNode
  /** Formats bin edges for the axis and data table, e.g. currency. */
  formatValue?: (value: number) => string
}

interface VarLine {
  value: number
  color: string
  label: string
  dash: number[]
}

function chartColorWithOpacity(color: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color)
  const hex = match?.[1]
  if (!hex) return color
  const red = Number.parseInt(hex.slice(0, 2), 16)
  const green = Number.parseInt(hex.slice(2, 4), 16)
  const blue = Number.parseInt(hex.slice(4, 6), 16)
  return `rgba(${red}, ${green}, ${blue}, 0.55)`
}

function categoryPixel(
  scale: Scale,
  midpoints: number[],
  value: number,
): number | null {
  if (midpoints.length === 0) return null
  if (midpoints.length === 1) return scale.getPixelForValue(0)

  const first = midpoints[0]
  const last = midpoints[midpoints.length - 1]
  if (first === undefined || last === undefined) return null
  if (value <= first) return scale.getPixelForValue(0)
  if (value >= last) return scale.getPixelForValue(midpoints.length - 1)

  for (let index = 0; index < midpoints.length - 1; index += 1) {
    const low = midpoints[index]
    const high = midpoints[index + 1]
    if (low === undefined || high === undefined) continue
    if (value >= low && value <= high) {
      const lowPixel = scale.getPixelForValue(index)
      const highPixel = scale.getPixelForValue(index + 1)
      if (high === low) return lowPixel
      return lowPixel + ((value - low) / (high - low)) * (highPixel - lowPixel)
    }
  }

  return null
}

function varLinePlugin(midpoints: number[], lines: VarLine[]): Plugin<'bar'> {
  return {
    id: 'meridian-var-lines',
    afterDatasetsDraw(chart) {
      const scale = chart.scales.x
      if (!scale) return

      const { ctx, chartArea } = chart
      for (const line of lines) {
        const x = categoryPixel(scale, midpoints, line.value)
        if (x === null) continue

        ctx.save()
        ctx.beginPath()
        ctx.setLineDash(line.dash)
        ctx.lineWidth = 2
        ctx.strokeStyle = line.color
        ctx.moveTo(x, chartArea.top)
        ctx.lineTo(x, chartArea.bottom)
        ctx.stroke()

        ctx.setLineDash([])
        ctx.fillStyle = line.color
        ctx.font = '12px Inter, system-ui, sans-serif'
        ctx.fillText(line.label, x + 4, chartArea.top + 12)
        ctx.restore()
      }
    },
  }
}

export function HistogramChart({
  title,
  edges,
  counts,
  series,
  var95,
  var99,
  xAxisTitle,
  yAxisTitle,
  signConvention,
  badge,
  formatValue,
}: HistogramChartProps) {
  const labels = counts.map((_, index) => {
    const start = edges[index]
    const end = edges[index + 1]
    if (start === undefined || end === undefined) return String(index + 1)
    return formatValue
      ? `${formatValue(start)}–${formatValue(end)}`
      : `${start}–${end}`
  })

  const midpoints = counts.map((_, index) => {
    const start = edges[index]
    const end = edges[index + 1]
    return start !== undefined && end !== undefined ? (start + end) / 2 : index
  })

  const chartSeries =
    series && series.length > 0
      ? series
      : [{ label: yAxisTitle, counts }]
  const data: ChartData<'bar'> = {
    labels,
    datasets: chartSeries.map((item, index) => {
      const color = chartSeriesColor(index)
      const backgroundColor =
        chartSeries.length > 1
          ? chartColorWithOpacity(color)
          : color
      return {
        label: item.label,
        data: item.counts,
        backgroundColor,
        borderColor: color,
        borderWidth: 1,
        grouped: chartSeries.length < 2,
      }
    }),
  }

  const options: ChartOptions<'bar'> = {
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
      y: linearScale(yAxisTitle),
    },
  }

  const lines: VarLine[] = [
    ...(var95 === undefined
      ? []
      : [{
          value: var95,
          color: CHART_PALETTE.var95,
          label: 'VaR 95%',
          dash: [6, 4],
        }]),
    ...(var99 === undefined
      ? []
      : [{
          value: var99,
          color: CHART_PALETTE.var99,
          label: 'VaR 99%',
          dash: [2, 3],
        }]),
  ]

  return (
    <ChartFrame
      title={title}
      signConvention={signConvention}
      badge={badge}
      legend={
        lines.length > 0 || chartSeries.length > 1 ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-dark-slate)]">
            {chartSeries.map((item, index) => (
              <li key={item.label}>
                <span aria-hidden="true">
                  {index % 2 === 0 ? '▬ ' : '▰ '}
                </span>
                {item.label}
              </li>
            ))}
            {var95 !== undefined ? (
              <li><span aria-hidden="true">┅ </span>VaR 95% (dashed)</li>
            ) : null}
            {var99 !== undefined ? (
              <li><span aria-hidden="true">┈ </span>VaR 99% (dotted)</li>
            ) : null}
          </ul>
        ) : undefined
      }
      columns={[xAxisTitle, ...chartSeries.map((item) => item.label)]}
      rows={labels.map((label, index) => [
        label,
        ...chartSeries.map((item) => item.counts[index] ?? 0),
      ])}
    >
      <Bar data={data} options={options} plugins={[varLinePlugin(midpoints, lines)]} />
    </ChartFrame>
  )
}
