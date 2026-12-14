'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { UnitSelect } from '@/components/ui/UnitSelect'
import { Modal } from '@/components/ui/Modal'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useSalesStore } from '@/store/salesStore'
import { useAuthStore } from '@/store/authStore'
import { getFGCredits, updateFGCredit, getCompany } from '@/lib/api'
import { Eye, Plus, Pencil, Trash2, CheckCircle, Printer, Minus } from 'lucide-react'
import { toast } from '@/components/ui/Toast'

function errorMessage(err: unknown, fallback: string) {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message
    if (message) return message
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}
import { inDateRange, resolveFileUrl } from '@/lib/utils'
import { invoiceableQtyForOrder, unlinkedCreditsForOrder } from '@/lib/fg-invoice'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import type { SaleInvoice, SaleInvoiceLine, FGCredit, SalesCustomer, Company } from '@/types'

interface LineRow {
  _key: number
  description: string
  hsnSac: string
  unit: string
  quantity: number | null
  unitPrice: number | null
  discountPercent: number | null
  taxRate: number | null
}

interface FormData {
  invoiceNumber: string
  date: string
  poReference: string
  customerName: string
  workOrderBatchNumber: string
  partNumberName: string
  billingName: string
  billingLine1: string
  billingLine2: string
  billingCity: string
  billingState: string
  billingStateCode: string
  billingPincode: string
  billingGstin: string
  sameAsBilling: boolean
  shippingName: string
  shippingLine1: string
  shippingLine2: string
  shippingCity: string
  shippingState: string
  shippingStateCode: string
  shippingPincode: string
  shippingGstin: string
  cgst: number | null
  sgst: number | null
  igst: number | null
  cess: number | null
  otherCharges: number | null
  notes: string
  lines: LineRow[]
}

type Errors = Partial<Record<keyof FormData | 'lines', string>>

let lineKey = 0
const newLine = (taxRate = 18): LineRow => ({
  _key: ++lineKey,
  description: '',
  hsnSac: '',
  unit: 'pcs',
  quantity: null,
  unitPrice: null,
  discountPercent: 0,
  taxRate,
})

const emptyForm: FormData = {
  invoiceNumber: '',
  date: '',
  poReference: '',
  customerName: '',
  workOrderBatchNumber: '',
  partNumberName: '',
  billingName: '',
  billingLine1: '',
  billingLine2: '',
  billingCity: '',
  billingState: '',
  billingStateCode: '',
  billingPincode: '',
  billingGstin: '',
  sameAsBilling: true,
  shippingName: '',
  shippingLine1: '',
  shippingLine2: '',
  shippingCity: '',
  shippingState: '',
  shippingStateCode: '',
  shippingPincode: '',
  shippingGstin: '',
  cgst: 9,
  sgst: 9,
  igst: 0,
  cess: null,
  otherCharges: null,
  notes: '',
  lines: [newLine()],
}

function rateTotal(f: FormData) {
  return Math.min(100, r2((Number(f.cgst) || 0) + (Number(f.sgst) || 0) + (Number(f.igst) || 0)))
}

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function escapeHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function r2(n: number) {
  return Math.round(n * 100) / 100
}

function money(n: number | null | undefined) {
  if (n == null || Number.isNaN(Number(n))) return '0.00'
  return Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function lineDerived(l: LineRow) {
  const qty = Number(l.quantity) || 0
  const price = Number(l.unitPrice) || 0
  const disc = Math.min(100, Math.max(0, Number(l.discountPercent) || 0))
  const rate = Math.min(100, Math.max(0, Number(l.taxRate) || 0))
  const gross = qty * price
  const taxable = r2(gross * (1 - disc / 100))
  const tax = r2((taxable * rate) / 100)
  const lineTotal = r2(taxable + tax)
  const discountAmt = r2(gross - taxable)
  return { taxable, tax, lineTotal, discountAmt }
}

function formFromInvoice(item: SaleInvoice): FormData {
  const lines: LineRow[] = (item.lines || []).map((l) => ({
    _key: ++lineKey,
    description: l.description || '',
    hsnSac: l.hsnSac || '',
    unit: l.unit || 'pcs',
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    discountPercent: l.discountPercent ?? 0,
    taxRate: l.taxRate ?? 0,
  }))
  const sameAsBilling =
    (item.shippingLine1 || '') === (item.billingLine1 || '') &&
    (item.shippingPincode || '') === (item.billingPincode || '')
  const totalTaxable = r2(
    (item.lines || []).reduce((s, l) => s + (Number(l.taxableAmount) || 0), 0)
  )
  const amtTotal = r2((Number(item.cgst) || 0) + (Number(item.sgst) || 0) + (Number(item.igst) || 0))
  const toRate = (amt: number | null | undefined) => {
    const a = Number(amt) || 0
    if (a <= 0 || totalTaxable <= 0) return 0
    return r2((a / totalTaxable) * 100)
  }
  let cgstRate: number
  let sgstRate: number
  let igstRate: number
  if (amtTotal > 0 && totalTaxable > 0) {
    cgstRate = toRate(item.cgst)
    sgstRate = toRate(item.sgst)
    igstRate = toRate(item.igst)
  } else {
    const lineRate = Math.min(100, Math.max(0, Number(lines[0]?.taxRate) || 0))
    if (item.taxMode === 'inter') {
      cgstRate = 0; sgstRate = 0; igstRate = lineRate
    } else {
      cgstRate = r2(lineRate / 2); sgstRate = r2(lineRate - r2(lineRate / 2)); igstRate = 0
    }
  }
  const totalRate = Math.min(100, r2(cgstRate + sgstRate + igstRate))
  lines.forEach((l) => { l.taxRate = totalRate })
  return {
    invoiceNumber: item.invoiceNumber,
    date: item.date || '',
    poReference: item.poReference || '',
    customerName: item.customerName,
    workOrderBatchNumber: item.workOrderBatchNumber || '',
    partNumberName: item.partNumberName || '',
    billingName: item.billingName || '',
    billingLine1: item.billingLine1 || '',
    billingLine2: item.billingLine2 || '',
    billingCity: item.billingCity || '',
    billingState: item.billingState || '',
    billingStateCode: item.billingStateCode || '',
    billingPincode: item.billingPincode || '',
    billingGstin: item.billingGstin || '',
    sameAsBilling,
    shippingName: item.shippingName || '',
    shippingLine1: item.shippingLine1 || '',
    shippingLine2: item.shippingLine2 || '',
    shippingCity: item.shippingCity || '',
    shippingState: item.shippingState || '',
    shippingStateCode: item.shippingStateCode || '',
    shippingPincode: item.shippingPincode || '',
    shippingGstin: item.shippingGstin || '',
    cgst: cgstRate,
    sgst: sgstRate,
    igst: igstRate,
    cess: item.cess != null ? Number(item.cess) : null,
    otherCharges: item.otherCharges != null ? Number(item.otherCharges) : null,
    notes: item.notes || '',
    lines: lines.length ? lines : [newLine(totalRate)],
  }
}

function payloadFromForm(form: FormData) {
  const computed = form.lines
    .filter((l) => l.description.trim())
    .map((l, i) => {
      const d = lineDerived(l)
      return {
        sequenceNo: i + 1,
        description: l.description.trim(),
        hsnSac: l.hsnSac || null,
        unit: l.unit || null,
        quantity: Number(l.quantity) || 0,
        unitPrice: Number(l.unitPrice) || 0,
        discountPercent: Number(l.discountPercent) || 0,
        taxRate: Number(l.taxRate) || 0,
        taxableAmount: d.taxable,
        taxAmount: d.tax,
        lineTotal: d.lineTotal,
      }
    })
  const totalTaxable = r2(computed.reduce((s, l) => s + l.taxableAmount, 0))
  const totalDiscount = r2(
    computed.reduce((s, l) => s + (l.quantity * l.unitPrice - l.taxableAmount), 0)
  )
  const totalQuantity = Math.round(computed.reduce((s, l) => s + l.quantity, 0))
  const cgstRate = Math.min(100, Math.max(0, Number(form.cgst) || 0))
  const sgstRate = Math.min(100, Math.max(0, Number(form.sgst) || 0))
  const igstRate = Math.min(100, Math.max(0, Number(form.igst) || 0))
  const cgst = r2((totalTaxable * cgstRate) / 100)
  const sgst = r2((totalTaxable * sgstRate) / 100)
  const igst = r2((totalTaxable * igstRate) / 100)
  const cess = r2(Number(form.cess) || 0)
  const otherCharges = r2(Number(form.otherCharges) || 0)
  const totalAmount = r2(totalTaxable + cgst + sgst + igst + cess + otherCharges)
  const taxMode: 'intra' | 'inter' | null = igstRate > 0 ? 'inter' : cgstRate > 0 || sgstRate > 0 ? 'intra' : null
  const ship = form.sameAsBilling
    ? {
        shippingName: form.billingName,
        shippingLine1: form.billingLine1,
        shippingLine2: form.billingLine2,
        shippingCity: form.billingCity,
        shippingState: form.billingState,
        shippingStateCode: form.billingStateCode,
        shippingPincode: form.billingPincode,
        shippingGstin: form.billingGstin,
      }
    : {
        shippingName: form.shippingName,
        shippingLine1: form.shippingLine1,
        shippingLine2: form.shippingLine2,
        shippingCity: form.shippingCity,
        shippingState: form.shippingState,
        shippingStateCode: form.shippingStateCode,
        shippingPincode: form.shippingPincode,
        shippingGstin: form.shippingGstin,
      }
  return {
    invoiceNumber: form.invoiceNumber.trim(),
    date: form.date || null,
    poReference: form.poReference || null,
    customerName: form.customerName.trim(),
    workOrderBatchNumber: form.workOrderBatchNumber || null,
    partNumberName: form.partNumberName || null,
    quantity: totalQuantity || null,
    amount: totalAmount,
    billingName: form.billingName || null,
    billingLine1: form.billingLine1 || null,
    billingLine2: form.billingLine2 || null,
    billingCity: form.billingCity || null,
    billingState: form.billingState || null,
    billingStateCode: form.billingStateCode || null,
    billingPincode: form.billingPincode || null,
    billingGstin: form.billingGstin || null,
    ...ship,
    taxMode,
    totalTaxable,
    totalDiscount,
    cgst,
    sgst,
    igst,
    cess,
    otherCharges,
    totalAmount,
    notes: form.notes || null,
    lines: computed,
  }
}

function fillFromCustomer(form: FormData, c: SalesCustomer | undefined): FormData {
  if (!c) return form
  const billing = {
    billingName: c.customerName || form.customerName,
    billingLine1: c.addressLine1 || '',
    billingLine2: [c.addressLine2, c.addressLine3].filter(Boolean).join(', '),
    billingCity: c.addressLine3 || '',
    billingState: c.state || c.addressLine4 || '',
    billingStateCode: form.billingStateCode,
    billingPincode: c.pincode || '',
    billingGstin: c.gstinNo || '',
  }
  const useSame = c.sameBillingShipping !== false
  const shipping = useSame
    ? {
        shippingName: billing.billingName,
        shippingLine1: billing.billingLine1,
        shippingLine2: billing.billingLine2,
        shippingCity: billing.billingCity,
        shippingState: billing.billingState,
        shippingStateCode: billing.billingStateCode,
        shippingPincode: billing.billingPincode,
        shippingGstin: billing.billingGstin,
      }
    : {
        shippingName: c.customerName || form.customerName,
        shippingLine1: c.shippingAddressLine1 || '',
        shippingLine2: [c.shippingAddressLine2, c.shippingAddressLine3].filter(Boolean).join(', '),
        shippingCity: c.shippingAddressLine3 || '',
        shippingState: c.shippingState || c.shippingAddressLine4 || '',
        shippingStateCode: form.shippingStateCode,
        shippingPincode: c.shippingPincode || '',
        shippingGstin: c.shippingGstinNo || '',
      }
  return { ...form, ...billing, sameAsBilling: useSame, ...shipping }
}

function addressHtml(title: string, o: Record<string, string>) {
  const lines = [o.name, o.l1, o.l2, [o.city, o.pin].filter(Boolean).join(' - ')].filter(Boolean)
  const state = [o.state, o.code ? `Code: ${o.code}` : ''].filter(Boolean).join(' / ')
  return `
    <div class="addr-box">
      <div class="addr-title">${escapeHtml(title)}</div>
      ${lines.map((l) => `<div>${escapeHtml(l)}</div>`).join('')}
      ${o.gstin ? `<div class="gstin"><b>GSTIN:</b> ${escapeHtml(o.gstin)}</div>` : ''}
      ${state ? `<div><b>State / Code:</b> ${escapeHtml(state)}</div>` : ''}
    </div>`
}

export default function SaleInvoicePage() {
  const can = useAuthStore((s) => s.can)
  const { saleInvoices, addSaleInvoice, updateSaleInvoice, deleteSaleInvoice, customers, customerOrders, fetchCustomers, fetchCustomerOrders, fetchSaleInvoices } = useSalesStore()
  useEffect(() => { fetchCustomers(); fetchSaleInvoices() }, [])
  const [search, setSearch] = useState('')
  const { getName } = useFeatureNames()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm, lines: [newLine()] })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [fgCredits, setFgCredits] = useState<FGCredit[]>([])
  const [pendingFgId, setPendingFgId] = useState<string | null>(null)
  const [pickedFgIds, setPickedFgIds] = useState<string[]>([])
  const [company, setCompany] = useState<Company | null>(null)

  useEffect(() => {
    fetchCustomerOrders({ limit: '500' })
    getFGCredits({ limit: '500' }).then((r) => setFgCredits(r.data || [])).catch(() => {})
    getCompany().then(setCompany).catch(() => {})
  }, [])

  const deepLinkedFgRef = useRef(false)
  useEffect(() => {
    if (deepLinkedFgRef.current) return
    const fgId = new URLSearchParams(window.location.search).get('fgCredit')
    if (!fgId) return
    ;(async () => {
      try {
        const [r] = await Promise.all([getFGCredits({ limit: '500' }), fetchCustomers()])
        const list = r.data || []
        setFgCredits(list)
        const credit = list.find((c) => c.id === fgId)
        if (credit && !credit.invoiceId) {
          deepLinkedFgRef.current = true
          handleCreateFromFG(credit)
        }
      } catch {}
    })()
  }, [])

  const customerOpts = customers.filter((c) => c.isCustomerActive !== false).map((c) => ({ value: c.customerName, label: c.customerName }))
  const coOpts = customerOrders
    .filter((o) => (o.orderNumber || '').trim())
    .map((o) => ({ value: o.orderNumber, label: o.customerName ? `${o.orderNumber} — ${o.customerName}` : o.orderNumber }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return saleInvoices.filter(
      (r) =>
        inDateRange(r.date, dateFrom, dateTo) &&
        (!q ||
          r.invoiceNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          (r.poReference || '').toLowerCase().includes(q) ||
          (r.partNumberName || '').toLowerCase().includes(q))
    )
  }, [saleInvoices, search, dateFrom, dateTo])

  const totals = useMemo(() => {
    const computed = form.lines.filter((l) => l.description.trim()).map(lineDerived)
    const totalTaxable = r2(computed.reduce((s, d) => s + d.taxable, 0))
    const totalDiscount = r2(computed.reduce((s, d) => s + d.discountAmt, 0))
    const lineTax = r2(computed.reduce((s, d) => s + d.tax, 0))
    const cgstRate = Math.min(100, Math.max(0, Number(form.cgst) || 0))
    const sgstRate = Math.min(100, Math.max(0, Number(form.sgst) || 0))
    const igstRate = Math.min(100, Math.max(0, Number(form.igst) || 0))
    const cgst = r2((totalTaxable * cgstRate) / 100)
    const sgst = r2((totalTaxable * sgstRate) / 100)
    const igst = r2((totalTaxable * igstRate) / 100)
    const cess = r2(Number(form.cess) || 0)
    const otherCharges = r2(Number(form.otherCharges) || 0)
    const totalAmount = r2(totalTaxable + cgst + sgst + igst + cess + otherCharges)
    const taxRate = Math.min(100, r2(cgstRate + sgstRate + igstRate))
    return { totalTaxable, totalDiscount, lineTax, cgst, sgst, igst, cess, otherCharges, totalAmount, taxRate }
  }, [form])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.invoiceNumber.trim()) e.invoiceNumber = 'Invoice Number is required'
    if (!form.customerName.trim()) e.customerName = 'Customer Name is required'
    if (!form.date) e.date = 'Invoice Date is required'
    const hasLine = form.lines.some((l) => l.description.trim())
    if (!hasLine) e.lines = 'At least one line item with description is required'
    const badQty = form.lines.some((l) => l.description.trim() && (l.quantity == null || l.quantity <= 0))
    if (badQty) e.lines = 'Quantity is required for each line item'
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm, date: todayStr(), lines: [newLine()] })
    setErrors({})
    setEditId(null)
    setPendingFgId(null)
    setPickedFgIds([])
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: SaleInvoice) {
    setForm(formFromInvoice(item))
    setErrors({})
    setEditId(item.id)
    setPendingFgId(null)
    setPickedFgIds([])
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: SaleInvoice) {
    setForm(formFromInvoice(item))
    setErrors({})
    setEditId(item.id)
    setPendingFgId(null)
    setPickedFgIds([])
    setMode('view')
    setShowForm(true)
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const payload = payloadFromForm(form)
      let savedId: string
      if (editId) {
        await updateSaleInvoice(editId, payload)
        savedId = editId
        toast.success('Invoice updated')
      } else {
        const saved = await addSaleInvoice(payload)
        savedId = saved.id
        toast.success('Invoice created')
      }
      const toLink = [...new Set([pendingFgId, ...pickedFgIds].filter(Boolean))] as string[]
      if (savedId && toLink.length > 0) {
        await Promise.all(toLink.map((id) => updateFGCredit(id, { invoiceId: savedId, status: 'Invoiced' })))
        const r = await getFGCredits({ limit: '500' })
        setFgCredits(r.data || [])
        toast.success(toLink.length === 1 ? 'FG Credit linked to invoice' : `${toLink.length} FG Credits linked to invoice`)
      }
      await fetchSaleInvoices()
      setShowForm(false)
      setPendingFgId(null)
      setPickedFgIds([])
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save invoice'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteSaleInvoice(deleteId)
      setDeleteId(null)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete'))
    }
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => {
      let next = { ...prev, [k]: v }
      if (k === 'cgst' || k === 'sgst' || k === 'igst') {
        const rate = rateTotal(next)
        next.lines = next.lines.map((l) => ({ ...l, taxRate: rate }))
      }
      if (k === 'customerName') {
        const c = customers.find((x) => x.customerName === v)
        next = fillFromCustomer(next, c)
      }
      if (k === 'partNumberName') {
        const q = typeof v === 'string' ? v.trim().toLowerCase() : ''
        if (q && !next.customerName.trim()) {
          const matches = customerOrders.filter((o) => (o.partNumberName || '').trim().toLowerCase() === q)
          const custs = [...new Set(matches.map((m) => m.customerName).filter(Boolean))]
          if (custs.length === 1) {
            next.customerName = custs[0]
            next = fillFromCustomer(next, customers.find((x) => x.customerName === custs[0]))
            if (!next.poReference.trim() && matches[0]?.orderNumber) next.poReference = matches[0].orderNumber
          }
        }
      }
      if (k === 'billingLine1' || k === 'billingName' || k === 'billingCity' || k === 'billingState' || k === 'billingPincode' || k === 'billingGstin' || k === 'billingStateCode' || k === 'billingLine2') {
        if (next.sameAsBilling) {
          const bKey = String(k).replace('billing', 'shipping') as keyof FormData
          next = { ...next, [bKey]: v } as FormData
        }
      }
      if (k === 'sameAsBilling' && v === true) {
        next = {
          ...next,
          shippingName: next.billingName,
          shippingLine1: next.billingLine1,
          shippingLine2: next.billingLine2,
          shippingCity: next.billingCity,
          shippingState: next.billingState,
          shippingStateCode: next.billingStateCode,
          shippingPincode: next.billingPincode,
          shippingGstin: next.billingGstin,
        }
      }
      return next
    })
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  function pickCustomerOrder(orderNo: string) {
    const co = customerOrders.find((o) => o.orderNumber === orderNo)
    if (!co) {
      setVal('poReference', orderNo)
      setPickedFgIds([])
      return
    }
    const cust = (co.customerName || '').trim()
    const desc = (co.partNumberName || '').trim()
    // Invoice the quantity actually FG-credited (and not yet invoiced) for this
    // order — NEVER the ordered quantity. null = nothing credited yet → don't prefill.
    const credits = unlinkedCreditsForOrder(fgCredits, co.orderNumber)
    const qty = invoiceableQtyForOrder(fgCredits, co.orderNumber)
    const linePrice = co.lines?.[0]?.price
    const price = linePrice != null ? Number(linePrice) : co.price != null ? Number(co.price) : null
    setPickedFgIds(credits.map((c) => c.id))
    setForm((prev) => {
      let next: FormData = { ...prev, poReference: co.orderNumber }
      if (desc) next.partNumberName = desc
      if (cust) {
        next.customerName = cust
        next = fillFromCustomer(next, customers.find((x) => x.customerName === cust))
      }
      const patch = {
        ...(desc ? { description: desc } : {}),
        ...(qty != null ? { quantity: qty } : {}),
        ...(price != null ? { unitPrice: price } : {}),
      }
      next.lines = prev.lines.length
        ? prev.lines.map((l, i) => (i === 0 ? { ...l, ...patch } : l))
        : [{ ...newLine(rateTotal(prev)), ...patch }]
      return next
    })
    setErrors((prev) => {
      const n = { ...prev }
      delete n.customerName
      delete n.lines
      return n
    })
  }

  function setLine(key: number, patch: Partial<LineRow>) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l._key === key ? { ...l, ...patch } : l)),
    }))
    if (errors.lines) setErrors((prev) => { const n = { ...prev }; delete n.lines; return n })
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, newLine(rateTotal(prev))] }))
  }

  function removeLine(key: number) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.length > 1 ? prev.lines.filter((l) => l._key !== key) : [newLine(rateTotal(prev))],
    }))
  }

  function handlePrint(item: SaleInvoice) {
    const full = saleInvoices.find((s) => s.id === item.id) || item
    const inv = full.lines?.length ? full : item
    const lines = (inv.lines || []) as SaleInvoiceLine[]
    const c = company
    const logoTag = c?.logoUrl ? `<img src="${escapeHtml(resolveFileUrl(c.logoUrl))}" alt="Logo" style="height:48px;object-fit:contain;margin-right:12px" />` : ''
    const fmt = (d?: string | null) => {
      if (!d) return '—'
      const dt = new Date(d)
      if (Number.isNaN(dt.getTime())) return '—'
      return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    }

    const rowLines = lines.length
      ? lines
          .map(
            (l, i) => `
        <tr>
          <td class="center">${i + 1}</td>
          <td>${escapeHtml(l.description)}</td>
          <td class="center">${escapeHtml(l.hsnSac || '—')}</td>
          <td class="center">${escapeHtml(l.unit || 'pcs')}</td>
          <td class="right">${money(l.quantity)}</td>
          <td class="right">${money(l.unitPrice)}</td>
          <td class="right">${l.discountPercent ? `${l.discountPercent}%` : '—'}</td>
          <td class="right">${money(l.taxableAmount)}</td>
          <td class="right">${l.taxRate ? `${l.taxRate}%` : '—'}</td>
          <td class="right">${money(l.lineTotal)}</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="10" class="center muted">No line items</td></tr>`

    const hasCgst = Number(inv.cgst || 0) > 0
    const hasSgst = Number(inv.sgst || 0) > 0
    const hasIgst = Number(inv.igst || 0) > 0

    const taxCols = [
      hasCgst ? `<td class="right"><b>${money(inv.cgst)}</b></td>` : `<td class="right muted">—</td>`,
      hasSgst ? `<td class="right"><b>${money(inv.sgst)}</b></td>` : `<td class="right muted">—</td>`,
      hasIgst ? `<td class="right"><b>${money(inv.igst)}</b></td>` : `<td class="right muted">—</td>`,
      Number(inv.cess || 0) > 0 ? `<td class="right"><b>${money(inv.cess)}</b></td>` : `<td class="right muted">—</td>`,
      Number(inv.totalDiscount || 0) > 0 ? `<td class="right"><b>${money(inv.totalDiscount)}</b></td>` : `<td class="right muted">—</td>`,
      Number(inv.otherCharges || 0) > 0 ? `<td class="right"><b>${money(inv.otherCharges)}</b></td>` : `<td class="right muted">—</td>`,
    ].join('')

    const printHtml = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>Tax Invoice — ${escapeHtml(inv.invoiceNumber)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body { background: #ffffff !important; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #333333; padding: 24px; }
  @page { size: A4 portrait; margin: 12mm; }
  .title-bar { background: #1B2A4A; color: #ffffff; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
  .title-bar h1 { font-size: 15px; font-weight: 700; letter-spacing: 0.4px; text-transform: uppercase; }
  .title-bar .meta { font-size: 10px; text-align: right; line-height: 1.5; opacity: 0.95; }
  .gold-rule { height: 2px; background: #D4AF37; margin-bottom: 12px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
  .company { font-size: 18px; font-weight: 700; color: #1B2A4A; }
  .company-sub { font-size: 10px; color: #666666; margin-top: 2px; }
  .report-title { text-align: right; }
  .report-title p { font-size: 10px; color: #666666; margin-top: 4px; }
  .meta-panel { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 16px; margin: 12px 0; padding: 10px 12px; background: #F5F5F5; border: 1px solid #e5e5e5; }
  .meta-panel .cell { display: flex; flex-direction: column; gap: 2px; }
  .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: 0.4px; color: #666666; font-weight: 600; }
  .val { font-size: 11px; color: #222222; font-weight: 600; word-break: break-word; }
  .addr-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
  .addr-box { border: 1px solid #e5e5e5; padding: 10px 12px; font-size: 10.5px; line-height: 1.5; background: #fff; }
  .addr-title { font-size: 10px; font-weight: 700; color: #ffffff; background: #1B2A4A; text-transform: uppercase; letter-spacing: 0.3px; margin: -10px -12px 8px; padding: 5px 10px; }
  .gstin { margin-top: 4px; color: #222; }
  table.items { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th { background: #F5F5F5; color: #666666; padding: 6px 8px; text-align: left; font-weight: 700; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.3px; border-bottom: 1px solid #ddd; }
  td { padding: 6px 8px; font-size: 10.5px; border-bottom: 1px solid #e5e5e5; color: #333333; }
  tr:nth-child(even) td { background: #fafafa; }
  .right { text-align: right; }
  .center { text-align: center; }
  .muted { color: #999999; }
  .summary { margin-top: 14px; display: flex; justify-content: flex-end; }
  table.sum { width: 72%; border-collapse: collapse; }
  table.sum th { background: #F5F5F5; color: #666666; font-size: 9.5px; }
  table.sum td { padding: 7px 10px; font-size: 11px; border-bottom: 1px solid #e5e5e5; color: #333; }
  table.sum tr.total td { background: #1B2A4A; color: #ffffff; font-weight: 700; font-size: 12px; border: none; }
  .footer { margin-top: 22px; padding-top: 8px; border-top: 1.5px solid #D4AF37; display: flex; justify-content: space-between; font-size: 9px; color: #666666; }
  .sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; }
  .sign div { border-top: 1px solid #999; padding-top: 6px; font-size: 10px; color: #666666; text-align: center; }
  .no-print { text-align: right; margin-bottom: 12px; }
  @media print {
    body { padding: 0; background: #fff !important; }
    .no-print { display: none !important; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  }
</style>
</head><body>
  <div class="no-print">
    <button onclick="window.print()" style="background:#1B2A4A;color:#fff;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600">Print / Save PDF</button>
    <button onclick="window.close()" style="background:#F5F5F5;color:#1B2A4A;border:none;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;margin-left:8px">Close</button>
  </div>
  <div class="title-bar">
    <div style="display:flex;align-items:center;gap:12px">
      ${logoTag}
      <h1>Commercial Tax Invoice</h1>
    </div>
    <div class="meta">
      <div>Invoice No: <b>${escapeHtml(inv.invoiceNumber)}</b></div>
      <div>Invoice Date: <b>${fmt(inv.date)}</b></div>
      ${inv.poReference ? `<div>Customer Order: <b>${escapeHtml(inv.poReference)}</b></div>` : ''}
    </div>
  </div>
  <div class="gold-rule"></div>

  <div class="header">
    <div>
      <div class="company">${escapeHtml(c?.name) || 'YOUR COMPANY PVT LTD'}</div>
      <div class="company-sub">${escapeHtml(c?.address || '')}${c?.pincode ? ' - ' + escapeHtml(c.pincode) : ''}</div>
      <div class="company-sub">${escapeHtml(c?.state || '')}${c?.country ? ', ' + escapeHtml(c.country) : ''}</div>
      <div class="company-sub">GSTIN: ${escapeHtml(c?.gstNumber) || '-'} | Email: ${escapeHtml(c?.email) || '-'} | Phone: ${escapeHtml(c?.phone) || '-'}</div>
    </div>
  </div>

  <div class="addr-row">
    ${addressHtml('Bill To (Buyer)', {
      name: inv.billingName || inv.customerName,
      l1: inv.billingLine1 || '',
      l2: inv.billingLine2 || '',
      city: inv.billingCity || '',
      pin: inv.billingPincode || '',
      state: inv.billingState || '',
      code: inv.billingStateCode || '',
      gstin: inv.billingGstin || '',
    })}
    ${addressHtml('Ship To (Consignee)', {
      name: inv.shippingName || inv.billingName || inv.customerName,
      l1: inv.shippingLine1 || inv.billingLine1 || '',
      l2: inv.shippingLine2 || inv.billingLine2 || '',
      city: inv.shippingCity || inv.billingCity || '',
      pin: inv.shippingPincode || inv.billingPincode || '',
      state: inv.shippingState || inv.billingState || '',
      code: inv.shippingStateCode || inv.billingStateCode || '',
      gstin: inv.shippingGstin || inv.billingGstin || '',
    })}
  </div>

  ${inv.partNumberName || inv.quantity != null ? `
  <div class="meta-panel">
    ${inv.partNumberName ? `<div class="cell"><span class="lbl">Product</span><span class="val">${escapeHtml(inv.partNumberName)}</span></div>` : ''}
    ${inv.quantity != null ? `<div class="cell"><span class="lbl">Total Quantity</span><span class="val">${inv.quantity}</span></div>` : ''}
  </div>` : ''}

  <table class="items">
    <thead>
      <tr>
        <th style="width:36px">S.No</th>
        <th>Product/Service Description</th>
        <th>HSN/SAC</th>
        <th>Unit</th>
        <th class="right">Quantity</th>
        <th class="right">Unit Price</th>
        <th class="right">Discount</th>
        <th class="right">Taxable Amount</th>
        <th class="right">Tax Rate</th>
        <th class="right">Total</th>
      </tr>
    </thead>
    <tbody>${rowLines}</tbody>
  </table>

  <div class="summary">
    <table class="sum">
      <thead>
        <tr>
          <th>Taxable Amount</th>
          <th>CGST</th>
          <th>SGST</th>
          <th>IGST</th>
          <th>CESS</th>
          <th>Discount</th>
          <th>Other Charges</th>
          <th>Total Inv Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr class="total">
          <td>${money(inv.totalTaxable)}</td>
          ${taxCols}
          <td>${money(inv.totalAmount ?? inv.amount)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  ${inv.notes ? `<p style="margin-top:10px;font-size:10px;color:#666"><b>Notes:</b> ${escapeHtml(inv.notes)}</p>` : ''}

  <div class="sign">
    <div>Generated By</div>
    <div>Date: ${fmt(inv.date)}</div>
    <div>Authorized Signature</div>
  </div>

  <div class="footer">
    <span>Tax Invoice — ${escapeHtml(c?.name || 'ERP')}</span>
    <span>${escapeHtml(inv.invoiceNumber)}</span>
  </div>
${docNoFooterHtml('sales.sale_invoice')}</body></html>`

    const w = window.open('', '_blank')
    if (w) {
      w.document.write(printHtml)
      w.document.close()
    } else {
      toast.error('Popup blocked. Please allow popups to print invoice.')
    }
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const unlinkedCredits = useMemo(
    () => fgCredits.filter((fc) => !fc.invoiceId && fc.status === 'Verified' && fc.quantityCredited > 0),
    [fgCredits]
  )

  function handleCreateFromFG(credit: FGCredit) {
    const line = newLine(rateTotal(emptyForm))
    line.description = credit.partNumberName || credit.partNumber || ''
    line.quantity = credit.quantityCredited
    setForm({
      ...emptyForm,
      date: todayStr(),
      poReference: credit.orderNumber || '',
      workOrderBatchNumber: credit.workOrderBatchNumber || '',
      customerName: credit.customerName || '',
      partNumberName: credit.partNumberName || credit.partNumber || '',
      lines: [line],
    })
    const freshCustomers = useSalesStore.getState().customers
    const c = freshCustomers.find((x) => x.customerName === (credit.customerName || ''))
    setForm((prev) => fillFromCustomer({ ...prev, customerName: credit.customerName || '' }, c))
    setErrors({})
    setEditId(null)
    setPendingFgId(credit.id)
    setPickedFgIds([])
    setMode('create')
    setShowForm(true)
  }

  const readonly = mode === 'view'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Sales / Marketing</span><span>/</span><span className="text-text-primary font-medium">{getName('sale_invoice')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('sale_invoice')}</h1><p className="text-sm text-text-muted mt-0.5">Commercial tax invoices with GST totals</p></div>
            {can('SALES_SALE_INVOICE_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search invoices..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />

          {unlinkedCredits.length > 0 && (
            <div className="mb-4 rounded-lg border border-success/30 bg-success/5 p-3">
              <p className="text-[11px] font-semibold text-success mb-2">Unlinked FG Credits — Ready for Invoicing</p>
              <div className="space-y-1.5">
                {unlinkedCredits.map((fc) => (
                  <div key={fc.id} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-text-primary">{fc.fgCreditNo} — {fc.partNumberName || fc.partNumber} — {fc.quantityCredited} units — {fc.customerName || 'No customer'}</span>
                    {can('SALES_SALE_INVOICE_CREATE') && (
                      <Button size="sm" onClick={() => handleCreateFromFG(fc)}><CheckCircle className="w-3 h-3 mr-1" />Create Invoice</Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching invoices found' : 'No records yet. Click "Create New" to add an invoice.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Invoice Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Customer Order</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Taxable</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">GST</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Total</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((item) => {
                    const gst = r2(Number(item.cgst || 0) + Number(item.sgst || 0) + Number(item.igst || 0))
                    const total = item.totalAmount ?? item.amount
                    return (
                    <tr key={item.id} className="hover:bg-sidebar-hover transition-colors">
                      <td className="px-3 py-2 text-text-primary font-medium">{item.invoiceNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{item.date || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{item.customerName}</td>
                      <td className="px-3 py-2 text-text-muted">{item.poReference || '-'}</td>
                      <td className="px-3 py-2 text-text-muted text-right">{money(item.totalTaxable ?? 0)}</td>
                      <td className="px-3 py-2 text-text-muted text-right">{gst > 0 ? money(gst) : '—'}</td>
                      <td className="px-3 py-2 text-text-primary font-medium text-right">{total != null ? money(total) : '—'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openView(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="View"><Eye className="w-3.5 h-3.5" /></button>
                          {can('SALES_SALE_INVOICE_EDIT') && (
                            <button onClick={() => openEdit(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                          )}
                          <button onClick={() => handlePrint(item)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Print"><Printer className="w-3.5 h-3.5" /></button>
                          {can('SALES_SALE_INVOICE_DELETE') && (
                            <button onClick={() => setDeleteId(item.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={mode === 'view' ? 'View Sale Invoice' : editId ? 'Edit Sale Invoice' : 'Create Sale Invoice'}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'view' && editId && (
              <Button variant="secondary" onClick={() => {
                const item = saleInvoices.find((s) => s.id === editId)
                if (item) handlePrint(item)
              }}><Printer className="w-4 h-4 mr-1" />Print</Button>
            )}
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="siInvoiceNo" label="Invoice Number *" placeholder="e.g. INV-2024-001" value={form.invoiceNumber} onChange={(e) => setVal('invoiceNumber', e.target.value)} error={errors.invoiceNumber} disabled={readonly} />
            <Input id="siDate" label="Invoice Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} disabled={readonly} />
            <Select id="siPo" label="Customer Order" options={coOpts} placeholder="Select customer order..." value={form.poReference} onChange={(e) => pickCustomerOrder(e.target.value)} disabled={readonly} />
            <div>
              <SearchableSelect
                id="siCustomer"
                label="Customer Name *"
                placeholder={customers.length > 0 ? 'Search customers...' : 'No customers yet'}
                options={customerOpts}
                value={form.customerName}
                onChange={(v) => setVal('customerName', v)}
                error={errors.customerName}
                maxResults={20}
              />
            </div>
            <Input id="siPart" label="Product Number / Name" placeholder="e.g. PRD-001 / Turbine Blade" value={form.partNumberName} onChange={(e) => setVal('partNumberName', e.target.value)} disabled={readonly} />
          </div>

          <div>
            <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide mb-2">Bill To (Buyer)</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border p-3">
              <Input id="bName" label="Name" value={form.billingName} onChange={(e) => setVal('billingName', e.target.value)} disabled={readonly} />
              <Input id="bGstin" label="GSTIN" placeholder="29ABCDE1234F1Z5" value={form.billingGstin} onChange={(e) => setVal('billingGstin', e.target.value)} disabled={readonly} />
              <Input id="bL1" label="Address Line 1" value={form.billingLine1} onChange={(e) => setVal('billingLine1', e.target.value)} disabled={readonly} />
              <Input id="bL2" label="Address Line 2" value={form.billingLine2} onChange={(e) => setVal('billingLine2', e.target.value)} disabled={readonly} />
              <Input id="bCity" label="City" value={form.billingCity} onChange={(e) => setVal('billingCity', e.target.value)} disabled={readonly} />
              <Input id="bPin" label="Pincode" value={form.billingPincode} onChange={(e) => setVal('billingPincode', e.target.value)} disabled={readonly} />
              <Input id="bState" label="State" value={form.billingState} onChange={(e) => setVal('billingState', e.target.value)} disabled={readonly} />
              <Input id="bCode" label="State Code" placeholder="e.g. 29" value={form.billingStateCode} onChange={(e) => setVal('billingStateCode', e.target.value)} disabled={readonly} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide">Ship To (Consignee)</p>
              <label className="flex items-center gap-1.5 text-[11px] text-text-muted">
                <input type="checkbox" checked={form.sameAsBilling} onChange={(e) => setVal('sameAsBilling', e.target.checked)} disabled={readonly} className="accent-primary" />
                Same as billing
              </label>
            </div>
            {!form.sameAsBilling && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border p-3">
                <Input id="sName" label="Name" value={form.shippingName} onChange={(e) => setVal('shippingName', e.target.value)} disabled={readonly} />
                <Input id="sGstin" label="GSTIN" value={form.shippingGstin} onChange={(e) => setVal('shippingGstin', e.target.value)} disabled={readonly} />
                <Input id="sL1" label="Address Line 1" value={form.shippingLine1} onChange={(e) => setVal('shippingLine1', e.target.value)} disabled={readonly} />
                <Input id="sL2" label="Address Line 2" value={form.shippingLine2} onChange={(e) => setVal('shippingLine2', e.target.value)} disabled={readonly} />
                <Input id="sCity" label="City" value={form.shippingCity} onChange={(e) => setVal('shippingCity', e.target.value)} disabled={readonly} />
                <Input id="sPin" label="Pincode" value={form.shippingPincode} onChange={(e) => setVal('shippingPincode', e.target.value)} disabled={readonly} />
                <Input id="sState" label="State" value={form.shippingState} onChange={(e) => setVal('shippingState', e.target.value)} disabled={readonly} />
                <Input id="sCode" label="State Code" value={form.shippingStateCode} onChange={(e) => setVal('shippingStateCode', e.target.value)} disabled={readonly} />
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide">Line Items</p>
              {!readonly && (
                <button type="button" onClick={addLine} className="text-[11px] font-medium text-primary hover:underline inline-flex items-center gap-1">
                  <Minus className="w-3 h-3 rotate-45" /> Add Line
                </button>
              )}
            </div>
            {errors.lines && <p className="text-[11px] text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.map((line, idx) => {
                const d = lineDerived(line)
                return (
                  <div key={line._key} className="rounded-lg border border-border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-text-muted uppercase">Line {idx + 1}</span>
                      {!readonly && (
                        <button type="button" onClick={() => removeLine(line._key)} className="text-[11px] text-error hover:underline">Remove</button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <div className="col-span-2">
                        <Input id={`ld${line._key}`} label="Description" placeholder="Product / service description" value={line.description} onChange={(e) => setLine(line._key, { description: e.target.value })} disabled={readonly} />
                      </div>
                      <Input id={`lh${line._key}`} label="HSN/SAC *" placeholder="e.g. 84713010" value={line.hsnSac} onChange={(e) => setLine(line._key, { hsnSac: e.target.value })} disabled={readonly} />
                      <UnitSelect id={`lu${line._key}`} label="Unit" value={line.unit} onChange={(value) => setLine(line._key, { unit: value })} disabled={readonly} />
                      <Input id={`lq${line._key}`} label="Quantity" type="number" value={line.quantity ?? ''} onChange={(e) => setLine(line._key, { quantity: e.target.value ? Number(e.target.value) : null })} disabled={readonly} />
                      <Input id={`lp${line._key}`} label="Unit Price" type="number" step="0.01" value={line.unitPrice ?? ''} onChange={(e) => setLine(line._key, { unitPrice: e.target.value ? Number(e.target.value) : null })} disabled={readonly} />
                      <Input id={`ldisc${line._key}`} label="Discount %" type="number" step="0.01" value={line.discountPercent ?? ''} onChange={(e) => setLine(line._key, { discountPercent: e.target.value ? Number(e.target.value) : 0 })} disabled={readonly} />
                      <Input id={`ltr${line._key}`} label="Tax Rate % (auto)" type="number" step="0.01" value={line.taxRate ?? ''} readOnly disabled />
                      <div className="col-span-2 grid grid-cols-3 gap-2 text-[10px] bg-surface-muted rounded-md px-2 py-1.5">
                        <div><span className="text-text-muted block">Taxable</span><span className="text-text-primary font-semibold">₹{money(d.taxable)}</span></div>
                        <div><span className="text-text-muted block">Tax</span><span className="text-text-primary font-semibold">₹{money(d.tax)}</span></div>
                        <div><span className="text-text-muted block">Line Total</span><span className="text-text-primary font-semibold">₹{money(d.lineTotal)}</span></div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide">GST Rates (%)</p>
              <span className="text-[11px] text-text-muted">Tax rate = CGST + SGST + IGST (auto)</span>
            </div>
            <div className="grid grid-cols-3 gap-x-3 gap-y-3 rounded-lg border border-border p-3">
              <Input id="tCgst" label="CGST (%)" type="number" step="0.01" value={form.cgst ?? ''} onChange={(e) => setVal('cgst', e.target.value ? Number(e.target.value) : 0)} disabled={readonly} />
              <Input id="tSgst" label="SGST (%)" type="number" step="0.01" value={form.sgst ?? ''} onChange={(e) => setVal('sgst', e.target.value ? Number(e.target.value) : 0)} disabled={readonly} />
              <Input id="tIgst" label="IGST (%)" type="number" step="0.01" value={form.igst ?? ''} onChange={(e) => setVal('igst', e.target.value ? Number(e.target.value) : 0)} disabled={readonly} />
              <Input id="tCess" label="CESS (₹)" type="number" step="0.01" value={form.cess ?? ''} onChange={(e) => setVal('cess', e.target.value ? Number(e.target.value) : null)} disabled={readonly} />
              <Input id="tOther" label="Other Charges (₹)" type="number" step="0.01" value={form.otherCharges ?? ''} onChange={(e) => setVal('otherCharges', e.target.value ? Number(e.target.value) : null)} disabled={readonly} />
              <div className="text-[11px] flex flex-col justify-end pb-1">
                <span className="text-text-muted">Tax Rate (auto)</span>
                <span className="text-text-primary font-semibold text-lg leading-tight">{totals.taxRate}%</span>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] bg-surface-muted rounded-md px-2 py-1.5">
              <div><span className="text-text-muted block">CGST ₹ (auto)</span><span className="text-text-primary font-semibold">₹{money(totals.cgst)}</span></div>
              <div><span className="text-text-muted block">SGST ₹ (auto)</span><span className="text-text-primary font-semibold">₹{money(totals.sgst)}</span></div>
              <div><span className="text-text-muted block">IGST ₹ (auto)</span><span className="text-text-primary font-semibold">₹{money(totals.igst)}</span></div>
            </div>
            <div className="mt-3 rounded-lg bg-surface-muted p-3 grid grid-cols-2 gap-y-1.5 text-[11px]">
              <span className="text-text-muted">Total Taxable</span>
              <span className="text-text-primary font-semibold text-right">₹{money(totals.totalTaxable)}</span>
              <span className="text-text-muted">Total Discount</span>
              <span className="text-text-primary font-semibold text-right">₹{money(totals.totalDiscount)}</span>
              <span className="text-text-muted">CGST + SGST + IGST</span>
              <span className="text-text-primary font-semibold text-right">₹{money(r2(totals.cgst + totals.sgst + totals.igst))}</span>
              <span className="text-text-muted">CESS + Other</span>
              <span className="text-text-primary font-semibold text-right">₹{money(r2(totals.cess + totals.otherCharges))}</span>
              <span className="text-text-primary font-bold border-t border-border pt-1.5">Grand Total</span>
              <span className="text-primary font-bold text-right border-t border-border pt-1.5">₹{money(totals.totalAmount)}</span>
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-text-primary uppercase tracking-wide mb-2">Notes</p>
            <textarea
              id="siNotes"
              className="w-full rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
              rows={2}
              value={form.notes}
              onChange={(e) => setVal('notes', e.target.value)}
              disabled={readonly}
              placeholder="Optional notes printed on invoice"
            />
          </div>

          {(pendingFgId || pickedFgIds.length > 0) && (
            <p className="text-[11px] text-success bg-success/10 rounded-md px-2 py-1.5">This invoice will be linked to the selected FG Credit{pickedFgIds.length > 1 ? 's' : ''} on save.</p>
          )}
        </div>
      </SlidePanel>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Sale Invoice" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this invoice? This action cannot be undone.</p>
      </Modal>
    </div>
  )
}
