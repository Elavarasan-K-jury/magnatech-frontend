'use client'

import { DocumentSeriesFooter } from '@/lib/documentSeries'

import { useEffect, useMemo, useState } from 'react'
import { FileDown, Printer, Save } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { toast } from '@/components/ui/Toast'
import {
  exportRmPicklistDeliveryChallan,
  getCompany,
  getRmPicklistDeliveryChallan,
  getRmPicklistIssueDetails,
  saveRmPicklistDeliveryChallan,
} from '@/lib/api'
import type { Company, RmPicklistIssueDetails } from '@/types'

export interface RmDeliveryChallanItem {
  partNumber: string
  description?: string | null
  heatCode?: string | null
  quantity: number
  unit?: string | null
  unitPrice?: number | null
}

export interface RmDeliveryChallanContext {
  orderId: string
  issueNo: string
  issueDate?: string | null
  rmPicklistNumber?: string | null
  outsourcingPoNumber?: string | null
  items: RmDeliveryChallanItem[]
}

interface Props {
  open: boolean
  context: RmDeliveryChallanContext | null
  canSave: boolean
  onClose: () => void
}

interface DcFields {
  challanNo: string
  challanDate: string
  natureOfJobWork: string
  modeOfTransport: string
  issueAt: string
  expectedDuration: string
}

interface DcDocumentData {
  issueNo: string
  companyName: string
  companyAddress: string
  companyGstin: string
  companyState: string
  vendorName: string
  vendorAddress: string
  vendorGstin: string
  vendorPlaceOfSupply: string
  challanNo: string
  challanDate: string
  natureOfJobWork: string
  modeOfTransport: string
  issueAt: string
  expectedDuration: string
  outsourcingPoNumber: string
  productNo: string
  productRevision: string
  productDescription: string
  items: RmDeliveryChallanItem[]
}

const STATE_NAMES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
}

const PART_II_ITEMS = [
  'Date & time of despatch of finished goods to Parent Factory / another manufacturere & entry number & date of receipt in the account in the processing factory',
  'Quantity despatched ( NO / Weight / Liter / Meter) as entered in account',
  'Nature of processing / Manufacturing done',
  'Quantity of waste material (if any) returned to the parent factory or cleared for home consumtpon. Invoice No and Date. Quantum of duty paid',
]

const cellClass = 'border border-border px-1.5 py-1 align-top'
const labelClass = `${cellClass} bg-gray-100 font-semibold`
const sectionClass = `${cellClass} bg-gray-100 font-semibold text-center`
const headerClass = `${cellClass} bg-gray-100 font-semibold text-center`

function errorMessage(err: unknown, fallback: string) {
  if (err && typeof err === 'object') {
    const e = err as { message?: string; response?: { data?: { message?: string } } }
    return e.response?.data?.message || e.message || fallback
  }
  return fallback
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function todayDate() {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function toLocalDateTime(value?: string | null) {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatDate(value?: string | null) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split('-')
    return `${day}/${month}/${year}`
  }
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleDateString('en-GB')
}

function formatDateTime(value?: string | null) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function stateWithCode(state?: string | null, gstin?: string | null) {
  const stateText = String(state || '').trim()
  const code = String(gstin || '').trim().slice(0, 2)
  const codeFromGstin = /^\d{2}$/.test(code) ? code : ''
  const codeFromName = Object.entries(STATE_NAMES).find(([, name]) => name.toLowerCase() === stateText.toLowerCase())?.[0] || ''
  const normalizedCode = codeFromGstin || codeFromName
  const name = stateText || STATE_NAMES[normalizedCode] || ''
  return [name, normalizedCode].filter(Boolean).join(' - ')
}

function uniqueJoin(values: Array<string | null | undefined>) {
  return Array.from(new Set(values.map((value) => String(value || '').trim()).filter(Boolean))).join(', ')
}

function safeFileName(value: string) {
  return value.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'challan'
}

function money(value: number | null | undefined) {
  if (value == null) return '-'
  return `₹ ${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function DcDocument({ data }: { data: DcDocumentData }) {
  const totalQty = data.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
  const totalTaxable = data.items.reduce((sum, item) => {
    const qty = Number(item.quantity) || 0
    return sum + (item.unitPrice == null ? 0 : Math.round(qty * Number(item.unitPrice) * 100) / 100)
  }, 0)
  return (
    <table className="w-full border-collapse text-[9px] leading-tight text-black">
      <colgroup>
        <col style={{ width: '6%' }} />
        <col style={{ width: '13%' }} />
        <col style={{ width: '21%' }} />
        <col style={{ width: '10%' }} />
        <col style={{ width: '9%' }} />
        <col style={{ width: '7%' }} />
        <col style={{ width: '15%' }} />
        <col style={{ width: '19%' }} />
      </colgroup>
      <tbody>
        <tr><td colSpan={8} className={`${cellClass} text-center text-sm font-bold`}>JOB WORK DELIVERY CHALLAN</td></tr>
        <tr><td colSpan={8} className={`${cellClass} text-center`}>(For Movement of inputs or partially processed goods from one factory to another factory for further processing / operation)</td></tr>
        <tr><td colSpan={8} className={`${cellClass} text-center text-[8px]`}>[  ] Original for Consignee (Job Worker)      |      [  ] Duplicate for Transporter      |      [  ] Triplicate for Consignor (Principal)</td></tr>

        <tr><td colSpan={4} className={sectionClass}>CONSIGNOR (PRINCIPAL / YOUR COMPANY)</td><td colSpan={4} className={sectionClass}>CHALLAN & PROCESSING DETAILS</td></tr>
        <tr><td colSpan={2} className={labelClass}>Company Name:</td><td colSpan={2} className={cellClass}>{data.companyName || '-'}</td><td colSpan={2} className={labelClass}>Challan No.:</td><td colSpan={2} className={cellClass}>{data.challanNo || '-'}</td></tr>
        <tr><td colSpan={2} className={labelClass}>Address:</td><td colSpan={2} className={cellClass}>{data.companyAddress || '-'}</td><td colSpan={2} className={labelClass}>Challan Date:</td><td colSpan={2} className={cellClass}>{data.challanDate || '-'}</td></tr>
        <tr><td colSpan={2} className={labelClass}>GSTIN:</td><td colSpan={2} className={cellClass}>{data.companyGstin || '-'}</td><td colSpan={2} className={labelClass}>PO / Work Order Ref:</td><td colSpan={2} className={cellClass}>{data.outsourcingPoNumber || '-'}</td></tr>
        <tr><td colSpan={2} className={labelClass}>State & Code:</td><td colSpan={2} className={cellClass}>{data.companyState || '-'}</td><td colSpan={2} className={labelClass}>Nature of Job Work:</td><td colSpan={2} className={cellClass}>{data.natureOfJobWork || '-'}</td></tr>

        <tr><td colSpan={4} className={sectionClass}>CONSIGNEE (JOB WORKER / VENDOR)</td><td colSpan={4} className={sectionClass}>TRANSPORT & DISPATCH DETAILS</td></tr>
        <tr><td colSpan={2} className={labelClass}>Vendor Name:</td><td colSpan={2} className={cellClass}>{data.vendorName || '-'}</td><td colSpan={2} className={labelClass}>Mode of Transport:</td><td colSpan={2} className={cellClass}>{data.modeOfTransport || '-'}</td></tr>
        <tr><td colSpan={2} className={labelClass}>Delivery Address:</td><td colSpan={2} className={cellClass}>{data.vendorAddress || '-'}</td><td colSpan={2} className={labelClass}>Date and time of Issue</td><td colSpan={2} className={cellClass}>{data.issueAt || '-'}</td></tr>
        <tr><td colSpan={2} className={labelClass}>Vendor GSTIN:</td><td colSpan={2} className={cellClass}>{data.vendorGstin || '-'}</td><td colSpan={4} className={cellClass}></td></tr>
        <tr><td colSpan={2} className={labelClass}>Place of Supply:</td><td colSpan={2} className={cellClass}>{data.vendorPlaceOfSupply || '-'}</td><td colSpan={2} className={labelClass}>Expected duration of processing</td><td colSpan={2} className={cellClass}>{data.expectedDuration || '-'}</td></tr>

        <tr><td colSpan={8} className={sectionClass}>Product and process details which is to be processe</td></tr>
        <tr><td colSpan={2} className={labelClass}>Product No to be processed</td><td colSpan={2} className={cellClass}>{data.productNo || '-'}</td><td colSpan={2} className={labelClass}>Revision</td><td colSpan={2} className={cellClass}>{data.productRevision || '-'}</td></tr>
        <tr><td colSpan={2} className={labelClass}>Description of the product to be processed</td><td colSpan={6} className={cellClass}>{data.productDescription || '-'}</td></tr>

        <tr>
          <td className={headerClass}>S. No.</td>
          <td className={headerClass}>Part No / Material No</td>
          <td className={headerClass}>Description of Goods</td>
          <td className={headerClass}>HSN Code</td>
          <td className={headerClass}>Quantity</td>
          <td className={headerClass}>Unit</td>
          <td className={headerClass}>Rate per Unit (₹)</td>
          <td className={headerClass}>Taxable Value (₹)</td>
        </tr>
        {data.items.map((item, index) => {
          const qty = Number(item.quantity) || 0
          const taxableValue = item.unitPrice == null ? null : Math.round(qty * Number(item.unitPrice) * 100) / 100
          return (
            <tr key={`${item.partNumber}-${index}`}>
              <td className={`${cellClass} text-center`}>{index + 1}</td>
              <td className={cellClass}>{item.partNumber || '-'}</td>
              <td className={cellClass}>{item.description || '-'}</td>
              <td className={`${cellClass} text-center`}>{item.heatCode || '-'}</td>
              <td className={`${cellClass} text-right`}>{Number(item.quantity) || ''}</td>
              <td className={cellClass}>{item.unit || '-'}</td>
              <td className={`${cellClass} text-right`}>{money(item.unitPrice)}</td>
              <td className={`${cellClass} text-right`}>{money(taxableValue)}</td>
            </tr>
          )
        })}
        <tr>
          <td colSpan={4} className={`${cellClass} text-center font-semibold`}>TOTAL</td>
          <td className={`${cellClass} text-right font-semibold`}>{totalQty || ''}</td>
          <td className={cellClass}></td>
          <td className={cellClass}></td>
          <td className={`${cellClass} text-right font-semibold`}>{money(totalTaxable)}</td>
        </tr>

        <tr><td colSpan={8} className={`${cellClass} text-[8px]`}>*Note: No GST is payable at the time of sending goods for job work. Notional tax is displayed per Rule 55 of CGST Rules for valuation & E-Way Bill compliance.</td></tr>
        <tr><td colSpan={8} className={`${cellClass} text-[8px]`}>Expected Return Timeline: Within 1 year from dispatch date (for inputs) | Remarks: Goods sent strictly for assembly / job work.</td></tr>
        <tr><td colSpan={8} className={`${cellClass} text-[8px]`}>Declaration: Certified that the goods mentioned above are being dispatched for Job Work (Assembly/Processing) only and NOT FOR SALE.</td></tr>
        <tr><td colSpan={8} className={`${cellClass} font-semibold`}>Receiver&apos;s Acknowledgment (Job Worker)</td></tr>
        <tr><td colSpan={6} className={`${cellClass} text-[8px]`}>Signature, Date & Stamp</td><td colSpan={2} className={`${cellClass} text-right font-semibold`}>For {data.companyName || '[Your Company Name]'}</td></tr>
        <tr><td colSpan={6} className={cellClass}></td><td colSpan={2} className={`${cellClass} text-right text-[8px]`}>Authorized Signatory & Company Stamp</td></tr>

        <tr><td colSpan={8} className={`${sectionClass} whitespace-pre-line`}>{'(TO BE FILLED IN BY PROCESSING  FACTORY IN ORIGINAL & DUPLICATE CHALLANS}\nPART II'}</td></tr>
        {PART_II_ITEMS.map((label, index) => (
          <tr key={label}>
            <td className={`${cellClass} text-center align-middle`}>{index + 1}</td>
            <td colSpan={3} className={cellClass}>{label}</td>
            <td colSpan={4} className={cellClass}></td>
          </tr>
        ))}
        <tr><td colSpan={2} className={labelClass}>Place :</td><td colSpan={6} className={cellClass}></td></tr>
        <tr><td colSpan={2} className={labelClass}>Date :</td><td colSpan={6} className={cellClass}></td></tr>
        <tr><td colSpan={8} className={`${cellClass} text-right text-[8px] italic`}>(Name of the processor & address seal)</td></tr>
      </tbody>
    </table>
  )
}

export function RmPicklistDeliveryChallanModal({ open, context, canSave, onClose }: Props) {
  const [details, setDetails] = useState<RmPicklistIssueDetails | null>(null)
  const [company, setCompany] = useState<Company | null>(null)
  const [fields, setFields] = useState<DcFields>({
    challanNo: '',
    challanDate: '',
    natureOfJobWork: 'Assembly / Outsourcing',
    modeOfTransport: '',
    issueAt: toLocalDateTime(),
    expectedDuration: '360 Days',
  })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)

  const orderId = context?.orderId
  const issueNo = context?.issueNo
  const issueDate = context?.issueDate

  useEffect(() => {
    if (!open || !orderId || !issueNo) return
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [nextDetails, nextCompany, nextChallan] = await Promise.all([
          getRmPicklistIssueDetails(orderId as string),
          getCompany().catch(() => null),
          getRmPicklistDeliveryChallan(orderId as string, issueNo as string).catch(() => null),
        ])
        if (cancelled) return
        setDetails(nextDetails)
        setCompany(nextCompany)
        setFields({
          challanNo: nextChallan?.challanNo || (issueNo as string),
          challanDate: nextChallan?.challanDate || issueDate || todayDate(),
          natureOfJobWork: nextChallan?.natureOfJobWork || 'Assembly / Outsourcing',
          modeOfTransport: nextChallan?.modeOfTransport || '',
          issueAt: toLocalDateTime(nextChallan?.issueAt),
          expectedDuration: nextChallan?.expectedDuration || '360 Days',
        })
      } catch (err: unknown) {
        if (!cancelled) toast.error(errorMessage(err, 'Failed to load delivery challan details'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [open, orderId, issueNo, issueDate])

  const data = useMemo<DcDocumentData>(() => {
    const supplier = details?.supplier
    const companyAddress = [
      company?.address,
      company?.pincode,
      company?.state,
      company?.country,
    ].filter(Boolean).join(', ')
    const vendorAddress = [
      supplier?.address,
      supplier?.addressLine1,
      supplier?.addressLine2,
      supplier?.addressLine3,
      supplier?.addressLine4,
    ].filter(Boolean).join(', ')
    const lines = details?.lines || []
    const priceByPart = new Map<string, number | null>()
    lines.forEach((line) => {
      ;(line.materials || []).forEach((material) => {
        if (material.partNo) priceByPart.set(material.partNo.toLowerCase(), material.unitPrice ?? null)
      })
    })
    return {
      issueNo: issueNo || '',
      companyName: company?.name || '',
      companyAddress,
      companyGstin: company?.gstNumber || '',
      companyState: stateWithCode(company?.state, company?.gstNumber),
      vendorName: supplier?.name || '',
      vendorAddress,
      vendorGstin: supplier?.taxId || '',
      vendorPlaceOfSupply: stateWithCode(supplier?.addressLine4, supplier?.taxId),
      challanNo: fields.challanNo,
      challanDate: formatDate(fields.challanDate),
      natureOfJobWork: fields.natureOfJobWork,
      modeOfTransport: fields.modeOfTransport,
      issueAt: formatDateTime(fields.issueAt),
      expectedDuration: fields.expectedDuration,
      outsourcingPoNumber: details?.outsourcingPoNumber || context?.outsourcingPoNumber || '',
      productNo: uniqueJoin(lines.map((line) => line.productNo)),
      productRevision: uniqueJoin(lines.map((line) => line.revision)),
      productDescription: uniqueJoin(lines.map((line) => line.productName)),
      items: (context?.items || []).map((item) => ({
        ...item,
        unitPrice: item.unitPrice ?? priceByPart.get(String(item.partNumber || '').toLowerCase()) ?? null,
      })),
    }
  }, [company, context, details, fields, issueNo])

  const exportPayload = useMemo(() => ({
    company: {
      name: data.companyName,
      address: data.companyAddress,
      gstin: data.companyGstin,
      state: data.companyState,
    },
    vendor: {
      name: data.vendorName,
      address: data.vendorAddress,
      gstin: data.vendorGstin,
      state: data.vendorPlaceOfSupply,
    },
    product: {
      productNo: data.productNo,
      description: data.productDescription,
      revision: data.productRevision,
    },
    header: {
      issueNo: data.issueNo,
      rmPicklistNumber: details?.rmPicklistNumber || context?.rmPicklistNumber || '',
      outsourcingPoNumber: data.outsourcingPoNumber,
      challanNo: data.challanNo,
      challanDate: data.challanDate,
      natureOfJobWork: data.natureOfJobWork,
      modeOfTransport: data.modeOfTransport,
      issueAt: data.issueAt,
      expectedDuration: data.expectedDuration,
    },
    items: data.items.map((item) => ({
      partNumber: item.partNumber,
      description: item.description || '',
      heatCode: item.heatCode || '',
      quantity: Number(item.quantity) || 0,
      unit: item.unit || '',
      unitPrice: item.unitPrice ?? null,
    })),
  }), [context?.rmPicklistNumber, data, details?.rmPicklistNumber])

  function setField<K extends keyof DcFields>(key: K, value: DcFields[K]) {
    setFields((prev) => ({ ...prev, [key]: value }))
  }

  async function persist(): Promise<boolean> {
    if (!orderId || !issueNo) return false
    setSaving(true)
    try {
      await saveRmPicklistDeliveryChallan(orderId, {
        issueNo,
        challanNo: fields.challanNo.trim() || null,
        challanDate: fields.challanDate || null,
        natureOfJobWork: fields.natureOfJobWork.trim() || null,
        modeOfTransport: fields.modeOfTransport.trim() || null,
        issueAt: fields.issueAt ? new Date(fields.issueAt).toISOString() : null,
        expectedDuration: fields.expectedDuration.trim() || null,
      })
      return true
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save delivery challan'))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function handleSave() {
    if (!canSave) return
    const ok = await persist()
    if (ok) toast.success('Delivery challan saved')
  }

  async function handlePrint() {
    if (canSave) {
      const ok = await persist()
      if (!ok) return
    }
    setTimeout(() => window.print(), 120)
  }

  async function handleExport() {
    if (!orderId) return
    if (canSave) {
      const ok = await persist()
      if (!ok) return
    }
    setExporting(true)
    try {
      const blob = await exportRmPicklistDeliveryChallan(orderId, exportPayload)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `RM-DC-${safeFileName(fields.challanNo || issueNo || 'challan')}.xlsx`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to export delivery challan'))
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          body * { visibility: hidden !important; }
          #rm-dc-print-area, #rm-dc-print-area * { visibility: visible !important; }
          #rm-dc-print-area {
            display: block !important;
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 0;
            margin: 0;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
        }
      `}</style>

      <Modal
        open={open}
        onClose={onClose}
        title={`Job Work Delivery Challan - ${issueNo || ''}`}
        size="2xl"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            {canSave && (
              <Button variant="secondary" onClick={handleSave} loading={saving}>
                <Save className="w-4 h-4 mr-1" />Save
              </Button>
            )}
            <Button variant="secondary" onClick={handleExport} loading={exporting}>
              <FileDown className="w-4 h-4 mr-1" />Excel
            </Button>
            <Button onClick={handlePrint} loading={saving}>
              <Printer className="w-4 h-4 mr-1" />Print
            </Button>
          </div>
        }
      >
        {loading ? (
          <p className="text-xs text-text-muted py-8 text-center">Loading delivery challan...</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input id="dcChallanNo" label="Challan No" value={fields.challanNo} onChange={(e) => setField('challanNo', e.target.value)} />
              <Input id="dcChallanDate" label="Challan Date" type="date" value={fields.challanDate} onChange={(e) => setField('challanDate', e.target.value)} />
              <Input id="dcNature" label="Nature of Job Work" value={fields.natureOfJobWork} onChange={(e) => setField('natureOfJobWork', e.target.value)} />
              <Input id="dcMode" label="Mode of Transport" placeholder="e.g. Road / Courier / Hand" value={fields.modeOfTransport} onChange={(e) => setField('modeOfTransport', e.target.value)} />
              <Input id="dcIssueAt" label="Date & Time of Issue" type="datetime-local" value={fields.issueAt} onChange={(e) => setField('issueAt', e.target.value)} />
              <Input id="dcExpected" label="Expected Duration" value={fields.expectedDuration} onChange={(e) => setField('expectedDuration', e.target.value)} />
              <Input id="dcPo" label="Outsourcing PO" value={data.outsourcingPoNumber} disabled />
              <Input id="dcRm" label="RM Picklist" value={details?.rmPicklistNumber || context?.rmPicklistNumber || ''} disabled />
            </div>
            <div className="overflow-auto max-h-[52vh] rounded-lg border border-border bg-white p-2">
              <DcDocument data={data} />
            </div>
          </div>
        )}
      </Modal>

      {context && (
        <div id="rm-dc-print-area" className="hidden print:block bg-white text-black">
          <DcDocument data={data} />
          <DocumentSeriesFooter moduleKey="material.rm_picklist" className="border-black/20 text-black" />
        </div>
      )}
    </>
  )
}
