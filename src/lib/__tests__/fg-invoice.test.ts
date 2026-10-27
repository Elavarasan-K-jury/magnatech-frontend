import { describe, it, expect } from 'vitest'
import { unlinkedCreditsForOrder, invoiceableQtyForOrder } from '../fg-invoice'
import type { FGCredit } from '@/types'

const credit = (over: Partial<FGCredit>): FGCredit =>
  ({
    id: 'fc-1',
    fgCreditNo: 'FG-1',
    orderNumber: 'CO-100',
    quantityCredited: 20,
    status: 'Verified',
    invoiceId: null,
    ...over,
  }) as FGCredit

describe('invoiceableQtyForOrder', () => {
  it('returns the FG-credited quantity (20), never the ordered quantity (50)', () => {
    expect(invoiceableQtyForOrder([credit({})], 'CO-100')).toBe(20)
  })

  it('returns null when no FG credit exists for the order (no prefill)', () => {
    expect(invoiceableQtyForOrder([], 'CO-100')).toBeNull()
    expect(invoiceableQtyForOrder([credit({ orderNumber: 'CO-999' })], 'CO-100')).toBeNull()
  })

  it('ignores credits already linked to an invoice (no double billing)', () => {
    expect(invoiceableQtyForOrder([credit({ invoiceId: 'inv-1' })], 'CO-100')).toBeNull()
  })

  it('ignores unverified credits', () => {
    expect(invoiceableQtyForOrder([credit({ status: 'Credited' })], 'CO-100')).toBeNull()
  })

  it('ignores zero/negative credited quantities', () => {
    expect(invoiceableQtyForOrder([credit({ quantityCredited: 0 })], 'CO-100')).toBeNull()
  })

  it('sums multiple unlinked credits for partial dispatches', () => {
    expect(
      invoiceableQtyForOrder(
        [credit({ id: 'a', quantityCredited: 20 }), credit({ id: 'b', quantityCredited: 10 })],
        'CO-100'
      )
    ).toBe(30)
  })

  it('does not mix credits of other orders', () => {
    expect(
      invoiceableQtyForOrder(
        [credit({ quantityCredited: 20 }), credit({ id: 'b', orderNumber: 'CO-200', quantityCredited: 99 })],
        'CO-100'
      )
    ).toBe(20)
  })

  it('returns null for empty order number', () => {
    expect(invoiceableQtyForOrder([credit({})], '')).toBeNull()
  })
})

describe('unlinkedCreditsForOrder', () => {
  it('returns exactly the invoiceable credits for linking after save', () => {
    const list = [
      credit({ id: 'a' }),
      credit({ id: 'b', invoiceId: 'inv-1' }),
      credit({ id: 'c', orderNumber: 'CO-200' }),
      credit({ id: 'd', status: 'Credited' }),
    ]
    expect(unlinkedCreditsForOrder(list, 'CO-100').map((c) => c.id)).toEqual(['a'])
  })
})
