'use client'

import { docNoFooterHtml } from '@/lib/documentSeries'

import { useState, useMemo, useEffect, useRef, Fragment } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SlidePanel } from '@/components/ui/SlidePanel'
import { Modal } from '@/components/ui/Modal'
import { useMaterialStore } from '@/store/materialStore'
import { useAuthStore } from '@/store/authStore'
import { FilterBar } from '@/components/ui/FilterBar'
import { Pagination } from '@/components/ui/Pagination'
import { Eye, Plus, Pencil, Printer, X, ChevronDown, FileText } from 'lucide-react'
import { inDateRange, fmtQty } from '@/lib/utils'
import { toast } from '@/components/ui/Toast'
import { getMaterialRequirements, withPickerFallback, getMaterialRequirementOptions, getOutsourcingRmPicklist, getRmPicklistIssueDetails, createRmPicklistIssue } from '@/lib/api'
import type { MaterialIssue, MaterialRequirement, OutsourcingOrder, RmPicklistIssueDetails } from '@/types'
import { useFeatureNames } from '@/hooks/useFeatureNames'
import { RmPicklistDeliveryChallanModal } from '@/components/material/RmPicklistDeliveryChallanModal'
import type { RmDeliveryChallanContext } from '@/components/material/RmPicklistDeliveryChallanModal'

interface IssueRow {
  key: string
  partNumber: string
  description: string
  requiredQty: number | null
  issuedQty: string
  mrRequirementId: string | null
  mrNumber: string | null
  make: string
  manufacturer: string
  heatCode: string
  issueType?: 'direct' | 'rm_picklist'
  outsourcingOrderLineMaterialId?: string | null
  outsourcingOrderLineId?: string | null
  subAssemblyId?: string | null
  subAssemblyCode?: string | null
  subAssemblyName?: string | null
  unit?: string | null
  balanceQty?: number | null
  unitPrice?: number | null
}

interface PreviewRow {
  partNumber: string
  description: string
  requiredQty: number | null
  issuedQty: number
  heatCode: string
  unit?: string | null
  unitPrice: number | null
  taxableValue: number
}

interface PreviewRecord {
  issueNo: string
  date: string
  mrNumber: string
  rmPicklistNumber?: string
  outsourcingPoNumber?: string
  remarks: string
  rows: PreviewRow[]
}

interface FormData {
  issueNo: string; date: string; mrNumber: string; remarks: string
  rmPicklistId: string; rmPicklistNumber: string; outsourcingPoNumber: string
}
type Errors = Partial<Record<keyof FormData, string>> & { rows?: string }

const emptyForm: FormData = {
  issueNo: '', date: '', mrNumber: '', remarks: '',
  rmPicklistId: '', rmPicklistNumber: '', outsourcingPoNumber: '',
}

const genKey = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

function money(value: number | null | undefined) {
  if (value == null) return '-'
  return `Rs ${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function errorMessage(err: unknown, fallback: string) {
  if (err && typeof err === 'object') {
    const e = err as { message?: string; response?: { data?: { message?: string } } }
    return e.response?.data?.message || e.message || fallback
  }
  return fallback
}

export default function MaterialIssuePage() {
  const can = useAuthStore((s) => s.can)
  const canViewRm = can('OUTSOURCING_RM_PICKLIST_VIEW')
  const { getName } = useFeatureNames()
  const { stockRegister, materialIssues, materialInwards, addMaterialIssue, updateMaterialIssue, fetchStockRegister, fetchMaterialIssues, fetchMaterialInwards } = useMaterialStore()
  const [tab, setTab] = useState<'direct' | 'rm_picklist'>('direct')
  const [rmPicklists, setRmPicklists] = useState<OutsourcingOrder[]>([])
  const [rmDetails, setRmDetails] = useState<RmPicklistIssueDetails | null>(null)
  const [rmLoading, setRmLoading] = useState(false)

  useEffect(() => { fetchStockRegister(); fetchMaterialInwards() }, [fetchStockRegister, fetchMaterialInwards])
  useEffect(() => {
    fetchMaterialIssues({
      issueType: tab === 'rm_picklist' ? 'rm_picklist' : 'direct',
      limit: '500',
    }).catch((err: unknown) => {
      toast.error(errorMessage(err, 'Failed to load material issues'))
    })
  }, [tab, fetchMaterialIssues])
  useEffect(() => {
    if (tab !== 'rm_picklist' || !canViewRm) return
    getOutsourcingRmPicklist({ limit: '200' })
      .then((res) => setRmPicklists(res.data || []))
      .catch((err: unknown) => {
        toast.error(errorMessage(err, 'Failed to load RM picklists'))
        setRmPicklists([])
      })
  }, [tab, canViewRm])

  const [requisitions, setRequisitions] = useState<MaterialRequirement[]>([])
  useEffect(() => {
    withPickerFallback(getMaterialRequirements(), getMaterialRequirementOptions as () => Promise<MaterialRequirement[]>)
      .then((rows) => setRequisitions(rows || []))
      .catch((err) => { toast.error('Failed to load material requisitions: ' + (err?.response?.data?.message || err?.message || 'Unknown error')); setRequisitions([]) })
  }, [])
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [form, setForm] = useState<FormData>({ ...emptyForm })
  const [errors, setErrors] = useState<Errors>({})
  const [rows, setRows] = useState<IssueRow[]>([])
  const [preview, setPreview] = useState<PreviewRecord | null>(null)
  const [dcContext, setDcContext] = useState<RmDeliveryChallanContext | null>(null)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  function toggleGroup(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const mrGroups = useMemo(() => {
    const map = new Map<string, MaterialRequirement[]>()
    requisitions.forEach((r) => {
      if (!r.mrNumber) return
      if (r.status === 'Issued') return
      const list = map.get(r.mrNumber) || []
      list.push(r)
      map.set(r.mrNumber, list)
    })
    return map
  }, [requisitions])
  const mrOpts = Array.from(mrGroups.entries()).map(([value, list]) => {
    const parts = list.map((r) => r.componentPartNo)
    const shown = parts.slice(0, 3).join(', ')
    const more = parts.length > 3 ? ` +${parts.length - 3} more` : ''
    return { value, label: `${value} (${parts.length} part${parts.length !== 1 ? 's' : ''}) - ${shown}${more}` }
  })

  const rmPicklistOpts = useMemo(() => rmPicklists.map((order) => {
    const lines = order.lines || order.items || []
    const rmCount = lines.reduce((sum, line) => sum + (line.materials || []).length, 0)
    return {
      value: order.id,
      label: `${order.rmPicklistNumber || '-'} - ${order.outsourcingPoNumber}${order.supplier?.name ? ` - ${order.supplier.name}` : ''} (${rmCount} RM)`,
    }
  }), [rmPicklists])

  const rmFormGroups = useMemo(() => {
    const map = new Map<string, { key: string; code: string; name: string; qty: number | null; rows: IssueRow[] }>()
    rows.forEach((row) => {
      const key = row.subAssemblyId || `${row.subAssemblyCode || ''}|${row.subAssemblyName || ''}` || 'unassigned'
      const line = rmDetails?.lines.find((item) => (
        row.subAssemblyId ? item.subAssemblyId === row.subAssemblyId : item.subAssemblyCode === row.subAssemblyCode
      ))
      const group = map.get(key) || {
        key,
        code: row.subAssemblyCode || '',
        name: row.subAssemblyName || '',
        qty: line?.quantity ?? null,
        rows: [],
      }
      group.rows.push(row)
      map.set(key, group)
    })
    return Array.from(map.values())
  }, [rows, rmDetails])

  const balanceStock = useMemo(() => {
    const map = new Map<string, number>()
    stockRegister.forEach((r) => {
      const key = `${r.partNumber}|${r.make || ''}|${r.manufacturer || ''}`
      const current = map.get(key) || 0
      map.set(key, current + (Number(r.currentStock) || 0))
    })
    return map
  }, [stockRegister])

  const stockOptions = useMemo(() => {
    const map = new Map<string, { make: string; manufacturer: string; stock: number }[]>()
    stockRegister.forEach((r) => {
      const list = map.get(r.partNumber) || []
      list.push({ make: r.make || '', manufacturer: r.manufacturer || '', stock: Number(r.currentStock) || 0 })
      map.set(r.partNumber, list)
    })
    return map
  }, [stockRegister])

  const latestHeatByPart = useMemo(() => {
    const map = new Map<string, string>()
    const inwards = materialInwards as unknown as Array<{
      createdAt?: string
      lines?: Array<{ partNumber?: string | null; heatCode?: string | null }>
    }>
    const sorted = [...inwards].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    for (const rec of sorted) {
      for (const l of rec.lines || []) {
        const pn = l.partNumber || ''
        if (pn && l.heatCode && !map.has(pn)) map.set(pn, l.heatCode)
      }
    }
    return map
  }, [materialInwards])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    return materialIssues.filter((i) => {
      const issueType = i.issueType || 'direct'
      const inTab = tab === 'rm_picklist' ? issueType === 'rm_picklist' : issueType !== 'rm_picklist'
      if (!inTab || !inDateRange(i.date, dateFrom, dateTo)) return false
      if (!q) return true
      return (
        i.issueNo.toLowerCase().includes(q) ||
        i.partNumber.toLowerCase().includes(q) ||
        (i.mrNumber || '').toLowerCase().includes(q) ||
        (i.rmPicklistNumber || '').toLowerCase().includes(q) ||
        (i.outsourcingPoNumber || '').toLowerCase().includes(q) ||
        (i.subAssemblyCode || '').toLowerCase().includes(q) ||
        (i.subAssemblyName || '').toLowerCase().includes(q) ||
        (i.heatCode || '').toLowerCase().includes(q) ||
        (i.description || '').toLowerCase().includes(q)
      )
    })
  }, [materialIssues, search, dateFrom, dateTo, tab])

  const groups = useMemo(() => {
    const map = new Map<string, MaterialIssue[]>()
    filtered.forEach((i) => {
      const list = map.get(i.issueNo) || []
      list.push(i)
      map.set(i.issueNo, list)
    })
    return Array.from(map.entries()).map(([key, records]) => ({ key, records }))
  }, [filtered])

  function validate(): Errors {
    const e: Errors = {}
    if (!form.issueNo.trim()) e.issueNo = 'Issue No is required'
    if (tab === 'rm_picklist') {
      if (!form.rmPicklistId) e.rows = 'Select an RM Picklist'
      else if (rows.length === 0) e.rows = 'No RM lines found for this RM Picklist'
      else if (!rows.some((r) => Number(r.issuedQty) > 0)) e.rows = 'Enter issued quantity for at least one RM'
      rows.forEach((r) => {
        const qty = Number(r.issuedQty)
        if (r.issuedQty !== '' && qty < 0) e.rows = 'Issued quantity cannot be negative'
        if (qty > 0 && r.balanceQty != null && qty > r.balanceQty) {
          e.rows = `Issued qty for ${r.partNumber} cannot exceed balance (${fmtQty(r.balanceQty)})`
        }
      })
      return e
    }
    if (rows.length === 0) e.rows = 'Select an MR Number to load parts'
    rows.forEach((r) => {
      const qty = Number(r.issuedQty)
      if (r.issuedQty === '' || !(qty > 0)) e.rows = 'Issued quantity must be greater than 0 for every part'
      if (r.requiredQty != null && qty > r.requiredQty) e.rows = `Issued qty for ${r.partNumber} cannot exceed required (${fmtQty(r.requiredQty)})`
    })
    return e
  }

  function openCreate() {
    setForm({ ...emptyForm })
    setErrors({})
    setRows([])
    setRmDetails(null)
    setEditId(null)
    setMode('create')
    setShowForm(true)
  }

  function openEdit(item: MaterialIssue) {
    if (item.issueType === 'rm_picklist') {
      setForm({
        issueNo: item.issueNo,
        date: item.date || '',
        mrNumber: '',
        remarks: item.remarks || '',
        rmPicklistId: item.outsourcingOrderId || '',
        rmPicklistNumber: item.rmPicklistNumber || '',
        outsourcingPoNumber: item.outsourcingPoNumber || '',
      })
      setRows([{
        key: genKey(),
        partNumber: item.partNumber,
        description: item.description || '',
        requiredQty: item.requiredQty != null ? Number(item.requiredQty) : null,
        issuedQty: String(item.quantityIssued),
        mrRequirementId: null,
        mrNumber: null,
        make: item.make || '',
        manufacturer: item.manufacturer || '',
        heatCode: item.heatCode || '',
        issueType: 'rm_picklist',
        outsourcingOrderLineMaterialId: item.outsourcingOrderLineMaterialId || null,
        outsourcingOrderLineId: item.outsourcingOrderLineId || null,
        subAssemblyId: item.subAssemblyId || null,
        subAssemblyCode: item.subAssemblyCode || null,
        subAssemblyName: item.subAssemblyName || null,
        unit: item.unit || null,
        balanceQty: null,
      }])
      setRmDetails(null)
    } else {
      const req = requisitions.find((r) => r.id === item.mrRequirementId)
      setForm({
        issueNo: item.issueNo, date: item.date || '',
        mrNumber: item.mrNumber || '', remarks: item.remarks || '',
        rmPicklistId: '', rmPicklistNumber: '', outsourcingPoNumber: '',
      })
      setRows([{
        key: genKey(),
        partNumber: item.partNumber,
        description: item.description || '',
        requiredQty: req ? Number(req.quantityTotal) : null,
        issuedQty: String(item.quantityIssued),
        mrRequirementId: item.mrRequirementId || null,
        mrNumber: item.mrNumber || null,
        make: item.make || '',
        manufacturer: item.manufacturer || '',
        heatCode: item.heatCode || '',
      }])
      setRmDetails(null)
    }
    setErrors({})
    setEditId(item.id)
    setMode('edit')
    setShowForm(true)
  }

  function openView(item: MaterialIssue) {
    openEdit(item)
    setMode('view')
  }

  function handleMrChange(val: string) {
    const list = mrGroups.get(val) || []
    const seen = new Set<string>()
    const unique = list.filter((r) => {
      if (seen.has(r.id)) return false
      seen.add(r.id)
      return true
    })
    setForm((prev) => ({ ...prev, mrNumber: val }))
    setRows(unique.map((r) => {
      const total = Number(r.quantityTotal) || 0
      const issued = Number(r.issuedQuantity ?? 0)
      return {
        key: genKey(),
        partNumber: r.componentPartNo,
        description: r.componentPartName || '',
        requiredQty: total,
        issuedQty: String(Math.max(0, total - issued)),
        mrRequirementId: r.id,
        mrNumber: val,
        make: '',
        manufacturer: '',
        heatCode: latestHeatByPart.get(r.componentPartNo) || '',
      }
    }))
    setErrors((prev) => { const n = { ...prev }; delete n.rows; return n })
  }

  async function handleRmPicklistChange(orderId: string) {
    setForm((prev) => ({
      ...prev,
      rmPicklistId: orderId,
      rmPicklistNumber: '',
      outsourcingPoNumber: '',
    }))
    setRows([])
    setRmDetails(null)
    if (!orderId) return

    setRmLoading(true)
    try {
      const details = await getRmPicklistIssueDetails(orderId)
      setRmDetails(details)
      setForm((prev) => ({
        ...prev,
        rmPicklistId: orderId,
        rmPicklistNumber: details.rmPicklistNumber || '',
        outsourcingPoNumber: details.outsourcingPoNumber || '',
      }))
      setRows(details.lines.flatMap((line) => line.materials.map((material) => {
        const stockRows = stockOptions.get(material.partNo) || []
        const rmMakes = Array.isArray(material.make) ? material.make.map(String) : []
        const defaultStock = stockRows.find((stock) => stock.make && rmMakes.includes(stock.make)) || stockRows[0]
        return {
          key: genKey(),
          partNumber: material.partNo,
          description: material.partName || '',
          requiredQty: material.totalRequired,
          issuedQty: material.balanceQty > 0 ? String(material.balanceQty) : '',
          mrRequirementId: null,
          mrNumber: null,
          make: defaultStock?.make || '',
          manufacturer: defaultStock?.manufacturer || '',
          heatCode: latestHeatByPart.get(material.partNo) || '',
          issueType: 'rm_picklist' as const,
          outsourcingOrderLineMaterialId: material.id,
          outsourcingOrderLineId: material.outsourcingOrderLineId,
          subAssemblyId: line.subAssemblyId,
          subAssemblyCode: line.subAssemblyCode || '',
          subAssemblyName: line.subAssemblyName || '',
          unit: material.unit || line.unit || '',
          balanceQty: material.balanceQty,
          unitPrice: material.unitPrice ?? null,
        }
      })))
      setErrors((prev) => {
        const next = { ...prev }
        delete next.rows
        delete next.rmPicklistId
        return next
      })
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to load RM picklist'))
      setRows([])
    } finally {
      setRmLoading(false)
    }
  }

  function removeRow(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key))
  }

  function setRowQty(key: string, value: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, issuedQty: value } : r)))
  }

  function setRowHeat(key: string, value: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, heatCode: value } : r)))
  }

  function refreshIssueList() {
    return fetchMaterialIssues({
      issueType: tab === 'rm_picklist' ? 'rm_picklist' : 'direct',
      limit: '500',
    })
  }

  async function doSave(): Promise<boolean> {
    if (savingRef.current) return false
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return false
    savingRef.current = true
    setSaving(true)
    try {
      if (editId) {
        const row = rows[0]
        await updateMaterialIssue(editId, {
          issueNo: form.issueNo, date: form.date || null,
          partNumber: row.partNumber, description: row.description || null,
          quantityIssued: Number(row.issuedQty), remarks: form.remarks || null,
          mrNumber: row.mrNumber || null, mrRequirementId: row.mrRequirementId,
          make: row.make || null, manufacturer: row.manufacturer || null,
          heatCode: row.heatCode?.trim() || null,
        })
        toast.success('Material issue updated')
        await refreshIssueList()
        return true
      }
      if (tab === 'rm_picklist') {
        await createRmPicklistIssue({
          issueNo: form.issueNo,
          date: form.date || null,
          outsourcingOrderId: form.rmPicklistId,
          remarks: form.remarks || null,
          rows: rows
            .filter((r) => Number(r.issuedQty) > 0)
            .map((r) => ({
              outsourcingOrderLineMaterialId: r.outsourcingOrderLineMaterialId || '',
              quantityIssued: Number(r.issuedQty),
              make: r.make || null,
              manufacturer: r.manufacturer || null,
              heatCode: r.heatCode?.trim() || null,
            })),
        })
        toast.success('RM picklist material issue created')
        await refreshIssueList()
        return true
      }
      await Promise.all(rows.map((r) =>
        addMaterialIssue({
          issueNo: form.issueNo, date: form.date || null,
          partNumber: r.partNumber, description: r.description || null,
          quantityIssued: Number(r.issuedQty), remarks: form.remarks || null,
          mrNumber: r.mrNumber, mrRequirementId: r.mrRequirementId,
          make: r.make || null, manufacturer: r.manufacturer || null,
          heatCode: r.heatCode?.trim() || null,
        })
      ))
      toast.success('Material issue created')
      await refreshIssueList()
      await withPickerFallback(getMaterialRequirements(), getMaterialRequirementOptions as () => Promise<MaterialRequirement[]>)
        .then((nextRows) => setRequisitions(nextRows || []))
        .catch(() => {})
      return true
    } catch (err: unknown) {
      toast.error(errorMessage(err, editId ? 'Failed to save material issue' : tab === 'rm_picklist' ? 'Failed to save RM picklist issue' : 'Failed to save material issue'))
      return false
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  function previewRecord(): PreviewRecord {
    const previewRows = tab === 'rm_picklist' ? rows.filter((r) => Number(r.issuedQty) > 0) : rows
    return {
      issueNo: form.issueNo,
      date: form.date || '',
      mrNumber: tab === 'direct' ? form.mrNumber : '',
      rmPicklistNumber: form.rmPicklistNumber || undefined,
      outsourcingPoNumber: form.outsourcingPoNumber || undefined,
      remarks: form.remarks,
      rows: previewRows.map((r) => {
        const issuedQty = Number(r.issuedQty)
        const unitPrice = r.unitPrice ?? null
        return {
          partNumber: r.partNumber,
          description: r.description,
          requiredQty: r.requiredQty,
          issuedQty,
          heatCode: r.heatCode,
          unitPrice,
          taxableValue: unitPrice == null ? 0 : Math.round(issuedQty * unitPrice * 100) / 100,
        }
      }),
    }
  }

  function openDcFromForm() {
    if (!form.rmPicklistId) {
      toast.error('Select an RM Picklist')
      return
    }
    const items = rows
      .filter((r) => Number(r.issuedQty) > 0)
      .map((r) => ({
        partNumber: r.partNumber,
        description: r.description,
        heatCode: r.heatCode,
        quantity: Number(r.issuedQty),
        unit: r.unit || '',
        unitPrice: r.unitPrice ?? null,
      }))
    if (items.length === 0) {
      toast.error('Enter issued quantity for at least one RM')
      return
    }
    setDcContext({
      orderId: form.rmPicklistId,
      issueNo: form.issueNo,
      issueDate: form.date || null,
      rmPicklistNumber: form.rmPicklistNumber,
      outsourcingPoNumber: form.outsourcingPoNumber,
      items,
    })
    setShowForm(false)
  }

  function openDcFromGroup(records: MaterialIssue[]) {
    const first = records[0]
    if (!first?.outsourcingOrderId) {
      toast.error('Outsourcing order is not linked to this issue')
      return
    }
    setDcContext({
      orderId: first.outsourcingOrderId,
      issueNo: first.issueNo,
      issueDate: first.date,
      rmPicklistNumber: first.rmPicklistNumber,
      outsourcingPoNumber: first.outsourcingPoNumber,
      items: records.map((record) => ({
        partNumber: record.partNumber,
        description: record.description,
        heatCode: record.heatCode,
        quantity: Number(record.quantityIssued),
        unit: record.unit || '',
      })),
    })
  }

  function openDcForIssueNo(issueNo: string) {
    const records = materialIssues.filter((issue) => issue.issueNo === issueNo && (issue.issueType || 'direct') === 'rm_picklist')
    if (records.length === 0) {
      toast.error('No RM picklist issue rows found for this challan')
      return
    }
    openDcFromGroup(records)
  }

  async function submitAndPrint() {
    const ok = await doSave()
    if (!ok) return
    if (tab === 'rm_picklist') {
      openDcFromForm()
      return
    }
    setShowForm(false)
    setPreview(previewRecord())
  }

  function formPreviewRecord(): PreviewRecord {
    return previewRecord()
  }

  function handlePrint(r: PreviewRecord) {
    const w = window.open('', '_blank', 'width=820,height=640')
    if (!w) return
    const totalIssued = r.rows.reduce((sum, row) => sum + (Number(row.issuedQty) || 0), 0)
    const totalTaxable = r.rows.reduce((sum, row) => sum + (Number(row.taxableValue) || 0), 0)
    const lineRows = r.rows.map((row) => `<tr>
        <td>${row.partNumber}</td>
        <td>${row.description || '-'}</td>
        <td>${row.heatCode || '-'}</td>
        <td>${row.unit || '-'}</td>
        <td style="text-align:right">${row.requiredQty != null ? fmtQty(row.requiredQty) : '-'}</td>
        <td style="text-align:right">${fmtQty(row.issuedQty)}</td>
        <td style="text-align:right">${money(row.unitPrice)}</td>
        <td style="text-align:right">${money(row.taxableValue)}</td>
      </tr>`).join('')
    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Material Issue - ${r.issueNo}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; padding: 24px; color: #111; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .sub { color: #555; font-size: 12px; margin-bottom: 18px; }
    .meta { display: flex; flex-wrap: wrap; gap: 10px 40px; font-size: 13px; margin-bottom: 20px; }
    .meta b { font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #999; padding: 7px 10px; text-align: left; }
    th { background: #f0f0f0; }
    .sign { display: flex; justify-content: space-between; margin-top: 60px; font-size: 13px; }
    .sign div { width: 30%; }
    .sign .line { border-top: 1px solid #333; margin-top: 32px; text-align: center; padding-top: 6px; }
  </style>
</head>
<body>
  <h1>${r.rmPicklistNumber ? 'RM Picklist Material Issue' : 'Material Issue'}</h1>
  <div class="sub">Material Issue Voucher</div>
  <div class="meta">
    <div><b>Issue No:</b> ${r.issueNo}</div>
    <div><b>Date:</b> ${r.date || new Date().toLocaleDateString()}</div>
    <div><b>${r.rmPicklistNumber ? 'RM Picklist No' : 'MR Number'}:</b> ${r.rmPicklistNumber || r.mrNumber || '-'}</div>
    ${r.outsourcingPoNumber ? `<div><b>Outsourcing PO:</b> ${r.outsourcingPoNumber}</div>` : ''}
    <div><b>Remarks:</b> ${r.remarks || '-'}</div>
  </div>
  <table>
    <thead><tr><th>Part Number</th><th>Description</th><th>Heat Code</th><th>Unit</th><th style="text-align:right">Required Qty</th><th style="text-align:right">Issued Qty</th><th style="text-align:right">Rate per Unit</th><th style="text-align:right">Taxable Value</th></tr></thead>
    <tbody>${lineRows}</tbody>
    <tfoot><tr>
      <td colspan="5" style="text-align:right;font-weight:600">Total</td>
      <td style="text-align:right;font-weight:600">${fmtQty(totalIssued)}</td>
      <td></td>
      <td style="text-align:right;font-weight:600">${money(totalTaxable)}</td>
    </tr></tfoot>
  </table>
  <div class="sign">
    <div class="line">Issued By</div>
    <div class="line">Store In-charge</div>
    <div class="line">Received By</div>
  </div>
${docNoFooterHtml('material.material_issue_direct')}</body>
</html>`)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 300)
  }

  function setVal<K extends keyof FormData>(k: K, v: FormData[K]) {
    setForm((prev) => ({ ...prev, [k]: v }))
    if (errors[k]) setErrors((prev) => { const n = { ...prev }; delete n[k]; return n })
  }

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)))
  const paged = groups.slice((safePage - 1) * pageSize, safePage * pageSize)

  function selectTab(next: 'direct' | 'rm_picklist') {
    setTab(next)
    setSearch('')
    setDateFrom('')
    setDateTo('')
    setPage(1)
    setExpandedKeys(new Set())
  }

  function renderIssueRow(r: IssueRow) {
    const opts = stockOptions.get(r.partNumber) || []
    const makes = Array.from(new Set(opts.map((o) => o.make).filter(Boolean)))
    const mfrs = Array.from(new Set(opts.filter((o) => !r.make || o.make === r.make).map((o) => o.manufacturer).filter(Boolean)))
    return (
      <tr key={r.key}>
        <td className="px-3 py-2 text-text-primary font-medium">{r.partNumber}</td>
        <td className="px-3 py-2 text-text-muted">{r.description || '-'}</td>
        <td className="px-3 py-2">
          {makes.length > 0 ? (
            <select disabled={mode === 'view'} value={r.make} onChange={(e) => { const v = e.target.value; setRows((prev) => prev.map((row) => row.key === r.key ? { ...row, make: v, manufacturer: '' } : row)) }} className="w-full rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary disabled:opacity-60">
              <option value="">Select...</option>
              {makes.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          ) : <span className="text-text-muted">-</span>}
        </td>
        <td className="px-3 py-2">
          {mfrs.length > 0 ? (
            <select disabled={mode === 'view'} value={r.manufacturer} onChange={(e) => setRows((prev) => prev.map((row) => row.key === r.key ? { ...row, manufacturer: e.target.value } : row))} className="w-full rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary disabled:opacity-60">
              <option value="">Select...</option>
              {mfrs.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          ) : <span className="text-text-muted">-</span>}
        </td>
        <td className="px-3 py-2">
          <input type="text" maxLength={100} className="w-28 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60" placeholder="e.g. H-12345" value={r.heatCode} onChange={(e) => setRowHeat(r.key, e.target.value)} disabled={mode === 'view'} />
        </td>
        <td className="px-3 py-2 text-text-muted">{r.requiredQty != null ? fmtQty(r.requiredQty) : '-'}</td>
        <td className="px-3 py-2">
          <input type="number" min="0" max={r.balanceQty != null ? r.balanceQty : undefined} className="w-28 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text-primary focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60" placeholder="e.g. 10" value={r.issuedQty} onChange={(e) => setRowQty(r.key, e.target.value)} disabled={mode === 'view'} />
          {r.balanceQty != null && <p className="text-[10px] text-text-muted mt-0.5">Balance {fmtQty(r.balanceQty)}</p>}
        </td>
        {mode === 'create' && tab === 'direct' && (
          <td className="px-3 py-2 text-right">
            <button onClick={() => removeRow(r.key)} className="p-1 text-text-muted hover:text-error rounded hover:bg-sidebar-hover" title="Remove part"><X className="w-3.5 h-3.5" /></button>
          </td>
        )}
      </tr>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>Dashboard</span><span>/</span><span>Material Management</span><span>/</span><span className="text-text-primary font-medium">{getName('material_issue')}</span>
      </div>

      <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1" role="tablist" aria-label="Material issue type">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'direct'}
          onClick={() => selectTab('direct')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${tab === 'direct' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'}`}
        >
          Direct Material
        </button>
        {canViewRm && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rm_picklist'}
            onClick={() => selectTab('rm_picklist')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${tab === 'rm_picklist' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:bg-sidebar-hover hover:text-text-primary'}`}
          >
            RM Pick List
          </button>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div><h1 className="text-lg font-bold text-text-primary">{getName('material_issue')}</h1><p className="text-sm text-text-muted mt-0.5">{tab === 'rm_picklist' ? 'RM picklist material issue records' : 'Direct material issue records'}</p></div>
            {can('MATERIAL_ISSUES_CREATE') && (
              <Button size="sm" onClick={openCreate}><Plus className="w-4 h-4 mr-1" />Create New</Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <FilterBar
            searchPlaceholder={tab === 'rm_picklist' ? 'Search by issue no, RM picklist, PO, sub assembly, part...' : 'Search issues...'}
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
            <p className="text-xs text-text-muted py-4 text-center">{search ? 'No matching issues found' : `No records yet. Click "Create New" to issue ${tab === 'rm_picklist' ? 'RM' : 'direct'} material.`}</p>
          ) : (
            <><div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border">
                  <th className="px-3 py-2 w-8"></th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issue No</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Date</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">{tab === 'rm_picklist' ? 'RM Picklist' : 'MR Number'}</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Parts</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Total Issued</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {paged.map((g) => {
                    const first = g.records[0]
                    const open = expandedKeys.has(g.key)
                    const totalIssued = g.records.reduce((s, r) => s + (Number(r.quantityIssued) || 0), 0)
                    return (
                      <Fragment key={g.key}>
                      <tr className={`transition-colors cursor-pointer ${open ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`} onClick={() => toggleGroup(g.key)}>
                        <td className="px-3 py-2">
                          <button onClick={(e) => { e.stopPropagation(); toggleGroup(g.key) }} className="p-1 text-text-muted hover:text-primary rounded"><ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} /></button>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{g.key}</td>
                        <td className="px-3 py-2 text-text-muted">{first.date || '-'}</td>
                        <td className="px-3 py-2 text-text-muted">{tab === 'rm_picklist' ? (first.rmPicklistNumber || '-') : (first.mrNumber || '-')}</td>
                        <td className="px-3 py-2 text-text-muted">
                          <span>{g.records.length} part{g.records.length !== 1 ? 's' : ''}</span>
                        </td>
                        <td className="px-3 py-2 text-text-primary font-medium">{fmtQty(totalIssued)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {tab === 'rm_picklist' && (
                              <button onClick={(e) => { e.stopPropagation(); openDcFromGroup(g.records) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover" title="Delivery Challan"><FileText className="w-3.5 h-3.5" /></button>
                            )}
                            <button onClick={(e) => { e.stopPropagation(); openView(first) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Eye className="w-3.5 h-3.5" /></button>
                            {can('MATERIAL_ISSUES_EDIT') && (
                              <button onClick={(e) => { e.stopPropagation(); openEdit(first) }} className="p-1.5 text-text-muted hover:text-primary rounded-lg hover:bg-sidebar-hover"><Pencil className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={7} className="px-6 py-3 bg-surface-muted">
                            <div className="overflow-x-auto border border-border rounded-lg">
                              <table className="w-full text-xs">
                                <thead><tr className="border-b border-border bg-surface">
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Required Qty</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                                  <th className="px-3 py-2 text-right font-medium text-text-muted">Balance Stock</th>
                                </tr></thead>
                                <tbody className="divide-y divide-border">
                                  {g.records.map((r) => {
                                    const req = requisitions.find((x) => x.id === r.mrRequirementId)
                                    const required = r.requiredQty != null ? Number(r.requiredQty) : req ? Number(req.quantityTotal) : null
                                    return (
                                      <tr key={r.id}>
                                        <td className="px-3 py-2 text-text-primary font-medium">{r.partNumber}</td>
                                        <td className="px-3 py-2 text-text-muted">{r.description || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{r.make || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{r.manufacturer || '-'}</td>
                                        <td className="px-3 py-2 text-text-primary">{r.heatCode || '-'}</td>
                                        <td className="px-3 py-2 text-text-muted">{r.unit || '-'}</td>
                                        <td className="px-3 py-2 text-right text-text-muted">{required != null ? fmtQty(required) : '-'}</td>
                                        <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(r.quantityIssued)}</td>
                                        <td className="px-3 py-2 text-right text-text-muted">{balanceStock.get(`${r.partNumber}|${r.make || ''}|${r.manufacturer || ''}`) ?? '-'}</td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          <Pagination total={groups.length} page={safePage} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1) }} /></>
          )}
        </CardContent>
      </Card>

      <SlidePanel mode={mode}
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editId ? (tab === 'rm_picklist' ? 'Edit RM Picklist Issue' : 'Edit Material Issue') : (tab === 'rm_picklist' ? 'Add RM Picklist Issue' : 'Add Material Issue')}
        width="xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            {mode === 'view' ? (
              tab === 'rm_picklist' ? (
                <Button onClick={() => openDcForIssueNo(form.issueNo)}><FileText className="w-4 h-4 mr-1" />Delivery Challan</Button>
              ) : (
                <Button onClick={() => handlePrint(formPreviewRecord())}><Printer className="w-4 h-4 mr-1" />Print</Button>
              )
            ) : editId ? (
              <Button onClick={async () => { if (await doSave()) setShowForm(false) }} loading={saving}>{'Update'}</Button>
            ) : (
              <Button onClick={submitAndPrint} loading={saving}><Printer className="w-4 h-4 mr-1" />Submit &amp; Print</Button>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Input id="miIssueNo" label="Issue No *" placeholder="e.g. ISS-001" value={form.issueNo} onChange={(e) => setVal('issueNo', e.target.value)} error={errors.issueNo} />
          <Input id="miDate" label="Date" type="date" value={form.date} onChange={(e) => setVal('date', e.target.value)} />
          {tab === 'rm_picklist' ? (
            editId ? (
              <>
                <Input id="miRmPicklistNo" label="RM Picklist No" value={form.rmPicklistNumber} disabled />
                <Input id="miOutsourcingPo" label="Outsourcing PO" value={form.outsourcingPoNumber} disabled />
              </>
            ) : (
              <>
                <div className="col-span-2">
                  <SearchableSelect
                    id="miRmPicklist"
                    label="RM Picklist *"
                    entity="RM picklist"
                    placeholder={rmPicklistOpts.length > 0 ? 'Search by RM picklist no or outsourcing PO...' : 'No approved RM picklists available'}
                    options={rmPicklistOpts}
                    value={form.rmPicklistId}
                    onChange={handleRmPicklistChange}
                    maxResults={20}
                  />
                  {rmLoading && <p className="text-[11px] text-text-muted mt-1">Loading RM lines...</p>}
                </div>
                {rmDetails && (
                  <div className="col-span-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-text-muted">
                    <span className="text-text-primary font-medium">{rmDetails.rmPicklistNumber || '-'}</span>
                    <span className="mx-2">|</span>
                    <span>PO: {rmDetails.outsourcingPoNumber || '-'}</span>
                    {rmDetails.supplier?.name && <><span className="mx-2">|</span><span>Supplier: {rmDetails.supplier.name}</span></>}
                  </div>
                )}
              </>
            )
          ) : mode === 'create' && (
            mrOpts.length > 0 ? (
              <div className="col-span-2">
                <SearchableSelect
                  id="miMrNumber"
                  label="MR Number *"
                  entity="material requisition"
                  placeholder={requisitions.length > 0 ? 'Type at least 1 letter to search MR numbers...' : 'No open material requisitions found'}
                  options={mrOpts}
                  value={form.mrNumber}
                  onChange={handleMrChange}
                  maxResults={20}
                />
              </div>
            ) : (
              <Input id="miMrNumber" label="MR Number" placeholder={requisitions.length > 0 ? 'All material requisitions are fully issued' : 'No material requisitions yet; create one in Material Requisition'} disabled value={form.mrNumber} />
            )
          )}
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-medium text-text-muted mb-1">Parts to Issue</p>
          {rows.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center border border-dashed border-border rounded-lg bg-surface-muted">
              {tab === 'rm_picklist' ? 'Select an RM Picklist to load its RM parts automatically.' : 'Select an MR Number to load its parts automatically.'}
            </p>
          ) : (
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-surface">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Make</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Manufacturer</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Required Qty</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Issued Qty</th>
                  {mode === 'create' && tab === 'direct' && <th className="px-3 py-2 text-right font-medium text-text-muted"></th>}
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {tab === 'rm_picklist' ? rmFormGroups.map((group) => (
                    <Fragment key={group.key}>
                      <tr className="bg-surface-muted">
                        <td colSpan={7} className="px-3 py-2">
                          <span className="text-text-primary font-medium">Sub Assy: {group.code || '-'}{group.name ? ` - ${group.name}` : ''}</span>
                          {group.qty != null && <span className="ml-2 text-text-muted">Qty: {fmtQty(group.qty)}</span>}
                        </td>
                      </tr>
                      {group.rows.map((r) => renderIssueRow(r))}
                    </Fragment>
                  )) : rows.map((r) => renderIssueRow(r))}
                </tbody>
              </table>
            </div>
          )}
          {errors.rows && <p className="text-xs text-error mt-1">{errors.rows}</p>}
        </div>

        <div className="mt-4">
          <Input id="miRemarks" label="Remarks" placeholder="Any additional notes..." value={form.remarks} onChange={(e) => setVal('remarks', e.target.value)} />
        </div>
      </SlidePanel>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={`${preview?.rmPicklistNumber ? 'RM Picklist Material Issue' : 'Material Issue'} Preview - ${preview?.issueNo || ''}`} size="lg" footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setPreview(null)}>Cancel</Button>
          <Button onClick={() => preview && handlePrint(preview)}><Printer className="w-4 h-4 mr-1" />Print</Button>
        </div>
      }>
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              <div className="text-text-primary"><span className="text-text-muted">Issue No:</span> {preview.issueNo}</div>
              <div className="text-text-primary"><span className="text-text-muted">Date:</span> {preview.date || new Date().toLocaleDateString()}</div>
              {preview.rmPicklistNumber ? (
                <>
                  <div className="text-text-primary"><span className="text-text-muted">RM Picklist No:</span> {preview.rmPicklistNumber}</div>
                  <div className="text-text-primary"><span className="text-text-muted">Outsourcing PO:</span> {preview.outsourcingPoNumber || '-'}</div>
                </>
              ) : (
                <div className="text-text-primary"><span className="text-text-muted">MR Number:</span> {preview.mrNumber || '-'}</div>
              )}
              <div className="text-text-primary"><span className="text-text-muted">Remarks:</span> {preview.remarks || '-'}</div>
            </div>
            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-background/50">
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Part Number</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Description</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Heat Code</th>
                  <th className="px-3 py-2 text-left font-medium text-text-muted">Unit</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Required Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Issued Qty</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Rate per Unit</th>
                  <th className="px-3 py-2 text-right font-medium text-text-muted">Taxable Value</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {preview.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 text-text-primary">{row.partNumber}</td>
                      <td className="px-3 py-2 text-text-muted">{row.description || '-'}</td>
                      <td className="px-3 py-2 text-text-primary">{row.heatCode || '-'}</td>
                      <td className="px-3 py-2 text-text-muted">{row.unit || '-'}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{row.requiredQty != null ? fmtQty(row.requiredQty) : '-'}</td>
                      <td className="px-3 py-2 text-right text-text-primary font-medium">{fmtQty(row.issuedQty)}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{money(row.unitPrice)}</td>
                      <td className="px-3 py-2 text-right text-text-primary font-medium">{money(row.taxableValue)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border bg-background/50">
                    <td colSpan={5} className="px-3 py-2 text-right font-semibold text-text-primary">Total</td>
                    <td className="px-3 py-2 text-right font-semibold text-text-primary">{fmtQty(preview.rows.reduce((sum, row) => sum + row.issuedQty, 0))}</td>
                    <td />
                    <td className="px-3 py-2 text-right font-semibold text-text-primary">{money(preview.rows.reduce((sum, row) => sum + row.taxableValue, 0))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <RmPicklistDeliveryChallanModal
        open={!!dcContext}
        context={dcContext}
        canSave={can('MATERIAL_ISSUES_CREATE') || can('MATERIAL_ISSUES_EDIT')}
        onClose={() => setDcContext(null)}
      />
    </div>
  )
}
