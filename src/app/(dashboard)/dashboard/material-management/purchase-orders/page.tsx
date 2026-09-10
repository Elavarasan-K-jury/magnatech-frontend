'use client'

import { useState, useMemo, useCallback, useEffect, Fragment, useRef } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2, X, ChevronDown, Printer } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import * as api from '@/lib/api'
import type { MaterialPurchaseOrder, MaterialPurchaseOrderLine, POTerm } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'

interface LineForm {
  key: string; partNumber: string; description: string; revision: string; quantity: number | null; requiredDate: string; note: string
  unitPrice: number | null; discount: number | null; taxableAmount: number | null
}

interface FormData {
  poNumber: string; date: string; supplierId: string; supplierName: string
  supplierReference: string; supplierReferenceDate: string; currency: string
  selectedTermIds: string[]; lines: LineForm[]
  cgst: number | null; sgst: number | null; igst: number | null; totalPayableAmount: number | null
}
type Errors = Record<string, string>

const emptyLine = (): LineForm => ({
  key: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  partNumber: '', description: '', revision: '', quantity: null, requiredDate: '', note: '',
  unitPrice: null, discount: null, taxableAmount: null,
})

const today = () => new Date().toISOString().slice(0, 10)

const emptyForm: FormData = {
  poNumber: '', date: '', supplierId: '', supplierName: '',
  supplierReference: '', supplierReferenceDate: '', currency: '',
  selectedTermIds: [], lines: [emptyLine()],
  cgst: null, sgst: null, igst: null, totalPayableAmount: null,
}

const currencies = [
  { value: 'INR', label: 'INR' },
  { value: 'USD', label: 'USD' },
  { value: 'EUR', label: 'EUR' },
  { value: 'GBP', label: 'GBP' },
]

export default function PurchaseOrderPage() {
  const { getName } = useFeatureNames()
  const { suppliers, purchaseOrders, purchaseOrderLines, addPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, fetchSuppliers, fetchPurchaseOrders } = useMaterialStore()
  const { parts, fetchParts } = useEngineeringStore()
  const [poTerms, setPoTerms] = useState<POTerm[]>([])
  useEffect(() => {
    fetchSuppliers(); fetchPurchaseOrders(); fetchParts()
    api.getPOTerms().then((res) => setPoTerms(res.data as unknown as POTerm[])).catch(() => {})
  }, [])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm, date: today(), lines: [emptyLine()] })
  const [errors, setErrors] = useState<Errors>({})
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())

  const supplierOpts = suppliers.filter((s) => s.isSupplierActive).map((s) => ({ value: s.id, label: `${s.supplierName} (${s.supplierId})` }))

  const partOpts = parts.map((p) => ({ value: p.partNo, label: `${p.partNo} - ${p.name}` }))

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
    return (qty * unitPrice) * (1 - discountPct / 100)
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
    const defaultTermIds = poTerms.filter((t) => t.isDefault).map((t) => t.id)
    setForm({ ...emptyForm, date: today(), lines: [emptyLine()], selectedTermIds: defaultTermIds })
    setErrors({})
    setEditId(null)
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
      cgst: po.cgst ?? null, sgst: po.sgst ?? null, igst: po.igst ?? null, totalPayableAmount: po.totalPayableAmount ?? null,
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, partNumber: l.partNumber, description: l.description || '',
            revision: l.revision || '', quantity: l.quantity, requiredDate: l.requiredDate || '', note: l.note || '',
            unitPrice: l.unitPrice ?? null, discount: l.discount ?? null, taxableAmount: l.taxableAmount ?? null,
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
      cgst: po.cgst ?? null, sgst: po.sgst ?? null, igst: po.igst ?? null, totalPayableAmount: po.totalPayableAmount ?? null,
      lines: lines.length > 0
        ? lines.map((l) => ({
            key: l.id, partNumber: l.partNumber, description: l.description || '',
            revision: l.revision || '', quantity: l.quantity, requiredDate: l.requiredDate || '', note: l.note || '',
            unitPrice: l.unitPrice ?? null, discount: l.discount ?? null, taxableAmount: l.taxableAmount ?? null,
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
    const header = {
      poNumber: form.poNumber, date: form.date || null,
      supplierId: form.supplierId, supplierName: form.supplierName,
      supplierReference: form.supplierReference || null,
      supplierReferenceDate: form.supplierReferenceDate || null,
      currency: form.currency || null, notes: null,
      cgst: form.cgst || 0, sgst: form.sgst || 0, igst: form.igst || 0,
      totalPayableAmount: form.totalPayableAmount || 0,
      selectedTermIds: form.selectedTermIds,
      ...(status ? { status } : {}),
    }
    const lines = form.lines.map((l) => ({
      partNumber: l.partNumber, description: l.description || null,
      revision: l.revision || null, quantity: l.quantity!, requiredDate: l.requiredDate || null,
      note: l.note || null,
      unitPrice: l.unitPrice || null, discount: l.discount || 0, taxableAmount: l.taxableAmount || null,
    }))
    try {
      if (editId) {
        await updatePurchaseOrder(editId, { header, lines, termIds: form.selectedTermIds })
      } else {
        await addPurchaseOrder({ header, lines, termIds: form.selectedTermIds })
      }
      setShowForm(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deletePurchaseOrder(deleteId)
      setDeleteId(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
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
      const totalTaxable = prev.lines.reduce((sum, l) => sum + (l.taxableAmount || 0), 0)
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

  function handlePrint(po: MaterialPurchaseOrder) {
    const lines = purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id)
    const terms = poTerms.filter((t) => (po.selectedTermIds || []).includes(t.id))
    const cur = po.currency || 'Rs'
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(`<!DOCTYPE html><html><head><title>${po.poNumber}</title>
      <style>
        body{font-family:Arial,sans-serif;margin:20px;color:#1a1a2e}
        h1{font-size:20px;margin:0 0 4px}
        .header{display:flex;justify-content:space-between;border-bottom:2px solid #1a1a2e;padding-bottom:10px;margin-bottom:16px}
        .info{font-size:12px;color:#555}
        .info span{display:block;margin:2px 0}
        table{width:100%;border-collapse:collapse;font-size:11px;margin-top:10px}
        th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
        th{background:#f0f0f5;font-weight:600}
        .right{text-align:right}
        .total{font-weight:700;background:#f8f8fc}
        .section{margin-top:16px}
        .section h3{font-size:13px;margin:0 0 6px;color:#1a1a2e}
        .terms{font-size:11px;color:#444}
        .terms p{margin:3px 0}
        @media print{body{margin:10px}}
      </style></head><body>
      <div class="header">
        <div><h1>PURCHASE ORDER</h1><div class="info"><span>PO No: <b>${po.poNumber}</b></span><span>Date: ${po.date || '-'}</span></div></div>
        <div style="text-align:right"><div class="info"><span>Supplier: <b>${po.supplierName}</b></span><span>Ref: ${po.supplierReference || '-'}</span><span>Currency: ${cur}</span></div></div>
      </div>
      <table>
        <thead><tr><th>#</th><th>Part No</th><th>Description</th><th>Rev</th><th>Qty</th><th>Unit Price</th><th>Discount %</th><th class="right">Taxable</th></tr></thead>
        <tbody>${lines.map((l, i) => `<tr><td>${i + 1}</td><td>${l.partNumber}</td><td>${l.description || '-'}</td><td>${l.revision || '-'}</td><td>${l.quantity}</td><td class="right">${l.unitPrice != null ? Number(l.unitPrice).toFixed(2) : '-'}</td><td class="right">${l.discount != null && l.discount > 0 ? l.discount + '%' : '-'}</td><td class="right">${l.taxableAmount != null ? Number(l.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}</td></tr>`).join('')}
        <tr class="total"><td colspan="7" class="right">Total Taxable</td><td class="right">${lines.reduce((s, l) => s + (l.taxableAmount || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>
        </tbody>
      </table>
      <div class="section"><h3>GST</h3>
        <table style="width:auto;margin-top:4px">
          ${po.cgst ? `<tr><td>CGST @ ${po.cgst}%</td><td class="right">${cur} ${(lines.reduce((s, l) => s + (l.taxableAmount || 0), 0) * (po.cgst / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>` : ''}
          ${po.sgst ? `<tr><td>SGST @ ${po.sgst}%</td><td class="right">${cur} ${(lines.reduce((s, l) => s + (l.taxableAmount || 0), 0) * (po.sgst / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>` : ''}
          ${po.igst ? `<tr><td>IGST @ ${po.igst}%</td><td class="right">${cur} ${(lines.reduce((s, l) => s + (l.taxableAmount || 0), 0) * (po.igst / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>` : ''}
          <tr class="total"><td><b>Total Payable</b></td><td class="right"><b>${cur} ${Number(po.totalPayableAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</b></td></tr>
        </table>
      </div>
      ${terms.length > 0 ? `<div class="section"><h3>Terms & Conditions</h3><div class="terms">${terms.map((t, i) => `<p>${i + 1}. ${t.text}</p>`).join('')}</div></div>` : ''}
      </body></html>`)
    win.document.close()
    win.print()
  }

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
            <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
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
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {pagedGroups.map((group) => {
                    const open = expandedKeys.has(group.poNumber)
                    const latest = group.items[0]
                    const allLines = group.items.flatMap((po) => purchaseOrderLines.filter((l) => l.purchaseOrderId === po.id))
                    const status = latest.deliveryStatus || 'open'
                    return (
                      <Fragment key={group.poNumber}>
                        <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(group.poNumber)}>
                          <td className="px-3 py-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleGroup(group.poNumber) }} className="p-1 text-text-muted hover:text-primary rounded">
                              <ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} />
                            </button>
                          </td>
                          <td className="px-3 py-2 text-text-primary font-medium">{group.poNumber}</td>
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
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <button onClick={() => openView(latest)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                              <button onClick={() => openEdit(latest)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                              <button onClick={() => handlePrint(latest)} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Printer className="w-3.5 h-3.5" /></button>
                              <button onClick={() => setDeleteId(latest.id)} className="p-1.5 text-text-muted hover:text-error rounded-lg hover:bg-sidebar-hover"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={7} className="px-6 py-3 bg-surface-muted">
                              {allLines.length > 0 ? (
                                <table className="w-full text-xs border border-border rounded-lg overflow-hidden">
                                  <thead><tr className="border-b border-border bg-surface">
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Part No</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Revision</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Qty</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Unit Price</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Disc %</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Taxable</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Delivered</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Pending</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Required Date</th>
                                    <th className="px-3 py-2 text-left font-medium text-text-muted">Note</th>
                                  </tr></thead>
                                  <tbody className="divide-y divide-border">
                                    {allLines.map((line) => (
                                      <tr key={line.id} className="hover:bg-sidebar-hover transition-colors">
                                        <td className="px-3 py-2 text-text-primary font-medium">{line.partNumber}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.description || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.revision || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{fmtQty(line.quantity)}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.unitPrice != null ? `${latest.currency || 'Rs'} ${Number(line.unitPrice).toFixed(2)}` : '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{line.discount != null && line.discount > 0 ? `${line.discount}%` : '-'}</td>
                                        <td className="px-3 py-2 text-text-primary font-medium">{line.taxableAmount != null ? `${latest.currency || 'Rs'} ${Number(line.taxableAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}</td>
                                        <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(line.received) || '-'}</td>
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
                                    <td colSpan={6} className="px-3 py-2 text-right font-medium text-text-muted">Total Taxable</td>
                                    <td className="px-3 py-2 text-text-primary font-bold">{latest.currency || 'Rs'} {allLines.reduce((s, l) => s + (l.taxableAmount || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                    <td colSpan={4}></td>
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
                <Button variant="secondary" onClick={() => handleSave('draft')}>{editId ? 'Save as Draft' : 'Save as Draft'}</Button>
                <Button onClick={() => handleSave()}>Save</Button>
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
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-text-primary">Line Items</h3>
              <Button variant="secondary" size="sm" onClick={addLine}><Plus className="w-3.5 h-3.5 mr-1" />Add Item</Button>
            </div>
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
                        }}
                        maxResults={20}
                        entity="part"
                      />
                    </div>
                    <Input id={`line-desc-${line.key}`} label="Description" placeholder="Auto-filled from part" value={line.description} onChange={(e) => updateLine(line.key, 'description', e.target.value)} />
                    <Input id={`line-rev-${line.key}`} label="Revision" placeholder="e.g. A, B, 1, 2" value={line.revision} onChange={(e) => updateLine(line.key, 'revision', e.target.value.toUpperCase())} />
                    <Input id={`line-qty-${line.key}`} label="Quantity *" type="number" placeholder="e.g. 100" value={line.quantity ?? ''} onChange={(e) => {
                      const qty = e.target.value ? parseFloat(e.target.value) : null
                      updateLine(line.key, 'quantity', qty)
                      if (qty != null && line.unitPrice != null) {
                        updateLine(line.key, 'taxableAmount', calcTaxable(qty, line.unitPrice, line.discount || 0))
                      }
                      setTimeout(recalcTotal, 0)
                    }} />
                    <Input id={`line-unitprice-${line.key}`} label="Unit Price" type="number" placeholder="e.g. 10.00" value={line.unitPrice ?? ''} onChange={(e) => {
                      const up = e.target.value ? parseFloat(e.target.value) : null
                      updateLine(line.key, 'unitPrice', up)
                      if (up != null && line.quantity != null) {
                        updateLine(line.key, 'taxableAmount', calcTaxable(line.quantity, up, line.discount || 0))
                      }
                      setTimeout(recalcTotal, 0)
                    }} />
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
              <Input id="poCgst" label="CGST %" type="number" placeholder="e.g. 9" value={form.cgst ?? ''} onChange={(e) => { setVal('cgst', e.target.value ? parseFloat(e.target.value) : null); setTimeout(recalcTotal, 0) }} />
              <Input id="poSgst" label="SGST %" type="number" placeholder="e.g. 9" value={form.sgst ?? ''} onChange={(e) => { setVal('sgst', e.target.value ? parseFloat(e.target.value) : null); setTimeout(recalcTotal, 0) }} />
              <Input id="poIgst" label="IGST %" type="number" placeholder="e.g. 18" value={form.igst ?? ''} onChange={(e) => { setVal('igst', e.target.value ? parseFloat(e.target.value) : null); setTimeout(recalcTotal, 0) }} />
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

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Purchase Order" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this purchase order? All line items will also be deleted.</p>
      </Modal>
    </div>
  )
}
