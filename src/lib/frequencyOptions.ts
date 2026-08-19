export const FREQUENCY_OPTIONS = [
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Half-Yearly', label: 'Half-Yearly' },
  { value: 'Yearly', label: 'Yearly' },
  { value: '1 Month', label: '1 Month' },
  { value: '3 Months', label: '3 Months' },
  { value: '6 Months', label: '6 Months' },
  { value: '9 Months', label: '9 Months' },
  { value: '12 Months', label: '12 Months' },
  { value: '18 Months', label: '18 Months' },
  { value: '24 Months', label: '24 Months' },
]

export function normalizeFrequency(v: string): string {
  const t = (v || '').trim()
  if (!t) return ''
  if (/^\d+$/.test(t)) {
    const n = parseInt(t, 10)
    return n === 1 ? '1 Month' : `${n} Months`
  }
  return t
}