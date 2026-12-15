'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Search, ArrowRight, Calendar, Users, Package, Cpu, Shield, Settings, GraduationCap, CreditCard, FolderOpen, Activity } from 'lucide-react'
import { useSalesStore } from '@/store/salesStore'
import { useEngineeringStore } from '@/store/engineeringStore'
import { useMaterialStore } from '@/store/materialStore'
import { useProductionStore } from '@/store/productionStore'
import { useMaintenanceStore } from '@/store/maintenanceStore'
import { useQualityStore } from '@/store/qualityStore'
import { useTrainingStore } from '@/store/trainingStore'
import { getMaterialRequirements, getFGCredits } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import type { MaterialRequirement, FGCredit } from '@/types'

interface SearchHit {
  label: string
  subtitle: string
  href: string
  category: string
  type: 'record' | 'page'
}

interface ModuleDef {
  key: string
  label: string
  href: string
  icon: typeof Search
  section: string
  keywords: string[]
  perm?: string
}

const MODULES: ModuleDef[] = [
  { key: 'billing', label: 'Billing', href: '/dashboard/billing', icon: CreditCard, section: 'Account', keywords: ['billing', 'renew', 'renewal', 'invoice', 'payment', 'subscription', 'plan', 'pay'], perm: 'BILLING_VIEW' },
  { key: 'customer-detail', label: 'Customer Detail', href: '/dashboard/sales/customer-detail', icon: Users, section: 'Sales / Marketing', keywords: ['customer', 'customers', 'client', 'clients'] },
  { key: 'quotation', label: 'Quotation', href: '/dashboard/sales/quotation', icon: Search, section: 'Sales / Marketing', keywords: ['quotation', 'quote', 'quotes', 'quota'] },
  { key: 'customer-order', label: 'Customer Order', href: '/dashboard/sales/customer-order', icon: Package, section: 'Sales / Marketing', keywords: ['customer order', 'orders', 'sales order'] },
  { key: 'work-order', label: 'Work Order / Sale Order', href: '/dashboard/sales/work-order', icon: Cpu, section: 'Sales / Marketing', keywords: ['work order', 'sale order', 'wo', 'batch'] },
  { key: 'sale-invoice', label: 'Sale Invoice', href: '/dashboard/sales/sale-invoice', icon: Search, section: 'Sales / Marketing', keywords: ['invoice', 'sale invoice', 'billing'] },
  { key: 'design-input-report', label: 'Design Input Report', href: '/dashboard/design-development/design-input-report', icon: Search, section: 'Design & Development', keywords: ['design input', 'design report', 'requirement', 'input report'] },
  { key: 'design-plan-review', label: 'Design Development Plan Review', href: '/dashboard/design-development/plan-review', icon: Search, section: 'Design & Development', keywords: ['design plan', 'plan review', 'design review', 'development plan'] },
  { key: 'design-output-document', label: 'Design Development Output Document List', href: '/dashboard/design-development/output-document-list', icon: Search, section: 'Design & Development', keywords: ['design output', 'output document', 'drawing', 'document list'] },
  { key: 'projects', label: 'Projects', href: '/dashboard/engineering/projects', icon: FolderOpen, section: 'Engineering / Planning', keywords: ['project', 'projects', 'program'], perm: 'ENGINEERING_PROJECT_VIEW' },
  { key: 'product-detail', label: 'Product Detail', href: '/dashboard/engineering/product-detail', icon: Cpu, section: 'Engineering / Planning', keywords: ['product', 'products'] },
  { key: 'sub-assy', label: 'Sub Assy', href: '/dashboard/engineering/sub-assy', icon: Search, section: 'Engineering / Planning', keywords: ['sub assy', 'sub assembly', 'subassembly', 'assembly'] },
  { key: 'part-detail', label: 'Raw Material Details', href: '/dashboard/engineering/part-detail', icon: Cpu, section: 'Engineering / Planning', keywords: ['part', 'parts', 'raw material', 'component', 'components'] },
  { key: 'bom', label: 'BOM (Bill of Materials)', href: '/dashboard/engineering/bom', icon: Search, section: 'Engineering / Planning', keywords: ['bom', 'bill of materials', 'material list'] },
  { key: 'ecn', label: 'Engineering Change Note', href: '/dashboard/engineering/engineering-change-note', icon: Search, section: 'Engineering / Planning', keywords: ['ecn', 'change note', 'engineering change'] },
  { key: 'ecn-review', label: 'Engineering Change Note Review', href: '/dashboard/engineering/engineering-change-note-review', icon: Search, section: 'Engineering / Planning', keywords: ['ecn', 'review', 'change note review'] },
  { key: 'process-detail', label: 'Process Detail', href: '/dashboard/engineering/process-detail', icon: Search, section: 'Engineering / Planning', keywords: ['process', 'operation', 'operations'] },
  { key: 'process-machine', label: 'Process & Machine Mapping', href: '/dashboard/engineering/process-machine-mapping', icon: Search, section: 'Engineering / Planning', keywords: ['machine', 'machine mapping', 'process mapping'] },
  { key: 'supplier-detail', label: 'Supplier Detail', href: '/dashboard/material-management/supplier-detail', icon: Users, section: 'Material Management', keywords: ['supplier', 'suppliers', 'vendor', 'vendors'] },
  { key: 'purchase-order', label: 'Purchase Order', href: '/dashboard/material-management/purchase-orders', icon: Package, section: 'Material Management', keywords: ['purchase order', 'po', 'procurement'] },
  { key: 'material-inward', label: 'Material Inward', href: '/dashboard/material-management/material-inward', icon: Package, section: 'Material Management', keywords: ['material inward', 'inward', 'receiving', 'goods receipt'] },
  { key: 'stock-register', label: 'Stock Register', href: '/dashboard/material-management/stock-register', icon: Search, section: 'Material Management', keywords: ['stock', 'inventory', 'register', 'stock register'] },
  { key: 'material-issue', label: 'Material Issue', href: '/dashboard/material-management/material-issue', icon: Search, section: 'Material Management', keywords: ['material issue', 'issue', 'issuance'] },
  { key: 'material-returned', label: 'Material Returned', href: '/dashboard/material-management/material-returned', icon: Search, section: 'Material Management', keywords: ['material returned', 'material return', 'return', 'returned'] },
  { key: 'rejection-return', label: 'Rejection Return', href: '/dashboard/material-management/rejection-return', icon: Search, section: 'Material Management', keywords: ['rejection', 'return', 'reject', 'rework'] },
  { key: 'route-card', label: 'Route Card', href: '/dashboard/production/route-card', icon: Search, section: 'Production', keywords: ['route card', 'routing', 'operation routing'] },
  { key: 'batches', label: 'Batches', href: '/dashboard/production/batches', icon: Search, section: 'Production', keywords: ['batch', 'batches', 'challan', 'heat code', 'batch series'] },
  { key: 'material-requisition', label: 'Material Requisition', href: '/dashboard/production/material-requisition', icon: Package, section: 'Production', keywords: ['material requisition', 'requisition', 'mr', 'material requirement'] },
  { key: 'machine-schedule', label: 'Machine Schedule', href: '/dashboard/production/machine-schedule', icon: Search, section: 'Production', keywords: ['machine schedule', 'machine allocation', 'scheduling'] },
  { key: 'log-entry', label: 'Log Entry', href: '/dashboard/production/log-entry', icon: Search, section: 'Production', keywords: ['log entry', 'production log', 'operator log'] },
  { key: 'fixture-detail', label: 'Fixture Detail', href: '/dashboard/production/fixture-detail', icon: Search, section: 'Production', keywords: ['fixture', 'jig', 'tooling', 'fixture detail'] },
  { key: 'material-returned-note', label: 'Material Returned Note', href: '/dashboard/production/material-returned-note', icon: Search, section: 'Production', keywords: ['material returned note', 'return note', 'returned', 'return'] },
  { key: 'tool', label: 'Tools', href: '/dashboard/production/tool', icon: Search, section: 'Production', keywords: ['tool', 'tools', 'cutting tool', 'holder', 'insert'] },
  { key: 'machine-detail', label: 'Machine Detail', href: '/dashboard/maintenance/machine-detail', icon: Search, section: 'Maintenance', keywords: ['machine', 'machines', 'machine detail'] },
  { key: 'planned-maintenance', label: 'Planned Maintenance', href: '/dashboard/maintenance/planned-maintenance', icon: Search, section: 'Maintenance', keywords: ['planned maintenance', 'pm', 'preventive'] },
  { key: 'maintenance-detail', label: 'Maintenance Detail', href: '/dashboard/maintenance/maintenance-detail', icon: Search, section: 'Maintenance', keywords: ['maintenance', 'breakdown', 'repair', 'work log'] },
  { key: 'spares-management', label: 'Spares Management', href: '/dashboard/maintenance/spares-management', icon: Search, section: 'Maintenance', keywords: ['spares', 'spare parts', 'inventory', 'spare'] },
  { key: 'quality-plan', label: 'Quality Plan', href: '/dashboard/quality/quality-plan', icon: Search, section: 'Quality', keywords: ['quality plan', 'inspection plan', 'qp'] },
  { key: 'incoming-inspection', label: 'Incoming Inspection', href: '/dashboard/quality/incoming-inspection', icon: Search, section: 'Quality', keywords: ['incoming inspection', 'receiving inspection'] },
  { key: 'inprocess-inspection', label: 'In-process Inspection', href: '/dashboard/quality/inprocess-inspection', icon: Search, section: 'Quality', keywords: ['in-process inspection', 'inprocess', 'process inspection'] },
  { key: 'final-inspection', label: 'Final Inspection', href: '/dashboard/quality/final-inspection', icon: Search, section: 'Quality', keywords: ['final inspection', 'final check', 'dispatch inspection'] },
  { key: 'non-conformance', label: 'Non-Conformance', href: '/dashboard/quality/non-conformance', icon: Search, section: 'Quality', keywords: ['non-conformance', 'ncr', 'nc report', 'non conformance'] },
  { key: 'customer-complaint', label: 'Customer Complaint', href: '/dashboard/quality/customer-complaint', icon: Search, section: 'Quality', keywords: ['customer complaint', 'complaint', 'feedback'] },
  { key: 'fai-report', label: 'FAI Report', href: '/dashboard/quality/fai-report', icon: Search, section: 'Quality', keywords: ['fai', 'first article', 'first article inspection'] },
  { key: 'dimension-report', label: 'Dimension Report', href: '/dashboard/quality/dimension-report', icon: Search, section: 'Quality', keywords: ['dimension', 'dimensional', 'measurement report'] },
  { key: 'instrument', label: 'Instrument', href: '/dashboard/quality/instrument', icon: Search, section: 'Quality', keywords: ['instrument', 'gauge', 'measuring instrument'] },
  { key: 'calibration-plan-q', label: 'Calibration Plan', href: '/dashboard/quality/calibration-plan', icon: Search, section: 'Quality', keywords: ['calibration', 'calibration plan', 'calibrate'] },
  { key: 'fg-credit', label: 'FG Credit', href: '/dashboard/quality/fg-credit', icon: Search, section: 'Quality', keywords: ['fg credit', 'finished goods credit', 'fg', 'credit'] },
  { key: 'traceability', label: 'Traceability', href: '/dashboard/quality/traceability', icon: Search, section: 'Quality', keywords: ['traceability', 'batch trace', 'lot trace', 'genealogy'] },
  { key: '8d-report', label: '8D Report', href: '/dashboard/quality/eight-d-report', icon: Search, section: 'Quality', keywords: ['8d', '8d report', 'eight d', 'corrective action'] },
  { key: 'wip', label: 'Work In Progress', href: '/dashboard/production/wip', icon: Search, section: 'Production', keywords: ['wip', 'work in progress', 'work-in-progress'] },
  { key: 'training-categories', label: 'Training Categories', href: '/dashboard/training/categories', icon: GraduationCap, section: 'Training', keywords: ['training category', 'categories', 'training'] },
  { key: 'training-items', label: 'Training Items', href: '/dashboard/training/items', icon: GraduationCap, section: 'Training', keywords: ['training item', 'training items', 'training material'] },
  { key: 'training-plans', label: 'Training Plans', href: '/dashboard/training/plans', icon: GraduationCap, section: 'Training', keywords: ['training plan', 'training plans'] },
  { key: 'training-assignments', label: 'Assign Training', href: '/dashboard/training/assignments', icon: GraduationCap, section: 'Training', keywords: ['training assignment', 'assign training', 'training record'] },
  { key: 'training-external', label: 'External Training', href: '/dashboard/training/external-training', icon: GraduationCap, section: 'Training', keywords: ['external training', 'outside training', 'vendor training'] },
  { key: 'users', label: 'Users', href: '/dashboard/users', icon: Users, section: 'Administration', keywords: ['users', 'user management', 'employee'] },
  { key: 'departments', label: 'Departments', href: '/dashboard/departments', icon: Users, section: 'Administration', keywords: ['departments', 'department'] },
  { key: 'roles', label: 'Roles', href: '/dashboard/roles', icon: Shield, section: 'Administration', keywords: ['roles', 'user roles', 'access roles'] },
  { key: 'permissions', label: 'Permissions', href: '/dashboard/permissions', icon: Shield, section: 'Administration', keywords: ['permissions', 'access control', 'authorization'] },
  { key: 'activity-logs', label: 'Activity Logs', href: '/dashboard/activity-logs', icon: Activity, section: 'Administration', keywords: ['activity', 'activity log', 'audit', 'audit log', 'operations', 'user activity'] },
  { key: 'audit-logs', label: 'Login Logs', href: '/dashboard/audit-logs', icon: Shield, section: 'Administration', keywords: ['audit', 'audit log', 'login log', 'login history'] },
  { key: 'company', label: 'Company', href: '/dashboard/settings/company', icon: Settings, section: 'Settings', keywords: ['company', 'company settings', 'organization'] },
  { key: 'name-configuration', label: 'Name Configuration', href: '/dashboard/settings/name-configuration', icon: Settings, section: 'Settings', keywords: ['name configuration', 'naming', 'display name'] },
  { key: 'theme-configuration', label: 'Theme Configuration', href: '/dashboard/settings/theme-configuration', icon: Settings, section: 'Settings', keywords: ['theme', 'theme configuration', 'colors'] },
  { key: 'supplier-scope', label: 'Supplier Scope', href: '/dashboard/settings/supplier-scope', icon: Settings, section: 'Settings', keywords: ['supplier scope', 'supplier type'] },
  { key: 'customer-segment', label: 'Customer Segment', href: '/dashboard/settings/customer-segment', icon: Settings, section: 'Settings', keywords: ['customer segment', 'segment'] },
  { key: 'machine-type', label: 'Machine Types', href: '/dashboard/settings/machine-type', icon: Settings, section: 'Settings', keywords: ['machine type', 'machine types'] },
  { key: 'units', label: 'Units', href: '/dashboard/settings/units', icon: Settings, section: 'Settings', keywords: ['units', 'unit master', 'uom', 'measurement'] },
  { key: 'documented-series', label: 'Documented Series', href: '/dashboard/settings/documented-series', icon: Settings, section: 'Settings', keywords: ['documented series', 'document series', 'doc no', 'document number', 'prefix'] },
  { key: 'po-terms', label: 'Purchase Order Terms', href: '/dashboard/settings/purchase-order-terms', icon: Settings, section: 'Settings', keywords: ['po terms', 'purchase order terms', 'terms'] },
  { key: 'notification', label: 'Notifications', href: '/dashboard/settings/notification', icon: Settings, section: 'Settings', keywords: ['notification', 'notifications', 'alert settings'] },
  { key: 'storage', label: 'File Storage', href: '/dashboard/system-configuration/storage', icon: Settings, section: 'System', keywords: ['storage', 'file storage', 'disk'] },
  { key: 'performance', label: 'Performance', href: '/dashboard/system-configuration/performance', icon: Settings, section: 'System', keywords: ['performance', 'system performance', 'cache'] },
  { key: 'security', label: 'Security', href: '/dashboard/system-configuration/security', icon: Shield, section: 'System', keywords: ['security', 'system security', 'encryption'] },
]

const DATE_FIELDS = ['date', 'deliveryDate', 'dispatchDate', 'requiredDate', 'woDate', 'dcDate', 'workOrderDate', 'supplierReferenceDate', 'poDate', 'createdAt', 'updatedAt'] as const

function extractDates(obj: Record<string, unknown>): string[] {
  const dates: string[] = []
  DATE_FIELDS.forEach((field) => {
    const v = obj[field]
    if (v && typeof v === 'string' && v.match(/^\d{4}-\d{2}/)) {
      dates.push(v)
    }
  })
  return dates
}

function formatDate(d: string): string {
  try {
    return new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })
  } catch { return d }
}

function fmtNum(n: number | string | null | undefined): string {
  const v = Number(n)
  if (Number.isFinite(v)) return String(v)
  return '-'
}

export function GlobalSearch() {
  const router = useRouter()
  const can = useAuthStore((s) => s.can)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [focusedIdx, setFocusedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const sales = useSalesStore()
  const eng = useEngineeringStore()
  const mat = useMaterialStore()
  const prod = useProductionStore()
  const maint = useMaintenanceStore()
  const quality = useQualityStore()
  const training = useTrainingStore()
  const [materialRequirements, setMaterialRequirements] = useState<MaterialRequirement[]>([])
  const [fgCredits, setFgCredits] = useState<FGCredit[]>([])

  useEffect(() => {
    getMaterialRequirements().then((res) => setMaterialRequirements(res.data)).catch(() => {})
    getFGCredits().then((res) => setFgCredits(res.data || [])).catch(() => {})
  }, [])

  const results = useMemo(() => {
    if (!query.trim()) return []
    const q = query.toLowerCase()
    const hits: SearchHit[] = []

    const matchKeywords = (keywords: string[]) => keywords.some((kw) => kw.includes(q) || q.includes(kw))

    MATCH_MODULE: for (const mod of MODULES) {
      if (mod.perm && !can(mod.perm)) continue MATCH_MODULE
      if (
        mod.label.toLowerCase().includes(q) ||
        mod.section.toLowerCase().includes(q) ||
        matchKeywords(mod.keywords) ||
        mod.keywords.some((kw) => q.includes(kw) || kw.includes(q))
      ) {
        hits.push({
          label: `Go to ${mod.label}`,
          subtitle: mod.section,
          href: mod.href,
          category: mod.section,
          type: 'page',
        })
        break MATCH_MODULE
      }
    }

    const isDateSearch = q.match(/^\d{4}[-/]\d{2}/) || q.match(/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/) || ['today', 'yesterday', 'tomorrow'].includes(q)

    function pushIf(h: SearchHit) { hits.push(h) }

    function matchField(val: string | null | undefined, fields: string[]): boolean {
      if (!val) return false
      const lower = val.toLowerCase()
      if (lower.includes(q)) return true
      return fields.some((f) => {
        if (!(f in { date: 1, deliveryDate: 1, dispatchDate: 1, requiredDate: 1, woDate: 1, dcDate: 1, workOrderDate: 1, supplierReferenceDate: 1, poDate: 1, createdAt: 1, updatedAt: 1 })) return false
        return false
      })
    }

    function matchDate(val: string | null | undefined): boolean {
      if (!val || !isDateSearch) return false
      const d = val.toLowerCase()
      if (q === 'today' && d.startsWith(new Date().toISOString().slice(0, 10))) return true
      if (q.match(/^\d{4}[-/]\d{2}/)) return d.includes(q.replace('/', '-'))
      return d.includes(q)
    }

    sales.customers.forEach((c) => {
      if (matchField(c.customerName, []) || matchField(c.customerId, []) || matchField(c.contactPerson1, []) || matchField(c.phone1, []) || matchDate(c.createdAt) || matchDate(c.updatedAt)) {
        pushIf({ label: c.customerName, subtitle: `Customer ID: ${c.customerId} | ${c.contactPerson1}`, href: '/dashboard/sales/customer-detail', category: 'Sales', type: 'record' })
      }
    })
    sales.quotations.forEach((r) => {
      if (matchField(r.quotationReference, []) || matchField(r.customerName, []) || matchField(r.partNumberName, []) || matchDate(r.date) || matchDate(r.createdAt)) {
        pushIf({ label: r.quotationReference, subtitle: `${r.customerName}${r.date ? ` | ${formatDate(r.date)}` : ''}`, href: '/dashboard/sales/quotation', category: 'Sales', type: 'record' })
      }
    })
    sales.customerOrders.forEach((o) => {
      if (matchField(o.orderNumber, []) || matchField(o.customerName, []) || matchField(o.quotationReference, []) || matchField(o.partNumberName, []) || matchDate(o.date) || matchDate(o.requiredDate) || matchDate(o.agreedDate) || matchDate(o.deliveryDate)) {
        pushIf({ label: o.orderNumber, subtitle: `${o.customerName}${o.date ? ` | ${formatDate(o.date)}` : ''}`, href: '/dashboard/sales/customer-order', category: 'Sales', type: 'record' })
      }
    })
    sales.workOrders.forEach((w) => {
      if (matchField(w.workOrderBatchNumber, []) || matchField(w.partNumberName, []) || matchDate(w.date) || matchDate(w.workOrderDate) || matchDate(w.deliveryDate)) {
        pushIf({ label: w.workOrderBatchNumber, subtitle: `${w.partNumberName || ''}${w.date ? ` | ${formatDate(w.date)}` : ''}`, href: '/dashboard/sales/work-order', category: 'Sales', type: 'record' })
      }
    })
    sales.saleInvoices.forEach((inv) => {
      if (matchField(inv.invoiceNumber, []) || matchField(inv.customerName, []) || matchDate(inv.date)) {
        pushIf({ label: inv.invoiceNumber, subtitle: `${inv.customerName}${inv.date ? ` | ${formatDate(inv.date)}` : ''}`, href: '/dashboard/sales/sale-invoice', category: 'Sales', type: 'record' })
      }
    })

    eng.products.forEach((p) => {
      if (matchField(p.productNo, []) || matchField(p.name, []) || matchField(p.drawingNo, []) || matchField(p.processSheet, []) || matchDate(p.createdAt)) {
        pushIf({ label: `${p.productNo} - ${p.name}`, subtitle: `${p.drawingNo || ''}${p.revision ? ` Rev: ${p.revision}` : ''}`, href: '/dashboard/engineering/product-detail', category: 'Engineering', type: 'record' })
      }
    })
    eng.parts.forEach((p) => {
      if (matchField(p.partNo, []) || matchField(p.name, []) || matchField(p.drawingNo, []) || matchDate(p.createdAt)) {
        pushIf({ label: `${p.partNo} - ${p.name}`, subtitle: `${p.drawingNo || ''}${p.revision ? ` Rev: ${p.revision}` : ''}`, href: '/dashboard/engineering/part-detail', category: 'Engineering', type: 'record' })
      }
    })
    eng.subAssemblies.forEach((sub) => {
      if (matchField(sub.code, []) || matchField(sub.name, []) || matchField(sub.product?.productNo, []) || matchField(sub.product?.name, []) || matchDate(sub.createdAt)) {
        pushIf({ label: `${sub.code} - ${sub.name}`, subtitle: `${sub.product ? `${sub.product.productNo} - ${sub.product.name}` : 'Sub Assy'}`, href: '/dashboard/engineering/sub-assy', category: 'Engineering', type: 'record' })
      }
    })
    eng.boms.forEach((b) => {
      if (matchField(b.productPartNo, []) || matchField(b.componentPartNo, []) || matchField(b.componentPartName, [])) {
        pushIf({ label: `BOM: ${b.productPartNo || ''}`, subtitle: `Component: ${b.componentPartNo || ''} (${b.componentPartName || ''})`, href: '/dashboard/engineering/bom', category: 'Engineering', type: 'record' })
      }
    })
    eng.ecns.forEach((e) => {
      if (matchField(e.ecnNo, []) || matchField(e.productNo, []) || matchField(e.name, []) || matchField(e.ecnDetails, []) || matchDate(e.date)) {
        pushIf({ label: e.ecnNo, subtitle: `${e.productNo || ''}${e.date ? ` | ${formatDate(e.date)}` : ''}`, href: '/dashboard/engineering/engineering-change-note', category: 'Engineering', type: 'record' })
      }
    })
    eng.processDetails.forEach((pd) => {
      if (matchField(pd.operationDetail, []) || matchField(pd.productNumber, []) || matchField(pd.ncProgram, [])) {
        pushIf({ label: pd.operationDetail, subtitle: `Product: ${pd.productNumber || ''}`, href: '/dashboard/engineering/process-detail', category: 'Engineering', type: 'record' })
      }
    })
    eng.processMachineMappings.forEach((m) => {
      if (matchField(m.machineName, []) || matchField(m.productNumber, []) || matchField(m.operationDetail, []) || matchField(m.machineId, [])) {
        pushIf({ label: m.machineName, subtitle: `Product: ${m.productNumber || ''} / ${m.operationDetail}`, href: '/dashboard/engineering/process-machine-mapping', category: 'Engineering', type: 'record' })
      }
    })

    mat.suppliers.forEach((s) => {
      if (matchField(s.supplierName, []) || matchField(s.supplierId, []) || matchField(s.contactPerson1, []) || matchField(s.phone1, []) || matchField(s.supplierScope, []) || matchDate(s.createdAt)) {
        pushIf({ label: s.supplierName, subtitle: `Supplier ID: ${s.supplierId} | ${s.supplierScope}`, href: '/dashboard/material-management/supplier-detail', category: 'Material', type: 'record' })
      }
    })
    mat.purchaseOrders.forEach((po) => {
      if (matchField(po.poNumber, []) || matchField(po.supplierName, []) || matchField(po.currency, []) || matchDate(po.date) || matchDate(po.supplierReferenceDate)) {
        pushIf({ label: po.poNumber, subtitle: `${po.supplierName}${po.date ? ` | ${formatDate(po.date)}` : ''}`, href: '/dashboard/material-management/purchase-orders', category: 'Material', type: 'record' })
      }
    })
    mat.purchaseOrderLines.forEach((l) => {
      if (matchField(l.partNumber, []) || matchField(l.description, [])) {
        const po = mat.purchaseOrders.find((p) => p.id === l.purchaseOrderId)
        pushIf({ label: l.partNumber, subtitle: `PO: ${po?.poNumber || ''} - ${l.description || ''}`, href: '/dashboard/material-management/purchase-orders', category: 'Material', type: 'record' })
      }
    })
    mat.materialInwards.forEach((mi) => {
      if (matchField(mi.supplierName, []) || matchField(mi.orderNumber, []) || matchField(mi.partNumber, []) || matchField(mi.description, []) || matchDate(mi.dcDate)) {
        pushIf({ label: `${mi.orderNumber} - ${mi.supplierName}`, subtitle: `${mi.partNumber || ''}${mi.dcDate ? ` | DC: ${formatDate(mi.dcDate)}` : ''}`, href: '/dashboard/material-management/material-inward', category: 'Material', type: 'record' })
      }
    })
    mat.stockRegister.forEach((sr) => {
      if (matchField(sr.partNumber, []) || matchField(sr.description, []) || matchField(sr.locationBin, [])) {
        pushIf({ label: sr.partNumber, subtitle: `${sr.description || ''}${sr.locationBin ? ` | Bin: ${sr.locationBin}` : ''}`, href: '/dashboard/material-management/stock-register', category: 'Material', type: 'record' })
      }
    })
    mat.materialIssues.forEach((iss) => {
      if (matchField(iss.issueNo, []) || matchField(iss.partNumber, []) || matchField(iss.description, []) || matchField(iss.issuedTo, []) || matchDate(iss.date)) {
        pushIf({ label: iss.issueNo, subtitle: `Part: ${iss.partNumber}${iss.date ? ` | ${formatDate(iss.date)}` : ''}`, href: '/dashboard/material-management/material-issue', category: 'Material', type: 'record' })
      }
    })
    mat.rejectionReturns.forEach((rr) => {
      if (matchField(rr.rejectionNo, []) || matchField(rr.supplierName, []) || matchField(rr.partNumber, []) || matchField(rr.reason, []) || matchField(rr.returnStatus, []) || matchDate(rr.date)) {
        pushIf({ label: rr.rejectionNo, subtitle: `${rr.supplierName} - ${rr.partNumber}${rr.date ? ` | ${formatDate(rr.date)}` : ''}`, href: '/dashboard/material-management/rejection-return', category: 'Material', type: 'record' })
      }
    })
    mat.materialReturns.forEach((r) => {
      if (matchField(r.returnNo, []) || matchField(r.partNumber, []) || matchField(r.issueNo, []) || matchField(r.mrNumber, []) || matchDate(r.date)) {
        pushIf({ label: r.returnNo, subtitle: `Part: ${r.partNumber} | Returned ${fmtNum(r.quantityReturned)}${r.issueNo ? ` | Issue: ${r.issueNo}` : ''}`, href: '/dashboard/material-management/material-returned', category: 'Material', type: 'record' })
      }
    })
    mat.materialReturnedNotes.forEach((rn) => {
      if (matchField(rn.returnNoteNo, []) || matchField(rn.componentPartNo, []) || matchField(rn.mrNumber, []) || matchField(rn.workOrderBatchNumber, []) || matchDate(rn.date)) {
        pushIf({ label: rn.returnNoteNo, subtitle: `Part: ${rn.componentPartNo} | Returned ${fmtNum(rn.quantityReturned)}${rn.mrNumber ? ` | MR: ${rn.mrNumber}` : ''}`, href: '/dashboard/production/material-returned-note', category: 'Production', type: 'record' })
      }
    })

    materialRequirements.forEach((mr) => {
      if (matchField(mr.mrNumber, []) || matchField(mr.workOrderBatchNumber, []) || matchField(mr.componentPartNo, []) || matchField(mr.componentPartName, []) || matchField(mr.productPartNo, []) || matchDate(mr.createdAt)) {
        pushIf({ label: mr.mrNumber || `MR-${mr.id.slice(0, 8)}`, subtitle: `WO: ${mr.workOrderBatchNumber || ''} | Part: ${mr.componentPartNo}${mr.createdAt ? ` | ${formatDate(mr.createdAt)}` : ''}`, href: '/dashboard/production/material-requisition', category: 'Production', type: 'record' })
      }
    })

    prod.routeCards.forEach((rc) => {
      if (matchField(rc.routeCardNo, []) || matchField(rc.workOrderBatchNumber, []) || matchField(rc.partNumberName, []) || matchDate(rc.dateCreated)) {
        pushIf({ label: rc.routeCardNo, subtitle: `${rc.partNumberName || ''}${rc.workOrderBatchNumber ? ` | Batch: ${rc.workOrderBatchNumber}` : ''}`, href: '/dashboard/production/route-card', category: 'Production', type: 'record' })
      }
    })
    prod.machineSchedules.forEach((ms) => {
      if (matchField(ms.machineName, []) || matchField(ms.workOrderBatchNumber, []) || matchField(ms.operationDetail, []) || matchField(ms.assignedUserName, []) || matchDate(ms.scheduledDate)) {
        pushIf({ label: ms.machineName, subtitle: `${ms.operationDetail || ''}${ms.assignedUserName ? ` | Assigned: ${ms.assignedUserName}` : ''}${ms.scheduledDate ? ` | ${formatDate(ms.scheduledDate)}` : ''}`, href: '/dashboard/production/machine-schedule', category: 'Production', type: 'record' })
      }
    })
    prod.logEntries.forEach((le) => {
      if (matchField(le.logNo, []) || matchField(le.routeCardNo, []) || matchField(le.operatorName, []) || matchField(le.machine, []) || matchDate(le.date)) {
        pushIf({ label: le.logNo, subtitle: `RC: ${le.routeCardNo} | ${le.operatorName || ''}${le.date ? ` | ${formatDate(le.date)}` : ''}`, href: '/dashboard/production/log-entry', category: 'Production', type: 'record' })
      }
    })
    prod.fixtureDetails.forEach((fd) => {
      if (matchField(fd.fixtureId, []) || matchField(fd.fixtureName, []) || matchField(fd.linkedPartNumber, []) || matchField(fd.linkedMachine, []) || matchField(fd.condition, []) || matchDate(fd.lastMaintenanceDate)) {
        pushIf({ label: `${fd.fixtureId} - ${fd.fixtureName}`, subtitle: `${fd.linkedPartNumber || fd.linkedMachine || ''}${fd.condition ? ` | ${fd.condition}` : ''}`, href: '/dashboard/production/fixture-detail', category: 'Production', type: 'record' })
      }
    })
    prod.tools.forEach((t) => {
      if (matchField(t.partNumber, []) || matchField(t.description, []) || matchField(t.preferredHolder, []) || matchField(t.operation, []) || matchDate(t.createdAt)) {
        pushIf({ label: t.partNumber, subtitle: `${t.description || t.operation || ''}${t.preferredHolder ? ` | ${t.preferredHolder}` : ''}`, href: '/dashboard/production/tool', category: 'Production', type: 'record' })
      }
    })

    maint.machines.forEach((m) => {
      if (matchField(m.machineId, []) || matchField(m.machineName, []) || matchField(m.makeModel, []) || matchField(m.location, []) || matchDate(m.installationDate)) {
        pushIf({ label: `${m.machineId} - ${m.machineName}`, subtitle: `${m.makeModel || ''}${m.location ? ` | ${m.location}` : ''}`, href: '/dashboard/maintenance/machine-detail', category: 'Maintenance', type: 'record' })
      }
    })
    maint.plannedMaintenances.forEach((p) => {
      if (matchField(p.pmId, []) || matchField(p.machineName, []) || matchField(p.maintenanceType, []) || matchDate(p.nextDueDate)) {
        pushIf({ label: p.pmId, subtitle: `${p.machineName} | ${p.maintenanceType}${p.nextDueDate ? ` | Due: ${formatDate(p.nextDueDate)}` : ''}`, href: '/dashboard/maintenance/planned-maintenance', category: 'Maintenance', type: 'record' })
      }
    })
    maint.maintenanceDetails.forEach((md) => {
      if (matchField(md.maintenanceNo, []) || matchField(md.machineName, []) || matchField(md.technicianName, []) || matchField(md.problemDescription, []) || matchDate(md.date)) {
        pushIf({ label: md.maintenanceNo, subtitle: `${md.machineName} | ${md.maintenanceType}${md.technicianName ? ` | ${md.technicianName}` : ''}`, href: '/dashboard/maintenance/maintenance-detail', category: 'Maintenance', type: 'record' })
      }
    })
    maint.spares.forEach((s) => {
      if (matchField(s.sparePartId, []) || matchField(s.sparePartName, []) || matchField(s.linkedMachineName, []) || matchField(s.supplierName, []) || matchDate(s.lastPurchaseDate)) {
        pushIf({ label: `${s.sparePartId} - ${s.sparePartName}`, subtitle: `${s.linkedMachineName || ''}${s.supplierName ? ` | Supplier: ${s.supplierName}` : ''}`, href: '/dashboard/maintenance/spares-management', category: 'Maintenance', type: 'record' })
      }
    })

    quality.qualityPlans.forEach((q) => {
      if (matchField(q.planId, []) || matchField(q.productPartNo, []) || matchField(q.processName || '', [])) {
        pushIf({ label: q.planId, subtitle: `${q.productPartNo} - ${q.processName || q.productName || ''}`, href: '/dashboard/quality/quality-plan', category: 'Quality', type: 'record' })
      }
    })
    quality.incomingInspections.forEach((i) => {
      if (matchField(i.inspectionNo, []) || matchField(i.supplierName, []) || matchField(i.partNumber, []) || matchDate(i.date)) {
        pushIf({ label: i.inspectionNo, subtitle: `${i.supplierName} - ${i.partNumber}${i.date ? ` | ${formatDate(i.date)}` : ''}`, href: '/dashboard/quality/incoming-inspection', category: 'Quality', type: 'record' })
      }
    })
    quality.inprocessInspections.forEach((i) => {
      if (matchField(i.inspectionNo, []) || matchField(i.routeCardNo, []) || matchField(i.partNumber, []) || matchDate(i.date)) {
        pushIf({ label: i.inspectionNo, subtitle: `RC: ${i.routeCardNo}${i.partNumber ? ` - ${i.partNumber}` : ''}`, href: '/dashboard/quality/inprocess-inspection', category: 'Quality', type: 'record' })
      }
    })
    quality.finalInspections.forEach((i) => {
      if (matchField(i.inspectionNo, []) || matchField(i.workOrderBatchNumber, []) || matchField(i.partNumber, []) || matchDate(i.date)) {
        pushIf({ label: i.inspectionNo, subtitle: `WO: ${i.workOrderBatchNumber}${i.partNumber ? ` - ${i.partNumber}` : ''}`, href: '/dashboard/quality/final-inspection', category: 'Quality', type: 'record' })
      }
    })
    quality.faiReports.forEach((r) => {
      if (matchField(r.faiNo, []) || matchField(r.productNumber || '', []) || matchField(r.serialNumber || '', [])) {
        pushIf({ label: r.faiNo, subtitle: `${r.productNumber || ''}${r.status ? ` | ${r.status}` : ''}`, href: '/dashboard/quality/fai-report', category: 'Quality', type: 'record' })
      }
    })
    quality.dimensionReports.forEach((r) => {
      if (matchField(r.reportNo, []) || matchField(r.partNumber, []) || matchDate(r.date)) {
        pushIf({ label: r.reportNo, subtitle: `${r.partNumber}${r.linkedInspectionType ? ` | ${r.linkedInspectionType}` : ''}`, href: '/dashboard/quality/dimension-report', category: 'Quality', type: 'record' })
      }
    })
    quality.instruments.forEach((i) => {
      if (matchField(i.instrumentId, []) || matchField(i.instrumentName, []) || matchField(i.makeModel, [])) {
        pushIf({ label: `${i.instrumentId} - ${i.instrumentName}`, subtitle: `${i.makeModel || ''}${i.range ? ` | ${i.range}` : ''}`, href: '/dashboard/quality/instrument', category: 'Quality', type: 'record' })
      }
    })
    quality.calibrationPlans.forEach((c) => {
      if (matchField(c.calibrationId, []) || matchField(c.instrumentName, []) || matchDate(c.nextDueDate)) {
        pushIf({ label: c.calibrationId, subtitle: `${c.instrumentName}${c.nextDueDate ? ` | Due: ${formatDate(c.nextDueDate)}` : ''}`, href: '/dashboard/quality/calibration-plan', category: 'Quality', type: 'record' })
      }
    })
    quality.nonConformanceReports.forEach((ncr) => {
      if (matchField(ncr.ncNumber, []) || matchField(ncr.partNumber, []) || matchField(ncr.partName, []) || matchField(ncr.batchNumber, []) || matchField(ncr.description, []) || matchDate(ncr.createdAt)) {
        pushIf({ label: ncr.ncNumber, subtitle: `${ncr.partNumber || ''}${ncr.batchNumber ? ` | Batch: ${ncr.batchNumber}` : ''}${ncr.severity ? ` | ${ncr.severity}` : ''}`, href: '/dashboard/quality/non-conformance', category: 'Quality', type: 'record' })
      }
    })
    quality.customerComplaints.forEach((cc) => {
      if (matchField(cc.complaintNumber, []) || matchField(cc.customerName, []) || matchField(cc.partNumber, []) || matchField(cc.partName, []) || matchField(cc.description, []) || matchDate(cc.complaintDate) || matchDate(cc.createdAt)) {
        pushIf({ label: cc.complaintNumber, subtitle: `${cc.customerName || ''} - ${cc.partNumber}${cc.complaintDate ? ` | ${formatDate(cc.complaintDate)}` : ''}`, href: '/dashboard/quality/customer-complaint', category: 'Quality', type: 'record' })
      }
    })
    quality.eightDReports.forEach((r) => {
      if (matchField(r.reportNo, []) || matchField(r.productNumber, []) || matchField(r.productName, []) || matchField(r.customerName, []) || matchField(r.defectDescription, []) || matchDate(r.createdAt)) {
        pushIf({ label: r.reportNo, subtitle: `${r.productNumber || ''} | ${r.customerName || ''}${r.status ? ` | ${r.status}` : ''}`, href: '/dashboard/quality/eight-d-report', category: 'Quality', type: 'record' })
      }
    })
    fgCredits.forEach((fc) => {
      if (matchField(fc.fgCreditNo, []) || matchField(fc.inspectionNo, []) || matchField(fc.partNumber, []) || matchField(fc.workOrderBatchNumber, []) || matchDate(fc.createdAt)) {
        pushIf({ label: fc.fgCreditNo, subtitle: `${fc.partNumber || ''} | Qty: ${fc.quantityCredited}${fc.status ? ` | ${fc.status}` : ''}`, href: '/dashboard/quality/fg-credit', category: 'Quality', type: 'record' })
      }
    })

    training.categories.forEach((c) => {
      if (matchField(c.name, []) || matchField(c.description, []) || matchDate(c.createdAt)) {
        pushIf({ label: c.name, subtitle: `${c.description || ''}${c.isActive ? ' | Active' : ''}`, href: '/dashboard/training/categories', category: 'Training', type: 'record' })
      }
    })
    training.items.forEach((i) => {
      if (matchField(i.itemId, []) || matchField(i.name, []) || matchField(i.description, []) || matchDate(i.createdAt)) {
        pushIf({ label: `${i.itemId} - ${i.name}`, subtitle: `${i.description || ''}${i.status ? ` | ${i.status}` : ''}`, href: '/dashboard/training/items', category: 'Training', type: 'record' })
      }
    })
    training.plans.forEach((p) => {
      if (matchField(p.planId, []) || matchField(p.name, []) || matchField(p.description, []) || matchField(p.targetAudience, []) || matchDate(p.createdAt)) {
        pushIf({ label: `${p.planId} - ${p.name}`, subtitle: `${p.targetAudience || ''}${p.status ? ` | ${p.status}` : ''}`, href: '/dashboard/training/plans', category: 'Training', type: 'record' })
      }
    })
    training.assignments.forEach((a) => {
      if (matchField(a.assignmentId, []) || matchField(a.userName, []) || matchField(a.status, []) || matchDate(a.dueDate) || matchDate(a.createdAt)) {
        pushIf({ label: a.assignmentId, subtitle: `${a.userName || ''}${a.dueDate ? ` | Due: ${formatDate(a.dueDate)}` : ''}`, href: '/dashboard/training/assignments', category: 'Training', type: 'record' })
      }
    })
    training.externalTrainings.forEach((e) => {
      if (matchField(e.topic, []) || matchField(e.evaluationMethod, []) || matchField(e.status, []) || matchDate(e.trainingDate) || matchDate(e.createdAt)) {
        pushIf({ label: e.topic, subtitle: `${formatDate(e.trainingDate)}${e.status ? ` | ${e.status}` : ''}`, href: '/dashboard/training/external-training', category: 'Training', type: 'record' })
      }
    })

    const seen = new Set<string>()
    const deduped: SearchHit[] = []
    hits.forEach((h) => {
      const key = `${h.href}:${h.label}`
      if (!seen.has(key)) { seen.add(key); deduped.push(h) }
    })
    return deduped.slice(0, 40)
  }, [query, sales, eng, mat, prod, maint, quality, training, materialRequirements, fgCredits])

  useEffect(() => { setFocusedIdx(0) }, [results.length])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setOpen(true); inputRef.current?.focus() }
      if (e.key === 'Escape') { setOpen(false); setQuery('') }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node) && !inputRef.current?.contains(e.target as Node)) { setOpen(false) }
    }
    if (open) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  function navigate(href: string) { setOpen(false); setQuery(''); router.push(href) }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocusedIdx((prev) => Math.min(prev + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFocusedIdx((prev) => Math.max(prev - 1, 0)) }
    else if (e.key === 'Enter' && results[focusedIdx]) { navigate(results[focusedIdx].href) }
  }

  const grouped = useMemo(() => {
    const g: { category: string; hits: SearchHit[] }[] = []
    const pages = results.filter((r) => r.type === 'page')
    if (pages.length > 0) g.push({ category: 'Pages', hits: pages })
    const order = ['Sales', 'Engineering', 'Material', 'Production', 'Maintenance', 'Quality', 'Training', 'Administration', 'Settings', 'System']
    order.forEach((cat) => {
      const hits = results.filter((r) => r.category === cat && r.type === 'record')
      if (hits.length > 0) g.push({ category: cat, hits })
    })
    return g
  }, [results])

  const isDateSearch = !!query.trim() && (query.match(/^\d{4}[-/]\d{2}/) || query.match(/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/) || ['today', 'yesterday', 'tomorrow'].includes(query.toLowerCase()))

  return (
    <div className="relative flex-1 max-w-lg">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
      <input
        ref={inputRef}
        className="w-full pl-9 pr-10 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary placeholder:text-text-muted/40 focus:border-primary focus:ring-1 focus:ring-primary outline-none"
        placeholder="Search anything... (Cmd+K)"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />
      <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-text-muted/50 border border-border rounded px-1.5 py-0.5 hidden sm:inline">⌘K</kbd>

      {open && query.trim() && (
        <div ref={panelRef} className="absolute left-0 right-0 top-full mt-1 bg-surface border border-border rounded-lg shadow-xl max-h-[70vh] overflow-y-auto z-50" style={{ minWidth: '440px' }}>
          {isDateSearch && (
            <div className="px-4 py-1.5 flex items-center gap-2 text-[10px] text-primary/70">
              <Calendar className="w-3 h-3" />
              <span>Date search active — matching records by date</span>
            </div>
          )}
          {grouped.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <p className="text-xs text-text-muted mb-1">No results found for &quot;{query}&quot;</p>
              <p className="text-[11px] text-text-muted/50">Try searching for a module name, record number, or date (e.g. 2026-07)</p>
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.category}>
                <div className="px-4 py-1.5 text-[10px] font-semibold text-text-muted uppercase tracking-wider bg-sidebar-hover/50 sticky top-0 flex items-center gap-2">
                  {g.category === 'Pages' ? <ArrowRight className="w-3 h-3" /> : null}
                  {g.category}
                </div>
                {g.hits.map((hit, idx) => {
                  const globalIdx = results.indexOf(hit)
                  return (
                    <button
                      key={`${hit.href}-${hit.label}-${idx}`}
                      className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors ${globalIdx === focusedIdx ? 'bg-sidebar-hover' : 'hover:bg-sidebar-hover'}`}
                      onClick={() => navigate(hit.href)}
                      onMouseEnter={() => setFocusedIdx(globalIdx)}
                    >
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs truncate ${hit.type === 'page' ? 'font-semibold text-primary' : 'font-medium text-text-primary'}`}>
                          {hit.type === 'page' && <ArrowRight className="w-3 h-3 inline mr-1.5 -mt-0.5" />}
                          {hit.label}
                        </p>
                        <p className="text-[11px] text-text-muted truncate">{hit.subtitle}</p>
                      </div>
                      {hit.type === 'record' && <span className="text-[10px] text-text-muted/50 shrink-0">{hit.category}</span>}
                    </button>
                  )
                })}
              </div>
            ))
          )}
          {results.length >= 40 && (
            <div className="px-4 py-2 text-center text-[10px] text-text-muted/50 border-t border-border">
              Showing top 40 results. Refine your search for more specific results.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
