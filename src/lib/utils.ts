export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function resolveFileUrl(url: string | null | undefined): string {
  if (!url) return ''
  const base = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1').replace(/\/+$/, '')
  if (/^https?:\/\//.test(url)) {
    let rewritten: string | null = null
    try {
      const u = new URL(url)
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
        rewritten = base + u.pathname.replace(/^\/api\/v1/, '') + u.search + u.hash
      }
    } catch {
      rewritten = null
    }
    return rewritten ?? url
  }
  if (url.startsWith('/uploads/')) {
    return `${base}/uploads/${url.split('/uploads/')[1]}`
  }
  return url
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return `${Math.floor(diff / 86400000)}d ago`
}

export function fmtQty(v: number | string | null | undefined): string {
  if (v == null || v === '') return ''
  const n = Number(v)
  if (isNaN(n)) return String(v)
  return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(4)))
}

export function inDateRange(value: string | null | undefined, from: string, to: string): boolean {
  if (!from && !to) return true
  if (!value) return true
  const d = new Date(value)
  if (isNaN(d.getTime())) return true
  const y = d.getFullYear()
  const m = d.getMonth()
  const day = d.getDate()
  if (from) {
    const f = new Date(`${from}T00:00:00`)
    if (y < f.getFullYear() || (y === f.getFullYear() && (m < f.getMonth() || (m === f.getMonth() && day < f.getDate())))) {
      return false
    }
  }
  if (to) {
    const t = new Date(`${to}T00:00:00`)
    if (y > t.getFullYear() || (y === t.getFullYear() && (m > t.getMonth() || (m === t.getMonth() && day > t.getDate())))) {
      return false
    }
  }
  return true
}

export function getFinancialYear(date: Date = new Date()): { start: string; end: string; startYear: number; endYear: number; label: string } {
  const month = date.getMonth()
  const year = date.getFullYear()
  const startYear = month >= 3 ? year : year - 1
  const endYear = startYear + 1
  const start = `${startYear}-04-01`
  const end = `${endYear}-03-31`
  return { start, end, startYear, endYear, label: `Apr ${startYear} - Mar ${endYear}` }
}
