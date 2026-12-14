import { create } from 'zustand'
import type { SupplierDetail, MaterialPurchaseOrder, MaterialPurchaseOrderLine, MaterialInwardRecord, StockRegister, Location, MaterialIssue, RejectionReturn, MaterialReturn, MaterialReturnedNote, Vendor, PurchaseOrder, PurchaseInward } from '@/types'
import * as api from '@/lib/api'

function mapPO(po: PurchaseOrder): MaterialPurchaseOrder {
  return {
    id: po.id,
    poNumber: po.poNumber,
    date: po.poDate || null,
    supplierId: po.supplierId,
    supplierName: po.supplier?.name || '',
    supplierReference: po.supplierReference || null,
    supplierReferenceDate: po.supplierReferenceDate || null,
    currency: po.currency || null,
    notes: po.notes || null,
    status: po.status || 'draft',
    deliveryStatus: po.deliveryStatus || 'open',
    selectedTermIds: (po.termSelections || []).map((ts) => ts.termId),
    cgst: (po as any).cgst || null,
    sgst: (po as any).sgst || null,
    igst: (po as any).igst || null,
    totalPayableAmount: (po as any).totalPayableAmount || null,
    hasAdvancePayment: Boolean((po as any).hasAdvancePayment),
    paidAmount: (po as any).paidAmount != null ? Number((po as any).paidAmount) : 0,
    balanceAmount: (po as any).balanceAmount != null
      ? Number((po as any).balanceAmount)
      : Math.max(0, Math.round(((Number((po as any).totalPayableAmount) || 0) - (Number((po as any).paidAmount) || 0)) * 100) / 100),
    paymentStatus: (po as any).paymentStatus || ((Number((po as any).paidAmount) || 0) > 0 ? 'partially_paid' : 'unpaid'),
    sameBillingShipping: (po as any).sameBillingShipping ?? true,
    shippingAddressLine1: (po as any).shippingAddressLine1 || null,
    shippingAddressLine2: (po as any).shippingAddressLine2 || null,
    shippingAddressLine3: (po as any).shippingAddressLine3 || null,
    shippingAddressLine4: (po as any).shippingAddressLine4 || null,
    shippingState: (po as any).shippingState || null,
    shippingStateCode: (po as any).shippingStateCode || null,
    shippingGstin: (po as any).shippingGstin || null,
    deliveryNote: (po as any).deliveryNote || null,
    transportMode: (po as any).transportMode || null,
    paymentTerms: (po as any).paymentTerms || null,
    createdAt: po.createdAt,
    updatedAt: po.updatedAt,
  }
}

function mapPOLine(po: PurchaseOrder): MaterialPurchaseOrderLine[] {
  const items = po.lines && po.lines.length > 0 ? po.lines : (po.items || [])
  return items.map((it) => ({
    id: it.id || `${po.id}-${it.description || ''}-${it.quantity}`,
    purchaseOrderId: po.id,
    partNumber: it.partNumber || '',
    description: it.description || null,
    revision: it.revision || null,
    quantity: it.quantity,
    unit: it.unit || null,
    requiredDate: it.requiredDate || null,
    note: it.note || null,
    unitPrice: (it as any).unitPrice || null,
    discount: (it as any).discount || null,
    taxableAmount: (it as any).taxableAmount || null,
    make: (it as any).make || null,
    manufacturer: (it as any).manufacturer || null,
    received: it.received,
    rejected: it.rejected,
    pending: it.pending,
    fullyDelivered: it.fullyDelivered,
  }))
}

function toPO(header: Partial<MaterialPurchaseOrder>, lines: Omit<MaterialPurchaseOrderLine, 'id' | 'purchaseOrderId'>[], termIds?: string[]) {
  return {
    poNumber: header.poNumber,
    supplierId: header.supplierId,
    poDate: header.date || null,
    supplierReference: header.supplierReference || null,
    supplierReferenceDate: header.supplierReferenceDate || null,
    currency: header.currency || 'Rs',
    status: header.status || 'draft',
    notes: header.notes || null,
    cgst: header.cgst ?? 0,
    sgst: header.sgst ?? 0,
    igst: header.igst ?? 0,
    totalPayableAmount: header.totalPayableAmount ?? 0,
    hasAdvancePayment: header.hasAdvancePayment ?? false,
    sameBillingShipping: header.sameBillingShipping ?? true,
    shippingAddressLine1: header.shippingAddressLine1 || null,
    shippingAddressLine2: header.shippingAddressLine2 || null,
    shippingAddressLine3: header.shippingAddressLine3 || null,
    shippingAddressLine4: header.shippingAddressLine4 || null,
    shippingState: header.shippingState || null,
    shippingStateCode: header.shippingStateCode || null,
    shippingGstin: header.shippingGstin || null,
    deliveryNote: header.deliveryNote || null,
    transportMode: header.transportMode || null,
    paymentTerms: header.paymentTerms || null,
    items: lines.map((l) => ({
      partNumber: l.partNumber,
      description: l.description || null,
      revision: l.revision || null,
      quantity: l.quantity,
      unit: l.unit || null,
      requiredDate: l.requiredDate || null,
      note: l.note || null,
      unitPrice: l.unitPrice || null,
      discount: l.discount || 0,
      taxableAmount: l.taxableAmount || null,
      make: l.make || null,
      manufacturer: l.manufacturer || null,
    })),
    termIds: termIds || [],
  }
}

interface MaterialStore {
  suppliers: SupplierDetail[]
  purchaseOrders: MaterialPurchaseOrder[]
  purchaseOrderLines: MaterialPurchaseOrderLine[]
  materialInwards: MaterialInwardRecord[]
  stockRegister: StockRegister[]
  locations: Location[]
  materialIssues: MaterialIssue[]
  rejectionReturns: RejectionReturn[]
  materialReturns: MaterialReturn[]
  materialReturnedNotes: MaterialReturnedNote[]
  loading: boolean

  fetchSuppliers: (params?: Record<string, string>) => Promise<void>
  fetchPurchaseOrders: (params?: Record<string, string>) => Promise<void>
  fetchMaterialInwards: (params?: Record<string, string>) => Promise<void>
  fetchStockRegister: (params?: Record<string, string>) => Promise<void>
  fetchLocations: (params?: Record<string, string>) => Promise<void>
  fetchMaterialIssues: (params?: Record<string, string>) => Promise<void>
  fetchRejectionReturns: (params?: Record<string, string>) => Promise<void>
  fetchMaterialReturns: (params?: Record<string, string>) => Promise<void>
  fetchMaterialReturnedNotes: (params?: Record<string, string>) => Promise<void>

  addSupplier: (data: Omit<SupplierDetail, 'id' | 'createdAt' | 'updatedAt'>) => Promise<SupplierDetail>
  updateSupplier: (id: string, data: Partial<SupplierDetail>) => Promise<void>
  deleteSupplier: (id: string) => Promise<void>

  addPurchaseOrder: (data: { header: Omit<MaterialPurchaseOrder, 'id' | 'createdAt' | 'updatedAt'>; lines: Omit<MaterialPurchaseOrderLine, 'id' | 'purchaseOrderId'>[]; termIds?: string[] }) => Promise<MaterialPurchaseOrder>
  updatePurchaseOrder: (id: string, data: { header: Partial<MaterialPurchaseOrder>; lines: Omit<MaterialPurchaseOrderLine, 'id' | 'purchaseOrderId'>[]; termIds?: string[] }) => Promise<void>
  deletePurchaseOrder: (id: string) => Promise<void>
  approvePurchaseOrder: (id: string) => Promise<void>
  recordPurchaseOrderPayment: (id: string, data: api.PurchaseOrderPaymentInput) => Promise<MaterialPurchaseOrder>

  addMaterialInward: (data: Omit<MaterialInwardRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<MaterialInwardRecord>
  updateMaterialInward: (id: string, data: Partial<MaterialInwardRecord>) => Promise<void>
  deleteMaterialInward: (id: string) => Promise<void>
  inspectPurchaseInward: (id: string, payload: { inspectedBy: string; lines: { purchaseInwardLineId: string; quantityAccepted: number; quantityRejected: number; rejectionReason?: string | null }[] }) => Promise<PurchaseInward>

  addStockRegister: (data: Omit<StockRegister, 'id' | 'createdAt' | 'updatedAt' | 'lastUpdated'>) => Promise<StockRegister>
  updateStockRegister: (id: string, data: Partial<StockRegister>) => Promise<void>
  deleteStockRegister: (id: string) => Promise<void>

  addLocation: (data: Omit<Location, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Location>
  updateLocation: (id: string, data: Partial<Location>) => Promise<void>
  deleteLocation: (id: string) => Promise<void>

  addMaterialIssue: (data: Omit<MaterialIssue, 'id' | 'createdAt' | 'updatedAt'>) => Promise<MaterialIssue>
  updateMaterialIssue: (id: string, data: Partial<MaterialIssue>) => Promise<void>
  deleteMaterialIssue: (id: string) => Promise<void>

  addRejectionReturn: (data: Omit<RejectionReturn, 'id' | 'createdAt' | 'updatedAt'>) => Promise<RejectionReturn>
  updateRejectionReturn: (id: string, data: Partial<RejectionReturn>) => Promise<void>
  deleteRejectionReturn: (id: string) => Promise<void>
}

export const useMaterialStore = create<MaterialStore>((set) => ({
  suppliers: [],
  purchaseOrders: [],
  purchaseOrderLines: [],
  materialInwards: [],
  stockRegister: [],
  locations: [],
  materialIssues: [],
  rejectionReturns: [],
  materialReturns: [],
  materialReturnedNotes: [],
  loading: false,

  fetchSuppliers: async (params) => {
    const list = await api.withPickerFallback(api.getVendors(params), api.getVendorOptions as unknown as () => Promise<Vendor[]>)
    const mapped = list.map((v) => ({
      id: v.id, supplierName: v.name, supplierId: v.code,
      contactPerson1: v.contactPerson || '', contactPerson2: null,
      phone1: v.phone || '', phone2: null,
      addressLine1: v.addressLine1 || v.address || '', addressLine2: v.addressLine2 || '',
      addressLine3: v.addressLine3 || '', addressLine4: v.addressLine4 || '',
      gstinNo: v.taxId || null, panNo: null,
      gstDocUrl: v.gstDocUrl || null, panDocUrl: v.panDocUrl || null,
      registrationFormUrl: v.registrationFormUrl || null,
      isSupplierActive: v.isActive !== false, supplierScope: v.supplierScope || '',
      createdAt: v.createdAt, updatedAt: v.updatedAt,
    })) as SupplierDetail[]
    set({ suppliers: mapped })
  },
  fetchPurchaseOrders: async (params) => {
    const data = await api.withPickerFallback(api.getPurchaseOrders(params), api.getPurchaseOrderOptions as unknown as () => Promise<PurchaseOrder[]>)
    const POs = data.map(mapPO)
    const lines = data.flatMap(mapPOLine)
    set({ purchaseOrders: POs, purchaseOrderLines: lines })
  },
  fetchMaterialInwards: async (params) => {
    set({ materialInwards: (await api.withPickerFallback(api.getPurchaseInwardList(params), api.getPurchaseInwardOptions as unknown as () => Promise<PurchaseInward[]>)) as unknown as MaterialInwardRecord[] })
  },
  fetchStockRegister: async (params) => {
    set({ stockRegister: await api.withPickerFallback(api.getStockRegister(params), api.getStockRegisterOptions as unknown as () => Promise<StockRegister[]>) })
  },
  fetchLocations: async (params) => {
    set({ locations: await api.withPickerFallback(api.getLocations(params), api.getLocationOptions as unknown as () => Promise<Location[]>) })
  },
  fetchMaterialIssues: async (params) => {
    const res = await api.getMaterialIssues(params)
    set({ materialIssues: res.data as MaterialIssue[] })
  },
  fetchRejectionReturns: async (params) => {
    const res = await api.getRejectionReturns(params)
    set({ rejectionReturns: res.data as RejectionReturn[] })
  },
  fetchMaterialReturns: async (params) => {
    const res = await api.getMaterialReturns(params)
    set({ materialReturns: res.data as MaterialReturn[] })
  },
  fetchMaterialReturnedNotes: async (params) => {
    const res = await api.getMaterialReturnedNotes(params)
    set({ materialReturnedNotes: res.data as MaterialReturnedNote[] })
  },

  addSupplier: async (data) => {
    const payload = {
      name: data.supplierName, code: data.supplierId,
      contactPerson: data.contactPerson1 || undefined,
      phone: data.phone1 || undefined,
      address: data.addressLine1 || undefined,
      addressLine1: data.addressLine1 || undefined,
      addressLine2: data.addressLine2 || undefined,
      addressLine3: data.addressLine3 || undefined,
      addressLine4: data.addressLine4 || undefined,
      taxId: data.gstinNo || undefined,
      gstDocUrl: data.gstDocUrl || undefined,
      panDocUrl: data.panDocUrl || undefined,
      registrationFormUrl: data.registrationFormUrl || undefined,
      supplierScope: data.supplierScope || undefined,
      isActive: data.isSupplierActive,
    }
    const record = await api.createVendor(payload as any)
    const mapped = {
      id: record.id, supplierName: record.name, supplierId: record.code,
      contactPerson1: record.contactPerson || '', contactPerson2: null,
      phone1: record.phone || '', phone2: null,
      addressLine1: record.addressLine1 || record.address || '', addressLine2: record.addressLine2 || '',
      addressLine3: record.addressLine3 || '', addressLine4: record.addressLine4 || '',
      gstinNo: record.taxId || null, panNo: null,
      gstDocUrl: record.gstDocUrl || null, panDocUrl: record.panDocUrl || null,
      registrationFormUrl: record.registrationFormUrl || null,
      isSupplierActive: record.isActive !== false, supplierScope: record.supplierScope || '',
      createdAt: record.createdAt, updatedAt: record.updatedAt,
    } as SupplierDetail
    set((s) => ({ suppliers: [mapped, ...s.suppliers] }))
    return mapped
  },
  updateSupplier: async (id, data) => {
    const payload = {
      name: data.supplierName, code: data.supplierId,
      contactPerson: data.contactPerson1 || undefined,
      phone: data.phone1 || undefined,
      address: data.addressLine1 || undefined,
      addressLine1: data.addressLine1 || undefined,
      addressLine2: data.addressLine2 || undefined,
      addressLine3: data.addressLine3 || undefined,
      addressLine4: data.addressLine4 || undefined,
      taxId: data.gstinNo || undefined,
      gstDocUrl: data.gstDocUrl || undefined,
      panDocUrl: data.panDocUrl || undefined,
      registrationFormUrl: data.registrationFormUrl || undefined,
      supplierScope: data.supplierScope || undefined,
      isActive: data.isSupplierActive,
    }
    const record = await api.updateVendor(id, payload as any)
    const mapped = {
      id: record.id, supplierName: record.name, supplierId: record.code,
      contactPerson1: record.contactPerson || '', contactPerson2: null,
      phone1: record.phone || '', phone2: null,
      addressLine1: record.addressLine1 || record.address || '', addressLine2: record.addressLine2 || '',
      addressLine3: record.addressLine3 || '', addressLine4: record.addressLine4 || '',
      gstinNo: record.taxId || null, panNo: null,
      gstDocUrl: record.gstDocUrl || null, panDocUrl: record.panDocUrl || null,
      registrationFormUrl: record.registrationFormUrl || null,
      isSupplierActive: record.isActive !== false, supplierScope: record.supplierScope || '',
      createdAt: record.createdAt, updatedAt: record.updatedAt,
    } as SupplierDetail
    set((s) => ({ suppliers: s.suppliers.map((c) => (c.id === id ? mapped : c)) }))
  },
  deleteSupplier: async (id) => {
    await api.deleteVendor(id)
    set((s) => ({ suppliers: s.suppliers.filter((c) => c.id !== id) }))
  },

  addPurchaseOrder: async (data) => {
    const payload = toPO(data.header, data.lines, data.termIds)
    const po = (await api.createPurchaseOrder(payload as any)) as unknown as PurchaseOrder
    set((s) => ({
      purchaseOrders: [mapPO(po), ...s.purchaseOrders.filter((p) => p.id !== po.id)],
      purchaseOrderLines: [...s.purchaseOrderLines.filter((l) => l.purchaseOrderId !== po.id), ...mapPOLine(po)],
    }))
    return mapPO(po)
  },
  updatePurchaseOrder: async (id, data) => {
    const payload = toPO(data.header, data.lines, data.termIds)
    const po = (await api.updatePurchaseOrder(id, payload as any)) as unknown as PurchaseOrder
    set((s) => ({
      purchaseOrders: s.purchaseOrders.map((p) => (p.id === id ? mapPO(po) : p)),
      purchaseOrderLines: [...s.purchaseOrderLines.filter((l) => l.purchaseOrderId !== id), ...mapPOLine(po)],
    }))
  },
  deletePurchaseOrder: async (id) => {
    await api.deletePurchaseOrder(id)
    set((s) => ({ purchaseOrders: s.purchaseOrders.filter((p) => p.id !== id) }))
  },
  approvePurchaseOrder: async (id) => {
    const po = await api.approvePurchaseOrder(id) as unknown as PurchaseOrder
    set((s) => ({
      purchaseOrders: s.purchaseOrders.map((p) => (p.id === id ? mapPO(po) : p)),
      purchaseOrderLines: [...s.purchaseOrderLines.filter((l) => l.purchaseOrderId !== id), ...mapPOLine(po)],
    }))
  },
  recordPurchaseOrderPayment: async (id, data) => {
    const po = await api.recordPurchaseOrderPayment(id, data) as unknown as PurchaseOrder
    const mapped = mapPO(po)
    set((s) => ({
      purchaseOrders: s.purchaseOrders.map((p) => (p.id === id ? mapped : p)),
      purchaseOrderLines: [...s.purchaseOrderLines.filter((l) => l.purchaseOrderId !== id), ...mapPOLine(po)],
    }))
    return mapped
  },

  addMaterialInward: async (data) => {
    const record = await api.createPurchaseInward(data as any)
    set((s) => ({ materialInwards: [record as unknown as MaterialInwardRecord, ...s.materialInwards] }))
    const rawPOs = await api.withPickerFallback(api.getPurchaseOrders(), api.getPurchaseOrderOptions as unknown as () => Promise<PurchaseOrder[]>)
    const POs = rawPOs.map(mapPO)
    const lines = rawPOs.flatMap((po) => mapPOLine(po))
    set({ purchaseOrders: POs, purchaseOrderLines: lines })
    return record as unknown as MaterialInwardRecord
  },
  updateMaterialInward: async (id, data) => {
    const record = await api.updatePurchaseInward(id, data as any)
    set((s) => ({ materialInwards: s.materialInwards.map((m) => (m.id === id ? record as unknown as MaterialInwardRecord : m)) }))
    const rawPOs = await api.withPickerFallback(api.getPurchaseOrders(), api.getPurchaseOrderOptions as unknown as () => Promise<PurchaseOrder[]>)
    const POs = rawPOs.map(mapPO)
    const lines = rawPOs.flatMap((po) => mapPOLine(po))
    set({ purchaseOrders: POs, purchaseOrderLines: lines })
  },
  deleteMaterialInward: async (id) => {
    await api.deletePurchaseInward(id)
    set((s) => ({ materialInwards: s.materialInwards.filter((m) => m.id !== id) }))
  },
  inspectPurchaseInward: async (id, payload) => {
    const record = await api.inspectPurchaseInward(id, payload)
    set((s) => ({ materialInwards: s.materialInwards.map((m) => (m.id === id ? record as unknown as MaterialInwardRecord : m)) }))
    return record
  },

  addStockRegister: async (data) => {
    const record = await api.createStockRegister(data as Partial<StockRegister>)
    set((s) => ({ stockRegister: [...s.stockRegister, record] }))
    return record
  },
  updateStockRegister: async (id, data) => {
    const record = await api.updateStockRegister(id, data)
    set((s) => ({ stockRegister: s.stockRegister.map((r) => (r.id === id ? record : r)) }))
  },
  deleteStockRegister: async (id) => {
    await api.deleteStockRegister(id)
    set((s) => ({ stockRegister: s.stockRegister.filter((r) => r.id !== id) }))
  },

  addLocation: async (data) => {
    const record = await api.createLocation(data as Partial<Location>)
    set((s) => ({ locations: [record, ...s.locations] }))
    return record
  },
  updateLocation: async (id, data) => {
    const record = await api.updateLocation(id, data)
    set((s) => ({ locations: s.locations.map((l) => (l.id === id ? record : l)) }))
  },
  deleteLocation: async (id) => {
    await api.deleteLocation(id)
    set((s) => ({ locations: s.locations.filter((l) => l.id !== id) }))
  },

  addMaterialIssue: async (data) => {
    const record = await api.createMaterialIssue(data as Partial<MaterialIssue>)
    set((s) => ({ materialIssues: [record, ...s.materialIssues] }))
    return record
  },
  updateMaterialIssue: async (id, data) => {
    const record = await api.updateMaterialIssue(id, data)
    set((s) => ({ materialIssues: s.materialIssues.map((i) => (i.id === id ? record : i)) }))
  },
  deleteMaterialIssue: async (id) => {
    await api.deleteMaterialIssue(id)
    set((s) => ({ materialIssues: s.materialIssues.filter((i) => i.id !== id) }))
  },

  addRejectionReturn: async (data) => {
    const record = await api.createRejectionReturn(data as Partial<RejectionReturn>)
    set((s) => ({ rejectionReturns: [record, ...s.rejectionReturns] }))
    return record
  },
  updateRejectionReturn: async (id, data) => {
    const record = await api.updateRejectionReturn(id, data)
    set((s) => ({ rejectionReturns: s.rejectionReturns.map((r) => (r.id === id ? record : r)) }))
  },
  deleteRejectionReturn: async (id) => {
    await api.deleteRejectionReturn(id)
    set((s) => ({ rejectionReturns: s.rejectionReturns.filter((r) => r.id !== id) }))
  },
}))
