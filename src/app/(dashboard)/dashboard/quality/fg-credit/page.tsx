'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Trash2, AlertTriangle, PackageCheck, CheckCircle, Clock, ArrowRight } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { useFY } from '@/store/fyStore'
import { useProductionStore } from '@/store/productionStore'
import { useSalesStore } from '@/store/salesStore'
import { fmtQty, inDateRange } from '@/lib/utils'
import { getFGCredits, createFGCredit, updateFGCredit, deleteFGCredit, creditFromFinalInspection, getFinalInspections, getNextFgCreditNo } from '@/lib/api'
import type { FGCredit, FinalInspection } from '@/types'

const STATUS_OPTS = [
  { value: '', label: 'All Status' },
  { value: 'Draft', label: 'Draft' },
  { value: 'Credited', label: 'Credited' },
  { value: 'Cancelled', label: 'Cancelled' },
]

interface FormData {
  fgCreditNo: string
  date: string
  finalInspectionId: string
  inspectionNo: string
  workOrderBatchNumber: string
  workOrderId: string
  partNumber: string
  partNumberName: string
  revision: string
  customerName: string
  orderNumber: string
  quantityInspected: string
  quantityAccepted: string
  quantityCredited: string
  unit: string
  result: string
  inspectedBy: string
  status: string
  invoiceId: string
  remarks: string
}

type Errors = Partial<Record<keyof FormData, string>>

const emptyForm: FormData = {
  fgCreditNo: '', date: '', finalInspectionId: '', inspectionNo: '',
  workOrderBatchNumber: '', workOrderId: '', partNumber: '', partNumberName: '',
  revision: '', customerName: '', orderNumber: '', quantityInspected: '',
  quantityAccepted: '', quantityCredited: '', unit: '', result: '',
  inspectedBy: '', status: 'Draft', invoiceId: '', remarks: '',
}

export default function FGCreditPage() {
  const { start: fyStart, end: fyEnd } = useFY()
  const { getName } = useFeatureNames()
  const { batches, fetchBatches } = useProductionStore()
  const { saleInvoices, fetchSaleInvoices } = useSalesStore()

  const [credits, setCredits] = useState<FGCredit[]>([])
  const [finalInspections, setFinalInspections] = useState<FinalInspection[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [showForm, setShowForm] = useState(false)
  const [mode, setMode] = useState<'create' | 'edit' | 'view'>('create')
  const [editId, setEditId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  async function fetchData() {
    setLoading(true)
    try {
      const [creditsRes, inspectionsRes] = await Promise.all([
        getFGCredits({ limit: '500' }),
        getFinalInspections({ limit: '500' }),
      ])
      setCredits(Array.isArray(creditsRes.data) ? creditsRes.data : [])
      setFinalInspections(Array.isArray(inspectionsRes.data) ? inspectionsRes.data : [])
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to load data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData(); fetchBatches(); fetchSaleInvoices() }, [])

  const pendingInspections = useMemo(() => {
    const creditedFiIds = new Set(credits.map((c) => c.finalInspectionId).filter(Boolean))
    return finalInspections.filter(
      (fi) =>
        fi.status === 'Completed' &&
        (fi.result === 'Accepted' || fi.result === 'Conditional') &&
        !creditedFiIds.has(fi.id)
    )
  }, [finalInspections, credits])

  const stats = useMemo(() => {
    const totalCredits = credits.length
    const totalCredited = credits.reduce((sum, c) => sum + (c.quantityCredited || 0), 0)
    const totalAccepted = credits.reduce((sum, c) => sum + (c.quantityAccepted || 0), 0)
    const pendingQty = pendingInspections.reduce((sum, fi) => sum + (fi.quantityAccepted || 0), 0)
    return { totalCredits, totalCredited, totalAccepted, pendingQty }
  }, [credits, pendingInspections])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return credits.filter(
      (c) =>
        (!status || c.status === status) &&
        inDateRange(c.date, dateFrom || fyStart, dateTo || fyEnd) &&
        (!q ||
          c.fgCreditNo.toLowerCase().includes(q) ||
          (c.partNumber || '').toLowerCase().includes(q) ||
          (c.partNumberName || '').toLowerCase().includes(q) ||
          (c.workOrderBatchNumber || '').toLowerCase().includes(q) ||
          (c.customerName || '').toLowerCase().includes(q) ||
          (c.inspectionNo || '').toLowerCase().includes(q))
    )
  }, [credits, search, status, dateFrom, dateTo, fyStart, fyEnd])

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function validate(): Errors {
    const e: Errors = {}
    if (!form.date?.trim()) e.date = 'Date is required'
    if (!form.partNumber?.trim()) e.partNumber = 'Part Number is required'
    if (!form.quantityCredited?.trim()) e.quantityCredited = 'Credited Qty is required'
    const qty = Number(form.quantityCredited)
    if (form.quantityCredited && (isNaN(qty) || qty <= 0)) e.quantityCredited = 'Must be a positive number'
    if (form.quantityAccepted && form.quantityCredited) {
      const accepted = Number(form.quantityAccepted)
      if (qty > accepted) e.quantityCredited = 'Cannot exceed Accepted Qty'
    }
    return e
  }

  async function handleSave() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setSaving(true)
    try {
      const payload: Partial<FGCredit> = {
        fgCreditNo: form.fgCreditNo || undefined,
        date: form.date || null,
        finalInspectionId: form.finalInspectionId || null,
        inspectionNo: form.inspectionNo || null,
        workOrderBatchNumber: form.workOrderBatchNumber || null,
        workOrderId: form.workOrderId || null,
        partNumber: form.partNumber || null,
        partNumberName: form.partNumberName || null,
        revision: form.revision || null,
        customerName: form.customerName || null,
        orderNumber: form.orderNumber || null,
        quantityInspected: form.quantityInspected ? Number(form.quantityInspected) : null,
        quantityAccepted: form.quantityAccepted ? Number(form.quantityAccepted) : null,
        quantityCredited: Number(form.quantityCredited) || 0,
        unit: form.unit || null,
        result: form.result || null,
        inspectedBy: form.inspectedBy || null,
        status: form.status || 'Draft',
        invoiceId: form.invoiceId || null,
        remarks: form.remarks || null,
      }
      if (editId && mode === 'edit') {
        await updateFGCredit(editId, payload)
        toast.success('FG Credit updated')
      } else {
        await createFGCredit(payload)
        toast.success('FG Credit created')
      }
      setShowForm(false)
      fetchData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      await deleteFGCredit(deleteId)
      toast.success('FG Credit deleted')
      setDeleteId(null)
      fetchData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete')
    }
  }

  async function handleCreditFromInspection(fi: FinalInspection) {
    try {
      await creditFromFinalInspection(fi.id)
      toast.success(`FG Credit created from inspection ${fi.inspectionNo}`)
      fetchData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create credit')
    }
  }

  function openCreate() {
    setForm({ ...emptyForm, date: new Date().toISOString().slice(0, 10), status: 'Draft' })
    setErrors({})
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openView(item: FGCredit) {
    setForm({
      fgCreditNo: item.fgCreditNo, date: item.date || '',
      finalInspectionId: item.finalInspectionId || '', inspectionNo: item.inspectionNo || '',
      workOrderBatchNumber: item.workOrderBatchNumber || '', workOrderId: item.workOrderId || '',
      partNumber: item.partNumber || '', partNumberName: item.partNumberName || '',
      revision: item.revision || '', customerName: item.customerName || '',
      orderNumber: item.orderNumber || '', quantityInspected: item.quantityInspected != null ? String(item.quantityInspected) : '',
      quantityAccepted: item.quantityAccepted != null ? String(item.quantityAccepted) : '',
      quantityCredited: String(item.quantityCredited || 0),
      unit: item.unit || '', result: item.result || '', inspectedBy: item.inspectedBy || '',
      status: item.status, invoiceId: item.invoiceId || '', remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('view')
    setShowForm(true)
  }

  function openEdit(item: FGCredit) {
    setForm({
      fgCreditNo: item.fgCreditNo, date: item.date || '',
      finalInspectionId: item.finalInspectionId || '', inspectionNo: item.inspectionNo || '',
      workOrderBatchNumber: item.workOrderBatchNumber || '', workOrderId: item.workOrderId || '',
      partNumber: item.partNumber || '', partNumberName: item.partNumberName || '',
      revision: item.revision || '', customerName: item.customerName || '',
      orderNumber: item.orderNumber || '', quantityInspected: item.quantityInspected != null ? String(item.quantityInspected) : '',
      quantityAccepted: item.quantityAccepted != null ? String(item.quantityAccepted) : '',
      quantityCredited: String(item.quantityCredited || 0),
      unit: item.unit || '', result: item.result || '', inspectedBy: item.inspectedBy || '',
      status: item.status, invoiceId: item.invoiceId || '', remarks: item.remarks || '',
    })
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const editing = mode !== 'view'

  return (
    <div className="flex flex-col h-full p-4 gap-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Quality</span><span>/</span><span className="text-text-primary font-medium">{getName('fg_credit')}</span>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg" style={{ backgroundColor: '#0d3b6620' }}>
                <PackageCheck className="w-5 h-5" style={{ color: '#0d3b66' }} />
              </div>
              <div>
                <p className="text-[11px] text-text-muted">Total FG Credits</p>
                <p className="text-lg font-bold text-text-primary">{stats.totalCredits}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg" style={{ backgroundColor: '#b8860b20' }}>
                <CheckCircle className="w-5 h-5" style={{ color: '#b8860b' }} />
              </div>
              <div>
                <p className="text-[11px] text-text-muted">Total Credited (Qty)</p>
                <p className="text-lg font-bold text-text-primary">{fmtQty(stats.totalCredited)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg" style={{ backgroundColor: '#228b2220' }}>
                <CheckCircle className="w-5 h-5" style={{ color: '#228b22' }} />
              </div>
              <div>
                <p className="text-[11px] text-text-muted">Total Accepted (Qty)</p>
                <p className="text-lg font-bold text-text-primary">{fmtQty(stats.totalAccepted)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg" style={{ backgroundColor: '#daa52020' }}>
                <Clock className="w-5 h-5" style={{ color: '#daa520' }} />
              </div>
              <div>
                <p className="text-[11px] text-text-muted">Pending Credit (Qty)</p>
                <p className="text-lg font-bold text-text-primary">{fmtQty(stats.pendingQty)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {pendingInspections.length > 0 && (
        <div className="rounded-lg border p-4" style={{ backgroundColor: '#daa52015', borderColor: '#daa52040' }}>
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4" style={{ color: '#daa520' }} />
            <span className="text-xs font-semibold" style={{ color: '#b8860b' }}>
              Accepted Final Inspections Pending FG Credit ({pendingInspections.length})
            </span>
          </div>
          <div className="space-y-2">
            {pendingInspections.map((fi) => (
              <div key={fi.id} className="flex items-center justify-between bg-surface rounded-lg border border-border px-4 py-2.5">
                <div className="flex items-center gap-4 text-xs">
                  <span className="font-mono font-medium text-text-primary">{fi.inspectionNo}</span>
                  <span className="text-text-muted">|</span>
                  <span className="text-text-primary">{fi.partNumber || '-'}</span>
                  <span className="text-text-muted">|</span>
                  <span className="text-text-primary">Batch: {fi.workOrderBatchNumber}</span>
                  <span className="text-text-muted">|</span>
                  <span className="text-text-muted">Accepted: <span className="text-text-primary font-medium">{fmtQty(fi.quantityAccepted)}</span></span>
                  <span className="text-text-muted">|</span>
                  <span className="text-text-muted">{fi.date || '-'}</span>
                </div>
                <Button size="sm" onClick={() => handleCreditFromInspection(fi)}>
                  <ArrowRight className="w-3 h-3 mr-1" />Credit to FG
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-text-primary">{getName('fg_credit')}</h1>
            <p className="text-sm text-text-muted mt-0.5">Finished goods credited to inventory after final inspection</p>
          </div>
          <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder="Search credit no, part number, batch, customer..."
            searchValue={search}
            onSearchChange={setSearch}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onReset={() => { setSearch(''); setStatus(''); setDateFrom(''); setDateTo('') }}
            count={filtered.length}
          >
            <Select options={STATUS_OPTS} value={status} onChange={(e) => setStatus(e.target.value)} className="w-40" />
          </FilterBar>

          {paged.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching FG credits found' : 'No FG credits yet. Credit from a final inspection or create one manually.'}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-text-muted border-b border-border">
                      <th className="pb-2 pr-3">FG Credit No</th>
                      <th className="pb-2 pr-3">Date</th>
                      <th className="pb-2 pr-3">Part Number</th>
                      <th className="pb-2 pr-3">Product</th>
                      <th className="pb-2 pr-3">Batch</th>
                      <th className="pb-2 pr-3 text-right">Inspected Qty</th>
                      <th className="pb-2 pr-3 text-right">Accepted Qty</th>
                      <th className="pb-2 pr-3 text-right">Credited Qty</th>
                      <th className="pb-2 pr-3">Customer</th>
                      <th className="pb-2 pr-3">Status</th>
                      <th className="pb-2 pr-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map((item) => (
                      <tr key={item.id} className="border-b border-border/50 hover:bg-sidebar-hover/50">
                        <td className="py-2 pr-3 font-mono font-medium text-text-primary">{item.fgCreditNo}</td>
                        <td className="py-2 pr-3 text-text-muted">{item.date?.slice(0, 10) || '-'}</td>
                        <td className="py-2 pr-3 text-text-primary">{item.partNumber || '-'}</td>
                        <td className="py-2 pr-3 text-text-primary">
                          {item.partNumberName || '-'}
                          {item.revision && <span className="text-text-muted ml-1">(Rev {item.revision})</span>}
                        </td>
                        <td className="py-2 pr-3 text-text-primary">{item.workOrderBatchNumber || '-'}</td>
                        <td className="py-2 pr-3 text-right text-text-muted">{fmtQty(item.quantityInspected)}</td>
                        <td className="py-2 pr-3 text-right text-text-muted">{fmtQty(item.quantityAccepted)}</td>
                        <td className="py-2 pr-3 text-right font-medium text-text-primary">{fmtQty(item.quantityCredited)}</td>
                        <td className="py-2 pr-3 text-text-primary">{item.customerName || '-'}</td>
                        <td className="py-2 pr-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.status === 'Credited' ? 'bg-success/10 text-success' : item.status === 'Cancelled' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openView(item)} title="View"><Eye className="w-3.5 h-3.5" /></Button>
                            <Button variant="ghost" size="sm" onClick={() => openEdit(item)} title="Edit"><Pencil className="w-3.5 h-3.5" /></Button>
                            <Button variant="ghost" size="sm" onClick={() => setDeleteId(item.id)} title="Delete"><Trash2 className="w-3.5 h-3.5 text-error" /></Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination total={filtered.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} />
            </>
          )}
        </CardContent>
      </Card>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete FG Credit" footer={<div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button><Button variant="danger" onClick={handleDelete}>Delete</Button></div>}>
        <p className="text-xs text-text-muted">Are you sure you want to delete this FG Credit record? This action cannot be undone.</p>
      </Modal>

      <SlidePanel
        mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? (mode === 'view' ? 'View FG Credit' : 'Edit FG Credit') : 'Create FG Credit'}
        width="2xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>{mode === 'view' ? 'Close' : 'Cancel'}</Button>
            {mode !== 'view' && <Button onClick={handleSave} loading={saving}>{editId ? 'Update' : 'Create'}</Button>}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="fgcNo" label="FG Credit No" placeholder="Auto-generated" value={form.fgCreditNo} onChange={(e) => setVal('fgCreditNo', e.target.value)} disabled />
          <Input id="fgcDate" label="Date *" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} error={errors.date} disabled={!editing} />
          <Input id="fgcInspNo" label="Inspection No" placeholder="Linked inspection" value={form.inspectionNo} onChange={(e) => setVal('inspectionNo', e.target.value)} disabled />
          <Input id="fgcBatch" label="Batch / Work Order" placeholder="Batch number" value={form.workOrderBatchNumber} onChange={(e) => setVal('workOrderBatchNumber', e.target.value)} disabled={!editing} />
          <Input id="fgcPartNo" label="Part Number *" placeholder="Part number" value={form.partNumber} onChange={(e) => setVal('partNumber', e.target.value)} error={errors.partNumber} disabled={!editing} />
          <Input id="fgcPartName" label="Product Name" placeholder="Product name" value={form.partNumberName} onChange={(e) => setVal('partNumberName', e.target.value)} disabled={!editing} />
          <Input id="fgcRev" label="Revision" placeholder="Revision" value={form.revision} onChange={(e) => setVal('revision', e.target.value)} disabled={!editing} />
          <Input id="fgcCustomer" label="Customer" placeholder="Customer name" value={form.customerName} onChange={(e) => setVal('customerName', e.target.value)} disabled={!editing} />
          <Input id="fgcOrder" label="Order Number" placeholder="Order number" value={form.orderNumber} onChange={(e) => setVal('orderNumber', e.target.value)} disabled={!editing} />
          <Input id="fgcInspQty" label="Inspected Qty" placeholder="Quantity inspected" value={form.quantityInspected} onChange={(e) => setVal('quantityInspected', e.target.value)} disabled={!editing} />
          <Input id="fgcAccQty" label="Accepted Qty" placeholder="Quantity accepted" value={form.quantityAccepted} onChange={(e) => setVal('quantityAccepted', e.target.value)} disabled={!editing} />
          <Input id="fgcCredQty" label="Credited Qty *" placeholder="Quantity to credit" value={form.quantityCredited} onChange={(e) => setVal('quantityCredited', e.target.value)} error={errors.quantityCredited} disabled={!editing} />
          <Input id="fgcUnit" label="Unit" placeholder="Unit of measure" value={form.unit} onChange={(e) => setVal('unit', e.target.value)} disabled={!editing} />
          <Input id="fgcResult" label="Result" placeholder="Inspection result" value={form.result} onChange={(e) => setVal('result', e.target.value)} disabled={!editing} />
          <Input id="fgcInspBy" label="Inspected By" placeholder="Inspector name" value={form.inspectedBy} onChange={(e) => setVal('inspectedBy', e.target.value)} disabled={!editing} />
          <Select id="fgcStatus" label="Status" options={STATUS_OPTS.filter((o) => o.value)} value={form.status} onChange={(e) => setVal('status', e.target.value)} disabled={!editing} />
          <SearchableSelect
            id="fgcInvoice"
            label="Linked Sales Invoice"
            placeholder="Select invoice..."
            value={form.invoiceId}
            onChange={(val) => setVal('invoiceId', val as string)}
            options={saleInvoices.map((inv) => ({
              value: inv.id,
              label: `${inv.invoiceNumber} — ${inv.customerName}${inv.workOrderBatchNumber ? ` (Batch: ${inv.workOrderBatchNumber})` : ''}`,
            }))}
            disabled={!editing}
          />
          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-text-muted mb-1.5">Remarks</label>
            <textarea
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
              rows={3}
              placeholder="Any additional remarks..."
              value={form.remarks}
              onChange={(e) => setVal('remarks', e.target.value)}
              disabled={!editing}
            />
          </div>
        </div>
      </SlidePanel>
    </div>
  )
}
