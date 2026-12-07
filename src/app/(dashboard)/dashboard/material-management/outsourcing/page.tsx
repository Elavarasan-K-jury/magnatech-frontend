'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useCallback, useEffect, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { useMaterialStore } from '@/store/materialStore'
import { useAuthStore } from '@/store/authStore'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { useDeleteConfirmation } from '@/hooks/useDeleteConfirmation'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown, Printer, Check } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { UNIT_OPTIONS } from '@/lib/units'
import * as api from '@/lib/api'
import type { Company, LastOutsourcingPurchase, OutsourcingOrder, OutsourcingOrderItem, OutsourcingOrderLineMaterial, POTerm, ProductDetail, SubAssembly, SubAssemblyMaterial } from '@/types'
import { toast } from '@/components/ui/Toast'

interface LineForm {
  key: string
  productId: string
  productNo: string
  productName: string
  subAssemblyId: string
  subAssemblyCode: string
  subAssemblyName: string
  description: string
  revision: string
  quantity: number | null
  unit: string
  requiredDate: string
  note: string
  unitPrice: number | null
  discount: number | null
  taxableAmount: number | null
  materials: OutsourcingOrderLineMaterial[]
}

interface FormData {
  outsourcingPoNumber: string
  poDate: string
  supplierId: string
  supplierReference: string
  supplierReferenceDate: string
  currency: string
  selectedTermIds: string[]
  lines: LineForm[]
  cgst: number | null
  sgst: number | null
  igst: number | null
  totalPayableAmount: number | null
  sameBillingShipping: boolean
  shippingAddressLine1: string
  shippingAddressLine2: string
  shippingAddressLine3: string
  shippingAddressLine4: string
  shippingState: string
  shippingStateCode: string
  shippingGstin: string
  deliveryNote: string
  transportMode: string
  paymentTerms: string
}

function errorMessage(err: unknown, fallback: string) {
  const response = (err as { response?: { data?: { message?: string } } } | null)?.response
  return response?.data?.message || (err as Error | null)?.message || fallback
}

type Errors = Record<string, string>

const today = () => new Date().toISOString().slice(0, 10)

const emptyLine = (): LineForm => ({
  key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  productId: '', productNo: '', productName: '',
  subAssemblyId: '', subAssemblyCode: '', subAssemblyName: '',
  description: '', revision: '', quantity: null, unit: '', requiredDate: '', note: '',
  unitPrice: null, discount: null, taxableAmount: null, materials: [],
})

const emptyForm = (): FormData => ({
  outsourcingPoNumber: '', poDate: today(), supplierId: '', supplierReference: '', supplierReferenceDate: '',
  currency: 'Rs', selectedTermIds: [], lines: [emptyLine()],
  cgst: null, sgst: null, igst: null, totalPayableAmount: null,
  sameBillingShipping: true,
  shippingAddressLine1: '', shippingAddressLine2: '', shippingAddressLine3: '', shippingAddressLine4: '',
  shippingState: '', shippingStateCode: '', shippingGstin: '',
  deliveryNote: '', transportMode: '', paymentTerms: '',
})

const currencies = [
  { value: 'Rs', label: 'Rs' },
  { value: 'INR', label: 'INR' },
  { value: 'USD', label: 'USD' },
  { value: 'EUR', label: 'EUR' },
  { value: 'GBP', label: 'GBP' },
]

function calcTaxable(qty: number | null, price: number | null, discount: number | null) {
  return (Number(qty) || 0) * (Number(price) || 0) * (1 - (Number(discount) || 0) / 100)
}

function formatMake(make: unknown) {
  if (!make) return '-'
  if (Array.isArray(make)) {
    const values = make.map((entry) => {
      if (typeof entry === 'string') return entry
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>
        return [record.name, record.partNumber].filter(Boolean).join(' ')
      }
      return String(entry)
    }).filter(Boolean)
    return values.length ? values.join(', ') : '-'
  }
  if (typeof make === 'object') return JSON.stringify(make)
  return String(make)
}

function snapshotMaterials(materials?: SubAssemblyMaterial[] | OutsourcingOrderLineMaterial[]) {
  return (materials || []).map((material, index) => ({
    partId: material.partId || null,
    partNo: material.partNo,
    partName: material.partName || null,
    revision: material.revision || null,
    make: material.make ?? null,
    manufacturingNo: material.manufacturingNo ?? null,
    quantityRequired: Number(material.quantityRequired) || 0,
    unit: material.unit || '',
    sequenceNo: material.sequenceNo ?? index,
  })).sort((a, b) => a.sequenceNo - b.sequenceNo)
}

function withTotals(form: FormData): FormData {
  const lines = form.lines.map((line) => ({
    ...line,
    taxableAmount: line.unitPrice == null ? null : Math.round(calcTaxable(line.quantity, line.unitPrice, line.discount) * 100) / 100,
  }))
  const taxable = lines.reduce((sum, line) => sum + (Number(line.taxableAmount) || 0), 0)
  const total = taxable
    + taxable * ((Number(form.cgst) || 0) / 100)
    + taxable * ((Number(form.sgst) || 0) / 100)
    + taxable * ((Number(form.igst) || 0) / 100)
  return { ...form, lines, totalPayableAmount: Math.round(total * 100) / 100 }
}

const toLineForm = (line: OutsourcingOrderItem, fallbackMaterials: SubAssemblyMaterial[] = []): LineForm => ({
  key: line.id || crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  productId: line.productId || '',
  productNo: line.productNo || '',
  productName: line.productName || '',
  subAssemblyId: line.subAssemblyId || '',
  subAssemblyCode: line.subAssemblyCode || '',
  subAssemblyName: line.subAssemblyName || '',
  description: line.description || '',
  revision: line.revision || '',
  quantity: line.quantity != null ? Number(line.quantity) : null,
  unit: line.unit || '',
  requiredDate: line.requiredDate || '',
  note: line.note || '',
  unitPrice: line.unitPrice != null ? Number(line.unitPrice) : null,
  discount: line.discount != null ? Number(line.discount) : null,
  taxableAmount: line.taxableAmount != null ? Number(line.taxableAmount) : null,
  materials: snapshotMaterials(line.materials?.length ? line.materials : fallbackMaterials),
})

export default function OutsourcingPage() {
  const can = useAuthStore((s) => s.can)
  const { getName } = useFeatureNames()
  const { suppliers, fetchSuppliers } = useMaterialStore()
  const [orders, setOrders] = useState<OutsourcingOrder[]>([])
  const [products, setProducts] = useState<ProductDetail[]>([])
  const [subAssemblies, setSubAssemblies] = useState<SubAssembly[]>([])
  const [poTerms, setPoTerms] = useState<POTerm[]>([])
  const [company, setCompany] = useState<Company | null>(null)
  const [lastPurchases, setLastPurchases] = useState<Record<string, LastOutsourcingPurchase>>({})
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [form, setForm] = useState<FormData>(emptyForm)
  const [errors, setErrors] = useState<Errors>({})
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const del = useDeleteConfirmation({ service: 'materials', model: 'outsourcingorder', recordName: 'Outsourcing Order', recordType: 'Outsourcing Order' })

  const loadOrders = useCallback(() => {
    api.getOutsourcingOrders({ limit: '500' })
      .then((res) => setOrders(res.data || []))
      .catch(() => toast.error('Failed to load outsourcing orders'))
  }, [])

  useEffect(() => {
    fetchSuppliers()
    loadOrders()
    api.withPickerFallback(api.getPOTerms(), api.getPOTermOptions as unknown as () => Promise<POTerm[]>).then((rows) => setPoTerms(rows)).catch(() => {})
    api.getCompany().then((c) => setCompany(c)).catch(() => {})
    api.getProducts({ limit: '1000' }).then((res) => setProducts(res.data || [])).catch(() => {})
    api.getSubAssemblies({ limit: '2000' }).then((res) => setSubAssemblies(res.data || [])).catch(() => {})
  }, [fetchSuppliers, loadOrders])

  const supplierOpts = suppliers.filter((s) => s.isSupplierActive).map((s) => ({ value: s.id, label: `${s.supplierName} (${s.supplierId})` }))
  const productOpts = products.map((p) => ({ value: p.id, label: `${p.productNo} - ${p.name}` }))
  const subAssemblyOptsFor = (productId: string) => subAssemblies
    .filter((s) => !productId || s.productId === productId)
    .map((s) => ({ value: s.id, label: `${s.code} - ${s.name}` }))

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    const applyDateFilter = dateFrom && dateTo
    return orders.filter((order) =>
      (!applyDateFilter || inDateRange(order.poDate || order.createdAt, dateFrom, dateTo)) &&
      (!q ||
        order.outsourcingPoNumber.toLowerCase().includes(q) ||
        (order.supplier?.name || '').toLowerCase().includes(q))
    )
  }, [orders, search, dateFrom, dateTo])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const lineSubAssemblySignature = useMemo(
    () => [...new Set(form.lines.map((line) => line.subAssemblyId).filter(Boolean))].sort().join(','),
    [form.lines]
  )

  useEffect(() => {
    if (!showForm || !lineSubAssemblySignature) return
    let cancelled = false
    const timer = setTimeout(() => {
      api.getLastOutsourcingPurchases(lineSubAssemblySignature.split(','), editId)
        .then((rows) => {
          if (cancelled) return
          setLastPurchases((prev) => {
            const next = { ...prev }
            for (const row of rows) next[row.subAssemblyId] = row
            return next
          })
        })
        .catch(() => {})
    }, 200)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [showForm, lineSubAssemblySignature, editId])

  function setVal<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      return key === 'cgst' || key === 'sgst' || key === 'igst' ? withTotals(next) : next
    })
    if (errors[key as string]) setErrors((prev) => { const next = { ...prev }; delete next[key as string]; return next })
  }

  function updateLine(key: string, patch: Partial<LineForm>) {
    setForm((prev) => withTotals({ ...prev, lines: prev.lines.map((line) => line.key === key ? { ...line, ...patch } : line) }))
    if (errors.lines) setErrors((prev) => { const next = { ...prev }; delete next.lines; return next })
  }

  function handleProductChange(lineKey: string, productId: string) {
    const product = products.find((p) => p.id === productId)
    updateLine(lineKey, {
      productId,
      productNo: product?.productNo || '',
      productName: product?.name || '',
      subAssemblyId: '', subAssemblyCode: '', subAssemblyName: '', description: '', revision: '', materials: [],
    })
  }

  function handleSubAssemblyChange(lineKey: string, subAssemblyId: string) {
    const subAssembly = subAssemblies.find((s) => s.id === subAssemblyId)
    updateLine(lineKey, {
      subAssemblyId,
      subAssemblyCode: subAssembly?.code || '',
      subAssemblyName: subAssembly?.name || '',
      description: subAssembly?.name || '',
      revision: subAssembly?.revision || '',
      materials: snapshotMaterials(subAssembly?.materials || []),
    })
  }

  function openCreate() {
    const defaultTerms = poTerms.filter((t) => t.isDefault).map((t) => t.id)
    const parts = (company?.address || '').split(',').map((part) => part.trim())
    setForm(withTotals({
      ...emptyForm(),
      selectedTermIds: defaultTerms,
      shippingAddressLine1: parts[0] || '',
      shippingAddressLine2: parts[1] || '',
      shippingAddressLine3: parts[2] || '',
      shippingAddressLine4: parts.slice(3).join(', ') || '',
      shippingState: company?.state || '',
      shippingGstin: company?.gstNumber || '',
    }))
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(order: OutsourcingOrder) {
    const lines = order.lines || order.items || []
    setForm(withTotals({
      outsourcingPoNumber: order.outsourcingPoNumber,
      poDate: order.poDate || today(),
      supplierId: order.supplierId,
      supplierReference: order.supplierReference || '',
      supplierReferenceDate: order.supplierReferenceDate || '',
      currency: order.currency || 'Rs',
      selectedTermIds: (order.termSelections || []).map((term) => term.termId),
      lines: lines.length
        ? lines.map((line) => toLineForm(line, subAssemblies.find((subAssembly) => subAssembly.id === line.subAssemblyId)?.materials || []))
        : [emptyLine()],
      cgst: order.cgst != null ? Number(order.cgst) : null,
      sgst: order.sgst != null ? Number(order.sgst) : null,
      igst: order.igst != null ? Number(order.igst) : null,
      totalPayableAmount: order.totalPayableAmount != null ? Number(order.totalPayableAmount) : null,
      sameBillingShipping: order.sameBillingShipping ?? true,
      shippingAddressLine1: order.shippingAddressLine1 || '',
      shippingAddressLine2: order.shippingAddressLine2 || '',
      shippingAddressLine3: order.shippingAddressLine3 || '',
      shippingAddressLine4: order.shippingAddressLine4 || '',
      shippingState: order.shippingState || '',
      shippingStateCode: order.shippingStateCode || '',
      shippingGstin: order.shippingGstin || '',
      deliveryNote: order.deliveryNote || '',
      transportMode: order.transportMode || '',
      paymentTerms: order.paymentTerms || '',
    }))
    setErrors({})
    setEditId(order.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(order: OutsourcingOrder) {
    openEdit(order)
    setMode('view')
  }

  function validate() {
    const next: Errors = {}
    if (!form.supplierId) next.supplierId = 'Supplier Name is required'
    if (!form.outsourcingPoNumber.trim()) next.outsourcingPoNumber = 'Outsourcing PO Order No is required'
    const lineErrors: string[] = []
    form.lines.forEach((line, index) => {
      if (!line.productId) lineErrors.push(`Line ${index + 1}: Product is required`)
      if (!line.subAssemblyId) lineErrors.push(`Line ${index + 1}: Sub Assy is required`)
      if (!line.quantity || Number(line.quantity) <= 0) lineErrors.push(`Line ${index + 1}: Quantity is required`)
    })
    if (lineErrors.length) next.lines = lineErrors.join('; ')
    return next
  }

  async function handleSave(status?: 'draft' | 'approved') {
    const validation = validate()
    setErrors(validation)
    if (Object.keys(validation).length) return
    setSaving(true)
    try {
      const payload = {
        outsourcingPoNumber: form.outsourcingPoNumber,
        supplierId: form.supplierId,
        poDate: form.poDate || null,
        supplierReference: form.supplierReference || null,
        supplierReferenceDate: form.supplierReferenceDate || null,
        currency: form.currency || 'Rs',
        status: status || 'approved',
        cgst: form.cgst ?? 0,
        sgst: form.sgst ?? 0,
        igst: form.igst ?? 0,
        totalPayableAmount: form.totalPayableAmount ?? 0,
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
        paymentTerms: form.paymentTerms || null,
        items: form.lines.map((line) => ({
          productId: line.productId,
          productNo: line.productNo || null,
          productName: line.productName || null,
          subAssemblyId: line.subAssemblyId,
          subAssemblyCode: line.subAssemblyCode || null,
          subAssemblyName: line.subAssemblyName || null,
          description: line.description || null,
          revision: line.revision || null,
          quantity: Number(line.quantity) || 0,
          unit: line.unit || null,
          requiredDate: line.requiredDate || null,
          note: line.note || null,
          unitPrice: line.unitPrice != null ? Number(line.unitPrice) : null,
          discount: Number(line.discount) || 0,
          taxableAmount: line.taxableAmount != null ? Number(line.taxableAmount) : null,
          materials: line.materials.map((material) => ({
            partId: material.partId || null,
            partNo: material.partNo,
            partName: material.partName || null,
            revision: material.revision || null,
            make: material.make ?? null,
            manufacturingNo: material.manufacturingNo ?? null,
            quantityRequired: Number(material.quantityRequired) || 0,
            unit: material.unit || '',
            sequenceNo: material.sequenceNo ?? 0,
          })),
        })),
        termIds: form.selectedTermIds,
      }
      if (editId) await api.updateOutsourcingOrder(editId, payload)
      else await api.createOutsourcingOrder(payload)
      toast.success(editId ? 'Outsourcing order updated' : 'Outsourcing order created')
      setShowForm(false)
      loadOrders()
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save outsourcing order'))
    } finally {
      setSaving(false)
    }
  }

  async function acceptOrder(order: OutsourcingOrder) {
    try {
      await api.approveOutsourcingOrder(order.id)
      toast.success('Outsourcing order accepted')
      loadOrders()
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to accept outsourcing order'))
    }
  }

  async function handleDelete() {
    await del.confirmDelete(async (id) => {
      await api.deleteOutsourcingOrder(id)
      toast.success('Outsourcing order deleted')
      loadOrders()
    })
  }

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function printOrder(order: OutsourcingOrder) {
    const lines = order.lines || order.items || []
    const supplier = suppliers.find((s) => s.id === order.supplierId)
    const totalTaxable = lines.reduce((sum, line) => sum + (Number(line.taxableAmount) || 0), 0)
    const cgstAmount = totalTaxable * ((Number(order.cgst) || 0) / 100)
    const sgstAmount = totalTaxable * ((Number(order.sgst) || 0) / 100)
    const igstAmount = totalTaxable * ((Number(order.igst) || 0) / 100)
    const grandTotal = totalTaxable + cgstAmount + sgstAmount + igstAmount
    const rows = lines.map((line) => `<tr>
      <td>${line.productNo || '-'}<br><small>${line.productName || ''}</small></td>
      <td>${line.subAssemblyCode || '-'}<br><small>${line.subAssemblyName || ''}</small></td>
      <td>${line.description || '-'}</td>
      <td>${line.revision || '-'}</td>
      <td>${line.unit || '-'}</td>
      <td style="text-align:right">${fmtQty(line.quantity)}</td>
      <td style="text-align:right">${line.unitPrice != null ? Number(line.unitPrice).toFixed(2) : '-'}</td>
      <td style="text-align:right">${Number(line.discount) || 0}%</td>
      <td style="text-align:right">${line.taxableAmount != null ? Number(line.taxableAmount).toFixed(2) : '-'}</td>
      <td>${line.requiredDate || '-'}</td>
    </tr>`).join('')
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<!DOCTYPE html><html><head><title>${order.outsourcingPoNumber}</title>
      <style>
        body{font-family:Arial,Helvetica,sans-serif;padding:24px;color:#111;font-size:12px}
        h1{font-size:18px;margin:0 0 4px}.sub{color:#555;margin-bottom:16px}
        .meta{display:flex;flex-wrap:wrap;gap:8px 30px;margin-bottom:16px}.meta b{font-weight:600}
        table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:6px 8px;text-align:left}th{background:#eee}
        .totals{margin-top:14px;margin-left:auto;width:280px}.totals div{display:flex;justify-content:space-between;padding:3px 0}
        .totals .grand{border-top:2px solid #111;font-weight:700;margin-top:4px;padding-top:6px}
        .sign{display:flex;justify-content:space-between;margin-top:50px}.sign div{width:30%;border-top:1px solid #333;text-align:center;padding-top:6px}
      </style></head><body>
      <h1>${company?.name || 'YOUR COMPANY'}</h1>
      <div class="sub">${company?.address || ''}</div>
      <h2>Outsourcing Purchase Order</h2>
      <div class="meta">
        <div><b>Outsourcing PO Order No:</b> ${order.outsourcingPoNumber}</div>
        <div><b>Date:</b> ${order.poDate || '-'}</div>
        <div><b>Supplier:</b> ${supplier?.supplierName || order.supplier?.name || '-'}</div>
        <div><b>Supplier Reference:</b> ${order.supplierReference || '-'}</div>
        <div><b>Currency:</b> ${order.currency || 'Rs'}</div>
      </div>
      <table><thead><tr><th>Product</th><th>Sub Assy</th><th>Description</th><th>Rev</th><th>Unit</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit Price</th><th style="text-align:right">Disc</th><th style="text-align:right">Taxable</th><th>Required Date</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="totals">
        <div><span>Taxable</span><span>${order.currency || 'Rs'} ${totalTaxable.toFixed(2)}</span></div>
        <div><span>CGST</span><span>${order.currency || 'Rs'} ${cgstAmount.toFixed(2)}</span></div>
        <div><span>SGST</span><span>${order.currency || 'Rs'} ${sgstAmount.toFixed(2)}</span></div>
        <div><span>IGST</span><span>${order.currency || 'Rs'} ${igstAmount.toFixed(2)}</span></div>
        <div class="grand"><span>Total Payable</span><span>${order.currency || 'Rs'} ${grandTotal.toFixed(2)}</span></div>
      </div>
      <div class="sign"><div>Prepared By</div><div>Approved By</div><div>Supplier Acceptance</div></div>
      ${docNoFooterHtml('material.outsourcing_order')}</body></html>`)
    win.document.close()
    win.print()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('outsourcing')}</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('outsourcing')}</h1><p className="text-sm text-text-muted mt-0.5">Outsourcing purchase order records</p></div>
            {can('OUTSOURCING_ORDERS_CREATE') && <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search outsourcing POs..."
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching outsourcing orders found' : 'No records yet. Click "Create New" to add an outsourcing order.'}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border">
                    <th className="px-3 py-2 text-left font-medium text-text-muted w-8"></th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Outsourcing PO Order No</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Supplier Name</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Items</th>
                    <th className="px-3 py-2 text-left font-medium text-text-muted">Status</th>
                    <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {paged.map((order) => {
                      const lines = order.lines || order.items || []
                      const open = expandedKeys.has(order.id)
                      const totalOrdered = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0)
                      const totalReceived = lines.reduce((sum, line) => sum + (Number(line.received) || 0), 0)
                      const totalPending = lines.reduce((sum, line) => sum + (Number(line.pending) || 0), 0)
                      const totalTaxable = lines.reduce((sum, line) => sum + (Number(line.taxableAmount) || 0), 0)
                      return (
                        <Fragment key={order.id}>
                          <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(order.id)}>
                            <td className="px-3 py-2">
                              <button onClick={(event) => { event.stopPropagation(); toggleGroup(order.id) }} className="p-1 text-text-muted hover:text-primary rounded">
                                <ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                              </button>
                            </td>
                            <td className="px-3 py-2 text-text-primary font-medium">
                              {order.outsourcingPoNumber}
                              {order.status === 'draft' && <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-warning/15 text-warning">Draft</span>}
                            </td>
                            <td className="px-3 py-2 text-text-muted">{order.poDate || '-'}</td>
                            <td className="px-3 py-2 text-text-primary">{order.supplier?.name || '-'}</td>
                            <td className="px-3 py-2"><span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-medium">{lines.length} item{lines.length !== 1 ? 's' : ''}</span></td>
                            <td className="px-3 py-2">
                              {order.deliveryStatus === 'complete' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success/10 text-success">Completed</span>
                              ) : order.deliveryStatus === 'partial' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-warning/10 text-warning">Partial</span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-text-muted/10 text-text-muted">Open</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                                <button onClick={() => openView(order)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                                {order.status === 'draft' && can('OUTSOURCING_ORDERS_EDIT') && (
                                  <button onClick={() => openEdit(order)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                                )}
                                {order.status === 'draft' && can('OUTSOURCING_ORDERS_EDIT') && (
                                  <button onClick={() => acceptOrder(order)} className="p-1.5 text-text-muted hover:text-success rounded-lg hover:bg-sidebar-hover" title="Accept"><Check className="w-3.5 h-3.5" /></button>
                                )}
                                <button onClick={() => printOrder(order)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Print"><Printer className="w-3.5 h-3.5" /></button>
                                {can('OUTSOURCING_ORDERS_DELETE') && (
                                  <button onClick={() => del.openDeleteModal(order.id, order.outsourcingPoNumber)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                                )}
                              </div>
                            </td>
                          </tr>
                          {open && (
                            <tr>
                              <td colSpan={7} className="px-6 py-3 bg-surface-muted">
                                {lines.length ? (
                                  <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                    <thead><tr className="border-b border-border bg-surface">
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Product</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Sub Assy</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Rev</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Qty</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Unit Price</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Taxable</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Received</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Pending</th>
                                      <th className="px-3 py-2 text-left font-medium text-text-muted">Required Date</th>
                                    </tr></thead>
                                    <tbody className="divide-y divide-border">
                                      {lines.map((line) => {
                                        const materials = line.materials || []
                                        return (
                                          <Fragment key={line.id || `${line.subAssemblyId}-${line.productId}`}>
                                            <tr>
                                              <td className="px-3 py-2 text-text-primary">{line.productNo || '-'}<div className="text-text-muted text-[10px]">{line.productName || ''}</div></td>
                                              <td className="px-3 py-2 text-text-primary">{line.subAssemblyCode || '-'}<div className="text-text-muted text-[10px]">{line.subAssemblyName || ''}</div></td>
                                              <td className="px-3 py-2 text-text-muted">{line.description || '-'}</td>
                                              <td className="px-3 py-2 text-text-muted">{line.revision || '-'}</td>
                                              <td className="px-3 py-2 text-text-muted">{fmtQty(line.quantity)}{line.unit ? ` ${line.unit}` : ''}</td>
                                              <td className="px-3 py-2 text-text-muted">{line.unitPrice != null ? `${order.currency || 'Rs'} ${Number(line.unitPrice).toFixed(2)}` : '-'}</td>
                                              <td className="px-3 py-2 text-text-primary font-medium">{line.taxableAmount != null ? `${order.currency || 'Rs'} ${Number(line.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
                                              <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(line.received) || '-'}</td>
                                              <td className={`px-3 py-2 ${line.pending && Number(line.pending) > 0 ? 'text-error' : 'text-text-muted'}`}>{fmtQty(line.pending) || '-'}</td>
                                              <td className="px-3 py-2 text-text-muted">{line.requiredDate || '-'}</td>
                                            </tr>
                                            <tr>
                                              <td colSpan={10} className="px-3 pb-3 pt-0 bg-surface-muted">
                                                <div className="rounded-lg border border-border overflow-hidden">
                                                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-surface border-b border-border">
                                                    <span className="text-[10px] font-semibold text-text-primary">Linked Raw Materials</span>
                                                    <span className="text-[10px] text-text-muted">{materials.length} RM{materials.length === 1 ? '' : 's'}</span>
                                                  </div>
                                                  {materials.length ? (
                                                    <div className="overflow-x-auto">
                                                      <table className="w-full text-[11px]">
                                                        <thead>
                                                          <tr className="border-b border-border bg-surface-muted">
                                                            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">RM Part No</th>
                                                            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Name</th>
                                                            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Revision</th>
                                                            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Make</th>
                                                            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Manufacturing No</th>
                                                            <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Qty / Sub Assy</th>
                                                            <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Total Qty</th>
                                                            <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Unit</th>
                                                          </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-border">
                                                          {materials.map((material, materialIndex) => (
                                                            <tr key={`${material.partId || material.partNo}-${materialIndex}`}>
                                                              <td className="px-2.5 py-1.5 text-text-primary font-medium">{material.partNo}</td>
                                                              <td className="px-2.5 py-1.5 text-text-muted">{material.partName || '-'}</td>
                                                              <td className="px-2.5 py-1.5 text-text-muted">{material.revision || '-'}</td>
                                                              <td className="px-2.5 py-1.5 text-text-muted">{formatMake(material.make)}</td>
                                                              <td className="px-2.5 py-1.5 text-text-muted">{formatMake(material.manufacturingNo)}</td>
                                                              <td className="px-2.5 py-1.5 text-right text-text-muted">{fmtQty(material.quantityRequired)}</td>
                                                              <td className="px-2.5 py-1.5 text-right text-text-primary font-medium">{fmtQty((Number(material.quantityRequired) || 0) * (Number(line.quantity) || 0))}</td>
                                                              <td className="px-2.5 py-1.5 text-text-muted">{material.unit || '-'}</td>
                                                            </tr>
                                                          ))}
                                                        </tbody>
                                                      </table>
                                                    </div>
                                                  ) : (
                                                    <p className="px-2.5 py-1.5 text-[11px] text-text-muted">No saved RM snapshot for this line.</p>
                                                  )}
                                                </div>
                                              </td>
                                            </tr>
                                          </Fragment>
                                        )
                                      })}
                                    </tbody>
                                    <tfoot><tr className="border-t border-border bg-surface-muted">
                                      <td colSpan={4} className="px-3 py-2 text-right font-medium text-text-muted">Totals</td>
                                      <td className="px-3 py-2 text-text-primary font-bold">{fmtQty(totalOrdered)}</td>
                                      <td></td>
                                      <td className="px-3 py-2 text-text-primary font-bold">{order.currency || 'Rs'} {totalTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                      <td className="px-3 py-2 text-text-primary font-bold">{fmtQty(totalReceived)}</td>
                                      <td className={`px-3 py-2 font-bold ${totalPending > 0 ? 'text-error' : 'text-text-muted'}`}>{fmtQty(totalPending)}</td>
                                      <td></td>
                                    </tr></tfoot>
                                  </table>
                                ) : <p className="text-xs text-text-muted py-2 text-center">No line items</p>}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1) }} />
            </>
          )}
        </CardContent>
      </Card>

      <SlidePanel
        mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={mode === 'create' ? 'Add Outsourcing Order' : mode === 'edit' ? 'Edit Outsourcing Order' : 'Outsourcing Order'}
        width="lg"
        footer={mode !== 'view' ? (
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button variant="secondary" loading={saving} onClick={() => handleSave('draft')}>Save as Draft</Button>
            <Button loading={saving} onClick={() => handleSave('approved')}>Save</Button>
          </div>
        ) : undefined}
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Header</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <SearchableSelect
                  id="outsourcingSupplier"
                  label="Supplier Name *"
                  placeholder={suppliers.length ? 'Type to search suppliers...' : 'No suppliers yet'}
                  options={supplierOpts}
                  value={form.supplierId}
                  onChange={(value) => setVal('supplierId', value)}
                  error={errors.supplierId}
                  maxResults={20}
                />
              </div>
              <Input id="outsourcingPoNumber" label="Outsourcing PO Order No *" placeholder="e.g. OPO-001" value={form.outsourcingPoNumber} onChange={(event) => setVal('outsourcingPoNumber', event.target.value)} error={errors.outsourcingPoNumber} />
              <Input id="outsourcingPoDate" label="Date" type="date" value={form.poDate} onChange={(event) => setVal('poDate', event.target.value)} />
              <Input id="outsourcingSupplierRef" label="Supplier Reference" placeholder="e.g. REF-001" value={form.supplierReference} onChange={(event) => setVal('supplierReference', event.target.value)} />
              <Input id="outsourcingSupplierRefDate" label="Supplier Reference Date" type="date" value={form.supplierReferenceDate} onChange={(event) => setVal('supplierReferenceDate', event.target.value)} />
              <Select id="outsourcingCurrency" label="Currency" options={currencies} value={form.currency} onChange={(event) => setVal('currency', event.target.value)} />
              <div className="col-span-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.sameBillingShipping} onChange={(event) => setVal('sameBillingShipping', event.target.checked)} className="w-4 h-4 accent-[var(--color-primary)]" />
                  <span className="text-xs text-text-primary font-medium">Billing and Shipping address are same</span>
                </label>
              </div>
              {form.sameBillingShipping && company ? (
                <div className="col-span-2 p-3 rounded-lg border border-border bg-surface-muted text-xs text-text-muted space-y-1">
                  <p className="font-medium text-text-primary">{company.name || 'Company Name'}</p>
                  {company.address && <p>{company.address}</p>}
                  {company.state && <p>State: {company.state}</p>}
                  {company.gstNumber && <p>GSTIN: {company.gstNumber}</p>}
                </div>
              ) : !form.sameBillingShipping ? (
                <>
                  <Input id="outsourcingShipAddr1" label="Shipping Address Line 1" value={form.shippingAddressLine1} onChange={(event) => setVal('shippingAddressLine1', event.target.value)} />
                  <Input id="outsourcingShipAddr2" label="Shipping Address Line 2" value={form.shippingAddressLine2} onChange={(event) => setVal('shippingAddressLine2', event.target.value)} />
                  <Input id="outsourcingShipAddr3" label="Shipping Address Line 3" value={form.shippingAddressLine3} onChange={(event) => setVal('shippingAddressLine3', event.target.value)} />
                  <Input id="outsourcingShipAddr4" label="Shipping Address Line 4" value={form.shippingAddressLine4} onChange={(event) => setVal('shippingAddressLine4', event.target.value)} />
                  <Input id="outsourcingShipState" label="State" value={form.shippingState} onChange={(event) => setVal('shippingState', event.target.value)} />
                  <Input id="outsourcingShipStateCode" label="State Code" value={form.shippingStateCode} onChange={(event) => setVal('shippingStateCode', event.target.value)} />
                  <Input id="outsourcingShipGstin" label="GSTIN" value={form.shippingGstin} onChange={(event) => setVal('shippingGstin', event.target.value)} />
                </>
              ) : null}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">Shipping & Delivery</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="outsourcingTransportMode" label="Mode of Dispatch" placeholder="e.g. Road Transport" value={form.transportMode} onChange={(event) => setVal('transportMode', event.target.value)} />
              <Input id="outsourcingPaymentTerms" label="Payment Terms" placeholder="e.g. Net 30 Days" value={form.paymentTerms} onChange={(event) => setVal('paymentTerms', event.target.value)} />
              <div className="col-span-2">
                <Input id="outsourcingDeliveryNote" label="Delivery Note" placeholder="e.g. Notify Store Manager on arrival" value={form.deliveryNote} onChange={(event) => setVal('deliveryNote', event.target.value)} />
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Line Items</h3>
              {mode !== 'view' && <Button variant="secondary" size="sm" onClick={() => setForm((prev) => withTotals({ ...prev, lines: [...prev.lines, emptyLine()] }))}><Plus className="w-3.5 h-3.5 mr-1" />Add Item</Button>}
            </div>
            {errors.lines && <p className="text-sm text-error mb-2">{errors.lines}</p>}
            <div className="space-y-3">
              {form.lines.map((line, index) => {
                const last = lastPurchases[line.subAssemblyId]
                const previousPrice = last?.unitPrice != null
                  ? `${form.currency || 'Rs'} ${Number(last.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${last.unit ? `/${last.unit}` : ''}`
                  : ''
                return (
                  <div key={line.key} className="p-3 rounded-lg border border-border bg-background/50 relative">
                    {form.lines.length > 1 && mode !== 'view' && (
                      <button onClick={() => setForm((prev) => withTotals({ ...prev, lines: prev.lines.filter((item) => item.key !== line.key) }))} className="absolute top-2 right-2 p-1 text-text-muted hover:text-error rounded"><X className="w-3.5 h-3.5" /></button>
                    )}
                    <div className="text-xs text-text-muted mb-2 font-medium">Item #{index + 1}</div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                      <div className="col-span-2">
                        <SearchableSelect
                          id={`outsourcing-product-${line.key}`}
                          label="Product *"
                          placeholder={products.length ? 'Type to search products...' : 'No products yet'}
                          options={productOpts}
                          value={line.productId}
                          onChange={(value) => handleProductChange(line.key, value)}
                          maxResults={20}
                          entity="product"
                        />
                      </div>
                      <div className="col-span-2">
                        <SearchableSelect
                          id={`outsourcing-subassembly-${line.key}`}
                          label="Sub Assy *"
                          placeholder={line.productId ? 'Type to search sub assemblies...' : 'Select a product first'}
                          options={subAssemblyOptsFor(line.productId)}
                          value={line.subAssemblyId}
                          onChange={(value) => handleSubAssemblyChange(line.key, value)}
                          maxResults={20}
                          entity="subassembly"
                          disabled={!line.productId}
                        />
                      </div>
                      <Input id={`outsourcing-desc-${line.key}`} label="Description" value={line.description} onChange={(event) => updateLine(line.key, { description: event.target.value })} />
                      <Input id={`outsourcing-rev-${line.key}`} label="Revision" value={line.revision} onChange={(event) => updateLine(line.key, { revision: event.target.value.toUpperCase() })} />
                      <Input id={`outsourcing-qty-${line.key}`} label="Quantity *" type="number" step="0.0001" min="0" value={line.quantity ?? ''} onChange={(event) => updateLine(line.key, { quantity: event.target.value ? parseFloat(event.target.value) : null })} />
                      <Select id={`outsourcing-unit-${line.key}`} label="Unit" options={UNIT_OPTIONS} placeholder="Select unit..." value={line.unit} onChange={(event) => updateLine(line.key, { unit: event.target.value })} />
                      <Input id={`outsourcing-last-po-${line.key}`} label="Last Outsourcing PO No" placeholder="No previous purchase" value={last?.outsourcingPoNumber || ''} readOnly />
                      <Input id={`outsourcing-last-price-${line.key}`} label="Previous Price" placeholder="No previous purchase" value={previousPrice} readOnly />
                      <Input id={`outsourcing-price-${line.key}`} label="Unit Price" type="number" min="0" value={line.unitPrice ?? ''} onChange={(event) => updateLine(line.key, { unitPrice: event.target.value ? parseFloat(event.target.value) : null })} />
                      <Input id={`outsourcing-discount-${line.key}`} label="Discount %" type="number" min="0" value={line.discount ?? ''} onChange={(event) => updateLine(line.key, { discount: event.target.value ? parseFloat(event.target.value) : null })} />
                      <Input id={`outsourcing-taxable-${line.key}`} label="Taxable Amount" value={line.taxableAmount ?? ''} readOnly />
                      <Input id={`outsourcing-required-${line.key}`} label="Required Date" type="date" value={line.requiredDate} onChange={(event) => updateLine(line.key, { requiredDate: event.target.value })} />
                      <div className="col-span-2">
                        <Input id={`outsourcing-note-${line.key}`} label="Note" placeholder="Note for this item..." value={line.note} onChange={(event) => updateLine(line.key, { note: event.target.value })} />
                      </div>
                      <div className="col-span-2">
                        <div className="rounded-lg border border-border overflow-hidden">
                          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border">
                            <span className="text-[11px] font-semibold text-text-primary">Linked Raw Materials</span>
                            <span className="text-[10px] text-text-muted">{line.materials.length} RM{line.materials.length === 1 ? '' : 's'}</span>
                          </div>
                          {line.materials.length ? (
                            <div className="overflow-x-auto">
                              <table className="w-full text-[11px]">
                                <thead>
                                  <tr className="border-b border-border bg-surface">
                                    <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">RM Part No</th>
                                    <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Name</th>
                                    <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Revision</th>
                                    <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Make</th>
                                    <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Manufacturing No</th>
                                    <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Qty / Sub Assy</th>
                                    <th className="px-2.5 py-1.5 text-right font-medium text-text-muted">Total Qty</th>
                                    <th className="px-2.5 py-1.5 text-left font-medium text-text-muted">Unit</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {line.materials.map((material, materialIndex) => (
                                    <tr key={`${material.partId || material.partNo}-${materialIndex}`}>
                                      <td className="px-2.5 py-1.5 text-text-primary font-medium">{material.partNo}</td>
                                      <td className="px-2.5 py-1.5 text-text-muted">{material.partName || '-'}</td>
                                      <td className="px-2.5 py-1.5 text-text-muted">{material.revision || '-'}</td>
                                      <td className="px-2.5 py-1.5 text-text-muted">{formatMake(material.make)}</td>
                                      <td className="px-2.5 py-1.5 text-text-muted">{formatMake(material.manufacturingNo)}</td>
                                      <td className="px-2.5 py-1.5 text-right text-text-muted">{fmtQty(material.quantityRequired)}</td>
                                      <td className="px-2.5 py-1.5 text-right text-text-primary font-medium">{fmtQty((Number(material.quantityRequired) || 0) * (Number(line.quantity) || 0))}</td>
                                      <td className="px-2.5 py-1.5 text-text-muted">{material.unit || '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p className="px-3 py-2 text-[11px] text-text-muted">
                              {line.subAssemblyId ? 'No linked raw materials found for this Sub Assy.' : 'Select a Sub Assy to load its linked raw materials.'}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-text-primary mb-3">GST & Total</h3>
            <div className="grid grid-cols-3 gap-x-4 gap-y-3">
              <Input id="outsourcingCgst" label="CGST %" type="number" min="0" value={form.cgst ?? ''} onChange={(event) => setVal('cgst', event.target.value ? parseFloat(event.target.value) : 0)} />
              <Input id="outsourcingSgst" label="SGST %" type="number" min="0" value={form.sgst ?? ''} onChange={(event) => setVal('sgst', event.target.value ? parseFloat(event.target.value) : 0)} />
              <Input id="outsourcingIgst" label="IGST %" type="number" min="0" value={form.igst ?? ''} onChange={(event) => setVal('igst', event.target.value ? parseFloat(event.target.value) : 0)} />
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
                {poTerms.filter((term) => form.selectedTermIds.includes(term.id)).map((term, index) => (
                  <div key={term.id} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-surface">
                    <span className="text-xs font-medium text-text-muted mt-0.5">{index + 1}.</span>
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
                      onChange={() => setForm((prev) => ({
                        ...prev,
                        selectedTermIds: prev.selectedTermIds.includes(term.id)
                          ? prev.selectedTermIds.filter((id) => id !== term.id)
                          : [...prev.selectedTermIds, term.id],
                      }))}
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
