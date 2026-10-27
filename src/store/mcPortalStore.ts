import { create } from 'zustand'
import mc, { getMcToken, setMcToken, unwrapMc, McApiError } from '@/lib/mcClient'
import type { McCustomer, McPayment, McSubscription, McUser } from '@/types/mcPortal'

export interface McBillingData {
  customer: McCustomer
  subscriptions: McSubscription[]
  payments: McPayment[]
}

interface McPortalState {
  token: string | null
  user: McUser | null
  billing: McBillingData | null
  billingError: string | null
  login: (email: string, password: string) => Promise<void>
  me: () => Promise<void>
  loadBilling: () => Promise<void>
  logout: () => Promise<void>
  sessionExpired: () => void
}

const IDLE = { billing: null, billingError: null }

/**
 * Session state for the MC billing portal (Milestone N). The portal account
 * is issued by the vendor (MC) and is separate from the ERP login — renewal
 * and invoices happen here, in the customer ERP Billing page.
 */
export const useMcPortalStore = create<McPortalState>((set, get) => ({
  token: getMcToken(),
  user: null,
  billing: null,
  billingError: null,

  login: async (email, password) => {
    const data = unwrapMc<{ token: string; user?: McUser }>(
      await mc.post('/auth/login', { email, password })
    )
    setMcToken(data.token)
    set({ token: data.token, user: data.user || null, ...IDLE })
  },

  me: async () => {
    if (!get().token) return
    try {
      const user = unwrapMc<McUser>(await mc.get('/auth/me'))
      set({ user })
    } catch {
      // Suspended/expired sessions surface through portal calls instead.
    }
  },

  /** Own customer + subscriptions + payments for the Billing page. */
  loadBilling: async () => {
    if (!get().token) return
    try {
      const [customerResp, subsResp, paymentsResp] = await Promise.all([
        mc.get('/portal/customer'),
        mc.get('/portal/subscriptions', {
          params: { pageSize: 50, sortBy: 'createdAt', sortOrder: 'desc' },
        }),
        mc.get('/portal/payments', {
          params: { pageSize: 25, sortBy: 'createdAt', sortOrder: 'desc' },
        }),
      ])
      set({
        billing: {
          customer: unwrapMc<McCustomer>(customerResp),
          subscriptions: unwrapMc<McSubscription[]>(subsResp),
          payments: unwrapMc<McPayment[]>(paymentsResp),
        },
        billingError: null,
      })
    } catch (err) {
      if (err instanceof McApiError && err.sessionExpired) {
        get().sessionExpired()
      } else {
        set({ billingError: err instanceof Error ? err.message : 'Could not load billing data' })
      }
    }
  },

  logout: async () => {
    try {
      await mc.post('/auth/logout', {})
    } catch {
      // The refresh cookie may already be gone — clear locally either way.
    }
    setMcToken(null)
    set({ token: null, user: null, ...IDLE })
  },

  sessionExpired: () => {
    setMcToken(null)
    set({ token: null, user: null, ...IDLE })
  },
}))
