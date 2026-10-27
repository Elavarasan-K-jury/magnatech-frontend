/**
 * Types for the Master Controller billing portal payloads (Milestone N),
 * mirrored from the MC backend projections (portal.service.js,
 * payment-link.service.js getPublic/createPublicOrder).
 */

export interface McUser {
  id: number
  email: string
  firstName?: string | null
  lastName?: string | null
  role?: string | null
  customerId?: number | null
}

export interface McCustomer {
  id: number
  code?: string | null
  name: string
  contactEmail?: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  city?: string | null
  stateRegion?: string | null
  postalCode?: string | null
  country?: string | null
  currency?: string | null
  taxId?: string | null
}

export interface McPlan {
  id: number
  code: string
  name: string
  seats?: number | null
}

export type McSubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'expired'
  | 'cancelled'
  | 'suspended'
  | 'pending'
  | string

export interface McSubscription {
  id: number
  subscriptionNumber: string
  status: McSubscriptionStatus
  planId: number
  plan?: McPlan | null
  billingPeriod?: string | null
  amount: number | string
  currency: string
  seats: number
  expiryDate: string
  trialEnd?: string | null
  perpetual?: boolean
  createdAt?: string
}

export interface McPayment {
  id: number
  invoiceNumber?: string | null
  amount: number | string
  currency: string
  status: string
  method?: string | null
  reference?: string | null
  paidAt?: string | null
  createdAt?: string
  subscriptionId?: number | null
  subscription?: { id: number; subscriptionNumber: string; status: string } | null
}

export interface McCompanyProfile {
  name?: string
  legalName?: string
  addressLine1?: string | null
  addressLine2?: string | null
  city?: string | null
  stateRegion?: string | null
  postalCode?: string | null
  country?: string | null
  email?: string | null
  phone?: string | null
  taxId?: string | null
  taxLabel?: string | null
  currency?: string | null
  taxRatePercent?: number | string
  logoDataUrl?: string | null
  invoiceTerms?: string | null
  invoiceNotes?: string | null
}

/** POST /portal/subscriptions/{id}/renew-link */
export interface McRenewLink {
  token: string
  /** Customer-facing MC pay page (`/pay/:token`) — payment happens there. */
  url?: string
  amount: number | string
  totalAmount: number | string
  currency: string
  expiresAt: string
  renewalId: number
  gateway: string
}

/** GET /payment-links/public/{token} */
export interface McPublicLink {
  status: string
  amount: number | string
  taxLabel?: string | null
  taxRatePercent: number | string
  taxAmount: number | string
  totalAmount: number | string
  currency: string
  expiresAt: string
  paidAt?: string | null
  planName?: string | null
  subscriptionNumber?: string | null
  customerName?: string | null
  companyName?: string | null
  companyTaxId?: string | null
  gateway: string
}

/** POST /payment-links/public/{token}/order */
export interface McCheckoutOrder {
  orderId: string
  amount: number | string
  currency: string
  keyId?: string | null
  paymentId: number
  gateway: string
  mock?: Record<string, unknown>
}
