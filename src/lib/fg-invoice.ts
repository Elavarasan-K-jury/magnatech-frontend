import type { FGCredit } from '@/types'

/**
 * FG credits that are actually invoiceable for a customer order:
 * verified, credited qty > 0, not yet linked to any invoice, matching the
 * order number (fg_credits.order_number ← customer order).
 */
export function unlinkedCreditsForOrder(credits: FGCredit[], orderNumber: string): FGCredit[] {
  if (!orderNumber) return []
  return credits.filter(
    (fc) => !fc.invoiceId && fc.status === 'Verified' && fc.quantityCredited > 0 && fc.orderNumber === orderNumber
  )
}

/**
 * Total quantity that may be invoiced for a customer order — the sum of the
 * FG-credited quantity, NEVER the ordered quantity.
 * Returns null when there is nothing credited yet (caller must not prefill).
 */
export function invoiceableQtyForOrder(credits: FGCredit[], orderNumber: string): number | null {
  const list = unlinkedCreditsForOrder(credits, orderNumber)
  if (list.length === 0) return null
  return list.reduce((s, fc) => s + fc.quantityCredited, 0)
}
