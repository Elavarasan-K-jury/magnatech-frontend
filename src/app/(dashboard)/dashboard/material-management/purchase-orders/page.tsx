'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useCallback, useEffect, Fragment, useRef } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown, Printer, Check, CreditCard } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { UnitSelect } from '@/components/ui/UnitSelect'
import * as api from '@/lib/api'
import { getCompany } from '@/lib/api'
import type { BOM, LastPurchase, MaterialPurchaseOrder, POTerm } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { toast } from '@/components/ui/Toast'

interface LineForm {
  key: string; partNumber: string; description: string; revision: string; quantity: number | null; unit: string; requiredDate: string; note: string
  unitPrice: number | null; discount: number | null; taxableAmount: number | null
  make: string; manufacturer: string
}

interface FormData {
  poNumber: string; date: string; supplierId: string; supplierName: string
  supplierReference: string; supplierReferenceDate: string; currency: string
  selectedTermIds: string[]; lines: LineForm[]
  cgst: number | null; sgst: number | null; igst: number | null; totalPayableAmount: number | null
  hasAdvancePayment: boolean
  sameBillingShipping: boolean
  shippingAddressLine1: string; shippingAddressLine2: string; shippingAddressLine3: string; shippingAddressLine4: string
  shippingState: string; shippingStateCode: string; shippingGstin: string
  deliveryNote: string; transportMode: string
}
type Errors = Record<string, string>

const emptyLine = (): LineForm => ({
  key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  partNumber: '', description: '', revision: '', quantity: null, unit: '', requiredDate: '', note: '',
  unitPrice: null, discount: null, taxableAmount: null,
  make: '', manufacturer: '',
})

const today = () => new Date().toISOString().slice(0, 10)

const emptyForm: FormData = {
  poNumber: '', date: '', supplierId: '', supplierName: '',
  supplierReference: '', supplierReferenceDate: '', currency: '',
  selectedTermIds: [], lines: [emptyLine()],
  cgst: null, sgst: null, igst: null, totalPayableAmount: null,
  hasAdvancePayment: false,
  sameBillingShipping: true,
  shippingAddressLine1: '', shippingAddressLine2: '', shippingAddressLine3: '', shippingAddressLine4: '',
  shippingState: '', shippingStateCode: '', shippingGstin: '',
  deliveryNote: '', transportMode: '',
}

const currencies = [
  { value: 'INR', label: 'INR' },
  { value: 'USD', label: 'USD' },
  { value: 'EUR', label: 'EUR' },
  { value: 'GBP', label: 'GBP' },
]

export default function PurchaseOrderPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { suppliers, purchaseOrders, purchaseOrderLines, addPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, approvePurchaseOrder, recordPurchaseOrderPayment, fetchSuppliers, fetchPurchaseOrders } = useMaterialStore()
  const { parts, fetchParts } = useEngineeringStore()
  const [poTerms, setPoTerms] = useState<POTerm[]>([])
  const [companyData, setCompanyData] = useState<any>(null)
  const [bomRows, setBomRows] = useState<BOM[]>([])
  const [bomProduct, setBomProduct] = useState('')
  const [loadingBom, setLoadingBom] = useState(false)
  useEffect(() => {
    fetchSuppliers(); fetchPurchaseOrders(); fetchParts()
    api.withPickerFallback(api.getPOTerms(), api.getPOTermOptions as unknown as () => Promise<POTerm[]>).then((rows) => setPoTerms(rows)).catch(() => {})
    getCompany().then((c) => setCompanyData(c)).catch(() => {})
  }, [])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const del = useDeleteConfirmation({ service: 'materials', model: 'purchaseorder', recordName: 'Purchase Order', recordType: 'Purchase Order' })
  const [form, setForm] = useState<FormData>({ ...emptyForm, date: today(), lines: [emptyLine()] })
  const [errors, setErrors] = useState<Errors>({})
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [lastPurchases, setLastPurchases] = useState<Record<string, LastPurchase>>({})
  const [paymentPo, setPaymentPo] = useState<MaterialPurchaseOrder | null>(null)
  const [paymentType, setPaymentType] = useState<'advance' | 'full' | 'balance'>('full')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentDate, setPaymentDate] = useState(today())
  const [paymentReference, setPaymentReference] = useState('')
  const [paymentNotes, setPaymentNotes] = useState('')
  const [paymentSaving, setPaymentSaving] = useState(false)

  const linePartSignature = useMemo(
    () => [...new Set(form.lines.map((line) => line.partNumber.trim().toLowerCase()).filter(Boolean))].sort().join('|'),
    [form.lines]
  )

  useEffect(() => {
    if (!showForm || !linePartSignature) return
    let cancelled = false
    const timer = setTimeout(() => {
      api.getLastPurchases(linePartSignature.split('|'), editId)
        .then((rows) => {
          if (cancelled) return
          setLastPurchases((prev) => {
            const next = { ...prev }
            for (const row of rows) next[String(row.partNumber).toLowerCase()] = row
            return next
          })
        })
        .catch(() => {})
    }, 200)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [showForm, linePartSignature, editId])

  useEffect(() => {
    if (!showForm) return
    api.getBoms({ limit: '500' })
      .then((res) => setBomRows(res.data))
      .catch(() => {})
  }, [showForm])

  const supplierOpts = suppliers.filter((s) => s.isSupplierActive).map((s) => ({ value: s.id, label: `${s.supplierName} (${s.supplierId})` }))

  const partOpts = parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` }))

  const bomProductOpts = useMemo(() => {
    const products = new Set<string>()
    for (const row of bomRows) {
      if (row.productPartNo) products.add(row.productPartNo)
    }
    return [...products].map((partNo) => ({ value: partNo, label: partNo }))
  }, [bomRows])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    const applyDateFilter = dateFrom && dateTo
    return purchaseOrders.filter(
      (po) =>
        (!applyDateFilter || inDateRange(po.date, dateFrom, dateTo)) &&
        (!q ||
          po.poNumber.toLowerCase().includes(q) ||
          po.supplierName.toLowerCase().includes(q))
    )
  }, [purchaseOrders, search, dateFrom, dateTo])

  const groups = useMemo(() => {
    const map = new Map<string, MaterialPurchaseOrder[]>()
    for (const po of filtered) {
      map.set(po.poNumber, [...(map.get(po.poNumber) || []), po])
    }
    return [...map.entries()].map(([poNumber, items]) => ({
      poNumber,
      items: items.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()),
    }))
  }, [filtered])

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const n = new Set(prev)
      if (n.has(key)) n.delete(key); else n.add(key)
      return n
    })
  }

  function calcTaxable(qty: number, unitPrice: number, discountPct: number): number {
    const value = (qty * unitPrice) * (1 - discountPct / 100)
    return Math.round(value * 100) / 100
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!form.supplierId) e.supplierId = 'Supplier Name is required'
    if (!form.poNumber.trim()) e.poNumber = 'Purchase Order No is required'
    const lineErrors: string[] = []
    form.lines.forEach((line, i) => {
      if (!line.partNumber.trim()) lineErrors.push(`Line ${i + 1}: Part Number is required`)
      if (line.quantity == null) lineErrors.push(`Line ${i + 1}: Quantity is required`)
    })
    if (lineErrors.length > 0) e.lines = lineErrors.join('; ')
    return e
  }

  function openCreate() {
    setMode('create')
    const defaultTermIds = poTerms.filter((t) => t.isDefault).map((t) => t.id)
    const addrParts = (companyData?.address || '').split(',').map((s: string) => s.trim())
    setForm({
      ...emptyForm,
      date: today(),
      lines: [emptyLine()],
      selectedTermIds: defaultTermIds,
      shippingAddressLine1: addrParts[0] || '',
      shippingAddressLine2: addrParts[1] || '',
      shippingAddressLine3: addrParts[2] || '',
      shippingAddressLine4: addrParts.slice(3).join(', ') || '',
      shippingState: companyData?.state || '',
      shippingStateCode: '',
      shippingGstin: companyData?.gstNumber || '',
    })
    setErrors({})
    setEditId(null)
    setBomProduct('')
    setShowForm(true)
  }

  function openEdit(po: MaterialPurchaseOrder) {
    setMode('edit')
    const lines = purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id)
    setForm({
      poNumber: po.poNumber, date: po.date || today(),
      supplierId: po.supplierId, supplierName: po.supplierName,
      supplierReference: po.supplierReference || '',
      supplierReferenceDate: po.supplierReferenceDate || '',
      currency: po.currency || '',
      selectedTermIds: po.selectedTermIds || [],
      cgst: po.cgst != null ? Number(po.cgst) : null, sgst: po.sgst != null ? Number(po.sgst) : null, igst: po.igst != null ? Number(po.igst) : null, totalPayableAmount: po.totalPayableAmount != null ? Number(po.totalPayableAmount) : null,
      hasAdvancePayment: Boolean(po.hasAdvancePayment),
      sameBillingShipping: (po as any).sameBillingShipping ?? true,
      shippingAddressLine1: (po as any).shippingAddressLine1 || '',
      shippingAddressLine2: (po as any).shippingAddressLine2 || '',
      shippingAddressLine3: (po as any).shippingAddressLine3 || '',
      shippingAddressLine4: (po as any).shippingAddressLine4 || '',
      shippingState: (po as any).shippingState || '',
      shippingStateCode: (po as any).shippingStateCode || '',
      shippingGstin: (po as any).shippingGstin || '',
      deliveryNote: (po as any).deliveryNote || '',
      transportMode: (po as any).transportMode || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, partNumber: l.partNumber, description: l.description || '',
            revision: l.revision || '', quantity: l.quantity, unit: l.unit || '', requiredDate: l.requiredDate || '', note: l.note || '',
            unitPrice: l.unitPrice ?? null, discount: l.discount ?? null, taxableAmount: l.taxableAmount ?? null,
            make: (l as any).make || '', manufacturer: (l as any).manufacturer || '',
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(po.id)
    setShowForm(true)
  }

  function openView(po: MaterialPurchaseOrder) {
    setMode('view')
    const lines = purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id)
    setForm({
      poNumber: po.poNumber, date: po.date || today(),
      supplierId: po.supplierId, supplierName: po.supplierName,
      supplierReference: po.supplierReference || '',
      supplierReferenceDate: po.supplierReferenceDate || '',
      currency: po.currency || '',
      selectedTermIds: po.selectedTermIds || [],
      cgst: po.cgst != null ? Number(po.cgst) : null, sgst: po.sgst != null ? Number(po.sgst) : null, igst: po.igst != null ? Number(po.igst) : null, totalPayableAmount: po.totalPayableAmount != null ? Number(po.totalPayableAmount) : null,
      hasAdvancePayment: Boolean(po.hasAdvancePayment),
      sameBillingShipping: (po as any).sameBillingShipping ?? true,
      shippingAddressLine1: (po as any).shippingAddressLine1 || '',
      shippingAddressLine2: (po as any).shippingAddressLine2 || '',
      shippingAddressLine3: (po as any).shippingAddressLine3 || '',
      shippingAddressLine4: (po as any).shippingAddressLine4 || '',
      shippingState: (po as any).shippingState || '',
      shippingStateCode: (po as any).shippingStateCode || '',
      shippingGstin: (po as any).shippingGstin || '',
      deliveryNote: (po as any).deliveryNote || '',
      transportMode: (po as any).transportMode || '',
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, partNumber: l.partNumber, description: l.description || '',
            revision: l.revision || '', quantity: l.quantity, unit: l.unit || '', requiredDate: l.requiredDate || '', note: l.note || '',
            unitPrice: l.unitPrice ?? null, discount: l.discount ?? null, taxableAmount: l.taxableAmount ?? null,
            make: (l as any).make || '', manufacturer: (l as any).manufacturer || '',
          }))
        : [emptyLine()],
    })
    setErrors({})
    setEditId(po.id)
    setShowForm(true)
  }

  async function handleSave(status?: string) {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const header = {
        poNumber: form.poNumber, date: form.date || null,
        supplierId: form.supplierId, supplierName: form.supplierName,
        supplierReference: form.supplierReference || null,
        supplierReferenceDate: form.supplierReferenceDate || null,
        currency: form.currency || null, notes: null,
        cgst: form.cgst ?? 0, sgst: form.sgst ?? 0, igst: form.igst ?? 0,
        totalPayableAmount: form.totalPayableAmount ?? 0,
        hasAdvancePayment: form.hasAdvancePayment,
        selectedTermIds: form.selectedTermIds,
        sameBillingShipping: form.sameBillingShipping,
        shippingAddressLine1: form.shippingAddressLine1 || null,
        shippingAddressLine2: form.shippingAddressLine2 || null,
        shippingAddressLine3: form.shippingAddressLine3 || null,
        shippingAddressLine4: form.shippingAddressLine4 || null,
        shippingState: form.shippingState || null,
        shippingStateCode: form.shippingStateCode || null,
        shippingGstin: form.shippingGstin || null,
        deliveryNote: form.deliveryNote || null,
        transportMode: form.transportMode || null,
        status: status || 'approved',
      }
      const lines = form.lines.map((l) => ({
        partNumber: l.partNumber, description: l.description || null,
        revision: l.revision || null, quantity: Number(l.quantity) || 0, unit: l.unit || null, requiredDate: l.requiredDate || null,
        note: l.note || null,
        unitPrice: l.unitPrice != null ? Number(l.unitPrice) : null, discount: Number(l.discount) || 0, taxableAmount: l.taxableAmount != null ? Number(l.taxableAmount) : null,
        make: l.make || null, manufacturer: l.manufacturer || null,
      }))
      if (editId) {
        await updatePurchaseOrder(editId, { header, lines, termIds: form.selectedTermIds })
        toast.success('Purchase order updated')
      } else {
        await addPurchaseOrder({ header, lines, termIds: form.selectedTermIds })
        toast.success('Purchase order created')
      }
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await deletePurchaseOrder(id)
    })
  }

  function handleSupplierChange(id: string) {
    const s = suppliers.find((x) => x.id === id)
    setForm((prev) => ({
      ...prev, supplierId: id,
      supplierName: s ? s.supplierName : '',
    }))
    if (errors.supplierId) setErrors((prev) => { const n = { ...prev }; delete n.supplierId; return n })
  }

  function addLine() {
    setForm((prev) => ({ ...prev, lines: [...prev.lines, emptyLine()] }))
  }

  async function loadBom() {
    if (!bomProduct || loadingBom) return
    setLoadingBom(true)
    try {
      const res = await api.getBoms({ productPartNo: bomProduct, limit: '500' })
      const rows = res.data || []
      const existingParts = new Set(form.lines.filter((l) => l.partNumber.trim()).map((l) => l.partNumber))
      const bomLines = rows
        .filter((row) => row.componentPartNo && !existingParts.has(row.componentPartNo))
        .map((row) => ({
          ...emptyLine(),
          partNumber: row.componentPartNo || '',
          description: row.componentPartName || '',
          revision: row.componentRevision || '',
          quantity: Number(row.quantityRequired) || null,
          unit: row.unit || '',
        }))
      setForm((prev) => {
        const existing = prev.lines.filter((l) => l.partNumber.trim())
        const currentParts = new Set(existing.map((l) => l.partNumber))
        const fresh = bomLines.filter((l) => !currentParts.has(l.partNumber))
        return { ...prev, lines: [...existing, ...fresh] }
      })
      if (bomLines.length === 0) toast.info('No new BOM components to add')
      else toast.success(`${bomLines.length} BOM component${bomLines.length !== 1 ? 's' : ''} added`)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to load BOM')
    } finally {
      setLoadingBom(false)
    }
  }

  function removeLine(key: string) {
    setForm((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.key !== key) }))
  }

  function updateLine(key: string, field: keyof LineForm, value: string | number | null) {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.key === key ? { ...l, [field]: value } : l)),
    }))
  }

  function recalcTotal() {
    setForm((prev) => {
      const totalTaxable = prev.lines.reduce((sum, l) => sum + (Number(l.taxableAmount) || 0), 0)
      const cgstAmt = totalTaxable * ((prev.cgst || 0) / 100)
      const sgstAmt = totalTaxable * ((prev.sgst || 0) / 100)
      const igstAmt = totalTaxable * ((prev.igst || 0) / 100)
      return { ...prev, totalPayableAmount: totalTaxable + cgstAmt + sgstAmt + igstAmt }
    })
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  function toggleTerm(termId: string) {
    setForm((prev) => ({
      ...prev,
      selectedTermIds: prev.selectedTermIds.includes(termId)
        ? prev.selectedTermIds.filter((t) => t !== termId)
        : [...prev.selectedTermIds, termId],
    }))
  }

  function fmtClean(n: number): string {
    const rounded = Math.round(n * 100) / 100
    if (rounded === Math.floor(rounded)) return rounded.toLocaleString('en-IN')
    return rounded.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }

  function handlePrint(po: MaterialPurchaseOrder) {
    const lines = purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id)
    const terms = poTerms.filter((t) => (po.selectedTermIds || []).includes(t.id))
    const cur = po.currency || 'Rs'
    const totalTaxable = lines.reduce((s, l) => s + (Number(l.taxableAmount) || 0), 0)
    const cgstAmt = totalTaxable * ((po.cgst || 0) / 100)
    const sgstAmt = totalTaxable * ((po.sgst || 0) / 100)
    const igstAmt = totalTaxable * ((po.igst || 0) / 100)
    const grandTotal = totalTaxable + cgstAmt + sgstAmt + igstAmt
    const company = companyData
    const coName = company?.name || 'YOUR COMPANY NAME'
    const coAddr = company?.address || ''
    const coState = company?.state || ''
    const coStateCode = company?.state ? `(${company.state})` : ''
    const coGstin = company?.gstNumber || ''
    const coEmail = company?.email || ''
    const coPhone = company?.phone || ''
    const supplier = suppliers.find((s) => s.id === po.supplierId)
    const supAddr = supplier?.addressLine1 || ''
    const supAddr2 = supplier?.addressLine2 || ''
    const supAddr3 = supplier?.addressLine3 || ''
    const supAddr4 = supplier?.addressLine4 || ''
    const supGstin = (supplier as any)?.gstinNo || ''
    const supContact = supplier?.contactPerson1 || ''
    const sameBilling = (po as any).sameBillingShipping ?? (form.sameBillingShipping ?? true)
    let shipAddr1 = '', shipAddr2 = '', shipAddr3 = '', shipAddr4 = '', shipState = '', shipStateCode = '', shipGstin = ''
    if (sameBilling) {
      const addrParts = (company?.address || '').split(',').map((s: string) => s.trim())
      shipAddr1 = addrParts[0] || ''
      shipAddr2 = addrParts[1] || ''
      shipAddr3 = addrParts[2] || ''
      shipAddr4 = addrParts.slice(3).join(', ') || ''
      shipState = company?.state || ''
      shipGstin = company?.gstNumber || ''
    } else {
      shipAddr1 = (po as any).shippingAddressLine1 || form.shippingAddressLine1 || ''
      shipAddr2 = (po as any).shippingAddressLine2 || form.shippingAddressLine2 || ''
      shipAddr3 = (po as any).shippingAddressLine3 || form.shippingAddressLine3 || ''
      shipAddr4 = (po as any).shippingAddressLine4 || form.shippingAddressLine4 || ''
      shipState = (po as any).shippingState || form.shippingState || ''
      shipStateCode = (po as any).shippingStateCode || form.shippingStateCode || ''
      shipGstin = (po as any).shippingGstin || form.shippingGstin || ''
    }
    const deliveryNote = (po as any).deliveryNote || form.deliveryNote || ''
    const transportMode = (po as any).transportMode || form.transportMode || 'Road Transport'
    const isInterState = (po.igst || 0) > 0
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<!DOCTYPE html><html><head><title>${po.poNumber}</title>
      <style>
        @page{size:A4;margin:15mm}
        *{margin:0;padding:0;box-sizing:border-box}
        body{font-family:'Segoe UI',Arial,Helvetica,sans-serif;font-size:11px;color:#1a1a2e;line-height:1.5}
        .page{padding:0 10px}
        .company-header{text-align:left;border-bottom:2px solid #1a1a2e;padding-bottom:12px;margin-bottom:16px}
        .company-header h1{font-size:18px;font-weight:700;letter-spacing:0.5px;margin-bottom:4px}
        .company-header p{font-size:10px;color:#444;margin:1px 0}
        .po-title{text-align:center;margin:12px 0;padding:8px 0;border-top:2px solid #1a1a2e;border-bottom:1px solid #ccc}
        .po-title h2{font-size:16px;font-weight:700;letter-spacing:1px}
        .po-title .subtitle{font-size:11px;color:#555;margin-top:2px}
        .po-meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 30px;margin:12px 0;padding:10px 12px;border:1px solid #ddd;border-radius:4px;background:#fafafa}
        .po-meta .item{display:flex;gap:6px}
        .po-meta .label{font-weight:600;min-width:110px;font-size:10px}
        .po-meta .value{font-size:10px}
        .addresses{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:14px 0}
        .addr-box{border:1px solid #ddd;border-radius:4px;padding:10px 12px}
        .addr-box h4{font-size:10px;font-weight:700;text-transform:uppercase;color:#555;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid #eee}
        .addr-box .name{font-weight:700;font-size:11px;margin-bottom:2px}
        .addr-box p{font-size:10px;color:#444;margin:1px 0}
        table{width:100%;border-collapse:collapse;font-size:10px;margin-top:14px}
        th{background:#1a1a2e;color:#fff;padding:6px 8px;text-align:left;font-weight:600;font-size:9.5px}
        td{padding:6px 8px;border-bottom:1px solid #e0e0e0}
        tr:nth-child(even){background:#f9f9fc}
        .right{text-align:right}
        .center{text-align:center}
        .totals-section{margin-top:14px;display:flex;justify-content:flex-end}
        .totals-box{width:320px;border:1px solid #ddd;border-radius:4px;padding:10px 12px}
        .totals-box .row{display:flex;justify-content:space-between;padding:3px 0;font-size:10px}
        .totals-box .row.total{border-top:2px solid #1a1a2e;margin-top:4px;padding-top:6px;font-weight:700;font-size:12px}
        .amount-words{margin:10px 0;padding:8px 12px;border:1px solid #ddd;border-radius:4px;background:#fafafa;font-size:10px}
        .amount-words span{font-weight:600}
        .terms-section{margin-top:16px}
        .terms-section h3{font-size:11px;font-weight:700;margin-bottom:6px;color:#1a1a2e;border-bottom:1px solid #ddd;padding-bottom:4px}
        .terms-section ol{padding-left:16px;font-size:10px;color:#444}
        .terms-section li{margin:3px 0}
        .signatures{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:30px;padding-top:10px}
        .sig-box{text-align:center;font-size:10px}
        .sig-box .line{border-top:1px solid #333;margin-top:40px;padding-top:4px;font-weight:600}
        .sig-box .role{color:#666;margin-top:2px}
        .footer{margin-top:20px;text-align:center;font-size:9px;color:#888;border-top:1px solid #ddd;padding-top:6px}
        @media print{body{margin:0}.page{padding:0}}
      </style></head><body>
      <div class="page">
        <div class="company-header">
          <h1>${coName}</h1>
          ${coAddr ? `<p>${coAddr}</p>` : ''}
          ${coState ? `<p>State: ${coState} ${coStateCode ? `(State Code: ${coStateCode})` : ''}</p>` : ''}
          ${coGstin ? `<p>GSTIN: ${coGstin}</p>` : ''}
          ${coEmail ? `<p>Email: ${coEmail}</p>` : ''}
          ${coPhone ? `<p>Phone: ${coPhone}</p>` : ''}
        </div>

        <div class="po-title">
          <h2>PURCHASE ORDER</h2>
          <div class="subtitle">${isInterState ? 'INTER-STATE' : 'INTRA-STATE'} PURCHASE ORDER</div>
        </div>

        <div class="po-meta">
          <div class="item"><span class="label">PO Number:</span><span class="value"><b>${po.poNumber}</b></span></div>
          <div class="item"><span class="label">PO Date:</span><span class="value">${po.date || '-'}</span></div>
          <div class="item"><span class="label">Supplier Ref:</span><span class="value">${po.supplierReference || '-'}</span></div>
          <div class="item"><span class="label">Delivery Date:</span><span class="value">${lines[0]?.requiredDate || '-'}</span></div>
          <div class="item"><span class="label">Mode of Dispatch:</span><span class="value">${transportMode}</span></div>
          <div class="item"><span class="label">Currency:</span><span class="value">${cur}</span></div>
        </div>

        <div class="addresses">
          <div class="addr-box">
            <h4>VENDOR DETAILS (ORIGIN)</h4>
            <div class="name">${po.supplierName}</div>
            ${supAddr ? `<p>${supAddr}</p>` : ''}
            ${supAddr2 ? `<p>${supAddr2}</p>` : ''}
            ${supAddr3 ? `<p>${supAddr3}</p>` : ''}
            ${supAddr4 ? `<p>${supAddr4}</p>` : ''}
            ${supGstin ? `<p>GSTIN: ${supGstin}</p>` : ''}
            ${supContact ? `<p>Contact: ${supContact}</p>` : ''}
          </div>
          <div class="addr-box">
            <h4>SHIP TO DETAILS (DESTINATION)</h4>
            <div class="name">${coName}</div>
            ${shipAddr1 ? `<p>${shipAddr1}</p>` : ''}
            ${shipAddr2 ? `<p>${shipAddr2}</p>` : ''}
            ${shipAddr3 ? `<p>${shipAddr3}</p>` : ''}
            ${shipAddr4 ? `<p>${shipAddr4}</p>` : ''}
            ${shipGstin ? `<p>GSTIN: ${shipGstin}</p>` : ''}
            ${shipState ? `<p>State: ${shipState} ${shipStateCode ? `(State Code: ${shipStateCode})` : ''}</p>` : ''}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="center" style="width:35px">SNo</th>
              <th>Item Description / HSN Code</th>
              <th style="width:70px">Make</th>
              <th style="width:70px">Mfr</th>
              <th class="right" style="width:55px">Qty</th>
              <th class="center" style="width:40px">Unit</th>
              <th class="right" style="width:75px">Rate (${cur})</th>
              <th class="right" style="width:85px">Taxable Val (${cur})</th>
              ${isInterState ? `<th class="center" style="width:50px">IGST Rate</th><th class="right" style="width:80px">IGST Amt (${cur})</th>` : `<th class="center" style="width:50px">CGST Rate</th><th class="right" style="width:80px">CGST (${cur})</th><th class="center" style="width:50px">SGST Rate</th><th class="right" style="width:80px">SGST (${cur})</th>`}
              <th class="right" style="width:90px">Total Line Val (${cur})</th>
            </tr>
          </thead>
          <tbody>
            ${lines.map((l, i) => {
              const taxable = Number(l.taxableAmount) || 0
              const igstR = isInterState ? (po.igst || 0) : 0
              const cgstR = isInterState ? 0 : (po.cgst || 0)
              const sgstR = isInterState ? 0 : (po.sgst || 0)
              const igstA = taxable * igstR / 100
              const cgstA = taxable * cgstR / 100
              const sgstA = taxable * sgstR / 100
              const lineTotal = taxable + igstA + cgstA + sgstA
              return `<tr>
                <td class="center">${i + 1}</td>
                <td><b>${l.partNumber}</b>${l.description ? `<br/><span style="color:#555;font-size:9px">${l.description}</span>` : ''}${l.note ? `<br/><span style="color:#555;font-size:9px">${l.note}</span>` : ''}</td>
                <td style="font-size:9px">${(l as any).make || '-'}</td>
                <td style="font-size:9px">${(l as any).manufacturer || '-'}</td>
                <td class="right">${fmtQty(l.quantity)}</td>
                <td class="center">${l.unit || '-'}</td>
                <td class="right">${l.unitPrice != null ? fmtClean(Number(l.unitPrice)) : '-'}</td>
                <td class="right">${fmtClean(taxable)}</td>
                ${isInterState
                  ? `<td class="center">${igstR > 0 ? igstR + '%' : '-'}</td><td class="right">${igstA > 0 ? fmtClean(igstA) : '-'}</td>`
                  : `<td class="center">${cgstR > 0 ? cgstR + '%' : '-'}</td><td class="right">${cgstA > 0 ? fmtClean(cgstA) : '-'}</td><td class="center">${sgstR > 0 ? sgstR + '%' : '-'}</td><td class="right">${sgstA > 0 ? fmtClean(sgstA) : '-'}</td>`
                }
                <td class="right"><b>${fmtClean(lineTotal)}</b></td>
              </tr>`
            }).join('')}
          </tbody>
        </table>

        <div class="totals-section">
          <div class="totals-box">
            <div class="row"><span>Sub-Total (Taxable):</span><span>${cur} ${fmtClean(totalTaxable)}</span></div>
            ${isInterState && igstAmt > 0 ? `<div class="row"><span>Integrated GST (IGST) @ ${po.igst}%:</span><span>${cur} ${fmtClean(igstAmt)}</span></div>` : ''}
            ${!isInterState && cgstAmt > 0 ? `<div class="row"><span>CGST @ ${po.cgst}%:</span><span>${cur} ${fmtClean(cgstAmt)}</span></div>` : ''}
            ${!isInterState && sgstAmt > 0 ? `<div class="row"><span>SGST @ ${po.sgst}%:</span><span>${cur} ${fmtClean(sgstAmt)}</span></div>` : ''}
            <div class="row total"><span>Grand Total (${cur}):</span><span>${cur} ${fmtClean(grandTotal)}</span></div>
          </div>
        </div>

        ${deliveryNote ? `
        <div class="amount-words"><span>Delivery Note:</span> ${deliveryNote}</div>` : ''}

        ${terms.length > 0 ? `
        <div class="terms-section">
          <h3>TERMS AND COMPLIANCE CONDITIONS</h3>
          <ol>
            ${terms.map((t) => `<li>${t.text}</li>`).join('')}
          </ol>
        </div>` : ''}

        <div class="signatures">
          <div class="sig-box">
            <div class="line">Prepared By</div>
            <div class="role">Procurement Officer</div>
          </div>
          <div class="sig-box">
            <div class="line">Authorized Approver</div>
            <div class="role">Director / Operations Lead</div>
          </div>
        </div>

        <div class="footer">
          Page 1 of 1 | ${isInterState ? 'Inter-State' : 'Intra-State'} Purchase Order (IGST Compliant) | Generated via ERP System
        </div>
      </div>
      ${docNoFooterHtml('material.purchase_order')}</body></html>`)
    win.document.close()
    win.print()
  }

  function paymentBalanceFor(po: MaterialPurchaseOrder): number {
    const total = Number(po.totalPayableAmount) || 0
    const paid = Number(po.paidAmount) || 0
    return Math.max(0, Math.round((total - paid) * 100) / 100)
  }

  function openPaymentModal(po: MaterialPurchaseOrder) {
    const balance = paymentBalanceFor(po)
    if (balance <= 0) {
      toast.info('This purchase order is already fully paid')
      return
    }
    const paid = Number(po.paidAmount) || 0
    const nextType: 'advance' | 'full' | 'balance' = paid > 0
      ? 'balance'
      : po.hasAdvancePayment ? 'advance' : 'full'
    setPaymentPo(po)
    setPaymentType(nextType)
    setPaymentAmount(nextType === 'advance' ? '' : balance.toFixed(2))
    setPaymentDate(today())
    setPaymentReference('')
    setPaymentNotes('')
  }

  function changePaymentType(type: 'advance' | 'full' | 'balance') {
    setPaymentType(type)
    const balance = paymentPo ? paymentBalanceFor(paymentPo) : 0
    setPaymentAmount(type === 'advance' ? '' : balance.toFixed(2))
  }

  async function submitPayment() {
    if (!paymentPo) return
    const balance = paymentBalanceFor(paymentPo)
    const paid = Number(paymentPo.paidAmount) || 0
    const amount = Number(paymentAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid payment amount')
      return
    }
    if (paymentType === 'advance' && amount >= balance) {
      toast.error('Advance amount must be less than the balance. Use Full Payment instead.')
      return
    }
    if (paymentType !== 'advance' && Math.abs(amount - balance) > 0.01) {
      toast.error('Payment amount must equal the balance')
      return
    }
    if (paymentType === 'balance' && paymentPo.deliveryStatus !== 'complete') {
      toast.error('All items must be received before paying the balance')
      return
    }
    if (paymentType !== 'advance' && paid > 0 && paymentPo.deliveryStatus !== 'complete') {
      toast.error('All items must be received before paying the balance')
      return
    }
    setPaymentSaving(true)
    try {
      await recordPurchaseOrderPayment(paymentPo.id, {
        paymentType,
        amount,
        paymentDate: paymentDate || null,
        reference: paymentReference || null,
        notes: paymentNotes || null,
      })
      toast.success(paymentType === 'advance' ? 'Advance payment recorded' : 'Payment recorded')
      setPaymentPo(null)
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } }; message?: string }
      toast.error(e.response?.data?.message || e.message || 'Failed to record payment')
    } finally {
      setPaymentSaving(false)
    }
  }

  const paymentTotal = Number(paymentPo?.totalPayableAmount) || 0
  const paymentPaid = Number(paymentPo?.paidAmount) || 0
  const paymentBalance = Math.max(0, Math.round((paymentTotal - paymentPaid) * 100) / 100)
  const paymentDeliveryComplete = paymentPo?.deliveryStatus === 'complete'
  const paymentOptions: Array<'advance' | 'full' | 'balance'> = paymentPaid > 0
    ? ['balance']
    : paymentPo?.hasAdvancePayment ? ['advance', 'full'] : ['full']

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const pagedGroups = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('purchase_order')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('purchase_order')}</h1><p className="text-sm text-text-muted mt-0.5">Purchase order records</p></div>
            {can('PURCHASE_ORDERS_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search POs..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          />

          {filtered.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching POs found' : 'No records yet. Click "Create New" to add a PO.'}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 text-left font-medium text-text-muted w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">PO No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Items</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Payment</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((group) => {
                    const open = expandedKeys.has(group.poNumber)
                    const latest = group.items[0]
                    const allLines = group.items.flatMap((po) => purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id))
                    const status = latest.deliveryStatus || 'open'
                    const paymentStatus = latest.paymentStatus || 'unpaid'
                    const paymentBalance = Math.max(0, Math.round(((Number(latest.totalPayableAmount) || 0) - (Number(latest.paidAmount) || 0)) * 100) / 100)
                    const totalOrdered = allLines.reduce((s, l) => s + (Number(l.quantity) || 0), 0)
                    const totalReceived = allLines.reduce((s, l) => s + (Number(l.received) || 0), 0)
                    const totalRejected = allLines.reduce((s, l) => s + (Number(l.rejected) || 0), 0)
                    const totalPending = allLines.reduce((s, l) => s + (Number(l.pending) || 0), 0)
                    return (
                      <Fragment key={group.poNumber}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(group.poNumber)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(group.poNumber) }} className="p-1 text-text-muted hover:text-primary rounded">
                              <ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                            </button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">
                            {group.poNumber}
                            {latest.status === 'draft' && (
                              <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-warning/15 text-warning">Draft</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-text-muted">{latest.date || '-'}</td>
                          <td className="px-3 py-2 text-text-primary">{latest.supplierName}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{allLines.length} item{allLines.length !== 1 ? 's' : ''}</span>
                          </td>
                          <td className="px-3 py-2">
                            {status === 'complete' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success/10 text-success">Completed</span>
                            ) : status === 'partial' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning/10 text-warning">Partial</span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-text-muted/10 text-text-muted">Open</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {paymentStatus === 'paid' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success/10 text-success">Paid</span>
                            ) : paymentStatus === 'partially_paid' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning/10 text-warning">Partially Paid</span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-text-muted/10 text-text-muted">Unpaid</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <button onClick={() => openView(latest)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                              {latest.status === 'draft' && (
                                <>
                                  {can('PURCHASE_ORDERS_EDIT') && (
                                    <button onClick={() => openEdit(latest)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                  )}
                                  <button onClick={async () => { try { await approvePurchaseOrder(latest.id); toast.success('PO approved') } catch (err: any) { toast.error(err?.response?.data?.message || 'Failed') } }} className="p-1.5 text-text-muted hover:text-success rounded-lg hover:bg-sidebar-hover"><Check className="w-3.5 h-3.5" /></button>
                                </>
                              )}
                              {latest.status !== 'draft' && paymentBalance > 0 && can('PURCHASE_ORDERS_EDIT') && (
                                <button onClick={() => openPaymentModal(latest)} className="p-1.5 text-text-muted hover:text-success rounded-lg hover:bg-sidebar-hover" title="Record Payment"><CreditCard className="w-3.5 h-3.5" /></button>
                              )}
                              <button onClick={() => handlePrint(latest)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Print"><Printer className="w-3.5 h-3.5" /></button>
                              {can('PURCHASE_ORDERS_DELETE') && (
                                <button onClick={() => del.openDeleteModal(latest.id, latest.poNumber)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={8} className="px-6 py-3 bg-surface-muted">
                              {allLines.length > 0 ? (
                                <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                   <thead><tr className="border-b border-border bg-surface">
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Part No</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Qty</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Unit Price</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Disc %</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Taxable</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Delivered</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Rejected</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Pending</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Required Date</th>
                                     <th className="px-3 py-2 text-left font-medium text-text-muted">Note</th>
                                   </tr></thead>
                                  <tbody className="divide-y divide-border">
                                    {allLines.map((line) => (
                                      <tr key={line.id} className="hover:bg-sidebar-hover transition-colors">
                                        <td className="px-3 py-2 text-text-primary font-medium">{line.partNumber}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.description || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{(line as any).make || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{(line as any).manufacturer || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{fmtQty(line.quantity)}{line.unit ? ` ${line.unit}` : ''}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.unitPrice != null ? `${latest.currency || 'Rs'} ${Number(line.unitPrice).toFixed(2)}` : '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.discount != null && line.discount > 0 ? `${line.discount}%` : '-'}</td>
                                        <td className="px-3 py-2 text-text-primary font-medium">{line.taxableAmount != null ? `${latest.currency || 'Rs'} ${Number(line.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}</td>
                                        <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(line.received) || '-'}</td>
                                        <td className="px-3 py-2">
                                          {line.rejected != null && line.rejected > 0 ? (
                                            <span className="text-error font-medium">{fmtQty(line.rejected)}</span>
                                          ) : (
                                            <span className="text-text-muted">-</span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2 text-text-muted">
                                          {line.pending != null && line.pending > 0 ? (
                                            <span className="text-error">{fmtQty(line.pending)}</span>
                                          ) : (fmtQty(line.pending) || '-')}
                                        </td>
                                        <td className="px-3 py-2 text-text-muted">{line.requiredDate || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.note || '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                   <tfoot><tr className="border-t border-border bg-surface-muted">
                                     <td colSpan={4} className="px-3 py-2 text-right font-medium text-text-muted">Totals</td>
                                     <td className="px-3 py-2 text-text-primary font-bold">{fmtQty(totalOrdered)}</td>
                                     <td colSpan={2}></td>
                                     <td className="px-3 py-2 text-text-primary font-bold">{latest.currency || 'Rs'} {allLines.reduce((s, l) => s + (Number(l.taxableAmount) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                     <td className="px-3 py-2 text-text-primary font-bold">{fmtQty(totalReceived)}</td>
                                     <td className={`px-3 py-2 font-bold ${totalRejected > 0 ? 'text-error' : 'text-text-muted'}`}>{fmtQty(totalRejected)}</td>
                                     <td className={`px-3 py-2 font-bold ${totalPending > 0 ? 'text-error' : 'text-text-muted'}`}>{fmtQty(totalPending)}</td>
                                     <td colSpan={2}></td>
                                   </tr></tfoot>
                                </table>
                              ) : (
                                <p className="text-xs text-text-muted py-2 text-center">No line items</p>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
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
        title={editId ? 'Edit Purchase Order' : 'Add Purchase Order'}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode !== 'view' && (
              <>
                <Button variant="secondary" loading={saving} onClick={() => handleSave('draft')}>{editId ? 'Save as Draft' : 'Save as Draft'}</Button>
                <Button loading={saving} onClick={() => handleSave()}>Save</Button>
              </>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Header</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <SearchableSelect
                  id="poSupplier"
                  label="Supplier Name *"
                  placeholder={suppliers.length > 0 ? 'Type at least 1 letter to search suppliers...' : 'No suppliers yet'}
                  options={supplierOpts}
                  value={form.supplierId}
                  onChange={(v) => handleSupplierChange(v)}
                  error={errors.supplierId}
                  maxResults={20}
                />
              </div>
              <Input id="poNumber" label="Purchase Order No *" placeholder="e.g. PO-001" value={form.poNumber} onChange={(e) => setVal('poNumber', e.target.value)} error={errors.poNumber} />
              <Input id="poDate" label="Date" type="date" value={form.date} readOnly />
              <Input id="poSuppRef" label="Supplier Reference" placeholder="e.g. REF-001" value={form.supplierReference} onChange={(e) => setVal('supplierReference', e.target.value)} />
              <Input id="poSuppRefDate" label="Supplier Reference Date" type="date" value={form.supplierReferenceDate} onChange={(e) => setVal('supplierReferenceDate', e.target.value)} />
              <Select id="poCurrency" label="Currency" options={currencies} placeholder="Select currency..." value={form.currency} onChange={(e) => setVal('currency', e.target.value)} />
              <div className="col-span-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.sameBillingShipping}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setVal('sameBillingShipping', checked)
                      if (checked && companyData) {
                        const addrParts = (companyData.address || '').split(',').map((s: string) => s.trim())
                        setForm((prev) => ({
                          ...prev,
                          sameBillingShipping: true,
                          shippingAddressLine1: addrParts[0] || '',
                          shippingAddressLine2: addrParts[1] || '',
                          shippingAddressLine3: addrParts[2] || '',
                          shippingAddressLine4: addrParts.slice(3).join(', ') || '',
                          shippingState: companyData.state || '',
                          shippingStateCode: '',
                          shippingGstin: companyData.gstNumber || '',
                        }))
                      }
                    }}
                    className="w-4 h-4 accent-[var(--color-primary)]"
                  />
                  <span className="text-xs text-text-primary font-medium">Billing and Shipping address are same</span>
                </label>
              </div>
              {form.sameBillingShipping && companyData ? (
                <div className="col-span-2 p-3 rounded-lg border border-border bg-surface-muted text-xs text-text-muted space-y-1">
                  <p className="font-medium text-text-primary">{companyData.name || 'Company Name'}</p>
                  {companyData.address && <p>{companyData.address}</p>}
                  {companyData.state && <p>State: {companyData.state}</p>}
                  {companyData.gstNumber && <p>GSTIN: {companyData.gstNumber}</p>}
                </div>
              ) : !form.sameBillingShipping ? (
                <>
                  <Input id="poShipAddr1" label="Shipping Address Line 1" placeholder="Address line 1" value={form.shippingAddressLine1} onChange={(e) => setVal('shippingAddressLine1', e.target.value)} />
                  <Input id="poShipAddr2" label="Shipping Address Line 2" placeholder="Address line 2" value={form.shippingAddressLine2} onChange={(e) => setVal('shippingAddressLine2', e.target.value)} />
                  <Input id="poShipAddr3" label="Shipping Address Line 3" placeholder="Address line 3" value={form.shippingAddressLine3} onChange={(e) => setVal('shippingAddressLine3', e.target.value)} />
                  <Input id="poShipAddr4" label="Shipping Address Line 4" placeholder="Address line 4" value={form.shippingAddressLine4} onChange={(e) => setVal('shippingAddressLine4', e.target.value)} />
                  <Input id="poShipState" label="State" placeholder="e.g. Karnataka" value={form.shippingState} onChange={(e) => setVal('shippingState', e.target.value)} />
                  <Input id="poShipStateCode" label="State Code" placeholder="e.g. 29" value={form.shippingStateCode} onChange={(e) => setVal('shippingStateCode', e.target.value)} />
                  <Input id="poShipGstin" label="GSTIN" placeholder="GSTIN number" maxLength={50} value={form.shippingGstin} onChange={(e) => setVal('shippingGstin', e.target.value)} />
                </>
              ) : null}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Shipping & Delivery</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="poTransportMode" label="Mode of Dispatch" placeholder="e.g. Road Transport" value={form.transportMode} onChange={(e) => setVal('transportMode', e.target.value)} />
              <div className="col-span-2">
                <Input id="poDeliveryNote" label="Delivery Note" placeholder="e.g. Notify Store Manager on arrival" value={form.deliveryNote} onChange={(e) => setVal('deliveryNote', e.target.value)} />
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Payment</h3>
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-border bg-surface cursor-pointer hover:bg-sidebar-hover transition-colors">
              <input
                type="checkbox"
                checked={form.hasAdvancePayment}
                disabled={mode === 'view'}
                onChange={(e) => setVal('hasAdvancePayment', e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[var(--color-primary)]"
              />
              <span>
                <span className="block text-sm font-medium text-text-primary">This PO has advance payment</span>
                <span className="block text-xs text-text-muted mt-0.5">
                  Enables recording an advance payment first, with the balance payable after all items are received.
                </span>
              </span>
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Line Items</h3>
              <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5 mr-1" />Add Item</Button>
            </div>
            {mode !== 'view' && (
              <div className="mb-3 flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <SearchableSelect
                    id="poBomProduct"
                    label="Load BOM Components"
                    placeholder={bomProductOpts.length > 0 ? 'Select a product to pull its BOM...' : 'No BOMs available'}
                    options={bomProductOpts}
                    value={bomProduct}
                    onChange={setBomProduct}
                    maxResults={20}
                    entity="part"
                  />
                </div>
                <Button variant="secondary" size="sm" loading={loadingBom} onClick={loadBom} disabled={!bomProduct || loadingBom}>Load BOM</Button>
              </div>
            )}
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.map((line, idx) => (
                <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                  {form.lines.length > 1 && (
                    <button onClick={() => removeLine(line.key)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                  )}
                  <div className="text-xs text-text-muted mb-2 font-medium">Item #{idx + 1}</div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <div className="col-span-2">
                      <SearchableSelect
                        id={`line-part-${line.key}`}
                        label="Part Number *"
                        placeholder={parts.length > 0 ? 'Type to search raw materials...' : 'No parts yet'}
                        options={partOpts}
                        value={line.partNumber}
                        onChange={(v) => {
                          updateLine(line.key, 'partNumber', v)
                          const part = parts.find((p) => p.partNo === v)
                          if (part) {
                            updateLine(line.key, 'description', part.name)
                            updateLine(line.key, 'revision', part.revision || '')
                          }
                          updateLine(line.key, 'make', '')
                          updateLine(line.key, 'manufacturer', '')
                        }}
                        maxResults={20}
                        entity="part"
                      />
                    </div>
                    <Input id={`line-desc-${line.key}`} label="Description" placeholder="Auto-filled from part" value={line.description} onChange={(e) => updateLine(line.key, 'description', e.target.value)} />
                    <Input id={`line-rev-${line.key}`} label="Revision" placeholder="e.g. A, B, 1, 2" value={line.revision} onChange={(e) => updateLine(line.key, 'revision', e.target.value.toUpperCase())} />
                    <div>
                      <label className="block text-xs font-medium text-text-primary mb-1">Make</label>
                      <select
                        value={line.make}
                        onChange={(e) => updateLine(line.key, 'make', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background text-text-primary"
                      >
                        <option value="">Select make...</option>
                        {(parts.find((p) => p.partNo === line.partNumber)?.make || []).map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-text-primary mb-1">Manufacturer</label>
                      <select
                        value={line.manufacturer}
                        onChange={(e) => updateLine(line.key, 'manufacturer', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background text-text-primary"
                      >
                        <option value="">Select manufacturer...</option>
                        {(parts.find((p) => p.partNo === line.partNumber)?.manufacturingNo || []).map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <Input id={`line-qty-${line.key}`} label="Quantity *" type="number" step="0.0001" min="0" placeholder="e.g. 100" value={line.quantity ?? ''} onChange={(e) => {
                      const qty = e.target.value ? parseFloat(e.target.value) : null
                      updateLine(line.key, 'quantity', qty)
                      if (qty != null && line.unitPrice != null) {
                        updateLine(line.key, 'taxableAmount', calcTaxable(qty, line.unitPrice, line.discount || 0))
                      }
                      setTimeout(recalcTotal, 0)
                    }} />
                    <UnitSelect id={`line-unit-${line.key}`} label="Unit" value={line.unit} onChange={(value) => updateLine(line.key, 'unit', value)} />
                    <Input id={`line-unitprice-${line.key}`} label="Unit Price" type="number" placeholder="e.g. 10.00" value={line.unitPrice ?? ''} onChange={(e) => {
                      const up = e.target.value ? parseFloat(e.target.value) : null
                      updateLine(line.key, 'unitPrice', up)
                      if (up != null && line.quantity != null) {
                        updateLine(line.key, 'taxableAmount', calcTaxable(line.quantity, up, line.discount || 0))
                      }
                      setTimeout(recalcTotal, 0)
                    }} />
                    {(() => {
                      const last = lastPurchases[line.partNumber.trim().toLowerCase()]
                      const previousPrice = last?.unitPrice != null
                        ? `${form.currency || 'Rs'} ${Number(last.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${last.unit ? `/${last.unit}` : ''}`
                        : ''
                      return (
                        <>
                          <Input id={`line-last-po-${line.key}`} label="Last PO No" placeholder="No previous purchase" value={last?.poNumber || ''} readOnly />
                          <Input id={`line-last-price-${line.key}`} label="Previous Price" placeholder="No previous purchase" value={previousPrice} readOnly />
                        </>
                      )
                    })()}
                    <Input id={`line-discount-${line.key}`} label="Discount %" type="number" placeholder="e.g. 10" value={line.discount ?? ''} onChange={(e) => {
                      const disc = e.target.value ? parseFloat(e.target.value) : null
                      updateLine(line.key, 'discount', disc)
                      if (line.quantity != null && line.unitPrice != null) {
                        updateLine(line.key, 'taxableAmount', calcTaxable(line.quantity, line.unitPrice, disc || 0))
                      }
                      setTimeout(recalcTotal, 0)
                    }} />
                    <Input id={`line-taxable-${line.key}`} label="Taxable Amount" type="number" placeholder="Auto-calculated" value={line.taxableAmount ?? ''} readOnly />
                    <Input id={`line-reqdate-${line.key}`} label="Required Date" type="date" value={line.requiredDate} onChange={(e) => updateLine(line.key, 'requiredDate', e.target.value)} />
                    <Input id={`line-note-${line.key}`} label="Note" placeholder="Note for this item..." value={line.note} onChange={(e) => updateLine(line.key, 'note', e.target.value)} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">GST & Total</h3>
            <div className="grid grid-cols-3 gap-x-4 gap-y-3">
              <Input id="poCgst" label="CGST %" type="number" placeholder="e.g. 9" value={form.cgst ?? ''} onChange={(e) => { setVal('cgst', e.target.value ? parseFloat(e.target.value) : 0); setTimeout(recalcTotal, 0) }} />
              <Input id="poSgst" label="SGST %" type="number" placeholder="e.g. 9" value={form.sgst ?? ''} onChange={(e) => { setVal('sgst', e.target.value ? parseFloat(e.target.value) : 0); setTimeout(recalcTotal, 0) }} />
              <Input id="poIgst" label="IGST %" type="number" placeholder="e.g. 18" value={form.igst ?? ''} onChange={(e) => { setVal('igst', e.target.value ? parseFloat(e.target.value) : 0); setTimeout(recalcTotal, 0) }} />
            </div>
            <div className="mt-3 p-3 rounded-lg border border-border bg-surface-muted">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text-muted">Total Payable Amount</span>
                <span className="text-sm font-bold text-text-primary">{form.currency || 'Rs'} {form.totalPayableAmount?.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}</span>
              </div>
            </div>
          </div>

          {form.selectedTermIds.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-text-primary mb-3">Terms & Conditions</h3>
              <div className="space-y-2">
                {poTerms.filter((t) => form.selectedTermIds.includes(t.id)).map((term, i) => (
                  <div key={term.id} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-surface">
                    <span className="text-xs font-medium text-text-muted mt-0.5">{i + 1}.</span>
                    <span className="text-sm text-text-primary">{term.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mode !== 'view' && poTerms.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-text-primary mb-3">Select Terms</h3>
              <div className="space-y-2">
                {poTerms.map((term) => (
                  <label key={term.id} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-surface cursor-pointer hover:bg-sidebar-hover transition-colors">
                    <input
                      type="checkbox"
                      checked={form.selectedTermIds.includes(term.id)}
                      onChange={() => toggleTerm(term.id)}
                      className="mt-0.5 w-4 h-4 accent-[var(--color-primary)]"
                    />
                    <span className="text-sm text-text-primary">{term.text}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </SlidePanel>

      <Modal
        open={Boolean(paymentPo)}
        onClose={() => { if (!paymentSaving) setPaymentPo(null) }}
        title={`Record Payment${paymentPo ? ` - ${paymentPo.poNumber}` : ''}`}
        size="md"
        footer={(
          <div className="flex items-center justify-end gap-2">
            <button onClick={() => setPaymentPo(null)} disabled={paymentSaving} className="px-3 py-2 text-xs font-medium border border-border rounded-lg text-text-primary hover:bg-sidebar-hover disabled:opacity-50">Cancel</button>
            <button onClick={submitPayment} disabled={paymentSaving || (paymentPaid > 0 && !paymentDeliveryComplete)} className="px-3 py-2 text-xs font-semibold bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50">
              {paymentSaving ? 'Saving...' : 'Record Payment'}
            </button>
          </div>
        )}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 p-3 rounded-lg border border-border bg-surface-muted">
            <div>
              <p className="text-[10px] text-text-muted uppercase tracking-wide">PO Total</p>
              <p className="text-sm font-semibold text-text-primary">Rs {paymentTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            </div>
            <div>
              <p className="text-[10px] text-text-muted uppercase tracking-wide">Paid</p>
              <p className="text-sm font-semibold text-text-primary">Rs {paymentPaid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            </div>
            <div>
              <p className="text-[10px] text-text-muted uppercase tracking-wide">Balance</p>
              <p className="text-sm font-semibold text-success">Rs {paymentBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-text-primary mb-2">Payment Type</p>
            <div className="grid grid-cols-2 gap-2">
              {paymentOptions.map((type) => (
                <label key={type} className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${paymentType === type ? 'border-primary bg-primary/5' : 'border-border bg-surface hover:bg-sidebar-hover'}`}>
                  <input
                    type="radio"
                    name="payment-type"
                    checked={paymentType === type}
                    onChange={() => changePaymentType(type)}
                    className="mt-0.5 w-4 h-4 accent-[var(--color-primary)]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-text-primary">
                      {type === 'advance' ? 'Advance Payment' : type === 'balance' ? 'Remaining Balance' : 'Full Payment'}
                    </span>
                    <span className="block text-[11px] text-text-muted mt-0.5">
                      {type === 'advance'
                        ? 'Pay part of the amount now'
                        : type === 'balance'
                          ? 'Pay the outstanding balance'
                          : 'Pay the full PO amount'}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {paymentPaid > 0 && !paymentDeliveryComplete && (
            <div className="p-3 rounded-lg border border-warning/30 bg-warning/10 text-xs text-warning">
              All items must be received before the remaining balance can be paid.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Input
              id="payment-amount"
              label={paymentType === 'advance' ? 'Advance Amount *' : paymentType === 'balance' ? 'Remaining Balance *' : 'Full Payment *'}
              type="number"
              step="0.01"
              min="0"
              max={paymentType === 'advance' ? paymentBalance : undefined}
              value={paymentAmount}
              readOnly={paymentType !== 'advance'}
              onChange={(e) => setPaymentAmount(e.target.value)}
            />
            <Input
              id="payment-date"
              label="Payment Date"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="payment-reference"
              label="Reference / UTR"
              placeholder="Optional"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
            />
            <div>
              <label htmlFor="payment-notes" className="block text-xs font-medium text-text-muted mb-1">Notes</label>
              <textarea
                id="payment-notes"
                rows={2}
                placeholder="Optional"
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background text-text-primary resize-none"
              />
            </div>
          </div>

          {paymentType === 'balance' && paymentDeliveryComplete && (
            <p className="text-[11px] text-text-muted">Delivery is complete. The remaining balance can now be recorded.</p>
          )}
        </div>
      </Modal>

      <DeleteConfirmModal
        open={del.showDeleteModal}
        onClose={del.closeDeleteModal}
        onConfirm={handleDelete}
        recordName={del.recordName}
        recordType={del.recordType}
        dependencies={del.dependencies}
        loading={del.loadingDeps}
      />
    </div>
  )
}
