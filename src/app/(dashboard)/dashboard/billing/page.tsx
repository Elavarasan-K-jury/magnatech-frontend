'use client'

import { useEffect, useRef, useState } from 'react'
import { CreditCard, FileText, LogOut, RefreshCw, ReceiptText } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardHeader, CardContent } from '@/components/ui/Card'
import { McPortalGate } from '@/components/billing/McPortalGate'
import { InvoicePanel } from '@/components/billing/InvoicePanel'
import { useMcPortalStore } from '@/store/mcPortalStore'
import { useLicenseStore } from '@/store/licenseStore'
import { useAuthStore } from '@/store/authStore'
import mc, { unwrapMc, McApiError } from '@/lib/mcClient'
import type {
  McCheckoutOrder,
  McPublicLink,
  McRenewLink,
  McSubscription,
} from '@/types/mcPortal'

const money = (amount: number | string | null | undefined, currency?: string | null) => {
  const value = Number(amount || 0)
  if ((currency || 'INR') === 'INR')
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value)
  return `${value.toFixed(2)} ${currency || ''}`.trim()
}

const fmtDate = (value?: string | null) => (value ? new Date(value).toLocaleDateString() : '—')

const RENEWABLE_STATUSES = ['trialing', 'active', 'past_due', 'expired']

/** Shown when MC's online-payments switch is off (mirrors the /license page, Milestone G). */
const CONTACT_ADMIN_MSG =
  'Online transaction is not available. Please contact your administrator to renew.'

const statusBadge = (status: string) => {
  switch (status) {
    case 'trialing':
      return <Badge variant="info">Trialing</Badge>
    case 'active':
      return <Badge variant="success">Active</Badge>
    case 'past_due':
      return <Badge variant="warning">Past due</Badge>
    case 'expired':
      return <Badge variant="danger">Expired</Badge>
    case 'suspended':
      return <Badge variant="danger">Suspended</Badge>
    default:
      return <Badge>{status}</Badge>
  }
}

interface RazorpayCheckoutResponse {
  razorpay_order_id?: string
  razorpay_payment_id?: string
  razorpay_signature?: string
}

interface RazorpayOptions {
  key?: string
  order_id?: string
  amount?: number | string
  currency?: string
  name?: string
  description?: string
  prefill?: Record<string, string>
  theme?: Record<string, string>
  modal?: { ondismiss?: () => void }
  handler?: (response: RazorpayCheckoutResponse) => void | Promise<void>
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void }
  }
}

const loadRazorpay = () =>
  new Promise<NonNullable<Window['Razorpay']>>((resolve, reject) => {
    if (window.Razorpay) return resolve(window.Razorpay)
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay)
      else reject(new Error('Payment widget failed to load'))
    }
    script.onerror = () =>
      reject(new Error('Could not load the payment widget — check your connection'))
    document.body.appendChild(script)
  })

/**
 * Billing (Milestone N) — the customer ERP view of the Master Controller:
 * own subscriptions (with billing buffer), renewal checkout through the MC
 * payment link (mock dev capture or Razorpay), and printable invoices.
 * Super-admin reminders/bells stay in MC; renewal happens here only.
 */
export default function BillingPage() {
  const canPerm = useAuthStore((state) => state.can)
  const allowed = canPerm('BILLING_VIEW')
  const token = useMcPortalStore((state) => state.token)
  const user = useMcPortalStore((state) => state.user)
  const me = useMcPortalStore((state) => state.me)
  const logout = useMcPortalStore((state) => state.logout)
  const loadBilling = useMcPortalStore((state) => state.loadBilling)
  const billing = useMcPortalStore((state) => state.billing)
  const billingError = useMcPortalStore((state) => state.billingError)

  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [renewingId, setRenewingId] = useState<number | null>(null)
  const [info, setInfo] = useState('')
  const [invoiceId, setInvoiceId] = useState<number | null>(null)

  const customer = billing?.customer || null
  const subscriptions = billing?.subscriptions || []
  const payments = billing?.payments || []
  const loading = !billing && !billingError
  const pageError = error || billingError || ''
  const renewalGuide = useLicenseStore((s) => s.status?.renewal ?? null)
  const paymentsOff = renewalGuide?.onlinePaymentsEnabled === false
  const contactEmail = renewalGuide?.contactEmail || customer?.contactEmail || null

  useEffect(() => {
    if (token && allowed) {
      void loadBilling()
      void me()
    }
  }, [token, allowed, loadBilling, me])

  // Synchronous double-click lock: renewingId state alone loses the race
  // against a fast second click (state only applies after the re-render).
  const renewLock = useRef(false)

  const renew = async (subscription: McSubscription) => {
    if (renewLock.current) return
    setInfo('')
    if (paymentsOff) {
      setInfo(contactEmail ? `${CONTACT_ADMIN_MSG} (${contactEmail})` : CONTACT_ADMIN_MSG)
      return
    }
    renewLock.current = true
    setRenewingId(subscription.id)
    setError('')
    setNotice('')
    try {
      const linkResp = await mc.post(`/portal/subscriptions/${subscription.id}/renew-link`, {
        // Pay page returns here after the payment completes.
        returnUrl: window.location.href,
      })
      const link = unwrapMc<McRenewLink>(linkResp)

      // Online payments enabled → show the real payment step on the MC customer
      // pay page (amount breakdown + Razorpay checkout live / Simulate button in
      // dev) instead of capturing silently. Refresh billing when the customer
      // comes back to this tab.
      if (link.url) {
        window.open(link.url, '_blank', 'noopener,noreferrer')
        setNotice('Complete the payment in the opened window — this page refreshes when you come back.')
        const onFocus = () => {
          void loadBilling()
          window.removeEventListener('focus', onFocus)
        }
        window.addEventListener('focus', onFocus)
        return
      }

      const summary = unwrapMc<McPublicLink>(
        await mc.get(`/payment-links/public/${link.token}`)
      )
      if (summary.status === 'paid') {
        setNotice('This renewal has already been paid.')
        await loadBilling()
        return
      }

      const order = unwrapMc<McCheckoutOrder>(
        await mc.post(`/payment-links/public/${link.token}/order`, {})
      )

      // Dev mock capture (Milestone L): the server pre-signed payload goes
      // straight to the real verify endpoint — same production code path.
      if (order.gateway === 'mock') {
        await mc.post('/payment-links/public/verify', order.mock)
        setNotice(
          `Payment received — ${subscription.subscriptionNumber} renewed through the new term.`
        )
        await loadBilling()
        return
      }

      const Razorpay = await loadRazorpay()
      await new Promise<void>((resolve, reject) => {
        const checkout = new Razorpay({
          key: order.keyId || undefined,
          order_id: order.orderId,
          amount: order.amount,
          currency: order.currency,
          name: summary.companyName || 'Master Controller',
          description: `${summary.planName || 'Subscription'} renewal`,
          prefill: { name: summary.customerName || '' },
          theme: { color: '#4f46e5' },
          modal: {
            ondismiss: () =>
              reject(new Error('Payment window was closed — you can try again.')),
          },
          handler: async (response) => {
            try {
              await mc.post('/payment-links/public/verify', {
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              })
              resolve()
            } catch (err) {
              reject(err)
            }
          },
        })
        checkout.open()
      })
      setNotice('Payment received — your subscription renews automatically.')
      await loadBilling()
    } catch (err) {
      if (err instanceof McApiError && err.sessionExpired) {
        useMcPortalStore.getState().sessionExpired()
      } else if (err instanceof McApiError && /disabled|contact your administrator/i.test(err.message)) {
        // Server-side switch flipped off between load and click.
        setInfo(
          /contact your administrator/i.test(err.message)
            ? err.message
            : `${CONTACT_ADMIN_MSG}${contactEmail ? ` (${contactEmail})` : ''}`
        )
      } else {
        setError(err instanceof Error ? err.message : 'Could not start the payment.')
      }
    } finally {
      renewLock.current = false
      setRenewingId(null)
    }
  }

  if (!allowed) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="py-12 text-center">
            <CreditCard className="mx-auto h-8 w-8 text-text-muted" />
            <p className="mt-3 text-sm font-medium text-text-primary">You don&apos;t have access to Billing</p>
            <p className="mt-1 text-xs text-text-muted">Ask your administrator to grant the Billing permission.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!token) {
    return (
      <div className="p-6">
        <McPortalGate />
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-text-primary">
            <CreditCard className="h-5 w-5 text-primary" />
            Billing
          </h1>
          <p className="text-sm text-text-muted">
            Subscription, renewals and invoices — managed by the Master Controller
            {customer ? ` · ${customer.name}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {user?.email && (
            <span className="hidden text-xs text-text-muted sm:inline">{user.email}</span>
          )}
          <Button variant="ghost" size="sm" onClick={() => void logout()}>
            <LogOut className="mr-1.5 h-3.5 w-3.5" />
            Sign out
          </Button>
        </div>
      </div>

      {pageError && (
        <div className="rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
          {pageError}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
          {notice}
        </div>
      )}
      {paymentsOff && (
        <div className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          {CONTACT_ADMIN_MSG}
          {contactEmail && (
            <>
              {' '}
              <a className="font-semibold underline" href={`mailto:${contactEmail}`}>
                {contactEmail}
              </a>
            </>
          )}
        </div>
      )}
      {info && (
        <div className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          {info}
        </div>
      )}

      {/* Subscriptions */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ReceiptText className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold text-text-primary">Subscriptions</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void loadBilling()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {loading && subscriptions.length === 0 ? (
            <p className="py-8 text-center text-sm text-text-muted">Loading…</p>
          ) : subscriptions.length === 0 ? (
            <p className="py-8 text-center text-sm text-text-muted">
              No subscriptions bound to this portal account.
            </p>
          ) : (
            subscriptions.map((subscription) => {
              const renewable =
                !subscription.perpetual && RENEWABLE_STATUSES.includes(subscription.status)
              return (
                <div
                  key={subscription.id}
                  className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4"
                >
                  <div className="min-w-52 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-text-primary">
                        {subscription.plan?.name || `Plan #${subscription.planId}`}
                      </p>
                      {subscription.plan?.code && (
                        <Badge>{subscription.plan.code}</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-text-muted">
                      {subscription.subscriptionNumber}
                    </p>
                  </div>

                  <div className="w-28">{statusBadge(subscription.status)}</div>

                  <div className="min-w-40">
                    <p className="text-xs text-text-muted">
                      {subscription.perpetual
                        ? 'Perpetual — no billing'
                        : subscription.status === 'trialing'
                          ? `Free buffer until ${fmtDate(subscription.trialEnd || subscription.expiryDate)}`
                          : `Term ends ${fmtDate(subscription.expiryDate)}`}
                    </p>
                    {!subscription.perpetual && (
                      <p className="text-xs text-text-muted">
                        {money(subscription.amount, subscription.currency)}
                        {subscription.billingPeriod ? ` / ${subscription.billingPeriod}` : ''}
                        {subscription.seats ? ` · ${subscription.seats} seat${subscription.seats === 1 ? '' : 's'}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="ml-auto">
                    {renewable ? (
                      <Button
                        size="sm"
                        loading={renewingId === subscription.id}
                        disabled={renewingId !== null}
                        onClick={() => void renew(subscription)}
                      >
                        Renew
                      </Button>
                    ) : subscription.perpetual ? (
                      <Badge variant="info">Perpetual</Badge>
                    ) : null}
                  </div>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      {/* Payments / invoices */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold text-text-primary">
              Payments &amp; invoices
            </span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading && payments.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-text-muted">Loading…</p>
          ) : payments.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-text-muted">
              No payments yet — invoices appear here after each renewal.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-muted">
                    <th className="px-4 py-2.5 font-semibold">Invoice #</th>
                    <th className="px-4 py-2.5 font-semibold">Date</th>
                    <th className="px-4 py-2.5 font-semibold">Subscription</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Amount</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payments.map((payment) => (
                    <tr key={payment.id} className="hover:bg-sidebar-hover">
                      <td className="px-4 py-2.5 font-mono text-xs text-text-primary">
                        {payment.invoiceNumber || `#${payment.id}`}
                      </td>
                      <td className="px-4 py-2.5 text-text-muted">
                        {fmtDate(payment.paidAt || payment.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-text-muted">
                        {payment.subscription?.subscriptionNumber || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right text-text-primary">
                        {money(payment.amount, payment.currency)}
                      </td>
                      <td className="px-4 py-2.5">
                        {payment.status === 'succeeded' ? (
                          <Badge variant="success">Paid</Badge>
                        ) : (
                          <Badge variant="warning">{payment.status}</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setInvoiceId(payment.id)}
                        >
                          Invoice
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {invoiceId !== null && (
        <InvoicePanel paymentId={invoiceId} onClose={() => setInvoiceId(null)} />
      )}
    </div>
  )
}
