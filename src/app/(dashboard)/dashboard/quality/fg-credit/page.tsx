'use client'

import { useState, useMemo, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Trash2, AlertTriangle, CheckCircle, Clock, ArrowRight } from 'lucide-react'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { toast } from '@/components/ui/Toast'
import { useFY } from '@/store/fyStore'
import { useProductionStore } from '@/store/productionStore'
import { useSalesStore } from '@/store/salesStore'
import { useAuthStore } from '@/store/authStore'
import { fmtQty, inDateRange } from '@/lib/utils'
import { getFGCredits, updateFGCredit, deleteFGCredit, creditFromFinalInspection, getFinalInspections, withPickerFallback, getFinalInspectionOptions } from '@/lib/api'
import type { FGCredit, FinalInspection } from '@/types'

const STATUS_OPTS = [
  { value: '', label: 'All Status' },
  { value: 'Credited', label: 'Credited' },
  { value: 'Verified', label: 'Verified' },
  { value: 'Invoiced', label: 'Invoiced' },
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
  const can = useAuthStore((s) => s.can)
  const router = useRouter()
  const { start: fyStart, end: fyEnd } = useFY()
  const { getName } = useFeatureNames()
  const { fetchBatches } = useProductionStore()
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
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [verifyItem, setVerifyItem] = useState<FGCredit | null>(null)
  const [verifyQty, setVerifyQty] = useState('')
  const [verifyRemarks, setVerifyRemarks] = useState('')
  const [verifySaving, setVerifySaving] = useState(false)

  async function fetchData() {
    setLoading(true)
    try {
      const [creditsRes, inspectionsRes] = await Promise.all([
        getFGCredits({ limit: '500' }),
        withPickerFallback(getFinalInspections({ limit: '500' }), getFinalInspectionOptions as unknown as () => Promise<FinalInspection[]>),
      ])
      setCredits(Array.isArray(creditsRes.data) ? creditsRes.data : [])
      setFinalInspections(Array.isArray(inspectionsRes) ? inspectionsRes : [])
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
        Number(fi.quantityAccepted || 0) > 0 &&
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

  function openVerify(item: FGCredit) {
    setVerifyItem(item)
    setVerifyQty(String(item.quantityCredited ?? ''))
    setVerifyRemarks(item.remarks || '')
  }

  async function handleVerify() {
    if (!verifyItem) return
    const qty = Number(verifyQty)
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error('Credited Qty must be a positive number')
      return
    }
    setVerifySaving(true)
    try {
      await updateFGCredit(verifyItem.id, {
        quantityCredited: qty,
        remarks: verifyRemarks.trim() || null,
        status: 'Verified',
      })
      toast.success(`FG Credit ${verifyItem.fgCreditNo} verified${qty !== Number(verifyItem.quantityCredited) ? ` — quantity updated to ${qty}` : ''}`)
      setVerifyItem(null)
      fetchData()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to verify')
    } finally {
      setVerifySaving(false)
    }
  }

  function handleMoveToInvoice(item: FGCredit) {
    router.push(`/dashboard/sales/sale-invoice?fgCredit=${item.id}`)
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
    setShowForm(true)
  }

  const linkedInvoiceNo = (item: FGCredit) =>
    item.invoiceId ? (saleInvoices.find((inv) => inv.id === item.invoiceId)?.invoiceNumber || 'Linked') : null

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
                <CheckCircle className="w-5 h-5" style={{ color: '#0d3b66' }} />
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
                {can('QUALITY_FINAL_CREATE') && (
                <Button size="sm" onClick={() => handleCreditFromInspection(fi)}>
                  <ArrowRight className="w-3 h-3 mr-1" />Credit to FG
                </Button>
                )}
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
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${item.status === 'Invoiced' ? 'bg-primary/10 text-primary' : item.status === 'Verified' ? 'bg-success/10 text-success' : item.status === 'Cancelled' ? 'bg-error/10 text-error' : 'bg-warning/10 text-warning'}`}>
                            {item.status}
                          </span>
                          {linkedInvoiceNo(item) && (
                            <span className="block text-[10px] text-text-muted mt-0.5 font-mono">{linkedInvoiceNo(item)}</span>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openView(item)} title="View"><Eye className="w-3.5 h-3.5" /></Button>
                            {can('QUALITY_FINAL_CREATE') && item.status === 'Credited' && !item.invoiceId && (
                            <Button variant="ghost" size="sm" onClick={() => openVerify(item)} title="Verify (adjust quantity / remarks)"><CheckCircle className="w-3.5 h-3.5 text-success" /></Button>
                            )}
                            {can('SALES_SALE_INVOICE_CREATE') && item.status === 'Verified' && !item.invoiceId && (
                            <Button variant="ghost" size="sm" onClick={() => handleMoveToInvoice(item)} title="Move to Invoice"><ArrowRight className="w-3.5 h-3.5 text-primary" /></Button>
                            )}
                            {can('QUALITY_FINAL_CREATE') && !item.invoiceId && (
                            <Button variant="ghost" size="sm" onClick={() => setDeleteId(item.id)} title="Delete"><Trash2 className="w-3.5 h-3.5 text-error" /></Button>
                            )}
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
        mode={verifyItem ? 'edit' : 'view'}
        open={showForm || !!verifyItem}
        onClose={() => { setShowForm(false); setVerifyItem(null) }}
        title={verifyItem ? `Verify FG Credit — ${verifyItem.fgCreditNo}` : 'View FG Credit'}
        width="2xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => { setShowForm(false); setVerifyItem(null) }}>{verifyItem ? 'Cancel' : 'Close'}</Button>
            {verifyItem && <Button onClick={handleVerify} loading={verifySaving}>Confirm Verify</Button>}
          </div>
        }
      >
        {verifyItem ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Input id="fgcNo" label="FG Credit No" value={verifyItem.fgCreditNo} disabled />
              <Input id="fgcDate" label="Date" type="date" value={verifyItem.date || ''} disabled />
              <Input id="fgcInspNo" label="Inspection No" value={verifyItem.inspectionNo || ''} disabled />
              <Input id="fgcBatch" label="Batch / Work Order" value={verifyItem.workOrderBatchNumber || ''} disabled />
              <Input id="fgcPartNo" label="Part Number" value={verifyItem.partNumber || ''} disabled />
              <Input id="fgcPartName" label="Product Name" value={verifyItem.partNumberName || ''} disabled />
              <Input id="fgcRev" label="Revision" value={verifyItem.revision || ''} disabled />
              <Input id="fgcCustomer" label="Customer" value={verifyItem.customerName || ''} disabled />
              <Input id="fgcOrder" label="Order Number" value={verifyItem.orderNumber || ''} disabled />
              <Input id="fgcInspQty" label="Inspected Qty" value={String(verifyItem.quantityInspected ?? '')} disabled />
              <Input id="fgcAccQty" label="Accepted Qty" value={String(verifyItem.quantityAccepted ?? '')} disabled />
              <Input id="fgcRejQty" label="Rejected Qty" value={String(verifyItem.quantityRejected ?? 0)} disabled />
              <Input id="fgcUnit" label="Unit" value={verifyItem.unit || ''} disabled />
              <Input id="fgcResult" label="Result" value={verifyItem.result || ''} disabled />
              <Input id="fgcInspBy" label="Inspected By" value={verifyItem.inspectedBy || ''} disabled />
              <Input id="fgcStatus" label="Status" value={verifyItem.status} disabled />
              <div className="col-span-2">
                <div className="grid grid-cols-2 gap-x-4">
                  <Input
                    id="fgcVerifyQty"
                    label="Credited Qty *"
                    type="number"
                    placeholder="Quantity to credit"
                    value={verifyQty}
                    onChange={(e) => setVerifyQty(e.target.value)}
                  />
                  <div>
                    <label className="block text-[11px] font-medium text-text-muted mb-1.5">Remarks</label>
                    <textarea
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                      rows={3}
                      placeholder="e.g. Rework done and moved"
                      value={verifyRemarks}
                      onChange={(e) => setVerifyRemarks(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-text-muted">Adjust the credited quantity if rework units were added, then confirm. After verification, use "Move to Invoice" to raise the sales invoice.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Input id="fgcNo" label="FG Credit No" placeholder="Auto-generated" value={form.fgCreditNo} disabled />
            <Input id="fgcDate" label="Date" type="date" value={form.date} disabled />
            <Input id="fgcInspNo" label="Inspection No" placeholder="Linked inspection" value={form.inspectionNo} disabled />
            <Input id="fgcBatch" label="Batch / Work Order" placeholder="Batch number" value={form.workOrderBatchNumber} disabled />
            <Input id="fgcPartNo" label="Part Number" placeholder="Part number" value={form.partNumber} disabled />
            <Input id="fgcPartName" label="Product Name" placeholder="Product name" value={form.partNumberName} disabled />
            <Input id="fgcRev" label="Revision" placeholder="Revision" value={form.revision} disabled />
            <Input id="fgcCustomer" label="Customer" placeholder="Customer name" value={form.customerName} disabled />
            <Input id="fgcOrder" label="Order Number" placeholder="Order number" value={form.orderNumber} disabled />
            <Input id="fgcInspQty" label="Inspected Qty" placeholder="Quantity inspected" value={form.quantityInspected} disabled />
            <Input id="fgcAccQty" label="Accepted Qty" placeholder="Quantity accepted" value={form.quantityAccepted} disabled />
            <Input id="fgcCredQty" label="Credited Qty" placeholder="Quantity to credit" value={form.quantityCredited} disabled />
            <Input id="fgcUnit" label="Unit" placeholder="Unit of measure" value={form.unit} disabled />
            <Input id="fgcResult" label="Result" placeholder="Inspection result" value={form.result} disabled />
            <Input id="fgcInspBy" label="Inspected By" placeholder="Inspector name" value={form.inspectedBy} disabled />
            <Input id="fgcStatus" label="Status" value={form.status} disabled />
            <Input id="fgcInvoice" label="Linked Sales Invoice" value={form.invoiceId ? (saleInvoices.find((inv) => inv.id === form.invoiceId)?.invoiceNumber || form.invoiceId) : 'Not invoiced'} disabled />
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">Remarks</label>
              <textarea
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-muted placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary"
                rows={3}
                value={form.remarks}
                disabled
              />
            </div>
          </div>
        )}
      </SlidePanel>
    </div>
  )
}
