export const CALIBRATION_STATUS_OPTS = [
  { value: 'Calibrated', label: 'Calibrated' },
  { value: 'Due in 30 Days', label: 'Due in 30 Days' },
  { value: 'Due in 7 Days', label: 'Due in 7 Days' },
  { value: 'Calibration Overdue', label: 'Calibration Overdue' },
]

export function calcNextDue(lastDate: string, frequency: string): string {
  if (!lastDate) return ''
  const date = new Date(`${lastDate}T00:00:00`)
  if (isNaN(date.getTime())) return ''
  const f = frequency.trim().toLowerCase()
  const m = f.match(/(\d+)\s*(month|year|week|day)s?/)
  if (m) {
    const n = parseInt(m[1])
    const unit = m[2]
    if (unit === 'month') date.setMonth(date.getMonth() + n)
    else if (unit === 'year') date.setFullYear(date.getFullYear() + n)
    else if (unit === 'week') date.setDate(date.getDate() + 7 * n)
    else date.setDate(date.getDate() + n)
  } else {
    switch (f) {
      case 'monthly': date.setMonth(date.getMonth() + 1); break
      case 'quarterly': date.setMonth(date.getMonth() + 3); break
      case 'half-yearly': date.setMonth(date.getMonth() + 6); break
      case 'yearly': date.setFullYear(date.getFullYear() + 1); break
      default: return ''
    }
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function calibrationStatusOf(
  nextDueDate: string,
  lastCalibrationDate: string,
  frequency: string,
  purchaseDate: string
): { date: string; auto: boolean; status: string } {
  if (nextDueDate) return { date: nextDueDate, auto: false, status: statusFor(nextDueDate) }
  const computed =
    calcNextDue(lastCalibrationDate || '', frequency) ||
    calcNextDue(purchaseDate || '', frequency)
  if (!computed) return { date: '', auto: false, status: 'Calibrated' }
  return { date: computed, auto: true, status: statusFor(computed) }
}

function statusFor(d: string): string {
  const due = new Date(`${d}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diff = Math.ceil((due.getTime() - today.getTime()) / 86400000)
  if (diff < 0) return 'Calibration Overdue'
  if (diff <= 7) return 'Due in 7 Days'
  if (diff <= 30) return 'Due in 30 Days'
  return 'Calibrated'
}

export function statusBadgeClass(s: string): string {
  return s === 'Calibrated' ? 'bg-success/10 text-success'
    : s === 'Due in 30 Days' ? 'bg-transparent text-text-primary'
    : s === 'Due in 7 Days' ? 'bg-warning/10 text-warning'
    : 'bg-error/10 text-error'
}