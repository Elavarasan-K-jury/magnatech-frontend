'use client'

import { useEffect, useState } from 'react'
import type { AxiosResponse } from 'axios'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Loader2 } from 'lucide-react'
import mc, { unwrapMc } from '@/lib/mcClient'
import type { McCompanyProfile, McCustomer, McPayment } from '@/types/mcPortal'

const money = (amount: number | string | null | undefined, currency?: string | null) => {
  const value = Number(amount || 0)
  if ((currency || 'INR') === 'INR')
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value)
  return `${value.toFixed(2)} ${currency || ''}`.trim()
}

const fmtDate = (value?: string | null) => (value ? new Date(value).toLocaleDateString() : '—')

const fmtDateTime = (value?: string | null) =>
  value ? new Date(value).toLocaleString() : '—'

interface InvoicePanelProps {
  paymentId: number
  onClose: () => void
}

/**
 * Printable tax invoice for a portal payment (Milestone N). Ported from the
 * admin InvoiceModal: company profile, customer and payment all come from
 * GET /portal/payments/{id} (one scoped MC request). Print via the browser
 * (Cmd/Ctrl+P).
 */
export function InvoicePanel({ paymentId, onClose }: InvoicePanelProps) {
  const [payment, setPayment] = useState<McPayment | null>(null)
  const [customer, setCustomer] = useState<McCustomer | null>(null)
  const [company, setCompany] = useState<McCompanyProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    mc.get(`/portal/payments/${paymentId}`)
      .then((response: AxiosResponse) => {
        if (cancelled) return
        const record = unwrapMc<{ payment: McPayment; customer: McCustomer | null; company: McCompanyProfile | null }>(response)
        setPayment(record.payment)
        setCustomer(record.customer)
        setCompany(record.company)
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message || 'Could not load the invoice.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [paymentId])

  const subtotal = Number(payment?.amount || 0)
  const taxRate = Number(company?.taxRatePercent || 0)
  const taxAmount = (subtotal * taxRate) / 100
  const total = subtotal + taxAmount
  const currency = payment?.currency || customer?.currency || company?.currency || 'USD'

  const address = [
    company?.addressLine1,
    company?.addressLine2,
    [company?.city, company?.stateRegion, company?.postalCode].filter(Boolean).join(', '),
    company?.country,
  ].filter(Boolean) as string[]

  const customerAddress = [
    customer?.addressLine1,
    customer?.addressLine2,
    [customer?.city, customer?.stateRegion, customer?.postalCode].filter(Boolean).join(', '),
    customer?.country,
  ].filter(Boolean) as string[]

  const lineDescription = payment?.subscription
    ? `Subscription renewal — ${payment.subscription.subscriptionNumber}`
    : 'Subscription payment'

  /**
   * Self-contained copy of the invoice (sheet HTML + the page's stylesheets).
   * window.print() on the live modal prints blank in several browsers (the
   * modal is a fixed/portal overlay and the print stylesheet hides it), so
   * print/download run against a clean document instead.
   */
  const invoiceDocument = () => {
    const sheet = document.querySelector('.invoice-sheet')
    if (!sheet) return null
    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((node) => node.outerHTML)
      .join('\n')
    return `<!doctype html><html><head><meta charSet="utf-8" /><title>${
      payment?.invoiceNumber || 'Invoice'
    }</title>${styles}<style>body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}</style></head><body>${sheet.outerHTML}</body></html>`
  }

  const fileName = () => `${payment?.invoiceNumber || `invoice-${paymentId}`}.html`

  const downloadInvoice = () => {
    const html = invoiceDocument()
    if (!html) return
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const objectUrl = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = fileName()
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }

  const printInvoice = () => {
    const html = invoiceDocument()
    if (!html) return
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      setError('Pop-ups are blocked — allow them to print, or use Download instead.')
      return
    }
    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => printWindow.print(), 400)
  }

  return (
    <Modal open onClose={onClose} title={`Invoice ${payment?.invoiceNumber || ''}`} size="lg">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .invoice-sheet, .invoice-sheet * { visibility: visible; }
          .invoice-sheet { position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 24px; box-shadow: none !important; border: none !important; }
          .no-print { display: none !important; }
        }
      `}</style>

      {loading ? (
        <div className="flex justify-center py-16 text-primary">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : error ? (
        <div className="rounded-lg bg-error/10 px-4 py-3 text-sm text-error">{error}</div>
      ) : (
        <div className="invoice-sheet rounded-xl border border-border bg-white p-8">
          {/* Header */}
          <div className="flex items-start justify-between gap-6 border-b border-slate-200 pb-6">
            <div className="flex items-start gap-4">
              {company?.logoDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={company.logoDataUrl} alt="" className="h-12 w-auto object-contain" />
              )}
              <div>
                <p className="text-base font-bold text-slate-900">{company?.name || '—'}</p>
                {company?.legalName && company.legalName !== company.name && (
                  <p className="text-xs text-slate-500">{company.legalName}</p>
                )}
                <div className="mt-1 text-xs leading-relaxed text-slate-500">
                  {address.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                  {company?.email && <p>{company.email}</p>}
                  {company?.phone && <p>{company.phone}</p>}
                </div>
                {company?.taxId && (
                  <p className="mt-1 text-xs font-semibold text-slate-600">
                    {company.taxLabel || 'Tax ID'}: <span className="font-mono">{company.taxId}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold uppercase tracking-wide text-slate-900">Invoice</p>
              <p className="font-mono text-sm font-semibold text-slate-700">
                {payment?.invoiceNumber || '—'}
              </p>
              <div className="mt-2 space-y-0.5 text-xs text-slate-500">
                <p>
                  Date:{' '}
                  <span className="font-medium text-slate-700">
                    {fmtDate(payment?.paidAt || payment?.createdAt)}
                  </span>
                </p>
                <p>
                  Status:{' '}
                  <span
                    className={`font-semibold ${payment?.status === 'succeeded' ? 'text-emerald-600' : 'text-amber-600'}`}
                  >
                    {payment?.status === 'succeeded' ? 'Paid' : 'Pending'}
                  </span>
                </p>
                {payment?.method && <p>Method: {String(payment.method).replace('_', ' ')}</p>}
                {payment?.reference && <p>Ref: {payment.reference}</p>}
              </div>
            </div>
          </div>

          {/* Bill to */}
          <div className="grid grid-cols-2 gap-6 py-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Billed to</p>
              <p className="mt-1 text-sm font-bold text-slate-800">{customer?.name || '—'}</p>
              <p className="font-mono text-xs text-slate-500">{customer?.code}</p>
              <div className="mt-1 text-xs leading-relaxed text-slate-500">
                {customerAddress.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {customer?.contactEmail && <p>{customer.contactEmail}</p>}
              </div>
              {customer?.taxId && (
                <p className="mt-1 text-xs font-semibold text-slate-600">
                  {company?.taxLabel || 'Tax ID'}: <span className="font-mono">{customer.taxId}</span>
                </p>
              )}
            </div>
            {payment?.subscription && (
              <div className="text-right">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Subscription</p>
                <p className="mt-1 font-mono text-xs font-semibold text-slate-700">
                  {payment.subscription.subscriptionNumber}
                </p>
                <p className="text-xs text-slate-500">Status: {payment.subscription.status}</p>
              </div>
            )}
          </div>

          {/* Line items */}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2.5 font-semibold">Description</th>
                <th className="py-2.5 text-center font-semibold">Qty</th>
                <th className="py-2.5 text-right font-semibold">Rate</th>
                <th className="py-2.5 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-100">
                <td className="py-3 text-slate-700">{lineDescription}</td>
                <td className="py-3 text-center text-slate-600">1</td>
                <td className="py-3 text-right text-slate-600">{money(subtotal, currency)}</td>
                <td className="py-3 text-right font-semibold text-slate-800">
                  {money(subtotal, currency)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Totals */}
          <div className="mt-4 flex justify-end">
            <dl className="w-64 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-500">
                <dt>Subtotal</dt>
                <dd>{money(subtotal, currency)}</dd>
              </div>
              {taxRate > 0 && (
                <div className="flex justify-between text-slate-500">
                  <dt>
                    {company?.taxLabel || 'Tax'} ({taxRate}%)
                  </dt>
                  <dd>{money(taxAmount, currency)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <dt>Total</dt>
                <dd>{money(total, currency)}</dd>
              </div>
            </dl>
          </div>

          {/* Footer */}
          {(company?.invoiceTerms || company?.invoiceNotes) && (
            <div className="mt-8 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
              {company.invoiceTerms && <p>{company.invoiceTerms}</p>}
              {company.invoiceNotes && <p className="whitespace-pre-wrap">{company.invoiceNotes}</p>}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Generated {fmtDateTime(new Date().toISOString())}
          </p>
        </div>
      )}

      <div className="no-print mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button variant="secondary" onClick={downloadInvoice} disabled={loading}>
          Download
        </Button>
        <Button onClick={printInvoice} disabled={loading}>
          Print / Save PDF
        </Button>
      </div>
    </Modal>
  )
}
