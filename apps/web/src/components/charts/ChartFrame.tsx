import { useId, useState, type ReactNode } from 'react'

export interface ChartFrameProps {
  title: string
  signConvention: string
  badge?: ReactNode
  legend?: ReactNode
  columns: string[]
  rows: Array<Array<string | number>>
  children: ReactNode
}

/**
 * Shared chart chrome: heading, optional badge, sign-convention caption and the
 * required accessible data-table toggle. Chart bodies stay canvas-only.
 */
export function ChartFrame({
  title,
  signConvention,
  badge,
  legend,
  columns,
  rows,
  children,
}: ChartFrameProps) {
  const [showTable, setShowTable] = useState(false)
  const headingId = useId()
  const tableId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2
          id={headingId}
          className="text-base font-semibold text-[var(--color-dark-slate)]"
        >
          {title}
        </h2>
        {badge}
      </div>

      <div className="mt-3 h-64">{children}</div>

      {legend ? <div className="mt-2">{legend}</div> : null}

      <p className="mt-2 text-xs text-[var(--color-dark-slate-light)]">
        {signConvention}
      </p>

      <button
        type="button"
        onClick={() => setShowTable((current) => !current)}
        aria-expanded={showTable}
        aria-controls={tableId}
        className="mt-3 rounded-md border border-[var(--color-border-subtle)] px-3 py-1.5 text-sm font-medium text-[var(--color-dark-slate)] hover:border-[var(--color-orange)]"
      >
        {showTable ? 'Hide data table' : 'Show data table'}
      </button>

      <div className="mt-2 overflow-x-auto" hidden={!showTable}>
        <table
          id={tableId}
          className="w-full border-collapse text-left text-sm"
        >
          <caption className="sr-only">{title} data</caption>
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th
                  key={index}
                  scope="col"
                  className="border-b border-[var(--color-border-subtle)] px-2 py-1 font-semibold text-[var(--color-dark-slate)]"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((value, index) =>
                  index === 0 ? (
                    <th
                      key={columns[index] ?? String(index)}
                      scope="row"
                      className="border-b border-[var(--color-border-subtle)] px-2 py-1 font-medium text-[var(--color-dark-slate)]"
                    >
                      {value}
                    </th>
                  ) : (
                    <td
                      key={columns[index] ?? String(index)}
                      className="border-b border-[var(--color-border-subtle)] px-2 py-1 text-[var(--color-dark-slate)]"
                    >
                      {value}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
