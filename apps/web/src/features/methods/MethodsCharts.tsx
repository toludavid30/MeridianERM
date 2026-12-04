import type { ChartData, ChartOptions } from 'chart.js'
import { Chart as MixedChart, Line } from 'react-chartjs-2'
import type { CalibrationFitGroup } from '../../types'
import { CHART_PALETTE } from '../../theme/palette'
import { ChartFrame } from '../../components/charts/ChartFrame'
import {
  CHART_LAYOUT,
  CHART_TOOLTIP,
  categoryScale,
  linearScale,
} from '../../components/charts/chart-options'
import '../../components/charts/chart-setup'

export function CalibrationFitChart({
  group,
}: {
  group: CalibrationFitGroup
}) {
  const histogram = group.histogram
  const fittedPdf = group.fittedPdf
  if (!histogram || !fittedPdf) return null

  const labels = histogram.density.map((_, index) => {
    const start = histogram.edges[index]
    const end = histogram.edges[index + 1]
    return start === undefined || end === undefined
      ? String(index + 1)
      : `${start}–${end}`
  })
  const data: ChartData<'bar' | 'line'> = {
    labels,
    datasets: [
      {
        type: 'bar',
        label: 'Observed histogram density',
        data: histogram.density,
        backgroundColor: CHART_PALETTE.bandFill,
        borderColor: CHART_PALETTE.loss,
        borderWidth: 1,
      },
      {
        type: 'line',
        label: 'Fitted PDF',
        data: fittedPdf,
        borderColor: CHART_PALETTE.var99,
        backgroundColor: CHART_PALETTE.var99,
        borderWidth: 2,
        pointRadius: 0,
        tension: 0.15,
      },
    ],
  }
  const options: ChartOptions<'bar' | 'line'> = {
    ...CHART_LAYOUT,
    plugins: {
      legend: { display: false },
      tooltip: CHART_TOOLTIP,
    },
    scales: {
      x: categoryScale('Lead-time bin (days)'),
      y: linearScale('Probability density'),
    },
  }

  return (
    <ChartFrame
      title={`Lead-time fit: ${group.group.mode} · ${group.group.region}`}
      signConvention={`Observed density and fitted ${group.best.dist} PDF`}
      legend={
        <ul className="flex flex-wrap gap-x-4 text-xs">
          <li>Observed histogram density</li>
          <li>Fitted PDF</li>
        </ul>
      }
      columns={['Lead-time bin (days)', 'Observed density', 'Fitted PDF']}
      rows={labels.map((label, index) => [
        label,
        histogram.density[index] ?? 0,
        fittedPdf[index] ?? 0,
      ])}
    >
      <MixedChart type="bar" data={data} options={options} />
    </ChartFrame>
  )
}

export function CalibrationQQChart({
  group,
}: {
  group: CalibrationFitGroup
}) {
  const qqPlot = group.qqPlot
  if (!qqPlot) return null

  const labels = qqPlot.theoretical.map((value) => String(value))
  const data: ChartData<'line'> = {
    labels,
    datasets: [
      {
        label: 'Empirical quantile',
        data: qqPlot.empirical,
        borderColor: CHART_PALETTE.series[0],
        backgroundColor: CHART_PALETTE.series[0],
        borderWidth: 2,
        pointRadius: 2,
        tension: 0,
      },
      {
        label: 'Theoretical quantile',
        data: qqPlot.theoretical,
        borderColor: CHART_PALETTE.var99,
        backgroundColor: CHART_PALETTE.var99,
        borderWidth: 1,
        borderDash: [5, 4],
        pointRadius: 0,
        tension: 0,
      },
    ],
  }
  const options: ChartOptions<'line'> = {
    ...CHART_LAYOUT,
    plugins: {
      legend: { display: false },
      tooltip: CHART_TOOLTIP,
    },
    scales: {
      x: categoryScale('Theoretical quantile (days)'),
      y: linearScale('Empirical quantile (days)', false),
    },
  }

  return (
    <ChartFrame
      title={`QQ plot: ${group.group.mode} · ${group.group.region}`}
      signConvention="Empirical quantiles should track the theoretical reference line"
      legend={
        <ul className="flex flex-wrap gap-x-4 text-xs">
          <li>Empirical quantile</li>
          <li>Theoretical reference</li>
        </ul>
      }
      columns={['Theoretical quantile (days)', 'Empirical quantile (days)']}
      rows={qqPlot.theoretical.map((value, index) => [
        value,
        qqPlot.empirical[index] ?? 0,
      ])}
    >
      <Line data={data} options={options} />
    </ChartFrame>
  )
}
