import { Fragment, useId } from 'react'
import { CHART_PALETTE } from '../../theme/palette'
import { ChartFrame } from './ChartFrame'

export interface HeatmapMatrixProps {
  title: string
  factors: string[]
  matrix: number[][]
  signConvention: string
}

const LABEL_WIDTH = 116
const TOP_MARGIN = 78
const CELL_WIDTH = 52
const CELL_HEIGHT = 38

function tint(color: string, intensity: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1]
  if (!hex) return color

  const channels = [0, 2, 4].map((offset) =>
    Number.parseInt(hex.slice(offset, offset + 2), 16),
  )
  const [red, green, blue] = channels.map((channel) =>
    Math.round(255 + ((channel ?? 255) - 255) * intensity),
  )
  return `rgb(${red}, ${green}, ${blue})`
}

function correlationColor(value: number): string {
  const color =
    value < 0 ? CHART_PALETTE.negative : CHART_PALETTE.positive
  return tint(color, 0.1 + Math.abs(value) * 0.38)
}

function CorrelationScale() {
  const gradientId = `correlation-scale-${useId().replaceAll(':', '')}`

  return (
    <div
      aria-label="Correlation scale from negative one to positive one"
      className="flex items-center gap-2 text-xs text-[var(--color-dark-slate)]"
    >
      <span>−1</span>
      <svg aria-hidden="true" width="160" height="14" viewBox="0 0 160 14">
        <defs>
          <linearGradient id={gradientId}>
            <stop offset="0%" stopColor={CHART_PALETTE.negative} />
            <stop offset="50%" stopColor={CHART_PALETTE.surface} />
            <stop offset="100%" stopColor={CHART_PALETTE.positive} />
          </linearGradient>
        </defs>
        <rect width="160" height="14" rx="4" fill={`url(#${gradientId})`} />
      </svg>
      <span>+1</span>
    </div>
  )
}

export function HeatmapMatrix({
  title,
  factors,
  matrix,
  signConvention,
}: HeatmapMatrixProps) {
  const width = LABEL_WIDTH + factors.length * CELL_WIDTH
  const height = TOP_MARGIN + factors.length * CELL_HEIGHT
  const columns = ['Factor', ...factors]
  const rows = factors.map((factor, rowIndex) => [
    factor,
    ...(matrix[rowIndex] ?? []),
  ])
  const headingId = `heatmap-title-${useId().replaceAll(':', '')}`

  return (
    <ChartFrame
      title={title}
      signConvention={signConvention}
      legend={<CorrelationScale />}
      columns={columns}
      rows={rows}
    >
      <div className="h-full overflow-auto">
        <svg
          role="img"
          aria-labelledby={headingId}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="max-w-none"
        >
          <title id={headingId}>{title}</title>
          {factors.map((factor, columnIndex) => (
            <text
              key={`column-${factor}`}
              x={LABEL_WIDTH + columnIndex * CELL_WIDTH + CELL_WIDTH / 2}
              y={TOP_MARGIN - 8}
              textAnchor="middle"
              fontSize="11"
              fill={CHART_PALETTE.text}
            >
              {factor}
            </text>
          ))}
          {factors.map((rowFactor, rowIndex) => (
            <Fragment key={`row-${rowFactor}`}>
              <text
                x={LABEL_WIDTH - 8}
                y={TOP_MARGIN + rowIndex * CELL_HEIGHT + CELL_HEIGHT / 2 + 4}
                textAnchor="end"
                fontSize="11"
                fill={CHART_PALETTE.text}
              >
                {rowFactor}
              </text>
              {factors.map((columnFactor, columnIndex) => {
                const value = matrix[rowIndex]?.[columnIndex] ?? 0
                const x = LABEL_WIDTH + columnIndex * CELL_WIDTH
                const y = TOP_MARGIN + rowIndex * CELL_HEIGHT
                return (
                  <g key={`${rowFactor}-${columnFactor}`}>
                    <rect
                      x={x + 1}
                      y={y + 1}
                      width={CELL_WIDTH - 2}
                      height={CELL_HEIGHT - 2}
                      rx="3"
                      fill={correlationColor(value)}
                    >
                      <title>{`${rowFactor} / ${columnFactor}: ${value}`}</title>
                    </rect>
                    <text
                      x={x + CELL_WIDTH / 2}
                      y={y + CELL_HEIGHT / 2 + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fill={CHART_PALETTE.text}
                    >
                      {value.toFixed(2)}
                    </text>
                  </g>
                )
              })}
            </Fragment>
          ))}
        </svg>
      </div>
    </ChartFrame>
  )
}
