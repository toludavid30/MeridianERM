/**
 * Every number the Overview shows goes through this module so the KPI tiles,
 * chart axes and the generated summary sentence cannot disagree about rounding.
 * Formatters are fixed to `en-US` and USD: the product reports quarterly
 * earnings in dollars, and a fixed locale keeps tests deterministic.
 */

const EM_DASH = '—'

function isFiniteNumber(value: number): boolean {
  return typeof value === 'number' && Number.isFinite(value)
}

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

// Axis ticks need to stay short inside a canvas; the data table keeps the
// exact value because it holds the raw numbers.
const compactCurrency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})

const percent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 0,
})

const percentPrecise = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
})

const integer = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

const dateTime = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** USD with no cents: `$1,234,500`. */
export function formatCurrency(value: number): string {
  return isFiniteNumber(value) ? currency.format(value) : EM_DASH
}

/** Short USD for axis ticks: `$1.2M`. */
export function formatCurrencyCompact(value: number): string {
  return isFiniteNumber(value) ? compactCurrency.format(value) : EM_DASH
}

/** Expects a 0..1 fraction, like the contract's `pMiss`: `5%`. */
export function formatPercent(fraction: number, digits: 0 | 1 = 0): string {
  if (!isFiniteNumber(fraction)) return EM_DASH
  return digits === 0 ? percent.format(fraction) : percentPrecise.format(fraction)
}

/** Counts (iterations, bins): `10,000`. */
export function formatCount(value: number): string {
  return isFiniteNumber(value) ? integer.format(value) : EM_DASH
}

/** Local date and time for provenance timestamps. */
export function formatDateTime(isoTimestamp: string): string {
  const parsed = Date.parse(isoTimestamp)
  return Number.isFinite(parsed) ? dateTime.format(parsed) : EM_DASH
}

/** `$1,150,000–$1,410,000` for a two-sided interval. */
export function formatCurrencyRange(low: number, high: number): string {
  return `${formatCurrency(low)}–${formatCurrency(high)}`
}
