import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHART_PALETTE } from '../../theme/palette'
import { ContributionBar } from './ContributionBar'
import { ConvergenceLine } from './ConvergenceLine'
import { FanChart } from './FanChart'
import { HistogramChart } from './HistogramChart'

// jsdom has no canvas 2d context; the charts themselves are exercised through
// the accessible data table, so the canvas wrappers are replaced with probes.
vi.mock('react-chartjs-2', async () => {
  const React = await import('react')

  interface Dataset {
    data: unknown[]
    backgroundColor?: unknown
    borderColor?: unknown
  }
  interface ChartData {
    labels?: unknown[]
    datasets: Dataset[]
  }

  function probe(kind: string) {
    return function MockChart({ data }: { data: ChartData }) {
      return React.createElement('div', {
        'data-testid': `${kind}-chart`,
        'data-labels': JSON.stringify(data.labels ?? []),
        'data-datasets': JSON.stringify(data.datasets.map((set) => set.data)),
        'data-colors': JSON.stringify(
          data.datasets.map((set) => set.backgroundColor ?? set.borderColor),
        ),
      })
    }
  }

  return { Bar: probe('bar'), Line: probe('line') }
})

afterEach(() => cleanup())

describe('HistogramChart', () => {
  const edges = [0, 10, 20, 30]
  const counts = [4, 9, 2]

  function renderHistogram() {
    return render(
      <HistogramChart
        title="Loss distribution"
        edges={edges}
        counts={counts}
        var95={15}
        var99={25}
        xAxisTitle="Loss (USD)"
        yAxisTitle="Orders (count)"
        signConvention="Loss is positive; earnings impact is negative."
        badge={<span>10,000 iterations</span>}
      />,
    )
  }

  it('renders the title, axes, badge, sign convention and VaR labels', () => {
    renderHistogram()

    expect(screen.getByRole('heading', { name: 'Loss distribution' })).toBeVisible()
    expect(screen.getByText('10,000 iterations')).toBeVisible()
    expect(
      screen.getByText('Loss is positive; earnings impact is negative.'),
    ).toBeVisible()
    expect(screen.getByTestId('bar-chart')).toBeInTheDocument()

    // VaR is not identified by color alone: dash styles are spelled out.
    expect(screen.getByText(/VaR 95% \(dashed\)/)).toBeVisible()
    expect(screen.getByText(/VaR 99% \(dotted\)/)).toBeVisible()
  })

  it('shows the binned counts in the data table and toggles it', () => {
    renderHistogram()

    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: 'Show data table' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveTextContent('Hide data table')

    const table = screen.getByRole('table')
    expect(
      within(table).getByRole('columnheader', { name: 'Loss (USD)' }),
    ).toBeVisible()
    expect(
      within(table).getByRole('columnheader', { name: 'Orders (count)' }),
    ).toBeVisible()

    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(counts.length + 1)
    expect(within(rows[1] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent('4')
    expect(within(rows[2] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent('9')
    expect(within(rows[3] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent('2')

    fireEvent.click(toggle)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('draws with the shared palette', () => {
    renderHistogram()

    const colors = JSON.parse(
      screen.getByTestId('bar-chart').getAttribute('data-colors') ?? '[]',
    ) as unknown[]
    expect(colors).toContain(CHART_PALETTE.series[0])
  })
})

describe('FanChart', () => {
  it('renders percentile bands as a table', () => {
    render(
      <FanChart
        title="VaR99 convergence fan"
        xValues={[1000, 2000, 3000]}
        bands={[
          { percentile: 5, values: [10, 12, 14] },
          { percentile: 50, values: [20, 21, 22] },
          { percentile: 95, values: [30, 31, 32] },
        ]}
        xAxisTitle="Iterations (count)"
        yAxisTitle="VaR99 (USD)"
        signConvention="Loss is positive; earnings impact is negative."
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show data table' }))

    const table = screen.getByRole('table')
    expect(
      within(table).getByRole('columnheader', { name: 'P5 (VaR99 (USD))' }),
    ).toBeVisible()
    expect(
      within(table).getByRole('columnheader', { name: 'P95 (VaR99 (USD))' }),
    ).toBeVisible()

    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(4)
    expect(within(rows[3] as HTMLElement).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '14',
      '22',
      '32',
    ])
  })
})

describe('ContributionBar', () => {
  it('renders component contributions as a table', () => {
    render(
      <ContributionBar
        title="CVaR99 contribution"
        items={[
          { label: 'Supply', value: 120 },
          { label: 'Energy', value: 45 },
          { label: 'Market', value: 30 },
        ]}
        xAxisTitle="CVaR99 contribution (USD)"
        yAxisTitle="Risk component"
        signConvention="Loss is positive; earnings impact is negative."
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show data table' }))

    const table = screen.getByRole('table')
    expect(
      within(table).getByRole('columnheader', { name: 'CVaR99 contribution (USD)' }),
    ).toBeVisible()

    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(4)
    expect(within(rows[1] as HTMLElement).getAllByRole('rowheader')[0]).toHaveTextContent(
      'Supply',
    )
    expect(within(rows[1] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent('120')
  })
})

describe('ConvergenceLine', () => {
  it('renders batch VaR99 points as a table', () => {
    render(
      <ConvergenceLine
        title="VaR99 convergence"
        points={[
          { batch: 1000, var99: 10.5 },
          { batch: 2000, var99: 11.25 },
          { batch: 3000, var99: 11.4 },
        ]}
        xAxisTitle="Iterations (count)"
        yAxisTitle="VaR99 (USD)"
        signConvention="Loss is positive; earnings impact is negative."
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show data table' }))

    const table = screen.getByRole('table')
    expect(
      within(table).getByRole('columnheader', { name: 'Iterations (count)' }),
    ).toBeVisible()

    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(4)
    expect(within(rows[2] as HTMLElement).getAllByRole('rowheader')[0]).toHaveTextContent('2000')
    expect(within(rows[2] as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent('11.25')
  })
})
